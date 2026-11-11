// Dashboard tab and Excel export for the coordinator. Reads Store.items (the inbox).
// Colors: status palette validated with the dataviz validator (light and dark).
const DASH_STATUS = [["emergency", "Emergency", "⚠"], ["flagged", "Flagged", "⚑"], ["needs_info", "Needs info", "?"],
  ["ready_to_submit", "Ready to submit", "✓"], ["already_filed", "Already filed", "↺"]];
const PROGRESS = [["todo", "To do"], ["in_progress", "In progress"], ["sent", "Sent to 311"], ["done", "Done"]];
const SERVICE_COLOR = { police: "--cat-1", fire: "--cat-2", medical: "--cat-3" };
const dash = { f: {}, sort: { col: "at", dir: "desc" }, charts: {} };
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

function nbhdOf(item, rec) {
  const L = rec.location || {};
  if (L.in_area === false) return "Outside Boston";
  for (const lk of item.lookups || []) for (const p of (lk.result && lk.result.places) || []) {
    if (p.neighborhood) return p.neighborhood;
    const m = (p.address || "").match(/,\s*([A-Za-z .'-]+?)(\s+0\d{4})?$/);
    if (m) return m[1].trim();
  }
  const m = (L.text || "").match(/,\s*([A-Z][A-Za-z .'-]+?)(\s+0\d{4})?\)?$/);
  return m ? m[1].trim() : "Not placed";
}

// One row per problem the agent logged
function caseRows() {
  const rows = [];
  for (const r of Store.items) {
    if (r.state !== "done" || !r.out) continue;
    for (const x of r.out.records || []) {
      const L = x.location || {};
      rows.push({
        id: r.id, problem: x.problem_number || 1, at: r.at || "", date: (r.at || "").slice(0, 10),
        status: x.status || "", statusLabel: (DASH_STATUS.find(s => s[0] === x.status) || [0, x.status || ""])[1],
        type: (x.request_type && x.request_type.value) || (x.status === "emergency" ? "Emergency" : "No type"),
        service: x.status === "emergency" ? (x.emergency_service || "unknown") : "",
        nbhd: nbhdOf(r, x), location: L.text || "", lat: L.lat, lng: L.lng,
        language: x.language || r.formLang || "English", flags: (x.flag_reasons || []).filter(f => f !== "emergency"),
        missing: x.missing || [], photo: x.photo || "", what: x.problem || "", message: r.message || "",
        marked: r.mark == null ? "Not marked" : r.mark ? "Right" : "Wrong",
        progress: (PROGRESS.find(p => p[0] === (r.progress || "todo")) || PROGRESS[0])[1],
        note: x.coordinator_note || "", draft: (x.draft_311 && x.draft_311.description) || "", related: x.related_emergency || "",
        followups: (r.followups || []).filter(f => f.kind === "sent").length, answers: (r.followups || []).filter(f => f.kind === "answer").length,
      });
    }
  }
  return rows;
}

function dashFiltered(rows) {
  const f = dash.f, q = (f.q || "").toLowerCase();
  return rows.filter(r =>
    (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to) &&
    (!f.status || r.status === f.status) && (!f.service || r.service === f.service) &&
    (!f.type || r.type === f.type) && (!f.nbhd || r.nbhd === f.nbhd) && (!f.lang || r.language === f.lang) &&
    (!f.marked || r.marked === f.marked) && (!f.progress || r.progress === f.progress) &&
    (!q || [r.id, r.what, r.message, r.location, r.type, r.nbhd, r.note].join(" ").toLowerCase().includes(q)));
}

function fillSelect(id, label, values, cur) {
  const s = $(id); s.textContent = "";
  s.append(new Option("All " + label, ""));
  for (const [v, t] of values) s.append(new Option(t, v));
  s.value = values.some(([v]) => v === cur) ? cur : "";
}

function renderDashboard() {
  if (!$("dashboard") || $("dashboard").hidden) return;
  const all = caseRows(), rows = dashFiltered(all);
  const uniq = k => [...new Set(all.map(r => r[k]).filter(Boolean))].sort().map(v => [v, v]);
  fillSelect("fStatus", "statuses", DASH_STATUS.map(s => [s[0], s[1]]), dash.f.status);
  fillSelect("fService", "services", [["fire", "Fire"], ["medical", "Medical"], ["police", "Police"]], dash.f.service);
  fillSelect("fType", "types", uniq("type"), dash.f.type);
  fillSelect("fNbhd", "neighborhoods", uniq("nbhd"), dash.f.nbhd);
  fillSelect("fLang", "languages", uniq("language"), dash.f.lang);
  fillSelect("fMarked", "marks", [["Right", "Marked right"], ["Wrong", "Marked wrong"], ["Not marked", "Not marked"]], dash.f.marked);
  fillSelect("fProgress", "progress", PROGRESS.map(p => [p[1], p[1]]), dash.f.progress);
  const active = Object.values(dash.f).filter(Boolean).length;
  $("dashShowing").textContent = all.length ? `${rows.length} of ${all.length} case${all.length === 1 ? "" : "s"}${active ? " match the filters" : ""}` : "";
  $("dashEmpty").hidden = all.length > 0;
  $("dashBody").hidden = !all.length;
  if (!all.length) return;

  // KPI tiles
  const n = rows.length, k = $("dashKpis"); k.textContent = "";
  const tile = (cls, label, value, sub, icon) => {
    const t = el("div", "kpi " + cls);
    const top = el("div", "kpi-label"); if (icon) top.append(el("span", "kpi-icon", icon)); top.append(label);
    t.append(top, el("div", "kpi-value", value), el("div", "kpi-sub", sub)); k.append(t);
  };
  tile("k-total", "All cases", String(n), `${new Set(rows.map(r => r.id)).size} reports`, "▦");
  for (const [s, label, icon] of DASH_STATUS) { const c = rows.filter(r => r.status === s).length; tile("k-" + s, label, `${pct(c, n)}%`, `${c} of ${n}`, icon); }
  const items = [...new Set(rows.map(r => r.id))].map(id => Store.items.find(x => x.id === id)).filter(Boolean);
  const marked = items.filter(x => x.mark != null), right = marked.filter(x => x.mark).length;
  tile("k-accuracy", "Agent accuracy", marked.length ? `${pct(right, marked.length)}%` : "–", marked.length ? `${right} of ${marked.length} marked right` : "nothing marked yet", "◎");
  const done = items.filter(x => (x.progress || "todo") === "done").length;
  tile("k-progress", "Cases done", `${pct(done, items.length)}%`, `${done} of ${items.length} reports`, "▣");

  // Status breakdown and accuracy: 100% bars with every value labelled
  compBar("dashStatusBar", DASH_STATUS.map(([s, label]) => [label, rows.filter(r => r.status === s).length, "--st-" + s]), n);
  compBar("dashMarkBar", [["Right", right, "--st-ready_to_submit"], ["Wrong", marked.length - right, "--st-emergency"]], marked.length);
  $("dashMarkBar").append(el("p", "muted comp-note", `${items.length - marked.length} of ${items.length} report${items.length === 1 ? "" : "s"} not marked yet. Mark them in the Coordinator tab.`));

  // Bar charts
  const count = key => { const m = {}; for (const r of rows) if (r[key]) m[r[key]] = (m[r[key]] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const nonEm = rows.filter(r => r.status !== "emergency");
  const byType = {}; for (const r of nonEm) byType[r.type] = (byType[r.type] || 0) + 1;
  listBars("chType", Object.entries(byType).sort((a, b) => b[1] - a[1]).slice(0, 12), () => "--cat-1", nonEm.length, "No non-emergency cases in these filters.");
  listBars("chNbhd", count("nbhd").slice(0, 12), () => "--cat-1", n);
  listBars("chLang", count("language").slice(0, 12), () => "--cat-1", n);
  const em = rows.filter(r => r.status === "emergency");
  listBars("chService", ["fire", "medical", "police"].map(s => [s[0].toUpperCase() + s.slice(1), em.filter(r => r.service === s).length]).filter(x => x[1]),
    label => SERVICE_COLOR[label.toLowerCase()] || "--cat-1", em.length, "No emergencies in these cases.");
  statusPie(rows);
  timeChart(rows);
  renderCaseTable(rows);
}

function compBar(id, parts, total) {
  const box = $(id); box.textContent = "";
  const bar = el("div", "comp"), legend = el("div", "comp-legend");
  for (const [label, v, color] of parts) {
    if (v) { const seg = el("span", "comp-seg"); seg.style.flexGrow = v; seg.style.background = `var(${color})`; seg.title = `${label}: ${v} (${pct(v, total)}%)`; bar.append(seg); }
    const li = el("span", "comp-item"); const sw = el("i"); sw.style.background = `var(${color})`;
    li.append(sw, el("b", null, `${pct(v, total)}%`), ` ${label} (${v})`); legend.append(li);
  }
  if (!total) bar.append(el("span", "comp-none", "Nothing yet"));
  box.append(bar, legend);
}

// Labelled bars: name and "count · %" on one line, the bar under it, so long names never squeeze the bar
function listBars(id, entries, colorOf, total, emptyText) {
  const box = $(id); box.textContent = "";
  if (!entries.length) { box.append(el("p", "chart-empty muted", emptyText || "No data for these filters.")); return; }
  const max = Math.max(...entries.map(e => e[1]));
  for (const [label, v] of entries) {
    const row = el("div", "lbar"); row.title = `${label}: ${v} (${pct(v, total)}%)`;
    const head = el("div", "lbar-head");
    head.append(el("span", "lbar-name", label), el("span", "lbar-val", `${v} · ${pct(v, total)}%`));
    const track = el("div", "lbar-track"), fill = el("div", "lbar-fill");
    fill.style.width = Math.max(2, (100 * v) / max) + "%"; fill.style.background = `var(${colorOf(label)})`;
    track.append(fill); row.append(head, track); box.append(row);
  }
}

// Share of cases by status (5 slices at most, each labelled with its percentage)
function statusPie(rows) {
  const id = "chPie", n = rows.length;
  if (dash.charts[id]) { dash.charts[id].destroy(); delete dash.charts[id]; }
  const parts = DASH_STATUS.map(([s, label, icon]) => ({ s, label, icon, v: rows.filter(r => r.status === s).length })).filter(p => p.v);
  const legend = $("pieLegend"); legend.textContent = "";
  for (const p of parts) {
    const li = el("span", "comp-item"); const sw = el("i"); sw.style.background = `var(--st-${p.s})`;
    li.append(sw, el("b", null, `${pct(p.v, n)}%`), ` ${p.label} (${p.v})`); legend.append(li);
  }
  if (!window.Chart || !parts.length) return;
  const o = chartBase();
  o.cutout = "55%";
  o.plugins.tooltip.callbacks = { label: c => `${c.label}: ${c.parsed} (${pct(c.parsed, n)}%)` };
  dash.charts[id] = new Chart($(id), { type: "doughnut", options: o, plugins: [pieLabels],
    data: { labels: parts.map(p => p.label), datasets: [{ data: parts.map(p => p.v), backgroundColor: parts.map(p => cssVar("--st-" + p.s)),
      borderColor: cssVar("--card"), borderWidth: 2, hoverOffset: 6 }] } });
}
// Percent labels on slices big enough to hold them
const pieLabels = { id: "pieLabels", afterDatasetsDraw(chart) {
  const { ctx } = chart, ds = chart.data.datasets[0], total = ds.data.reduce((a, b) => a + b, 0);
  chart.getDatasetMeta(0).data.forEach((arc, i) => {
    const share = ds.data[i] / total; if (share < 0.08) return;
    const { x, y } = arc.tooltipPosition();
    const hex = String(ds.backgroundColor[i]).replace("#", ""), rgb = [0, 2, 4].map(k => parseInt(hex.slice(k, k + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    ctx.save(); ctx.fillStyle = lum > 0.3 ? "#172033" : "#ffffff";   // dark text on light slices like amber ctx.font = "700 13px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(Math.round(share * 100) + "%", x, y); ctx.restore();
  });
} };

function chartBase() {
  return { responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { backgroundColor: cssVar("--card"), titleColor: cssVar("--muted"), bodyColor: cssVar("--ink"),
      borderColor: cssVar("--line"), borderWidth: 1, padding: 10, bodyFont: { weight: "600" } } } };
}

function hbar(id, entries, colorOf, total, emptyText) {
  const wrap = $(id).parentElement;
  if (dash.charts[id]) { dash.charts[id].destroy(); delete dash.charts[id]; }
  wrap.querySelector(".chart-empty") && wrap.querySelector(".chart-empty").remove();
  $(id).hidden = !entries.length;
  wrap.style.height = Math.max(120, entries.length * 34 + 30) + "px";
  if (!entries.length) { wrap.append(el("p", "chart-empty muted", emptyText || "No data for these filters.")); return; }
  if (!window.Chart) { wrap.append(el("p", "chart-empty muted", entries.map(([l, v]) => `${l}: ${v}`).join(" · "))); return; }
  const o = chartBase();
  o.indexAxis = "y";
  o.plugins.tooltip.callbacks = { label: c => `${c.parsed.x} (${pct(c.parsed.x, total)}%)` };
  o.scales = { x: { beginAtZero: true, ticks: { precision: 0, color: cssVar("--muted") }, grid: { color: cssVar("--line") }, border: { display: false } },
    y: { ticks: { color: cssVar("--ink"), font: { size: 12 } }, grid: { display: false }, border: { display: false } } };
  dash.charts[id] = new Chart($(id), { type: "bar", options: o, data: { labels: entries.map(e => e[0]),
    datasets: [{ data: entries.map(e => e[1]), backgroundColor: entries.map(e => colorOf(e[0])), borderRadius: 4, borderSkipped: "start",
      borderColor: cssVar("--card"), borderWidth: 2, barThickness: 18 }] } });
}

function timeChart(rows) {
  const id = "chTime";
  if (dash.charts[id]) { dash.charts[id].destroy(); delete dash.charts[id]; }
  const days = [...new Set(rows.map(r => r.date))].sort();
  if (!window.Chart || !days.length) return;
  const o = chartBase();
  o.plugins.legend = { display: true, position: "bottom", labels: { color: cssVar("--ink"), boxWidth: 12, boxHeight: 12, padding: 14 } };
  o.plugins.tooltip.mode = "index"; o.plugins.tooltip.intersect = false;
  o.scales = { x: { stacked: true, ticks: { color: cssVar("--muted") }, grid: { display: false }, border: { display: false } },
    y: { stacked: true, beginAtZero: true, ticks: { precision: 0, color: cssVar("--muted") }, grid: { color: cssVar("--line") }, border: { display: false } } };
  dash.charts[id] = new Chart($(id), { type: "bar", options: o, data: { labels: days,
    datasets: DASH_STATUS.map(([s, label]) => ({ label, data: days.map(d => rows.filter(r => r.date === d && r.status === s).length),
      backgroundColor: cssVar("--st-" + s), borderColor: cssVar("--card"), borderWidth: 2, borderRadius: 4, maxBarThickness: 36 })) } });
}

const TABLE_COLS = [["id", "Report"], ["at", "Received"], ["statusLabel", "Status"], ["type", "Type"], ["service", "Service"], ["nbhd", "Neighborhood"],
  ["location", "Location"], ["language", "Language"], ["flags", "Flags"], ["progress", "Progress"], ["marked", "Agent right?"]];
function renderCaseTable(rows) {
  const { col, dir } = dash.sort;
  const val = r => (Array.isArray(r[col]) ? r[col].join(", ") : String(r[col] ?? "")).toLowerCase();
  const sorted = [...rows].sort((a, b) => (val(a) < val(b) ? -1 : val(a) > val(b) ? 1 : 0) * (dir === "asc" ? 1 : -1));
  const t = $("dashTable"); t.textContent = "";
  const thead = el("thead"), tr = el("tr");
  for (const [k, label] of TABLE_COLS) {
    const th = el("th"); const b = el("button", "th-sort", label + (col === k ? (dir === "asc" ? " ▲" : " ▼") : "")); b.type = "button";
    b.onclick = () => { dash.sort = { col: k, dir: col === k && dir === "desc" ? "asc" : "desc" }; renderCaseTable(rows); };
    th.append(b); tr.append(th);
  }
  thead.append(tr); t.append(thead);
  const tb = el("tbody");
  for (const r of sorted.slice(0, 300)) {
    const row = el("tr"); row.tabIndex = 0; row.title = "Open this report in the Coordinator tab";
    row.onclick = row.onkeydown = e => { if (e.type === "keydown" && e.key !== "Enter") return; showTab("coord"); const c = document.getElementById("card-" + r.id); if (c) { c.scrollIntoView({ behavior: "smooth", block: "start" }); c.classList.add("flash"); setTimeout(() => c.classList.remove("flash"), 1500); } };
    for (const [k] of TABLE_COLS) {
      const td = el("td");
      if (k === "statusLabel") td.append(el("span", "badge b-" + r.status, r.statusLabel));
      else if (k === "marked") td.append(el("span", r.marked === "Right" ? "res-pass" : r.marked === "Wrong" ? "res-fail" : "muted", r.marked));
      else if (k === "flags") { for (const f of r.flags) td.append(el("span", "chip", f.replace(/_/g, " "))); }
      else td.textContent = r[k] == null ? "" : String(k === "service" && r[k] ? r[k][0].toUpperCase() + r[k].slice(1) : r[k]);
      row.append(td);
    }
    tb.append(row);
  }
  t.append(tb);
  $("dashTableNote").textContent = sorted.length > 300 ? `Showing the first 300 of ${sorted.length}. Narrow the filters or download Excel for all.` : "";
}

// Excel download: the cases that match the filters, with filter buttons on every column, plus a summary sheet
async function exportExcel(rows, label) {
  const cols = [["Report", "id"], ["Problem #", "problem"], ["Received", "at"], ["Status", "statusLabel"], ["Request type", "type"], ["Emergency service", "service"],
    ["Neighborhood", "nbhd"], ["Location", "location"], ["Lat", "lat"], ["Lng", "lng"], ["Language", "language"], ["Flags", "flags"], ["Missing", "missing"],
    ["Photo", "photo"], ["Problem", "what"], ["Resident message", "message"], ["Progress", "progress"], ["Agent right?", "marked"],
    ["Same incident as", "related"], ["311 draft", "draft"], ["Messages sent", "followups"], ["Resident answers", "answers"], ["Note to coordinator", "note"]];
  const data = rows.map(r => Object.fromEntries(cols.map(([h, k]) => [h, Array.isArray(r[k]) ? r[k].join("; ").replace(/_/g, " ") : r[k] ?? ""])));
  const stamp = new Date().toISOString().slice(0, 10);
  if (!window.XLSX) {   // fall back to CSV with the same columns
    const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [cols.map(c => q(c[0])).join(",")].concat(data.map(d => cols.map(c => q(d[c[0]])).join(","))).join("\n");
    return saveFile(`311-cases-${stamp}.csv`, csv);
  }
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(data, { header: cols.map(c => c[0]) });
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(data.length, 1), c: cols.length - 1 } }) };
  ws["!cols"] = cols.map(([h]) => ({ wch: Math.min(48, Math.max(h.length + 2, ...data.map(d => String(d[h]).length).slice(0, 200), 8)) }));
  XLSX.utils.book_append_sheet(wb, ws, "Cases");
  const n = rows.length, sum = [["311 case summary", ""], ["Cases in this download", n], ["Filters", label || "none"], ["Downloaded", stamp], []];
  const block = (title, entries) => { sum.push([title, "Cases", "% of cases"]); for (const [k, v] of entries) sum.push([k, v, n ? Math.round((1000 * v) / n) / 10 + "%" : "0%"]); sum.push([]); };
  const by = key => { const m = {}; for (const r of rows) { const v = r[key] || "–"; m[v] = (m[v] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  block("Status", DASH_STATUS.map(([s, l]) => [l, rows.filter(r => r.status === s).length]));
  block("Emergency service", by("service").filter(([k]) => k !== "–"));
  block("Request type", by("type")); block("Neighborhood", by("nbhd")); block("Language", by("language")); block("Progress", by("progress")); block("Agent right?", by("marked"));
  const ws2 = XLSX.utils.aoa_to_sheet(sum); ws2["!cols"] = [{ wch: 34 }, { wch: 10 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Summary");
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  return saveFile(`311-cases-${stamp}.xlsx`, new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}
async function saveFile(filename, data) {
  if (!downloads) { $("dashShowing").textContent = "Downloads aren't available in this view."; return; }
  try { await downloads.save({ filename, data }); }
  catch (e) { if (e.code !== "declined") $("dashShowing").textContent = "The download isn't available here."; }
}
function filterLabel() {
  const names = { from: "from", to: "to", status: "status", service: "service", type: "type", nbhd: "neighborhood", lang: "language", marked: "agent right?", progress: "progress", q: "search" };
  return Object.entries(dash.f).filter(([, v]) => v).map(([k, v]) => `${names[k]}: ${v}`).join("; ");
}

function setupDashboard() {
  const bind = (id, key) => { $(id).oninput = $(id).onchange = () => { dash.f[key] = $(id).value; renderDashboard(); }; };
  [["fFrom", "from"], ["fTo", "to"], ["fStatus", "status"], ["fService", "service"], ["fType", "type"], ["fNbhd", "nbhd"], ["fLang", "lang"],
    ["fMarked", "marked"], ["fProgress", "progress"], ["fSearch", "q"]].forEach(([id, k]) => bind(id, k));
  $("dashReset").onclick = () => { dash.f = {}; for (const id of ["fFrom", "fTo", "fSearch"]) $(id).value = ""; renderDashboard(); };
  $("dashExport").onclick = () => exportExcel(dashFiltered(caseRows()), filterLabel());
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", () => setTimeout(renderDashboard, 50));
  // Claude's own light/dark toggle sets data-theme on the page
  new MutationObserver(() => setTimeout(renderDashboard, 50)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
}
