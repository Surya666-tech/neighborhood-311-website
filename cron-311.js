// Daily refresh of the city's open 311 cases (Vercel runs this from the "crons" entry in vercel.json).
const city311 = require("../lib/city311.js");

module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) { res.statusCode = 401; return res.end('{"error":"unauthorized"}'); }
  try { res.end(JSON.stringify(await city311.refresh())); }
  catch (e) { console.error("cron-311", e.message); res.statusCode = 500; res.end(JSON.stringify({ error: e.message })); }
};
