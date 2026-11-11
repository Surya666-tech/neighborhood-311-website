// search_open_cases: the city's open 311 cases, plus cases closed in the last 7 days, of one type within 600 ft.
// S is data/boston-311.json: {newest_case, types, cases: [id, typeIndex, open(1)/closed(0), opened, closed, lat, lng, address]}
function makeSearchOpenCases(S) {
  return function searchOpenCases(input) {
    const type = String(input.type || "").trim().toLowerCase(), lat = Number(input.lat), lng = Number(input.lng);
    const newest = Date.parse(S.newest_case + ":00-05:00");
    const age = Math.max(0, Math.round((Date.now() - newest) / 36e5));
    const base = { data: "City of Boston open 311 cases, plus cases closed in the last 7 days", newest_case_in_data: S.newest_case, newest_case_age_hours: age };
    if (!isFinite(lat) || !isFinite(lng)) return { ...base, matches: [], note: "No lat and lng given. Run address_lookup first." };
    const ti = S.types.findIndex(t => t.toLowerCase() === type);
    if (ti < 0) return { ...base, matches: [], note: `No open or recent cases of type "${input.type}" in the city's data.` };
    const ft = (a, b, c, d) => Math.round(Math.hypot((a - c) * 364000, (b - d) * 270000));
    const matches = S.cases.filter(c => c[1] === ti).map(c => ({ c, d: ft(lat, lng, c[5], c[6]) })).filter(x => x.d <= 600).sort((a, b) => a.d - b.d).slice(0, 10)
      .map(({ c, d }) => ({ case_number: c[0], type: S.types[c[1]], status: c[2] ? "open" : "closed", opened: c[3].replace("T", " "), closed: c[4].replace("T", " "), distance_ft: d, address: c[7] }));
    return { ...base, matches };
  };
}
if (typeof module !== "undefined") module.exports = { makeSearchOpenCases };
