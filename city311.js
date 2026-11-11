// The city's open 311 cases, plus cases closed in the last 7 days, from data.boston.gov ("311 Service Requests - NEW SYSTEM").
// Same query and shape as test-harness/build-311-snapshot.py. Built daily by api/cron-311.js and kept in the store.
const getStore = require("./store.js");
const { makeSearchOpenCases } = require("./search-open-cases.js");

const RES = "254adca6-64ab-4c5c-9fc0-a6da622be185";
const API = "https://data.boston.gov/api/3/action/datastore_search_sql?sql=";
const KEEP = new Set(["Pothole", "Street Light Outage", "Missed Waste Pick-up", "Illegal Dumping or Disposal", "Illegal Graffiti", "Sidewalk Repair",
  "Litter & Debris", "Broken Park Equipment", "Missing / Knocked Down Sign", "Street Light Knockdown", "Street Light Electrical Safety", "Other"]);

async function sql(q) {
  const res = await fetch(API + encodeURIComponent(q), { signal: AbortSignal.timeout(120000) });
  const d = await res.json();
  if (!d.success) throw new Error("data.boston.gov: " + JSON.stringify(d.error).slice(0, 200));
  return d.result.records;
}

async function build() {
  const newest = (await sql(`SELECT MAX(open_date) AS m FROM "${RES}"`))[0].m;
  const since = new Date(Date.parse(newest.slice(0, 19) + "Z") - 7 * 864e5).toISOString().slice(0, 19);
  const rows = await sql(`SELECT case_id, open_date, close_date, case_status, service_name, full_address, latitude, longitude FROM "${RES}" WHERE latitude IS NOT NULL AND longitude IS NOT NULL
  AND (case_status <> 'Closed' OR close_date >= '${since}') ORDER BY open_date DESC LIMIT 32000`);
  const types = [], tix = {};
  const t = name => { if (!(name in tix)) { tix[name] = types.length; types.push(name); } return tix[name]; };
  const cases = [];
  for (const r of rows) {
    if (!KEEP.has(r.service_name)) continue;
    const lat = parseFloat(r.latitude), lng = parseFloat(r.longitude);
    if (!(lat > 42.2 && lat < 42.45 && lng > -71.2 && lng < -70.9)) continue;
    cases.push([r.case_id, t(r.service_name || "Other"), r.case_status === "Closed" ? 0 : 1, (r.open_date || "").slice(0, 16), (r.close_date || "").slice(0, 16),
      Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5, (r.full_address || "").replace(", Boston, MA", "").trim()]);
  }
  return { source: "City of Boston 311 Service Requests (NEW SYSTEM), data.boston.gov", newest_case: newest.slice(0, 16),
    downloaded: new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", types, cases };
}

async function refresh() {
  const data = await build();
  await getStore().putCity(data);
  cache = { data, at: Date.now(), search: makeSearchOpenCases(data) };
  return { cases: data.cases.length, newest_case: data.newest_case, downloaded: data.downloaded };
}

let cache = null;
async function current() {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache;
  const data = await getStore().getCity();
  if (data) { cache = { data, at: Date.now(), search: makeSearchOpenCases(data) }; return cache; }
  await refresh();    // first run: nothing stored yet
  return cache;
}

async function searchOpenCases(input) {
  try { return (await current()).search(input); }
  catch (e) { return { data: "City of Boston open 311 cases", matches: [], note: "The city's 311 data couldn't be loaded right now, so this check isn't possible. Treat the duplicate check as unsure." }; }
}
async function info() {
  try { const { data } = await current(); return { newest_case: data.newest_case, downloaded: data.downloaded, cases: data.cases.length }; }
  catch (e) { return { error: "The city's 311 data couldn't be loaded." }; }
}

module.exports = { refresh, searchOpenCases, info };
