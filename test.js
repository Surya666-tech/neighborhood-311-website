// End-to-end test with the mock Gemini and the in-memory store: npm test
const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
process.env.DEV_MODE = "1"; process.env.GEMINI_API_KEY = "mock-key"; process.env.DAILY_AGENT_RUNS = "50"; process.env.REPORTS_PER_VISITOR = "5";
delete process.env.SUPABASE_URL;

(async () => {
  const mock = await require("./mock-gemini.js").start(0);
  process.env.GEMINI_BASE_URL = `http://localhost:${mock.port}`;
  const app = require("../api/main.js");
  const server = http.createServer(app).listen(0);
  const base = `http://localhost:${server.address().port}/api/main?a=`;
  const call = async (a, body, token) => {
    const res = await fetch(base + a, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, ...(await res.json()) };
  };
  const { token: coord } = await call("devlogin", {});
  const until = async (id, test) => { for (let i = 0; i < 100; i++) { const { items } = await call("reports", null, coord); const r = items.find(x => x.id === id); if (r && test(r)) return r; await new Promise(r => setTimeout(r, 100)); } throw new Error("timed out on " + id); };
  const ok = (name, cond) => { assert.ok(cond, name); console.log("ok -", name); };

  // 1. A resident report at a real open pothole case (picked from today's city data, since cases close)
  await require("../lib/city311.js").refresh();
  const cityData = await require("../lib/store.js")().getCity(), pt = cityData.types.indexOf("Pothole");
  const openCase = cityData.cases.find(c => c[1] === pt && c[2] === 1 && /^\d+ \w/.test(c[7]));
  const addr = openCase[7].replace(/ \d{5}$/, "");
  console.log("  using open case", openCase[0], "at", addr);
  const a = await call("submit", { message: "Big pothole, been there a while", where: addr });
  ok("submit returns an id and a private key", /^R-[A-Z0-9]{5}$/.test(a.id) && a.token.length > 20);
  let r = await until(a.id, x => x.state !== "working");
  ok("agent finished", r.state === "done");
  ok("address_lookup ran for real", r.lookups.some(l => l.query && l.result.places && l.result.places.length));
  ok("311 check ran for real", r.lookups.some(l => l.kind === "311" && l.result.matches.length));
  ok("already filed with the city's case number", r.out.records[0].status === "already_filed" && /^BCS-/.test(r.out.records[0].duplicate.case_number));
  const sent1 = mock.requests[mock.requests.length - 1].body;
  ok("system prompt is the approved instructions", sent1.systemInstruction.parts[0].text.startsWith(require("../lib/docs.json").instructions.slice(0, 200)));
  ok("channel is Resident page", /via resident page/.test(sent1.contents[0].parts.at(-1).text));
  ok("residents can't open the inbox", (await call("reports")).status === 401);

  // 2. Gas: emergency, alert, never ready
  const g = await call("submit", { message: "Strong gas smell outside", where: "450 Blue Hill Ave" });
  r = await until(g.id, x => x.state !== "working");
  ok("gas is an emergency with an alert", r.out.records[0].status === "emergency" && r.alerted === true);

  // 3. A photo: only the blurred copy is kept
  // the page shrinks photos to 1600 px JPEG before sending, so do the same here
  const img = (await require("sharp")(fs.readFileSync(path.join(__dirname, "..", "..", "test-images", "phase1-ai", "IMG-11.png"))).resize(1600, 1600, { fit: "inside" }).jpeg({ quality: 85 }).toBuffer()).toString("base64");
  const p = await call("submit", { message: "Someone dumped furniture", where: "1500 Dorchester Ave", photo: img });
  r = await until(p.id, x => x.state !== "working");
  const store = require("../lib/store.js")();
  ok("blurred photo stored and linked", r.photoUrls && r.photoUrls[1] && r.photoUrls[1].startsWith("data:image/jpeg"));
  ok("original photo deleted", (await store.getPhoto(`incoming/${p.id}.jpg`)) === null);
  ok("photo was sent to the model", mock.requests.some(q => q.body.contents[0].parts.some(x => x.inlineData)));

  // 4. Messages: coordinator to resident page, resident reply, automatic re-check
  const q = await call("submit", { message: "Pothole on Dorchester Ave, pretty deep" });
  r = await until(q.id, x => x.state !== "working");
  ok("no location means needs info", r.out.records[0].status === "needs_info");
  await call("message", { id: q.id, text: "Which block of Dorchester Ave is it on?", via: "Resident page" }, coord);
  let t = await call("threads", { items: [{ id: q.id, k: q.token }] });
  ok("resident sees the coordinator's message", t.items[0].followups[0].text.startsWith("Which block"));
  ok("resident view has no agent records or contact", !("out" in t.items[0]) && !("contact" in t.items[0]));
  ok("a wrong key shows nothing", (await call("threads", { items: [{ id: q.id, k: "wrong" }] })).items.length === 0);
  await call("reply", { id: q.id, k: q.token, text: "In front of 1500 Dorchester Ave" });
  r = await until(q.id, x => x.state === "done" && (x.followups || []).length === 2 && x.doneTs > (r.doneTs || 0));
  const last = mock.requests.filter(x => x.body.contents[0].parts.at(-1).text.includes(q.id)).at(-1).body.contents[0].parts.at(-1).text;
  ok("re-check prompt has the thread and earlier records", /the resident replied via resident page: "In front of 1500/.test(last) && /earlier records for this report/.test(last));
  ok("re-check found the address", r.out.records[0].location.text.includes("1500 Dorchester Ave"));
  const tool = mock.requests.at(-1).body.contents.flatMap(c => c.parts).find(x => x.functionResponse && x.functionResponse.name === "search_tracker");
  ok("search_tracker counts the message sent", tool && tool.functionResponse.response.result.messages_sent_on_this_report.length === 1);

  // 5. Coordinator updates and limits
  await call("update", { id: q.id, progress: "sent", mark: true, note: "good" }, coord);
  r = await until(q.id, x => x.progress === "sent");
  ok("progress and mark saved", r.mark === true && r.note === "good");
  ok("resident sees the progress", (await call("threads", { items: [{ id: q.id, k: q.token }] })).items[0].progress === "sent");
  await call("submit", { message: "Graffiti on the wall", where: "24 Beacon St" });   // 5th from this visitor today: the limit is 5
  ok("per-visitor daily limit", (await call("submit", { message: "Another one", where: "24 Beacon St" })).error === "visitor_limit");
  ok("coordinator entries skip the visitor limit", (await call("submit", { message: "Light out", where: "Centre St and South St", contact: "Maria, 617-555-0100", channel: "Text message" }, coord)).id);

  console.log("\nAll checks passed.");
  server.close(); mock.server.close(); process.exit(0);
})().catch(e => { console.error("FAILED:", e.message); process.exit(1); });
