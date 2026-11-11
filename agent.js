// The intake agent: the approved instructions and attachments as the system prompt, one user turn per report,
// and the five tools from the instructions, all real on this website.
const docs = require("./docs.json");
const getStore = require("./store.js");
const { makeLookup } = require("./boston-lookup.js");
const city311 = require("./city311.js");
const { generate, ModelError } = require("./gemini.js");
const { editPhoto } = require("./photo.js");

const lookupAddress = makeLookup(require("./boston-index.json"));
const MAX_ROUNDS = 12;

const SYSTEM = `${docs.instructions}

<attachment name="Record format">
${docs.record_format}
</attachment>

<attachment name="Examples">
${docs.examples}
</attachment>

<attachment name="Reference sheet">
${docs.reference_sheet}
</attachment>

## How the tools work on this website
- address_lookup searches the City of Boston's official address list (SAM) and returns the matching places with neighborhood, ZIP, lat/lng and in_area. Call it for every location the resident gives, with just the address, intersection, street or place name, plus the neighborhood, town or street if they named one (e.g. "22 Elm St, Jamaica Plain", "Centre St and South St", "NEU", "Ruggles station" or "Star Market on Comm Ave"). It knows MBTA stations, colleges, hospitals, libraries, parks, grocery and convenience stores and well-known landmarks by their names and short forms. If the resident gave no location, don't call it. Use what it returns, not your own guess, for the location, lat, lng and in_area. If it finds more than one place and the report doesn't say which, the location isn't sure. If it finds only a street with no number or cross street, a crew can't find it yet. If it can't find a street, try once more with the spelling corrected if it suggests one.
- search_open_cases searches a copy of the City of Boston's open 311 cases, plus cases closed in the last 7 days, refreshed daily. Call it with the city's exact type name and the lat and lng that address_lookup gave you. It returns the cases of that type within 600 ft, with distance, status and dates, and how old the newest case in the city's data is; use that age for the out-of-date rule on the reference sheet. If you have no lat and lng, you can't run it yet.
- search_tracker searches our group's own reports: the ones of that type near the point in the last 30 days, how many reports this resident has sent today, and the messages we've sent on this report.
- log_report saves one record. alert_coordinator alerts me about an emergency.`;

const TOOLS = [
  { name: "address_lookup",
    description: "Look up a location in the City of Boston's official address list. Pass a street address, an intersection, a street name, or a place name or short form (an MBTA station, college, hospital, library, park, store or landmark, like NEU, DTX, the Pru or the Star Market on Comm Ave), with the neighborhood, town or street the resident named. Returns the result (found, found_nearby, found_place, large_place, near_place, more_than_one, street_only, neighborhood_only, not_sure, not_found or outside_area), matching places with neighborhood, ZIP, lat, lng and in_area, a note, and spelling suggestions when nothing matched.",
    parameters: { type: "object", properties: { query: { type: "string", description: "e.g. \"22 Elm St, Jamaica Plain\" or \"Centre St and South St\"" } }, required: ["query"] } },
  { name: "search_open_cases",
    description: "Search the City of Boston's open 311 cases, plus cases closed in the last 7 days, for one request type near a point. Pass the city's exact type name (e.g. \"Pothole\") and the lat and lng from address_lookup. Returns the matching cases within 600 ft (case number, status, opened and closed dates, distance in feet, address) and how many hours old the newest case in the city's data is.",
    parameters: { type: "object", properties: { type: { type: "string" }, lat: { type: "number" }, lng: { type: "number" } }, required: ["type", "lat", "lng"] } },
  { name: "search_tracker",
    description: "Search our group's own tracker. Returns our reports of this request type within 500 ft of the point in the last 30 days (ID, date, status, location, 311 case number if filed), how many reports this resident has sent today, and the messages we've sent the resident on this report.",
    parameters: { type: "object", properties: { type: { type: "string", description: "the city's type name" }, lat: { type: "number" }, lng: { type: "number" } }, required: ["type"] } },
  { name: "log_report",
    description: "Save one record for this report, in the record format. The final JSON you return is saved too.",
    parameters: { type: "object", properties: { record_json: { type: "string", description: "the record as a JSON string" } }, required: ["record_json"] } },
  { name: "alert_coordinator",
    description: "Alert the coordinator about a possible emergency, using the alert wording on the reference sheet. Returns whether it was delivered.",
    parameters: { type: "object", properties: { message: { type: "string" } }, required: ["message"] } },
];

