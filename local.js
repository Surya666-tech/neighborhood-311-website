// Local test server: the website on http://localhost:8766 with an in-memory store and a "Sign in (local test)" button.
// Uses the mock Gemini unless .env.local sets GEMINI_API_KEY (then it calls the real Gemini).
//   npm run dev
const http = require("http"), fs = require("fs"), path = require("path");
const SITE = path.resolve(__dirname, "..");

const envFile = path.join(SITE, ".env.local");
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
process.env.DEV_MODE = "1";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json" };

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    const mock = await require("./mock-gemini.js").start(0);
    process.env.GEMINI_API_KEY = "mock-key"; process.env.GEMINI_BASE_URL = `http://localhost:${mock.port}`;
    console.log("Using the mock Gemini (no GEMINI_API_KEY in .env.local)");
  } else console.log("Using the real Gemini:", process.env.GEMINI_MODEL || "gemini-flash-latest");
  const app = require("../api/main.js"), cron = require("../api/cron-311.js");
  const port = Number(process.env.PORT || 8766);
  http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/api/main") return app(req, res);
    if (url.pathname === "/api/cron-311") return cron(req, res);
    const file = path.join(SITE, "public", url.pathname === "/" ? "index.html" : path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ""));
    if (!file.startsWith(path.join(SITE, "public")) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end("Not found"); }
    res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
    fs.createReadStream(file).pipe(res);
  }).listen(port, () => console.log(`Website on http://localhost:${port}`));
}
main();
