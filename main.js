// The website's server: /api/main?a=<action>. Residents need no login; coordinator actions need a Supabase sign-in
// whose email is in COORDINATOR_EMAILS. The agent runs after the reply is sent, so nobody waits for it.
const crypto = require("crypto");
const getStore = require("../lib/store.js");
const { runReport, bostonTime } = require("../lib/agent.js");
const city311 = require("../lib/city311.js");
const { normalize } = require("../lib/photo.js");
const docs = require("../lib/docs.json");

let waitUntil = p => p.catch(() => {});
try { waitUntil = require("@vercel/functions").waitUntil; } catch (e) {}
const later = p => waitUntil(p.catch(e => console.error("background", e.message)));

const CHANNELS = ["Resident page", "Intake form", "Text message", "WhatsApp", "Group chat", "Phone call", "Email", "In person"];
const PROGRESS = ["todo", "in_progress", "sent", "done"];
const clip = (v, n) => String(v == null ? "" : v).slice(0, n).trim();
const num = (v, d) => { const n = parseInt(v, 10); return isFinite(n) && n > 0 ? n : d; };

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}
async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 4_400_000) throw new Error("too_big"); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}
function ipHash(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  return crypto.createHash("sha256").update(ip + (process.env.SUPABASE_SERVICE_ROLE_KEY || "dev")).digest("hex").slice(0, 16);
}
async function coordinator(req) {
  const jwt = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const email = await getStore().userEmail(jwt);
  if (!email) return null;
  const allowed = (process.env.COORDINATOR_EMAILS || "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
  return process.env.DEV_MODE === "1" && email === "dev@localhost" ? email : allowed.includes(email) ? email : null;
}
async function newId(store) {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    let id = "R-"; for (let i = 0; i < 5; i++) id += abc[crypto.randomInt(abc.length)];
    if (!(await store.get(id))) return id;
  }
}
const sameToken = (a, b) => crypto.timingSafeEqual(crypto.createHash("sha256").update(String(a)).digest(), crypto.createHash("sha256").update(String(b)).digest());
const siteRun = store => store.takeQuota("agent-runs", num(process.env.DAILY_AGENT_RUNS, 100));

// What a resident may see of their own report: never the agent's records, notes or other residents' data
const residentView = d => ({ id: d.id, at: d.at, message: d.message, hasPhoto: !!d.hasPhoto, progress: d.progress || "todo",
  followups: (d.followups || []).map(f => ({ kind: f.kind, at: f.at, ts: f.ts, text: f.text })) });