const ft = (a, b, c, d) => Math.round(Math.hypot((a - c) * 364000, (b - d) * 270000));
const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9@]/g, "");
const bostonTime = ms => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ms)).replace(",", "");

async function searchTracker(input, r) {
  const type = String(input.type || "").toLowerCase(), lat = Number(input.lat), lng = Number(input.lng), hasPoint = isFinite(lat) && isFinite(lng) && input.lat != null;
  const all = await getStore().list(400), since = Date.now() - 30 * 864e5, today = bostonTime(Date.now()).slice(0, 10);
  const reports = [];
  for (const x of all) {
    if (x.id === r.id || x.state !== "done" || !x.out || (x.createdAt || 0) < since) continue;
    for (const rec of x.out.records || []) {
      if (rec.status === "emergency" || !rec.request_type || String(rec.request_type.value || "").toLowerCase() !== type) continue;
      const L = rec.location || {}, d = hasPoint && isFinite(Number(L.lat)) && L.lat != null ? ft(lat, lng, Number(L.lat), Number(L.lng)) : null;
      if (hasPoint && (d == null || d > 500)) continue;
      reports.push({ id: x.id, problem_number: rec.problem_number || 1, logged: x.at, type: rec.request_type.value, location: L.text || "", distance_ft: d,
        status: rec.status, case_number: (rec.duplicate && rec.duplicate.case_number) || x.caseNumber || "", problem: rec.problem || "" });
    }
  }
  const who = r.contact ? norm(r.contact) : null;
  const fromResident = all.filter(x => (x.at || "").slice(0, 10) === today && (who ? norm(x.contact) === who : (r.ipHash && x.ipHash === r.ipHash))).length;
  const sent = (r.followups || []).filter(f => f.kind === "sent").map(f => ({ at: f.at, via: f.via, text: f.text }));
  return { group_reports: reports.slice(0, 20), reports_from_this_resident_today: Math.max(1, fromResident), messages_sent_on_this_report: sent };
}

function userText(r, photoAttached) {
  const lines = [
    `- Report ID: ${r.id}. Received at ${r.at}.`,
    r.contact ? `- From: ${r.contact}, via ${(r.channel || "the intake form").toLowerCase()}.` : `- From: no name or contact given, via ${(r.channel || "the intake form").toLowerCase()}.`,
    r.message ? `- Message: "${r.message}"` : `- Message: none, only a photo.`,
    r.where ? `- Location typed in the form: "${r.where}"` : `- No separate location given.`,
    r.hasPhoto && !photoAttached ? `- Photo: the resident sent one with this report, but it isn't attached this time. Keep each problem's photo status and photo edits as in the earlier records below.` :
      r.hasPhoto ? `- Photo: attached as an image. Look at all of it carefully.` : `- No photo.`,
    r.formLang && r.formLang !== "English" ? `- Form language the resident picked: ${r.formLang}.` : "",
  ].filter(Boolean);
  const log = r.followups || [];
  if (log.length) {
    lines.push("- Follow-up messages on this report, oldest first:");
    for (const f of log) lines.push(f.kind === "answer" ? `  - ${f.at}, the resident replied${f.via ? " via " + f.via.toLowerCase() : ""}: "${f.text}"` : `  - ${f.at}, we sent via ${String(f.via || "").toLowerCase()}: "${f.text}"`);
    if (log[log.length - 1].kind === "answer" && r.prev)
      lines.push(`- The newest message is the resident's reply. Work the report through again under the same report ID, as the instructions say for replies, using the original report and everything since. The earlier records for this report were:\n${JSON.stringify(r.prev)}`);
  }
  return `Process this one report.

<report>
${lines.join("\n")}
</report>

When you're done, reply with only one JSON object, no other text:
{"photo_seen": "one sentence on what the photo shows, or empty", "actions": [{"tool": "...", "input": "...", "result": "short summary"}], "records": [ ...every record you logged, in the record format... ]}
List every tool call in "actions", in order, using only the tool names in the instructions.`;
}

// The final answer is one JSON object; accept a code fence or a sentence around it
function parseJson(text) {
  const tries = [text, (text.match(/```(?:json)?\s*([\s\S]*?)```/) || [])[1], text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)];
  for (const t of tries) { if (!t) continue; try { const v = JSON.parse(t); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch (e) {} }
  return null;
}

