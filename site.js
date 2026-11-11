// Neighborhood 311 website: the resident form and "Your reports" for everyone, the inbox and dashboard for signed-in coordinators.
// All data goes through the server (/api/main); the agent runs there.
const $ = id => document.getElementById(id);
const STATUSES = [["emergency", "Emergency"], ["flagged", "Flagged"], ["needs_info", "Needs info"], ["ready_to_submit", "Ready"], ["already_filed", "Already filed"]];
const Store = { items: [] };            // coordinator: every report, from the server
const Res = { items: [] };              // resident: their own reports, from the server
const auth = { token: null, sb: null };
let config = {}, photo = null, filter = "all", city = null;
// dashboard.js saves files through this
const downloads = { async save({ filename, data }) { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); const a = document.createElement("a"); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); } };

async function api(a, body, method) {
  const headers = { "Content-Type": "application/json" };
  if (auth.token) headers.Authorization = "Bearer " + auth.token;
  const res = await fetch(`/api/main?a=${a}`, { method: method || (body ? "POST" : "GET"), headers, body: body ? JSON.stringify(body) : undefined });
  let d = {}; try { d = await res.json(); } catch (e) {}
  if (!res.ok) throw Object.assign(new Error(d.error || String(res.status)), { code: d.error || "server", status: res.status });
  return d;
}
// A coordinator action, then fresh data from the server
function act(p) { p.then(load).catch(e => { note(e.code === "sign_in" ? "Please sign in again." : e.code === "daily_limit" ? "Today's limit on agent runs was reached." : "That didn't save. Check your connection and try again."); load(); }); }
function note(msg) { $("modeNote").hidden = !msg; $("modeNote").textContent = msg || ""; }

// Tabs: the coordinator tabs need a sign-in
function showTab(which) {
  if (which === true) which = "coord"; if (which === false) which = "res";
  const locked = which !== "res" && !auth.token;
  for (const [t, sec, k] of [["tabRes", "resident", "res"], ["tabCoord", "coordinator", "coord"], ["tabDash", "dashboard", "dash"]]) {
    $(t).setAttribute("aria-selected", which === k); $(sec).hidden = which !== k || locked;
  }
  $("signin").hidden = !locked;
  if (which === "dash" && !locked) renderDashboard();
  if (which === "res") renderMine();
}
$("tabRes").onclick = () => showTab("res");
$("tabCoord").onclick = () => showTab("coord");
$("tabDash").onclick = () => showTab("dash");
const currentTab = () => $("tabCoord").getAttribute("aria-selected") === "true" ? "coord" : $("tabDash").getAttribute("aria-selected") === "true" ? "dash" : "res";

// Resident form
setupLang();
$("takePhoto").onclick = () => $("camera").click();
$("uploadPhoto").onclick = () => $("upload").click();
$("camera").onchange = $("upload").onchange = e => { photo = e.target.files[0] || null; e.target.value = ""; showPreview(); };
$("removePhoto").onclick = () => { photo = null; showPreview(); };
function showPreview() {
  const p = $("preview"); p.textContent = "";
  if (photo) { const img = document.createElement("img"); img.alt = "Your photo"; img.src = URL.createObjectURL(photo); p.append(img); }
  $("removePhoto").hidden = !photo;
}
// Photos go up as a JPEG of at most 1600 px; the server blurs it and keeps only the blurred copy
async function shrink(file) {
  const bmp = await createImageBitmap(file), s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85).split(",")[1];
}
$("send").onclick = async () => {
  const message = $("msg").value.trim(), where = $("where").value.trim(), contact = $("contact").value.trim();
  if (!message && !photo) { $("sendStatus").textContent = T("empty"); return; }
  const entered = !!auth.token && $("entry").open;
  $("send").disabled = true; $("sendStatus").textContent = T("sending");
  try {
    const body = { message, where, contact, formLang: LANG_NAMES[formLang] };
    if (photo) { try { body.photo = await shrink(photo); } catch (e) { $("sendStatus").textContent = T("badPhoto"); return; } }
    if (entered) { body.channel = $("channel").value; if ($("receivedAt").value) body.receivedAt = new Date($("receivedAt").value).toISOString(); }
    const { id, token } = await api("submit", body);
    $("msg").value = $("where").value = $("contact").value = $("receivedAt").value = ""; photo = null; showPreview();
    $("sendStatus").textContent = "";
    const t = $("thanks"); t.hidden = false; t.textContent = T("thanks").replace("{id}", id);
    if (entered) { load(); return; }
    MINE.unshift({ id, k: token }); saveMine();
    const link = `${location.origin}${location.pathname}?r=${encodeURIComponent(id)}&k=${encodeURIComponent(token)}`;
    const box = el("div", "link-box"); box.append(el("span", null, T("linkNote") + " "), copyButton(link));
    t.append(box);
    loadMine();
  } catch (e) {
    $("sendStatus").textContent = e.code === "visitor_limit" || e.code === "daily_limit" ? T("limit") : T("failed");
  } finally { $("send").disabled = false; }
};

