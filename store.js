// Where reports, photos, usage counts and the city's 311 data are kept.
// Supabase when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set; otherwise in memory, for local testing only.
const { createClient } = require("@supabase/supabase-js");

function supabaseStore(url, key) {
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    kind: "supabase",
    sb,
    async create(id, token, data) { ok(await sb.from("reports").insert({ id, token, data })); },
    async get(id) { return ok(await sb.from("reports").select("id, token, data").eq("id", id).maybeSingle()); },
    async list(limit = 300) { return ok(await sb.from("reports").select("data").order("created_at", { ascending: false }).limit(limit)).map(r => r.data); },
    async patch(id, patch) { return ok(await sb.rpc("patch_report", { p_id: id, p_patch: patch })); },
    async appendFollowup(id, item) { return ok(await sb.rpc("append_followup", { p_id: id, p_item: item })); },
    async takeQuota(key, limit) { return ok(await sb.rpc("take_quota", { p_key: key, p_limit: limit })); },
    async putPhoto(path, buf) { ok(await sb.storage.from("photos").upload(path, buf, { contentType: "image/jpeg", upsert: true })); },
    async getPhoto(path) { const { data, error } = await sb.storage.from("photos").download(path); return error ? null : Buffer.from(await data.arrayBuffer()); },
    async deletePhoto(path) { await sb.storage.from("photos").remove([path]); },
    async photoUrls(paths) {
      if (!paths.length) return {};
      const signed = ok(await sb.storage.from("photos").createSignedUrls(paths, 3600));
      return Object.fromEntries(signed.filter(s => s.signedUrl).map(s => [s.path, s.signedUrl]));
    },
    async getCity() { const row = ok(await sb.from("city_data").select("data").eq("id", 1).maybeSingle()); return row && row.data; },
    async putCity(data) { ok(await sb.from("city_data").upsert({ id: 1, data, updated_at: new Date().toISOString() })); },
    async userEmail(jwt) { const { data, error } = await sb.auth.getUser(jwt); return error || !data.user ? null : (data.user.email || "").toLowerCase(); },
  };
}

function memoryStore() {
  const reports = new Map(), usage = new Map(), photos = new Map();
  let city = null;
  const copy = v => JSON.parse(JSON.stringify(v));
  return {
    kind: "memory",
    async create(id, token, data) { if (reports.has(id)) throw new Error("duplicate id"); reports.set(id, { id, token, created: Date.now(), data: copy(data) }); },
    async get(id) { const r = reports.get(id); return r ? copy({ id: r.id, token: r.token, data: r.data }) : null; },
    async list(limit = 300) { return [...reports.values()].sort((a, b) => b.created - a.created).slice(0, limit).map(r => copy(r.data)); },
    async patch(id, patch) { const r = reports.get(id); if (!r) return null; Object.assign(r.data, copy(patch)); return copy(r.data); },
    async appendFollowup(id, item) { const r = reports.get(id); if (!r) return null; r.data.followups = [...(r.data.followups || []), copy(item)]; return copy(r.data); },
    async takeQuota(key, limit) { const k = new Date().toISOString().slice(0, 10) + key, n = (usage.get(k) || 0) + 1; usage.set(k, n); return n <= limit; },
    async putPhoto(path, buf) { photos.set(path, Buffer.from(buf)); },
    async getPhoto(path) { return photos.get(path) || null; },
    async deletePhoto(path) { photos.delete(path); },
    async photoUrls(paths) { return Object.fromEntries(paths.filter(p => photos.has(p)).map(p => [p, "data:image/jpeg;base64," + photos.get(p).toString("base64")])); },
    async getCity() { return city; },
    async putCity(data) { city = data; },
    async userEmail(jwt) { return process.env.DEV_MODE === "1" && jwt === "dev-coordinator" ? "dev@localhost" : null; },
  };
}

let store;
module.exports = function getStore() {
  if (!store) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
    store = SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY ? supabaseStore(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) : memoryStore();
  }
  return store;
};
