// address_lookup for the tester: finds a place in the City of Boston's official address list.
// makeLookup(index) returns lookup(query) -> plain result object for the agent.
function makeLookup(IX) {
  const TYPES = { STREET: "ST", STR: "ST", AVENUE: "AVE", AV: "AVE", ROAD: "RD", PLACE: "PL", DRIVE: "DR",
    COURT: "CT", TERRACE: "TER", BOULEVARD: "BLVD", HIGHWAY: "HWY", PARKWAY: "PKWY", CIRCLE: "CIR",
    LANE: "LN", WHARF: "WHF", SQUARE: "SQ", PLAZA: "PLZ", ALLEY: "ALY", GREEN: "GRN", GARDENS: "GDNS" };
  const TYPESET = new Set(["ST", "AVE", "RD", "PL", "DR", "WAY", "CT", "TER", "PARK", "SQ", "BLVD", "HWY", "PKWY",
    "CIR", "LN", "WHF", "ROW", "PLZ", "CIRT", "GRN", "MALL", "ALY", "GDNS", "CRES", "EXT", "VW", "CTR", "PATH", "TPKE", "BRG"]);
  const NICK = [[/\bCOMM AVE\b/, "COMMONWEALTH AVE"], [/\bMASS AVE\b/, "MASSACHUSETTS AVE"], [/\bDOT AVE\b/, "DORCHESTER AVE"],
    [/\bMLK( JR)?\b/, "MARTIN LUTHER KING JR"], [/\bMARTIN LUTHER KING (BLVD|BOULEVARD)\b/, "MARTIN LUTHER KING JR BLVD"]];
  // Boston place names that the address list files under a mailing neighborhood
  const AREAS = { "BACK BAY": "Boston", "BEACON HILL": "Boston", "NORTH END": "Boston", "SOUTH END": "Boston", "WEST END": "Boston",
    "FENWAY": "Boston", "KENMORE": "Boston", "DOWNTOWN": "Boston", "SEAPORT": "Boston", "CHINATOWN": "Boston", "BAY VILLAGE": "Boston",
    "LONGWOOD": "Boston", "LEATHER DISTRICT": "Boston", "FINANCIAL DISTRICT": "Boston", "SOUTH BOSTON WATERFRONT": "South Boston",
    "READVILLE": "Hyde Park", "DORCHESTER": "Dorchester", "ROXBURY": "Roxbury", "BRIGHTON": "Brighton", "SOUTH BOSTON": "South Boston",
    "JAMAICA PLAIN": "Jamaica Plain", "JP": "Jamaica Plain", "EAST BOSTON": "East Boston", "EASTIE": "East Boston", "SOUTHIE": "South Boston",
    "ROSLINDALE": "Roslindale", "HYDE PARK": "Hyde Park", "WEST ROXBURY": "West Roxbury", "ALLSTON": "Allston", "MATTAPAN": "Mattapan",
    "CHARLESTOWN": "Charlestown", "MISSION HILL": "Mission Hill", "CHESTNUT HILL": "Chestnut Hill" };
  const TOWNS = ["CAMBRIDGE", "SOMERVILLE", "BROOKLINE", "NEWTON", "QUINCY", "MILTON", "DEDHAM", "WATERTOWN", "CHELSEA", "EVERETT",
    "REVERE", "WINTHROP", "MEDFORD", "MALDEN", "NEEDHAM", "ARLINGTON", "BELMONT", "WALTHAM", "CANTON", "WESTWOOD", "BRAINTREE", "LYNN", "SALEM", "WORCESTER", "PROVIDENCE"];

  const keys = IX.streets.map(s => norm(s));
  const byKey = new Map(); keys.forEach((k, i) => { if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(i); });
  const byBody = new Map();
  keys.forEach((k, i) => { const b = body(k); if (!byBody.has(b)) byBody.set(b, []); byBody.get(b).push(i); });
  const decoded = {};
  function points(s) {
    if (decoded[s]) return decoded[s];
    const a = IX.addr[s] || [], out = []; let y = 0, x = 0;
    for (let i = 0; i < a.length; i += 5) { y += a[i + 3]; x += a[i + 4]; out.push({ n: a[i], h: a[i + 1], z: a[i + 2], lat: y / 1e5, lng: x / 1e5 }); }
    return (decoded[s] = out);
  }

  function norm(s) {
    let t = String(s).toUpperCase().replace(/[.,'’]/g, " ").split(/\s+/).filter(Boolean).map(w => TYPES[w] || w).join(" ");
    for (const [re, to] of NICK) t = t.replace(re, to);
    return t;
  }
  function body(k) { const w = k.split(" "); if (w.length > 1 && TYPESET.has(w[w.length - 1])) w.pop(); return w.join(" "); }
  function variants(k) {
    const v = new Set([k]);
    const sw = [[/^ST /, "SAINT "], [/^SAINT /, "ST "], [/^MT /, "MOUNT "], [/^MOUNT /, "MT "], [/^NORTH /, "N "], [/^SOUTH /, "S "],
      [/^EAST /, "E "], [/^WEST /, "W "], [/^N /, "NORTH "], [/^S /, "SOUTH "], [/^E /, "EAST "], [/^W /, "WEST "]];
    for (const [re, to] of sw) if (re.test(k)) v.add(k.replace(re, to));
    return [...v];
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  // Street candidates for a typed street name
  function streetsFor(name) {
    const k = norm(name);
    for (const v of variants(k)) if (byKey.has(v)) return { ids: byKey.get(v), exact: true };
    const w = k.split(" "), typed = w.length > 1 && TYPESET.has(w[w.length - 1]);
    for (const v of variants(body(k))) if (byBody.has(v)) return { ids: byBody.get(v), exact: !typed, typeDiffers: typed };
    const near = [];
    keys.forEach((s, i) => { const d = lev(typed ? s : body(s), k); if (d <= (k.length > 6 ? 2 : 1)) near.push([d, i]); });
    near.sort((a, b) => a[0] - b[0]);
    return { ids: [], suggestions: [...new Set(near.slice(0, 6).map(([, i]) => IX.streets[i]))] };
  }
  const round = v => Math.round(v * 1e5) / 1e5;
  const place = (s, p) => ({ address: `${p.n} ${IX.streets[s]}, ${IX.nbhds[p.h]} ${IX.zips[p.z]}`, lat: round(p.lat), lng: round(p.lng), in_area: true });

  // Places people name instead of an address: MBTA stations, colleges, hospitals, libraries, parks, stores, landmarks
  const LM = IX.landmarks || [];
  const lnorm = s => String(s).toLowerCase().replace(/&/g, " and ").replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const aliasMap = new Map();
  LM.forEach((l, i) => l.a.forEach(a => { if (!aliasMap.has(a)) aliasMap.set(a, []); aliasMap.get(a).push(i); }));
  const aliases = [...aliasMap.keys()].sort((a, b) => b.length - a.length);
  const TYPEWORDS = new Set([...TYPESET, ...Object.keys(TYPES)].map(w => w.toLowerCase()));
  const AREAWORDS = new Set(Object.keys(AREAS).map(a => a.toLowerCase()));
  const FILLER = new Set("near by at outside in front of the a across from behind next to corner on and station stop t mbta entrance side area campus lot parking store supermarket right just close beside opposite".split(" "));
  const isStreetName = a => { const k = norm(a); return byKey.has(k) || byBody.has(k); };
  const metres = (y1, x1, y2, x2) => Math.hypot((y1 - y2) * 111000, (x1 - x2) * 82000);

  function findPlaces(raw) {
    let qn = " " + lnorm(raw) + " ";
    const transit = /\b(station|stop|t|mbta|subway|train|line|platform|inbound|outbound)\b/.test(qn);
    const found = [];
    for (const a of aliases) {
      const at = qn.indexOf(" " + a + " ");
      if (at < 0) continue;
      const next = qn.slice(at + a.length + 2).split(" ")[0];
      const words = a.split(" ");
      const ids = aliasMap.get(a).filter(i => {
        if (TYPEWORDS.has(next)) return false;                       // "Ruggles St" is the street
        if (LM[i].k !== "station" || /^(.* )?(station|stop)$/.test(a)) return true;
        if (TYPEWORDS.has(words[words.length - 1]) || AREAWORDS.has(a)) return transit;   // "Mass Ave", "Back Bay"
        if (isStreetName(a)) return transit || lnorm(raw).split(" ").every(w => FILLER.has(w) || a.split(" ").includes(w));
        return true;
      });
      if (!ids.length) continue;
      found.push({ alias: a, ids });
      qn = qn.replace(" " + a + " ", " | ");
    }
    return { found, rest: qn.replace(/\|/g, " ").split(" ").filter(w => w && !FILLER.has(w)).join(" ") };
  }

  function placeResult(found, rest) {
    const pl = l => ({ name: l.n, kind: l.k, size: l.s, address: l.ad, neighborhood: l.h, lat: l.y, lng: l.x, in_area: l.o });
    // The main place: a chain store or other specific place before a big area or a reference point
    const rank = f => (f.ids.length > 1 ? 0 : LM[f.ids[0]].k === "store" ? 1 : LM[f.ids[0]].s === "point" ? 2 : 3);
    if (found.length > 1) found = [...found].sort((a, b) => rank(a) - rank(b));
    let cands = [...new Set(found[0].ids)].map(i => LM[i]);
    // A second place named in the report picks the nearest of the first ("Star Market near BU")
    if (found.length > 1 && cands.length > 1) {
      const ref = LM[found[1].ids[0]];
      const best = cands.map(c => [metres(c.y, c.x, ref.y, ref.x), c]).sort((a, b) => a[0] - b[0])[0];
      if (best[0] < 1500) cands = [best[1]];
    }
    // A neighborhood or street in the rest narrows a chain store
    let street = null;
    if (rest) {
      const R = " " + rest + " ";
      const ar = [...AREAWORDS].find(a => R.includes(" " + a + " "));
      if (ar && cands.length > 1) {
        const f = cands.filter(c => (c.h || "").toUpperCase() === AREAS[ar.toUpperCase()].toUpperCase());
        if (f.length) cands = f;
        else return { result: "not_sure", in_area: true, places: cands.slice(0, 8).map(pl),
          note: `None of these is listed in ${AREAS[ar.toUpperCase()]}. Ask which one they mean.` };
      }
      const leftover = ar ? R.replace(" " + ar + " ", " ").trim() : rest;
      if (leftover) { const st = streetsFor(leftover); if (st.ids.length) street = st; }
      if (street && cands.length > 1) {
        const names = street.ids.map(i => lnorm(IX.streets[i]));
        const f = cands.filter(c => names.some(n => lnorm(c.ad).endsWith(n) || lnorm(c.ad).includes(n)));
        if (f.length) { cands = f; street = null; }
        else return { result: "not_sure", in_area: true, places: cands.slice(0, 8).map(pl),
          note: `None of these is listed on ${IX.streets[street.ids[0]]}. Ask which one they mean.` };
      }
    }
    // Matches within 300 m of each other are the same spot (Haymarket station and the Haymarket stalls)
    if (cands.length > 1 && cands.every(c => metres(c.y, c.x, cands[0].y, cands[0].x) < 300)) cands = [cands.find(c => c.s === "point") || cands[0]];
    if (cands.length > 1 && cands.every(c => !c.o))
      return { result: "outside_area", in_area: false, places: cands.slice(0, 4).map(pl), note: `${cands[0].n.replace(/ \(.*\)$/, "")} is outside the City of Boston (${cands[0].ad}).` };
    if (cands.length > 1) {
      const same = cands.every(c => c.n === cands[0].n);
      return { result: "more_than_one", in_area: cands.every(c => c.o) ? true : null, places: cands.slice(0, 8).map(pl),
        note: same ? `There are ${cands.length} ${cands[0].n} locations in Boston. Ask which one, unless the report makes it clear (a street or neighborhood narrows it).`
                   : "This name matches more than one place. Ask which one, unless the report makes it clear." };
    }
    const c = cands[0];
    if (!c.o) return { result: "outside_area", in_area: false, places: [pl(c)], note: `${c.n} is in ${c.ad}, outside the City of Boston.` };
    if (street && c.k !== "store") {
      let best = null;
      const ids = new Set(street.ids);
      for (const [s1, s2, y, x, h] of IX.inter) {
        if (!ids.has(s1) && !ids.has(s2)) continue;
        const d = metres(y / 1e5, x / 1e5, c.y, c.x);
        if (!best || d < best.d) best = { d, s1, s2, y, x, h };
      }
      if (best && best.d < 800) return { result: "near_place", in_area: true,
        places: [{ address: `${IX.streets[best.s1]} and ${IX.streets[best.s2]}, ${IX.nbhds[best.h]}`, lat: round(best.y / 1e5), lng: round(best.x / 1e5), in_area: true, near: c.n }],
        note: `The corner of ${IX.streets[street.ids[0]]} closest to ${c.n}, about ${Math.round(best.d / 10) * 10} m from it. It's a place a crew can find; say in your note that it's taken from the landmark.` };
      if (best) return { result: "not_sure", in_area: true, places: [pl(c)], note: `${IX.streets[street.ids[0]]} doesn't run near ${c.n}. Ask where exactly.` };
    }
    if (c.s === "area") return { result: "large_place", in_area: true, places: [pl(c)],
      note: `A large area (${c.k}). The map point and neighborhood are right, but a crew needs a street, entrance or nearby address there: ask for one unless the report gives it.` };
    return { result: "found_place", in_area: true, places: [pl(c)],
      note: "A specific place. Use its name, address (if any) and map point as the location; a crew can find it." };
  }

  return function lookup(query) {
    const raw = String(query || "").trim();
    if (!raw) return { result: "not_found", note: "Empty query." };
    if (LM.length && !/^\s*#?\d/.test(raw)) {
      const { found, rest } = findPlaces(raw);
      if (found.length) return placeResult(found, rest);
    }
    let q = " " + raw.toUpperCase().replace(/[,;()]/g, " ").replace(/\s+/g, " ") + " ";
    const zip = (q.match(/ (02\d{3})(-\d{4})? /) || [])[1];
    q = q.replace(/ 0\d{4}(-\d{4})? /g, " ").replace(/ USA? $/, " ").replace(/ (MA|MASS|MASSACHUSETTS) $/, " ");
    const lastPart = raw.toUpperCase().split(/ AND | & |\/| AT /).pop();
    for (const t of TOWNS) if (new RegExp(`(^|,| )${t}( MA| MASS| MASSACHUSETTS)?[ ,]*(0\\d{4})?[ .]*$`).test(lastPart.trim()) && !new RegExp(`^${t}( ST| AVE| RD| PL| SQ| STREET| AVENUE)?$`).test(lastPart.trim()))
      return { result: "outside_area", in_area: false, note: `The location names ${t[0] + t.slice(1).toLowerCase()}, which is outside the City of Boston.` };
    let area = null;
    for (const a of Object.keys(AREAS).sort((x, y) => y.length - x.length))
      { // a place name, unless it's part of a street name like Brighton Ave
        const re = new RegExp(` ${a} (?!(${[...TYPESET, ...Object.keys(TYPES)].join("|")}) )`);
        if (re.test(q)) { area = AREAS[a]; q = q.replace(re, " "); }
      }
    q = q.replace(/ BOSTON /g, " ").replace(/ (IN FRONT OF|OUTSIDE|NEAR|ACROSS FROM|BY|AT THE CORNER OF|CORNER OF|THE CORNER OF) /g, " ").trim();
    if (area && !q.replace(/\b(IN|AT|THE|ON|AREA|NEIGHBORHOOD|SOMEWHERE)\b/g, "").trim())
      return { result: "neighborhood_only", in_area: true, note: `${area === "Boston" ? "That" : area} is a whole neighborhood, not a place a crew can find. Ask for a street address, corner or nearby place.` };

    const filt = list => {
      let l = list;
      if (area) { const f = l.filter(p => IX.nbhds[p.h] === area || (area === "Boston" && IX.nbhds[p.h] === "Boston")); if (f.length) l = f; }
      if (zip) { const f = l.filter(p => IX.zips[p.z] === zip); if (f.length) l = f; }
      return l;
    };

    // Intersection: "A St and B St", "A St & B St", "A St / B St", "A St at B St"
    const parts = q.split(/ AND | & | \/ |\/| AT | X /).map(s => s.trim()).filter(Boolean);
    if (parts.length === 2 && !/^\d/.test(parts[0])) {
      const a = streetsFor(parts[0]), b = streetsFor(parts[1]);
      if (!a.ids.length || !b.ids.length) {
        return { result: "not_found", in_area: null, note: `Couldn't find ${!a.ids.length ? parts[0] : parts[1]} in Boston's street list.`,
          suggestions: (!a.ids.length ? a.suggestions : b.suggestions) || [] };
      }
      const A = new Set(a.ids), B = new Set(b.ids), hits = [];
      for (const [s1, s2, y, x, h] of IX.inter) if ((A.has(s1) && B.has(s2)) || (A.has(s2) && B.has(s1))) hits.push({ y, x, h, s1, s2 });
      // merge nodes of one junction (within about 120 m)
      const groups = [];
      for (const p of hits) {
        const g = groups.find(g => Math.abs(g.y - p.y) < 110 && Math.abs(g.x - p.x) < 150);
        if (g) { g.n++; } else groups.push({ ...p, n: 1 });
      }
      let gs = groups;
      if (area) { const f = gs.filter(g => IX.nbhds[g.h].toUpperCase() === area.toUpperCase()); if (f.length) gs = f; }
      if (!gs.length) return { result: "not_found", in_area: null, note: `${IX.streets[a.ids[0]]} and ${IX.streets[b.ids[0]]} are both Boston streets, but they don't meet.` };
      const places = gs.slice(0, 5).map(g => ({ address: `${IX.streets[g.s1]} and ${IX.streets[g.s2]}, ${IX.nbhds[g.h]}`, lat: round(g.y / 1e5), lng: round(g.x / 1e5), in_area: true }));
      return { result: places.length > 1 ? "more_than_one" : "found", in_area: true, places,
        note: places.length > 1 ? "These streets meet in more than one place. Ask which one." : "" };
    }

    // Street address: number + street
    const m = q.match(/^#?(\d+)[A-Z]?(?:-\d+[A-Z]?)?\s+(.+)$/) || q.match(/^(.+?)\s+#(\d+)$/);
    let num = null, name = q;
    if (m) { if (/^\d/.test(m[1]) || m[1].startsWith("#")) { num = parseInt(m[1].replace("#", ""), 10); name = m[2]; } else { name = m[1]; num = parseInt(m[2], 10); } }
    const st = streetsFor(name);
    if (!st.ids.length)
      return { result: "not_found", in_area: null, note: `Couldn't find "${name.toLowerCase()}" in Boston's street list. It may be misspelled or outside Boston.`, suggestions: st.suggestions || [] };
    const typeNote = st.typeDiffers ? `There's no ${name.toLowerCase()} in Boston; these are streets with the same name and a different ending.` : "";

    if (num == null) {
      const places = [];
      for (const s of st.ids) {
        const byN = {};
        for (const p of filt(points(s))) (byN[p.h] ||= []).push(p);
        for (const [h, ps] of Object.entries(byN)) {
          const mid = ps[Math.floor(ps.length / 2)];
          places.push({ address: `${IX.streets[s]}, ${IX.nbhds[h]} (numbers ${ps[0].n} to ${ps[ps.length - 1].n})`, lat: round(mid.lat), lng: round(mid.lng), in_area: true });
        }
      }
      return { result: "street_only", in_area: true, places: places.slice(0, 8),
        note: ("Street found, but no house number or cross street, so this isn't a place a crew can find. " + typeNote).trim() };
    }

    const search = useFilter => {
      const exact = [], near = [];
      for (const s of st.ids) {
        const ps = useFilter ? filt(points(s)) : points(s);
        for (const p of ps) if (p.n === num) exact.push(place(s, p));
        if (!ps.some(p => p.n === num)) {
          let best = null;
          for (const p of ps) { const d = Math.abs(p.n - num); if (d <= 30 && (!best || d < Math.abs(best.n - num) || (d === Math.abs(best.n - num) && p.n % 2 === num % 2))) best = p; }
          if (best) near.push({ ...place(s, best), note: `No ${num} listed; nearest listed number is ${best.n}.` });
        }
      }
      return { exact, near };
    };
    let { exact, near } = search(true);
    let areaNote = "";
    if (!exact.length && !near.length && (area || zip)) {
      ({ exact, near } = search(false));
      if (exact.length || near.length) areaNote = `Not found in ${area || zip}; the address list has it in the place shown.`;
    }
    if (exact.length) return { result: exact.length > 1 ? "more_than_one" : "found", in_area: true, places: exact.slice(0, 6),
      note: [exact.length > 1 ? "This address exists in more than one neighborhood. Ask which one, unless the report makes it clear." : "", typeNote, areaNote].filter(Boolean).join(" ") };
    if (near.length) return { result: near.length > 1 ? "more_than_one" : "found_nearby", in_area: true, places: near.slice(0, 6),
      note: ["The street is in Boston, but this exact number isn't in the city's address list. The nearest listed address is shown; it's on the same block.", typeNote, areaNote].filter(Boolean).join(" ") };
    return { result: "not_found", in_area: null, note: `${IX.streets[st.ids[0]]} is a Boston street, but no address near number ${num} is listed on it.` };
  };
}
if (typeof module !== "undefined") module.exports = { makeLookup };