// The resident's side: their reports from this device (or a private link), with the coordinator's messages and their replies
var MINE_KEY = "n311-mine", SEEN_KEY = "n311-seen", resDrafts = {}, MINE = [], SEEN = {};   // var: the language picker can draw this before it runs
try { MINE = JSON.parse(localStorage.getItem(MINE_KEY) || "[]").filter(x => x && x.id && x.k); SEEN = JSON.parse(localStorage.getItem(SEEN_KEY) || "{}"); } catch (e) {}
function saveMine() { try { localStorage.setItem(MINE_KEY, JSON.stringify(MINE.slice(0, 30))); localStorage.setItem(SEEN_KEY, JSON.stringify(SEEN)); } catch (e) {} }
const lastFrom = (r, kind) => [...(r.followups || [])].reverse().find(f => f.kind === kind);
function unseen(r) { const s = lastFrom(r, "sent"); return s && s.ts > (SEEN[r.id] || 0); }
async function loadMine() {
  if (!MINE.length) return;
  try { const { items } = await api("threads", { items: MINE }); Res.items = items; renderMine(); } catch (e) {}
}
function renderMine() {
  const box = $("mine"); if (!box || !MINE_KEY) return;
  const mine = MINE.map(m => Res.items.find(r => r.id === m.id)).filter(Boolean);
  $("mineCard").hidden = !mine.length;
  const visible = !$("resident").hidden;
  const fresh = mine.filter(unseen).length;
  $("resCount").hidden = visible || !fresh; $("resCount").textContent = fresh;
  if (box.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") return;   // don't redraw under someone typing
  box.textContent = "";
  for (const r of mine) {
    const item = el("div", "mine-item"), head = el("div", "mine-head");
    head.append(el("strong", null, r.id), el("span", "muted", r.at), el("span", "badge", T("st_" + (r.progress || "todo"))));
    if (unseen(r)) head.append(el("span", "new-msg", T("newMsg")));
    item.append(head);
    const th = el("div", "thread");
    const bubble = (who, cls, text, at) => { const b = el("div", "bubble " + cls); b.append(el("small", null, `${who} · ${at}`), document.createTextNode(text)); th.append(b); };
    bubble(T("you"), "me", r.message || "📷", r.at);
    for (const f of r.followups || []) f.kind === "sent" ? bubble(T("coord"), "them", f.text, f.at) : bubble(T("you"), "me", f.text, f.at);
    item.append(th);
    if (!lastFrom(r, "sent")) item.append(el("p", "muted", T("noMsgs")));
    const ta = el("textarea"); ta.placeholder = T("replyPh"); ta.setAttribute("aria-label", T("replyPh"));
    ta.value = resDrafts[r.id] || ""; ta.oninput = () => { resDrafts[r.id] = ta.value; };
    const go = el("button", "btn small primary", T("sendReply")); go.type = "button";
    go.onclick = async () => {
      const a = ta.value.trim(); if (!a) { ta.focus(); return; }
      go.disabled = true;
      const k = (MINE.find(m => m.id === r.id) || {}).k;
      try { await api("reply", { id: r.id, k, text: a }); delete resDrafts[r.id]; ta.blur(); await loadMine(); }
      catch (e) { go.disabled = false; go.textContent = T("failed"); }
    };
    const acts = el("div", "actions"); acts.append(go);
    item.append(ta, acts);
    if (visible && unseen(r)) { SEEN[r.id] = lastFrom(r, "sent").ts; saveMine(); }
    box.append(item);
  }
}
// A private link (?r=ID&k=KEY) adds that report to this device's list
(() => {
  const q = new URLSearchParams(location.search), id = q.get("r"), k = q.get("k");
  if (id && k && !MINE.some(m => m.id === id)) { MINE.unshift({ id, k }); saveMine(); }
  if (id) history.replaceState(null, "", location.pathname);
})();

// Coordinator inbox
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function str(v) { return v == null ? "" : (typeof v === "string" ? v : JSON.stringify(v)); }
function mapLink(lat, lng) {
  const a = el("a", null, "Open map"); a.href = `https://www.google.com/maps?q=${lat},${lng}`; a.target = "_blank"; a.rel = "noopener";
  return a;
}
function copyButton(text) {
  const b = el("button", "btn small ghost copy", "Copy"); b.type = "button";
  b.onclick = async () => {
    if (typeof text === "function") text = text();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const t = el("textarea"); t.value = text; document.body.append(t); t.select();
      try { ok = document.execCommand("copy"); } catch (e2) {} t.remove();
    }
    b.textContent = ok ? "Copied" : "Select and copy"; setTimeout(() => { b.textContent = "Copy"; }, 1500);
  };
  return b;
}
function stale(r) { return r.state === "working" && Date.now() - (r.startedAt || r.createdAt || 0) > 6 * 60 * 1000; }
function topStatus(r) {
  if (r.state === "working" && !stale(r)) return "working";
  if (r.state !== "done") return "error";
  const ss = (r.out.records || []).map(x => x.status);
  return STATUSES.map(s => s[0]).find(s => ss.includes(s)) || "none";
}
function isEmergency(r) { return r.state === "done" && (!!r.alerted || (r.out.records || []).some(x => x.status === "emergency")); }

