// People in my life — a tiny local app. The server itself has no dependencies.
// Run: npm run build && npm start   then open http://localhost:3000
// (or npm run dev for the Vite dev server on http://localhost:5173)
// The desktop app (main.js) calls start() from here on a free port.
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
// Where people and photos live. The desktop app, npm run dev and npm start all share one folder.
const DATA_DIR = process.env.DATA_DIR || (process.platform === "darwin"
  ? path.join(os.homedir(), "Library", "Application Support", "People in my life", "data")
  : path.join(ROOT, "data"));
const PEOPLE_DIR = path.join(DATA_DIR, "people");
const PHOTOS_DIR = path.join(DATA_DIR, "photos");
const DIST_DIR = path.join(ROOT, "dist"); // the built React UI (npm run build)
fs.mkdirSync(PEOPLE_DIR, { recursive: true });
fs.mkdirSync(PHOTOS_DIR, { recursive: true });

const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const ASSET_MIME = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml", ...MIME };

const validId = (id) => /^[a-z0-9-]+$/.test(id);
const personFile = (id) => path.join(PEOPLE_DIR, `${id}.json`);

function slugify(name) {
  const base = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "person";
  let id = base, n = 2;
  while (fs.existsSync(personFile(id))) id = `${base}-${n++}`;
  return id;
}

// Interests are a tree: [{ name, items: [{ name, items: [...] }], added }].
// `added` is when the item was added (ISO time); items from before it existed have none.
// Plain strings (the old flat format) become items with no children.
function cleanItems(list, depth = 0) {
  if (!Array.isArray(list) || depth > 10) return [];
  return list
    .map((x) => {
      if (typeof x === "string") return { name: x.trim(), items: [] };
      const item = { name: typeof x?.name === "string" ? x.name.trim() : "", items: cleanItems(x?.items, depth + 1) };
      if (typeof x?.added === "string" && x.added) item.added = x.added;
      return item;
    })
    .filter((x) => x.name);
}

function loadFile(file) {
  const p = JSON.parse(fs.readFileSync(file, "utf8"));
  p.interests = cleanItems(p.interests);
  if (!Array.isArray(p.ideas)) p.ideas = [];
  return p;
}

function readPerson(id) {
  if (!validId(id) || !fs.existsSync(personFile(id))) return null;
  return loadFile(personFile(id));
}

function writePerson(p) {
  fs.writeFileSync(personFile(p.id), JSON.stringify(p, null, 2));
}

function readBody(req, limit = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("too large")); req.destroy(); }
      else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function send(res, status, data, type = "application/json") {
  res.writeHead(status, { "Content-Type": type });
  res.end(type === "application/json" ? JSON.stringify(data) : data);
}

function cleanPerson(input, existing) {
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  return {
    ...existing,
    name: str(input.name) || existing.name,
    interests: Array.isArray(input.interests) ? cleanItems(input.interests) : existing.interests,
    memories: Array.isArray(input.memories)
      ? input.memories.map((m) => ({ text: str(m && m.text), date: str(m && m.date) })).filter((m) => m.text)
      : existing.memories,
    ideas: Array.isArray(input.ideas)
      ? input.ideas.map((x) => ({ text: str(x && x.text), done: !!(x && x.done) })).filter((x) => x.text)
      : existing.ideas || [],
    updatedAt: new Date().toISOString(),
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean);

    if (req.method === "GET" && url.pathname === "/") {
      const index = path.join(DIST_DIR, "index.html");
      if (!fs.existsSync(index)) return send(res, 503, "The UI isn't built yet: run npm run build (or use npm run dev).", "text/plain; charset=utf-8");
      return send(res, 200, fs.readFileSync(index), "text/html; charset=utf-8");
    }

    // Built JS/CSS from Vite, e.g. /assets/index-abc123.js
    if (req.method === "GET" && parts[0] === "assets" && parts.length === 2) {
      const file = parts[1];
      const type = ASSET_MIME[file.split(".").pop()];
      const full = path.join(DIST_DIR, "assets", file);
      if (!/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(file) || !type || !fs.existsSync(full)) return send(res, 404, { error: "not found" });
      res.writeHead(200, { "Content-Type": type });
      return fs.createReadStream(full).pipe(res);
    }

    if (req.method === "GET" && parts[0] === "photos" && parts.length === 2) {
      const file = parts[1];
      const ext = file.split(".").pop();
      const full = path.join(PHOTOS_DIR, file);
      if (!/^[a-z0-9-]+\.[a-z]+$/.test(file) || !MIME[ext] || !fs.existsSync(full)) return send(res, 404, { error: "not found" });
      res.writeHead(200, { "Content-Type": MIME[ext], "Cache-Control": "no-cache" });
      return fs.createReadStream(full).pipe(res);
    }

    if (parts[0] !== "api" || parts[1] !== "people") return send(res, 404, { error: "not found" });
    const id = parts[2];

    // GET /api/people — list everyone
    if (req.method === "GET" && !id) {
      const people = fs.readdirSync(PEOPLE_DIR).filter((f) => f.endsWith(".json"))
        .map((f) => loadFile(path.join(PEOPLE_DIR, f)))
        .sort((a, b) => a.name.localeCompare(b.name));
      return send(res, 200, people);
    }

    // POST /api/people — create
    if (req.method === "POST" && !id) {
      const input = JSON.parse((await readBody(req)).toString() || "{}");
      const name = typeof input.name === "string" ? input.name.trim() : "";
      if (!name) return send(res, 400, { error: "name is required" });
      const now = new Date().toISOString();
      const person = cleanPerson(input, { id: slugify(name), name, photo: null, interests: [], memories: [], ideas: [], createdAt: now });
      writePerson(person);
      return send(res, 201, person);
    }

    const person = id && readPerson(id);
    if (!person) return send(res, 404, { error: "person not found" });

    if (req.method === "GET" && parts.length === 3) return send(res, 200, person);

    // PUT /api/people/:id — update fields
    if (req.method === "PUT" && parts.length === 3) {
      const input = JSON.parse((await readBody(req)).toString() || "{}");
      const updated = cleanPerson(input, person);
      writePerson(updated);
      return send(res, 200, updated);
    }

    // DELETE /api/people/:id
    if (req.method === "DELETE" && parts.length === 3) {
      fs.unlinkSync(personFile(id));
      if (person.photo) fs.rmSync(path.join(PHOTOS_DIR, person.photo), { force: true });
      return send(res, 200, { ok: true });
    }

    // POST /api/people/:id/photo — raw image body
    if (req.method === "POST" && parts[3] === "photo") {
      const ext = IMAGE_TYPES[(req.headers["content-type"] || "").split(";")[0]];
      if (!ext) return send(res, 400, { error: "use a jpg, png, webp or gif image" });
      const data = await readBody(req);
      if (person.photo) fs.rmSync(path.join(PHOTOS_DIR, person.photo), { force: true });
      person.photo = `${id}.${ext}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, person.photo), data);
      person.updatedAt = new Date().toISOString();
      writePerson(person);
      return send(res, 200, person);
    }

    send(res, 404, { error: "not found" });
  } catch (err) {
    send(res, 500, { error: err.message });
  }
});

// Bound to 127.0.0.1 so only this computer can reach it. Resolves with the port
// actually used (pass 0 for any free port).
function start(port = PORT) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve(server.address().port));
  });
}

module.exports = { start, DATA_DIR };

if (require.main === module) {
  start().then((port) => console.log(`People in my life → http://localhost:${port}  (data: ${DATA_DIR})`));
}
