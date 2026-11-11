// A stand-in for the Gemini API, for local tests only. It answers like the agent would on a few kinds of reports,
// calling the real tools through the website (address_lookup, search_open_cases, search_tracker, alert_coordinator).
// It also remembers every request, so tests can check what the website sent.
const http = require("http");

const requests = [];

function reply(body) {
  const contents = body.contents || [];
  const first = contents[0].parts.map(p => p.text || "").join("\n");
  const hasPhoto = contents[0].parts.some(p => p.inlineData);
  const results = contents.flatMap(c => (c.parts || []).filter(p => p.functionResponse)).map(p => p.functionResponse);
  // Thought signatures have to come back exactly as sent: each model turn carries "sig-<its position>"
  contents.forEach((c, i) => { if (c.role === "model" && !c.parts.some(p => p.thoughtSignature === "sig-" + i)) throw new Error("thought signature not returned"); });
  const msg = (first.match(/- Message: "([^"]*)"/) || [])[1] || "";
  const where = (first.match(/- Location typed in the form: "([^"]*)"/) || [])[1] || "";
  const replied = /the resident replied[^:]*: "([^"]*)"/.exec(first);
  const loc = (replied && replied[1]) || where || (msg.match(/\d+ [A-Z][\w ]+? (St|Ave|Rd)\b/) || [""])[0];
  const id = (first.match(/Report ID: (R-[A-Z0-9]+)/) || [])[1];
  const call = (name, args) => ({ role: "model", parts: [{ functionCall: { id: "call-" + results.length, name, args }, thoughtSignature: "sig-" + contents.length }] });
  const gas = /gas/i.test(msg);
  if (gas && !results.some(r => r.name === "alert_coordinator")) return call("alert_coordinator", { message: `Possible emergency (fire): gas smell, ${loc || "location unknown"}. Report ID ${id}.` });
  if (loc && !results.some(r => r.name === "address_lookup")) return call("address_lookup", { query: loc });
  const look = results.find(r => r.name === "address_lookup"), place = look && look.response.result.places && look.response.result.places[0];
  const type = /light/i.test(msg) ? "Street Light Outage" : /graffiti|tag/i.test(msg) ? "Illegal Graffiti" : "Pothole";
  if (!gas && place && !results.some(r => r.name === "search_open_cases")) return call("search_open_cases", { type, lat: place.lat, lng: place.lng });
  if (!gas && !results.some(r => r.name === "search_tracker")) return call("search_tracker", { type, ...(place ? { lat: place.lat, lng: place.lng } : {}) });
  const cases = results.find(r => r.name === "search_open_cases"), open = cases && (cases.response.result.matches || []).find(m => m.status === "open" && m.distance_ft <= 150);
  const record = gas
    ? { problem_number: 1, status: "emergency", emergency_service: "fire", evidence: "words", problem: "Gas smell", location: { text: place ? place.address : loc, lat: place && place.lat, lng: place && place.lng, in_area: true, sure: !!place },
        photo: hasPhoto ? "included" : "none", resident_message_draft: "If you can smell gas, leave the area now and call 911 from somewhere safe.", coordinator_note: "Possible gas leak. Alert sent." }
    : { problem_number: 1, status: open ? "already_filed" : place ? (type === "Pothole" && !hasPhoto ? "needs_info" : "ready_to_submit") : "needs_info",
        request_type: { value: type, sure: true }, problem: msg || "Photo only", location: place ? { text: place.address, lat: place.lat, lng: place.lng, in_area: true, sure: true } : { text: loc, sure: false },
        missing: place ? (type === "Pothole" && !hasPhoto && !open ? ["photo"] : []) : ["location"], photo: hasPhoto ? "included" : "none",
        photo_edits: hasPhoto ? { problem_box: [0.2, 0.36, 0.65, 0.52], privacy_boxes: [{ what: "face", box: [0.82, 0.21, 0.09, 0.15] }] } : undefined,
        duplicate: { result: open ? "already_filed" : "new", source: open ? "city" : "", case_number: open ? open.case_number : "", distance_ft: open ? open.distance_ft : null },
        draft_311: place && !open ? { type, location: place.address, description: msg } : undefined,
        resident_message_draft: open ? `Thanks! This one is already reported to the city as case #${open.case_number}. We're keeping an eye on it.` : place ? "Thanks! Could you send a photo taken from the sidewalk?" : "Thanks! Where exactly is it? A house number or the nearest cross street helps." };
  const text = "```json\n" + JSON.stringify({ photo_seen: hasPhoto ? "A pile of dumped furniture." : "", actions: results.map(r => ({ tool: r.name, input: "", result: "" })), records: [record] }) + "\n```";
  return { role: "model", parts: [{ text, thoughtSignature: "sig-" + contents.length }] };
}

function start(port = 0) {
  const server = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    requests.push({ url: req.url, key: req.headers["x-goog-api-key"], body });
    res.setHeader("Content-Type", "application/json");
    try { res.end(JSON.stringify({ candidates: [{ content: reply(body), finishReason: "STOP" }], modelVersion: "mock-gemini" })); }
    catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: { message: e.message } })); }
  });
  return new Promise(r => server.listen(port, () => r({ server, port: server.address().port, requests })));
}

module.exports = { start, requests };
if (require.main === module) start(8790).then(({ port }) => console.log("Mock Gemini on", port));