function lookupsBox(r) {
  const box = el("div", "lookups");
  box.append(el("strong", null, "Lookups: Boston's address list and open 311 cases"));
  const ul = el("ul");
  for (const { kind, query, result } of r.lookups) {
    const li = el("li");
    if (kind === "311") {
      const m = result.matches || [];
      li.append(el("span", null, `311 check: ${query} → ${m.length ? m.length + " nearby" : "none nearby"}${result.newest_case_age_hours != null ? ` (city data ${result.newest_case_age_hours} h old)` : ""}`));
      for (const c of m.slice(0, 3)) li.append(el("div", "muted", `${c.case_number}: ${c.status}, ${c.distance_ft} ft, ${c.address}`));
      if (result.note) li.append(el("div", "muted", result.note));
      ul.append(li); continue;
    }
    li.append(el("span", null, `"${query}" → ${String(result.result || "").replace(/_/g, " ")}`));
    for (const p of (result.places || []).slice(0, 3)) { const d = el("div", "muted"); d.append(p.address + " ", mapLink(p.lat, p.lng)); li.append(d); }
    if (result.note) li.append(el("div", "muted", result.note));
    if (result.suggestions && result.suggestions.length) li.append(el("div", "muted", "Did you mean: " + result.suggestions.join(", ")));
    ul.append(li);
  }
  box.append(ul);
  return box;
}


// What the coordinator sees for the resident's photo: the server's cropped, blurred copy ready to download, or why there isn't one
function photoFor311(item, r) {
  const dd = el("dd"), url = item.photoUrls && item.photoUrls[r.problem_number || 1];
  if (r.photo === "included" && url) {
    const n = ((r.photo_edits || {}).privacy_boxes || []).length;
    const fig = el("div", "edited");
    const img = el("img"); img.src = url; img.alt = "Photo for 311, cropped and blurred";
    const save = el("button", "btn small primary", "Download photo for 311"); save.type = "button";
    save.onclick = async () => {
      try { const blob = await (await fetch(url)).blob(); await downloads.save({ filename: `${item.id}-${r.problem_number || 1}-photo-for-311.jpg`, data: blob }); save.textContent = "Downloaded"; }
      catch (e) { save.textContent = "Download failed"; }
    };
    fig.append(img, el("div", "muted", n ? `Cropped to the problem; ${n} face${n === 1 ? "" : "s"}, plate${n === 1 ? "" : "s"} or name${n === 1 ? "" : "s"} blurred automatically.` : "Cropped to the problem. Nothing private was found to blur."), save);
    dd.append(fig);
  } else if (r.photo === "included") {
    dd.append(el("span", "muted", "The blurred photo isn't available. Run the report again if it's needed."));
  } else if (r.photo === "held_for_review") {
    dd.append(el("span", "msg-error", "Not attached: the agent couldn't blur this photo safely (see the note)."));
  } else {
    dd.append(el("span", "muted", "Not attached: the photo didn't show this problem clearly (see the note)."));
  }
  return dd;
}