const ERRORS = {
  not_configured: "The website isn't set up with a Gemini API key yet.",
  rate_limited: "Gemini's daily free limit was reached. Run it again later.",
  busy: "Gemini was busy or didn't answer. Run it again.",
  refused: "Gemini declined this report. Check it by hand.",
  bad_request: "The request to Gemini didn't work. Check the model name in the settings.",
  invalid_json: "The agent's answer wasn't valid JSON. Run it again.",
  too_many_rounds: "The agent didn't finish. Run it again.",
};

async function runReport(id) {
  const store = getStore();
  const row = await store.get(id);
  if (!row) return;
  const r = row.data, started = Date.now();
  await store.patch(id, { state: "working", error: null, lookups: [], startedAt: started });
  const ctx = { lookups: [], alerts: [] };
  try {
    const photo = r.hasPhoto ? await store.getPhoto(`incoming/${id}.jpg`) : null;
    const parts = [];
    if (photo) parts.push({ inlineData: { mimeType: "image/jpeg", data: photo.toString("base64") } });
    parts.push({ text: userText(r, !!photo) });
    const contents = [{ role: "user", parts }];
    let out = null, retried = false, model = "";
    for (let round = 0; round < MAX_ROUNDS && !out; round++) {
      const ans = await generate({ system: SYSTEM, contents, tools: TOOLS });
      model = ans.model;
      contents.push(ans.content);                    // kept whole, so Gemini's thought signatures go back with it
      const calls = (ans.content.parts || []).filter(p => p.functionCall);
      if (calls.length) {
        const replies = [];
        for (const { functionCall: c } of calls) {
          const result = await runTool(c.name, c.args || {}, r, ctx);
          replies.push({ functionResponse: { name: c.name, ...(c.id ? { id: c.id } : {}), response: { result } } });
        }
        contents.push({ role: "user", parts: replies });
        continue;
      }
      const text = (ans.content.parts || []).filter(p => p.text && !p.thought).map(p => p.text).join("\n");
      out = parseJson(text);
      if (!out) {
        if (retried) throw new ModelError("invalid_json");
        retried = true;
        contents.push({ role: "user", parts: [{ text: "That wasn't one valid JSON object. Reply again with only the JSON object described above." }] });
      }
    }
    if (!out) throw new ModelError("too_many_rounds");
    if (!Array.isArray(out.records)) out.records = [];
    // Photo privacy: keep only the cropped and blurred copy, then delete the original
    const photos = { ...(r.photos || {}) };
    if (photo) {
      for (const rec of out.records) {
        const n = rec.problem_number || 1;
        if (rec.photo !== "included") { delete photos[n]; continue; }
        const path = `edited/${id}/${n}-${Date.now()}.jpg`;
        await store.putPhoto(path, await editPhoto(photo, rec.photo_edits || {}));
        photos[n] = path;
      }
      await store.deletePhoto(`incoming/${id}.jpg`);
    }
    await store.patch(id, { state: "done", out, lookups: ctx.lookups, photos, model, secs: Math.round((Date.now() - started) / 1000), doneTs: Date.now(),
      alerted: ctx.alerts.length > 0 || out.records.some(x => x.status === "emergency") });
  } catch (e) {
    const code = e instanceof ModelError ? e.code : "server";
    console.error("agent", id, code, e.message);
    await store.patch(id, { state: "error", error: ERRORS[code] || "Something went wrong. Run it again.", lookups: ctx.lookups });
  }
}

async function runTool(name, args, r, ctx) {
  try {
    if (name === "address_lookup") {
      const query = String(args.query || "").slice(0, 300), result = lookupAddress(query);
      ctx.lookups.push({ query, result });
      return result;
    }
    if (name === "search_open_cases") {
      const result = await city311.searchOpenCases(args);
      ctx.lookups.push({ kind: "311", query: `${args.type} near ${args.lat}, ${args.lng}`, result });
      return result;
    }
    if (name === "search_tracker") return await searchTracker(args, r);
    if (name === "log_report") return { saved: true };
    if (name === "alert_coordinator") { ctx.alerts.push(String(args.message || "").slice(0, 500)); return { delivered: true, acknowledged: false }; }
    return { error: "Unknown tool." };
  } catch (e) { return { error: "The tool failed: " + e.message }; }
}

module.exports = { runReport, userText, SYSTEM, TOOLS, bostonTime };