const actions = {
  async config() {
    return { supabaseUrl: process.env.SUPABASE_URL || "", supabaseAnonKey: process.env.SUPABASE_ANON_KEY || "", dev: process.env.DEV_MODE === "1",
      version: docs.version, ready: !!process.env.GEMINI_API_KEY };
  },

  // A new report, from the resident page or entered by a coordinator
  async submit(req, body) {
    const store = getStore(), who = await coordinator(req);
    const message = clip(body.message, 2000), where = clip(body.where, 300);
    let photo = null;
    if (body.photo) {
      if (typeof body.photo !== "string" || body.photo.length > 4_200_000 || !/^[A-Za-z0-9+/=]+$/.test(body.photo)) return [400, { error: "photo" }];
      try { photo = await normalize(Buffer.from(body.photo, "base64")); } catch (e) { return [400, { error: "photo" }]; }
    }
    if (!message && !photo) return [400, { error: "empty" }];
    const hash = ipHash(req);
    if (!who && !(await store.takeQuota("ip:" + hash, num(process.env.REPORTS_PER_VISITOR, 10)))) return [429, { error: "visitor_limit" }];
    if (!(await siteRun(store))) return [429, { error: "daily_limit" }];
    const id = await newId(store), token = crypto.randomBytes(18).toString("base64url"), now = Date.now();
    const received = who && body.receivedAt && !isNaN(Date.parse(body.receivedAt)) ? Date.parse(body.receivedAt) : now;
    const data = { id, at: bostonTime(received), createdAt: now, message, where, hasPhoto: !!photo,
      contact: clip(body.contact, 200), channel: who && CHANNELS.includes(body.channel) ? body.channel : "Resident page",
      formLang: clip(body.formLang, 40).replace(/[^A-Za-z ()]/g, ""), state: "working", startedAt: now, lookups: [], followups: [],
      progress: "todo", mark: null, note: "", ipHash: who ? "" : hash, enteredBy: who || "" };
    if (photo) await store.putPhoto(`incoming/${id}.jpg`, photo);
    await store.create(id, token, data);
    later(runReport(id));
    return [200, { id, token }];
  },

  // A resident's own reports, by ID and private key
  async threads(req, body) {
    const store = getStore(), out = [];
    for (const it of (Array.isArray(body.items) ? body.items : []).slice(0, 30)) {
      const row = await store.get(clip(it.id, 20));
      if (row && it.k && sameToken(it.k, row.token)) out.push(residentView(row.data));
    }
    return [200, { items: out }];
  },

  // A resident answers from their page: it joins the conversation and the agent checks the report again
  async reply(req, body) {
    const store = getStore(), row = await store.get(clip(body.id, 20)), text = clip(body.text, 2000);
    if (!row || !body.k || !sameToken(body.k, row.token)) return [404, { error: "not_found" }];
    if (!text) return [400, { error: "empty" }];
    await answer(store, row.data, text, "Resident page");
    return [200, { ok: true }];
  },

  // Coordinator: every report, with links to the blurred photos
  async reports(req) {
    const store = getStore(), items = await store.list(300);
    const paths = items.flatMap(d => Object.values(d.photos || {}));
    const urls = await store.photoUrls(paths);
    for (const d of items) { d.photoUrls = Object.fromEntries(Object.entries(d.photos || {}).map(([n, p]) => [n, urls[p]]).filter(([, u]) => u)); delete d.ipHash; }
    return [200, { items, city: await city311.info() }];
  },

  async update(req, body) {
    const patch = {};
    if (PROGRESS.includes(body.progress)) patch.progress = body.progress;
    if (body.mark === true || body.mark === false || body.mark === null) patch.mark = body.mark;
    if (typeof body.note === "string") patch.note = clip(body.note, 500);
    if (!Object.keys(patch).length) return [400, { error: "nothing" }];
    const data = await getStore().patch(clip(body.id, 20), patch);
    return data ? [200, { ok: true }] : [404, { error: "not_found" }];
  },

  // Coordinator sends (or logs) a message to the resident
  async message(req, body, who) {
    const text = clip(body.text, 2000), via = CHANNELS.includes(body.via) ? body.via : "Resident page";
    if (!text) return [400, { error: "empty" }];
    const data = await getStore().appendFollowup(clip(body.id, 20), { kind: "sent", at: bostonTime(Date.now()), ts: Date.now(), via, text, by: who });
    return data ? [200, { ok: true }] : [404, { error: "not_found" }];
  },

  // Coordinator pastes the resident's answer from another channel, or just runs the agent again
  async recheck(req, body) {
    const store = getStore(), row = await store.get(clip(body.id, 20));
    if (!row) return [404, { error: "not_found" }];
    const text = clip(body.text, 2000);
    if (text) await answer(store, row.data, text, CHANNELS.includes(body.via) ? body.via : "Text message");
    else { if (!(await siteRun(store))) return [429, { error: "daily_limit" }]; later(runReport(row.id)); }
    return [200, { ok: true }];
  },

  async refresh311() { return [200, await city311.refresh()]; },

  async devlogin() { return process.env.DEV_MODE === "1" ? [200, { token: "dev-coordinator" }] : [404, { error: "not_found" }]; },
};
const COORDINATOR_ONLY = new Set(["reports", "update", "message", "recheck", "refresh311"]);

async function answer(store, d, text, via) {
  await store.appendFollowup(d.id, { kind: "answer", at: bostonTime(Date.now()), ts: Date.now(), via, text });
  await store.patch(d.id, { prev: (d.out && d.out.records) || d.prev || [], mark: null });
  if (await siteRun(store)) later(runReport(d.id));
  else await store.patch(d.id, { state: "error", error: "Today's limit on agent runs was reached. Run it again tomorrow." });
}

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, "http://x"), a = url.searchParams.get("a") || "";
    const fn = actions[a];
    if (!fn) return send(res, 404, { error: "unknown" });
    if (a === "config") return send(res, 200, await fn());
    if (req.method !== "POST" && a !== "reports") return send(res, 405, { error: "method" });
    let who = null;
    if (COORDINATOR_ONLY.has(a) && !(who = await coordinator(req))) return send(res, 401, { error: "sign_in" });
    let body = {};
    if (req.method === "POST") { try { body = await readBody(req); } catch (e) { return send(res, 413, { error: "too_big" }); } }
    const [status, out] = await fn(req, body, who);
    send(res, status, out);
  } catch (e) {
    console.error("api", e && e.message);
    send(res, 500, { error: "server" });
  }
};