function renderRecords(out, box, item) {
  const recs = out.records || [];
  if (!recs.length) box.append(el("p", "muted", "No records."));
  for (const r of recs) {
    const card = el("div", "rec");
    const head = el("div", "rec-head");
    head.append(el("span", null, `Problem ${r.problem_number || ""}`));
    head.append(el("span", "badge b-" + r.status, (STATUSES.find(s => s[0] === r.status) || [0, r.status || "no status"])[1]));
    if (r.request_type && r.request_type.value) head.append(el("span", "muted", r.request_type.value + (r.request_type.sure === false ? " (not sure)" : "")));
    card.append(head);
    const dl = el("dl");
    const row = (k, v, extra) => {
      if (v == null || v === "" || (Array.isArray(v) && !v.length)) return;
      const dd = el("dd", null, Array.isArray(v) ? v.join(", ") : v); if (extra) dd.append(extra);
      dl.append(el("dt", null, k), dd);
    };
    row("Problem", r.problem);
    if (r.location) {
      row("Location", [r.location.text, r.location.in_area === false ? "outside area" : "", r.location.sure === false ? "not sure" : ""].filter(Boolean).join(" · "));
      const lat = Number(r.location.lat), lng = Number(r.location.lng);
      if (r.location.lat != null && r.location.lat !== "" && isFinite(lat) && isFinite(lng)) row("Map point", `${lat}, ${lng} `, mapLink(lat, lng));
    }
    if (r.flag_reasons && r.flag_reasons.length) {
      const dd = el("dd"); for (const f of r.flag_reasons) dd.append(el("span", "chip", f.replace(/_/g, " ")));
      dl.append(el("dt", null, "Flags"), dd);
    }
    row("Photo", r.photo);
    if (item && item.hasPhoto) dl.append(el("dt", null, "Photo for 311"), photoFor311(item, r));
    row("Missing", r.missing);
    if (r.duplicate && r.duplicate.result) row("Duplicate", [r.duplicate.result, r.duplicate.case_number, r.duplicate.tracker_id, r.duplicate.distance_ft != null ? r.duplicate.distance_ft + " ft" : ""].filter(Boolean).join(" · "));
    if (r.emergency_service) row("Service", r.emergency_service + (r.evidence ? " · known from " + String(r.evidence).replace(/_/g, " ") : ""));
    if (r.related_emergency) row("Same incident as", r.related_emergency);
    if (r.alerts && r.alerts.length) row("Alerts", r.alerts.map(a => `${a.contact}: ${a.delivered ? "delivered" : "not delivered"}${a.acknowledged ? ", acknowledged" : ""}`));
    if (r.translation) row("Translation", r.translation);
    if (r.draft_311 && r.draft_311.description) {
      const t = `${r.draft_311.type}\n${r.draft_311.location}\n${r.draft_311.description}`;
      row("311 draft", t + " ", copyButton(t));
    }
    if (r.resident_message_draft && !item) row("Reply to resident", r.resident_message_draft + " ", copyButton(r.resident_message_draft));
    row("Note to you", r.coordinator_note);
    row("Note for PM", r.pm_note);
    card.append(dl);
    box.append(card);
  }
}


// Following up: open the reply in the coordinator's own text, WhatsApp or email app, log what was sent,
// and re-check the report when the resident answers
const replyDrafts = {}, answerDrafts = {};
const VIA = ["Resident page", "Text message", "WhatsApp", "Email", "Phone call", "Group chat", "In person"];
function contactOf(r) {
  const c = r.contact || "", m = c.match(/(?:\+?1[\s.-]?)?\(?(\d{3})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})/), e = c.match(/[^\s,;<>()]+@[^\s,;<>()]+\.[a-z]{2,}/i);
  return { phone: m ? "1" + m[1] + m[2] + m[3] : "", email: e ? e[0] : "" };
}
function followUpBox(r) {
  const box = el("div", "follow"), log = r.followups || [];
  box.append(el("strong", null, "Follow up with the resident"));
  if (log.length) {
    const ul = el("ul");
    const th = el("div", "thread");
    for (const f of log) {
      const b = el("div", "bubble " + (f.kind === "sent" ? "me" : "them"));
      b.append(el("small", null, `${f.kind === "sent" ? "You" : "Resident"} · ${(f.via || "").toLowerCase()} · ${f.at}`), document.createTextNode(f.text));
      th.append(b);
    }
    box.append(th);
  }
  const { phone, email } = contactOf(r);
  const lastSent = [...log].reverse().find(f => f.kind === "sent");
  const draft = lastSent && lastSent.ts > (r.doneTs || 0) ? "" : [...new Set((r.out.records || []).map(x => x.resident_message_draft).filter(Boolean))].join("\n\n");
  const text = el("textarea"); text.setAttribute("aria-label", "Message to the resident"); text.placeholder = "Message to the resident";
  text.value = replyDrafts[r.id] != null ? replyDrafts[r.id] : draft;
  text.oninput = () => { replyDrafts[r.id] = text.value; };
  box.append(text);
  const acts = el("div", "actions");
  const open = (label, make) => { const a = el("a", "btn small", label); a.target = "_blank"; a.rel = "noopener"; a.href = make(""); a.onclick = () => { a.href = make(encodeURIComponent(text.value)); }; return a; };
  if (phone) acts.append(open("Open in Messages", b => `sms:+${phone}?&body=${b}`), open("Open in WhatsApp", b => `https://wa.me/${phone}?text=${b}`));
  if (email) acts.append(open("Open in email", b => `mailto:${email}?subject=${encodeURIComponent("About your report " + r.id)}&body=${b}`));
  acts.append(copyButton(() => text.value));
  const via = el("select"); via.setAttribute("aria-label", "Sent by");
  for (const v of VIA) via.append(new Option(v, v));
  via.value = VIA.includes(r.channel) ? r.channel : phone ? "Text message" : email ? "Email" : "Resident page";
  const sent = el("button", "btn small primary"); sent.type = "button";
  const label = () => { sent.textContent = via.value === "Resident page" ? "Send to resident page" : "Mark as sent"; };
  via.onchange = label; label();
  sent.onclick = () => {
    const msg = text.value.trim(); if (!msg) { text.focus(); return; }
    delete replyDrafts[r.id];   // the sent draft won't come back: the box only offers drafts newer than the last message sent
    sent.disabled = true;
    act(api("message", { id: r.id, text: msg, via: via.value }));
  };
  acts.append(via, sent);
  box.append(acts);
  box.append(el("div", "muted", r.channel === "Resident page" ? "This resident wrote from the Resident tab, so a message sent to the resident page shows up there for them." :
    !phone && !email ? (r.contact ? "No phone number or email in the contact, so copy the message to wherever the resident wrote from." : "The resident left no contact, so there's no one to reply to unless they wrote from a chat.") :
    "Open the message in your app and send it there, then mark it as sent so the history is right."));
  const ans = el("textarea"); ans.setAttribute("aria-label", "The resident's answer"); ans.placeholder = "When the resident answers, paste their answer here";
  ans.value = answerDrafts[r.id] || ""; ans.oninput = () => { answerDrafts[r.id] = ans.value; };
  const inVia = el("select"); inVia.setAttribute("aria-label", "Answer came in by");
  for (const v of VIA.slice(1)) inVia.append(new Option(v, v));
  inVia.value = VIA.slice(1).includes(r.channel) ? r.channel : "Text message";
  const go = el("button", "btn small", "Add answer and re-check"); go.type = "button";
  go.disabled = r.state === "working" && !stale(r);
  go.onclick = () => {
    const a = ans.value.trim(); if (!a) { ans.focus(); return; }
    delete answerDrafts[r.id]; go.disabled = true;
    act(api("recheck", { id: r.id, text: a, via: inVia.value }));
  };
  const a2 = el("div", "actions"); a2.append(inVia, go, el("span", "muted", "Replies from the Resident tab arrive on their own; the agent checks each answer again under the same report ID."));
  box.append(ans, a2);
  return box;
}


function renderStats() {
  const box = $("stats"); box.textContent = "";
  const done = Store.items.filter(r => r.state === "done");
  const counts = { all: Store.items.length };
  for (const [s] of STATUSES) counts[s] = done.filter(r => (r.out.records || []).some(x => x.status === s)).length;
  for (const [s, label] of [["all", "All reports"], ...STATUSES]) {
    const b = el("button", "stat s-" + s); b.type = "button";
    b.setAttribute("aria-pressed", filter === s);
    b.append(el("b", null, counts[s]), el("span", null, label));
    b.onclick = () => { filter = filter === s && s !== "all" ? "all" : s; render(); };
    box.append(b);
  }
}

function render() {
  renderStats();
  const box = $("inbox"); box.textContent = "";
  const list = Store.items.filter(r => filter === "all" || (r.state === "done" && (r.out.records || []).some(x => x.status === filter)));
  for (const r of list) {
    const top = topStatus(r);
    const card = el("div", "card item t-" + top); card.id = "card-" + r.id;
    const head = el("div", "item-head");
    head.append(el("strong", null, r.id));
    if (top === "working") head.append(el("span", "working", "Agent is checking…"));
    if (r.state === "error" || stale(r)) head.append(el("span", "msg-error", r.error || "Interrupted before the agent finished."));
    if (r.mark != null) head.append(el("span", r.mark ? "res-pass" : "res-fail", r.mark ? "Marked right" : "Marked wrong"));
    const la = lastFrom(r, "answer"), ls = lastFrom(r, "sent");
    if (la && (!ls || la.ts > ls.ts)) head.append(el("span", "new-msg", "Resident replied"));
    head.append(el("span", "when", r.at + (r.secs ? ` · ${r.secs}s` : "")));
    card.append(head);

    const said = el("div", "said");
    const firstEdit = r.photoUrls && Object.values(r.photoUrls)[0];
    if (firstEdit) { const img = el("img"); img.src = firstEdit; img.alt = "Resident's photo, cropped and blurred"; said.append(img); }
    const words = el("div");
    words.append(r.message ? el("q", null, r.message) : el("span", "muted", "Photo only, no message."));
    if (r.where) words.append(el("div", "muted", "Location given: " + r.where));
    if (r.contact || r.channel) words.append(el("div", "muted", [r.contact && "From: " + r.contact, r.channel && "via " + r.channel].filter(Boolean).join(" · ")));
    if (r.hasPhoto && !firstEdit) words.append(el("div", "muted", r.state === "working" ? "Photo attached; it's blurred automatically when the agent finishes." : "Photo attached, but not used (see the records)."));
    said.append(words); card.append(said);
    if (r.lookups && r.lookups.length) card.append(lookupsBox(r));
    else if (r.state === "done" && (r.where || r.message)) card.append(el("p", "muted", "The agent didn't look up any address."));

    if (r.state === "done") {
      if (isEmergency(r)) card.append(el("div", "emergency", "Possible emergency: the agent sent you an alert."));
      if (r.out.photo_seen) card.append(el("p", "muted", "Agent saw in the photo: " + r.out.photo_seen));
      renderRecords(r.out, card, r);
      card.append(followUpBox(r));

      const mark = el("div", "mark");
      const note = el("input"); note.type = "text"; note.placeholder = "Optional note, e.g. wrong type"; note.value = r.note || "";
      const yes = el("button", "btn pass small", "Right"); yes.type = "button";
      const no = el("button", "btn fail small", "Wrong"); no.type = "button";
      yes.onclick = () => { Object.assign(r, { mark: true, note: note.value.trim() }); render(); act(api("update", { id: r.id, mark: true, note: r.note })); };
      no.onclick = () => { Object.assign(r, { mark: false, note: note.value.trim() }); render(); act(api("update", { id: r.id, mark: false, note: r.note })); };
      mark.append(el("span", "muted", "Was the agent right?"), note, yes, no);
      const prog = el("select", "progress-pick"); prog.setAttribute("aria-label", "Progress");
      for (const [v, t] of PROGRESS) prog.append(new Option(t, v));
      prog.value = r.progress || "todo";
      prog.onchange = () => { r.progress = prog.value; act(api("update", { id: r.id, progress: prog.value })); };
      const pl = el("label", "progress-label"); pl.append(el("span", "muted", "Progress"), prog);
      mark.append(pl);
      card.append(mark);
    }
    if (r.state === "error" || stale(r)) {
      const again = el("button", "btn small", "Run again"); again.type = "button";
      again.onclick = () => { again.disabled = true; act(api("recheck", { id: r.id })); };
      const a = el("div", "actions"); a.append(again); card.append(a);
    }
    box.append(card);
  }
  const n = Store.items.length;
  $("emptyInbox").hidden = list.length > 0;
  $("emptyInbox").textContent = n ? "No reports with this status." : "No reports yet.";
  $("showing").textContent = n ? (filter === "all" ? `${n} report${n === 1 ? "" : "s"}` : `Showing ${list.length} of ${n}`) : "";
  $("exportCsv").hidden = !n;
  const alerts = Store.items.filter(r => isEmergency(r) && r.mark == null).length;
  $("alertCount").hidden = !alerts; $("alertCount").textContent = alerts;
  showScore();
  if (!$("dashboard").hidden) renderDashboard();
  renderMine();
}

function showScore() {
  const marked = Store.items.filter(r => r.mark != null), n = marked.length, p = marked.filter(r => r.mark).length;
  $("scoreNum").textContent = `${p} of ${n}`;
  $("scorePct").textContent = n ? `${Math.round(100 * p / n)}% · ${n - p} wrong` : "Nothing marked yet";
  $("bar").classList.toggle("empty", !n);
  $("barFill").style.width = n ? (100 * p / n) + "%" : "0";
}


// Loading and refreshing
let lastSig = "", pending = false;
async function load() {
  if (!auth.token) return;
  try {
    const d = await api("reports");
    city = d.city;
    const sig = JSON.stringify(d.items.map(x => [x.id, x.state, x.progress, x.mark, (x.followups || []).length, x.doneTs, Object.keys(x.photoUrls || {}).length]));
    Store.items = d.items;
    showCity();
    if (sig === lastSig && !pending) return;
    lastSig = sig;
    // don't redraw under someone typing in the inbox; draw when they leave the box
    if ($("coordinator").contains(document.activeElement) && /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName)) { pending = true; return; }
    pending = false; render();
  } catch (e) {
    if (e.code === "sign_in") { $("signinStatus").textContent = "This email isn't on the coordinator list. Ask the group's admin to add it."; signOut(false); }
  }
}
$("coordinator").addEventListener("focusout", () => setTimeout(() => { if (pending && !$("coordinator").contains(document.activeElement)) { pending = false; render(); } }, 50));
function showCity() {
  if (!city || city.error) { $("cityAge").textContent = city && city.error ? city.error : ""; return; }
  const h = Math.max(0, Math.round((Date.now() - Date.parse(city.newest_case + ":00-05:00")) / 36e5));
  $("cityAge").textContent = `City 311 data: newest case ${h} h old${h > 48 ? " (out of date)" : ""}`;
}
$("refreshCity").onclick = async () => {
  $("refreshCity").disabled = true; $("cityAge").textContent = "Refreshing the city's 311 data…";
  try { await api("refresh311", {}); } catch (e) { note("The city's 311 data couldn't be refreshed. Try again later."); }
  $("refreshCity").disabled = false; load();
};
$("exportCsv").onclick = () => exportExcel(caseRows(), "all cases");
setInterval(() => { if (document.visibilityState !== "visible") return; if (auth.token) load(); loadMine(); }, 15000);

// Coordinator sign-in (Supabase email link)
function signedIn(token) {
  auth.token = token || null;
  $("entry").hidden = !auth.token;
  showTab(currentTab());
  if (auth.token) load(); else { Store.items = []; render(); }
}
async function signOut(clearMsg = true) {
  if (auth.sb) await auth.sb.auth.signOut().catch(() => {});
  if (clearMsg) $("signinStatus").textContent = "";
  signedIn(null);
}
$("signOut").onclick = () => signOut();
$("sendLink").onclick = async () => {
  const email = $("email").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) { $("signinStatus").textContent = "Enter your email address."; return; }
  if (!auth.sb) { $("signinStatus").textContent = "Sign-in isn't set up on this website yet."; return; }
  $("sendLink").disabled = true;
  const { error } = await auth.sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
  $("sendLink").disabled = false;
  $("signinStatus").textContent = error ? "The link couldn't be sent: " + error.message : "Check your email and open the link on this device.";
};
$("devLogin").onclick = async () => { const { token } = await api("devlogin", {}); signedIn(token); };

setupDashboard();
render();
loadMine();
(async () => {
  try { config = await api("config"); } catch (e) { config = {}; }
  if (!config.ready) note("This website isn't fully set up yet: reports can be sent, but the agent needs its Gemini API key.");
  $("devLogin").hidden = !config.dev;
  if (config.supabaseUrl && config.supabaseAnonKey && window.supabase) {
    auth.sb = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    auth.sb.auth.onAuthStateChange((ev, session) => { const t = session ? session.access_token : null; if (t !== auth.token) signedIn(t); });
    const { data } = await auth.sb.auth.getSession();
    if (data.session) signedIn(data.session.access_token);
  }
})();
