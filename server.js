// People in my life — a tiny local app. The server itself has no dependencies.
// Run: npm run build && npm start   then open http://localhost:3000
// (or npm run dev for the Vite dev server on http://localhost:5173)
// The desktop app (main.js) calls start() from here on a free port.
const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
// Where people and photos live. The desktop app, npm run dev and npm start all share one folder.
const DATA_DIR = process.env.DATA_DIR || (process.platform === "darwin"
  ? path.join(os.homedir(), "Library", "Application Support", "People in my life", "data")
  : path.join(ROOT, "data"));
const PEOPLE_DIR = path.join(DATA_DIR, "people");
const PHOTOS_DIR = path.join(DATA_DIR, "photos");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json"); // holds the hidden tab's password hash
const DIST_DIR = path.join(ROOT, "dist"); // the built React UI (npm run build)
fs.mkdirSync(PEOPLE_DIR, { recursive: true });
fs.mkdirSync(PHOTOS_DIR, { recursive: true });

const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const MIME = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
const ASSET_MIME = { js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml", ...MIME };

// The hidden tab. Its password is stored as a salted scrypt hash in settings.json.
// Unlocking returns a random key that the UI sends back in an X-Unlock header (or ?key= for photos).
// Keys live only in memory, so restarting the app locks the tab again, and a key
// stops working after UNLOCK_TIMEOUT without use (the UI pings while you're active).
const UNLOCK_TIMEOUT = 3 * 60 * 1000;
const unlockKeys = new Map(); // key → last time it was used

function readSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf8")); } catch { return {}; }
}
const hasPassword = () => !!readSettings().hiddenPassword;

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") };
}

function checkPassword(password) {
  const saved = readSettings().hiddenPassword;
  if (!saved || typeof password !== "string") return false;
  const { hash } = hashPassword(password, saved.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(saved.hash, "hex"));
}

function newUnlockKey() {
  const key = crypto.randomBytes(32).toString("hex");
  unlockKeys.set(key, Date.now());
  return key;
}

function isUnlocked(req, url) {
  const key = req.headers["x-unlock"] || url.searchParams.get("key") || "";
  const used = unlockKeys.get(key);
  if (!used) return false;
  if (Date.now() - used > UNLOCK_TIMEOUT) { unlockKeys.delete(key); return false; }
  unlockKeys.set(key, Date.now());
  return true;
}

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

// Photos: `photos` lists the person's photo files, the first being the profile picture.
// `photo` is kept equal to photos[0] for older code. Files from before there could be
// several have only `photo` (named <id>.<ext>); new ones are named <id>--<random>.<ext>.
// Ids never contain "--", so the owner of a file is the part before it.
const validPhotoFile = (f) => typeof f === "string" && /^[a-z0-9-]+\.(jpg|png|webp|gif)$/.test(f);
const photoOwner = (file) => file.replace(/\.[a-z]+$/, "").split("--")[0];

function setPhotos(p, list) {
  p.photos = list;
  p.photo = list[0] || null;
}

function loadFile(file) {
  const p = JSON.parse(fs.readFileSync(file, "utf8"));
  setPhotos(p, Array.isArray(p.photos) ? p.photos.filter(validPhotoFile) : p.photo ? [p.photo] : []);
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
    hidden: typeof input.hidden === "boolean" ? input.hidden : !!existing.hidden,
    updatedAt: new Date().toISOString(),
  };
}

// Leave `hidden` out of the file unless it's true, so files stay as they were.
function writeClean(p) {
  if (!p.hidden) delete p.hidden;
  writePerson(p);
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

    // POST /api/convert — HEIC/HEIF bytes in, JPEG bytes out. Browsers can't open HEIC (iPhone photos),
    // so the UI converts them here before cropping. Uses macOS's built-in sips; nothing is kept.
    if (req.method === "POST" && url.pathname === "/api/convert") {
      if (process.platform !== "darwin") return send(res, 415, { error: "HEIC photos can only be converted on a Mac. Save it as JPEG first." });
      const data = await readBody(req, 40 * 1024 * 1024);
      const base = path.join(os.tmpdir(), `people-convert-${crypto.randomBytes(8).toString("hex")}`);
      try {
        fs.writeFileSync(`${base}.heic`, data);
        await new Promise((resolve, reject) =>
          execFile("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", "90", `${base}.heic`, "--out", `${base}.jpg`],
            (err) => (err ? reject(err) : resolve())));
        return send(res, 200, fs.readFileSync(`${base}.jpg`), "image/jpeg");
      } catch {
        return send(res, 400, { error: "Couldn't read that photo." });
      } finally {
        fs.rmSync(`${base}.heic`, { force: true });
        fs.rmSync(`${base}.jpg`, { force: true });
      }
    }

    if (req.method === "GET" && parts[0] === "photos" && parts.length === 2) {
      const file = parts[1];
      const ext = file.split(".").pop();
      const full = path.join(PHOTOS_DIR, file);
      if (!/^[a-z0-9-]+\.[a-z]+$/.test(file) || !MIME[ext] || !fs.existsSync(full)) return send(res, 404, { error: "not found" });
      const owner = readPerson(photoOwner(file));
      if (owner?.hidden && !isUnlocked(req, url)) return send(res, 404, { error: "not found" });
      res.writeHead(200, { "Content-Type": MIME[ext], "Cache-Control": "no-cache" });
      return fs.createReadStream(full).pipe(res);
    }

    // The hidden tab: GET /api/hidden, POST /api/hidden/password | unlock | lock
    if (parts[0] === "api" && parts[1] === "hidden") {
      const unlocked = isUnlocked(req, url);
      if (req.method === "GET" && parts.length === 2) return send(res, 200, { hasPassword: hasPassword(), unlocked });
      if (req.method !== "POST" || parts.length !== 3) return send(res, 404, { error: "not found" });
      const input = JSON.parse((await readBody(req, 10000)).toString() || "{}");

      // Set the password the first time, or change it (needs the current one).
      if (parts[2] === "password") {
        if (typeof input.password !== "string" || !input.password) return send(res, 400, { error: "Type a password" });
        if (hasPassword() && !checkPassword(input.current)) return send(res, 401, { error: "The current password is wrong" });
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ ...readSettings(), hiddenPassword: hashPassword(input.password) }, null, 2));
        unlockKeys.clear();
        return send(res, 200, { key: newUnlockKey() });
      }
      if (parts[2] === "unlock") {
        if (!checkPassword(input.password)) return send(res, 401, { error: "Wrong password" });
        return send(res, 200, { key: newUnlockKey() });
      }
      if (parts[2] === "lock") {
        unlockKeys.delete(req.headers["x-unlock"] || "");
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: "not found" });
    }

    if (parts[0] !== "api" || parts[1] !== "people") return send(res, 404, { error: "not found" });
    const id = parts[2];
    const unlocked = isUnlocked(req, url);

    // GET /api/people — list everyone who isn't hidden; ?hidden=1 lists only the hidden (needs unlocking)
    if (req.method === "GET" && !id) {
      const wantHidden = url.searchParams.get("hidden") === "1";
      if (wantHidden && !unlocked) return send(res, 403, { error: "The hidden tab is locked" });
      const people = fs.readdirSync(PEOPLE_DIR).filter((f) => f.endsWith(".json"))
        .map((f) => loadFile(path.join(PEOPLE_DIR, f)))
        .filter((p) => !!p.hidden === wantHidden)
        .sort((a, b) => a.name.localeCompare(b.name));
      return send(res, 200, people);
    }

    // POST /api/people — create (hidden ones only while unlocked)
    if (req.method === "POST" && !id) {
      const input = JSON.parse((await readBody(req)).toString() || "{}");
      const name = typeof input.name === "string" ? input.name.trim() : "";
      if (!name) return send(res, 400, { error: "name is required" });
      if (input.hidden && !unlocked) return send(res, 403, { error: "The hidden tab is locked" });
      const now = new Date().toISOString();
      const person = cleanPerson(input, { id: slugify(name), name, photo: null, photos: [], interests: [], memories: [], ideas: [], createdAt: now });
      writeClean(person);
      return send(res, 201, person);
    }

    const person = id && readPerson(id);
    // A hidden person doesn't exist as far as a locked UI can tell.
    if (!person || (person.hidden && !unlocked)) return send(res, 404, { error: "person not found" });

    if (req.method === "GET" && parts.length === 3) return send(res, 200, person);

    // PUT /api/people/:id — update fields
    if (req.method === "PUT" && parts.length === 3) {
      const input = JSON.parse((await readBody(req)).toString() || "{}");
      if (input.hidden === true && !person.hidden && !hasPassword()) return send(res, 400, { error: "Set a password for the hidden tab first" });
      const updated = cleanPerson(input, person);
      // `photos` can only reorder the person's own photos (e.g. a new profile picture).
      if (Array.isArray(input.photos)) {
        const order = input.photos.filter((f) => person.photos.includes(f));
        setPhotos(updated, [...new Set([...order, ...person.photos])]);
      }
      writeClean(updated);
      return send(res, 200, updated);
    }

    // DELETE /api/people/:id
    if (req.method === "DELETE" && parts.length === 3) {
      fs.unlinkSync(personFile(id));
      for (const f of person.photos) fs.rmSync(path.join(PHOTOS_DIR, f), { force: true });
      return send(res, 200, { ok: true });
    }

    // POST /api/people/:id/photo — add a photo (raw image body). The first one becomes the profile picture.
    if (req.method === "POST" && parts[3] === "photo" && parts.length === 4) {
      const ext = IMAGE_TYPES[(req.headers["content-type"] || "").split(";")[0]];
      if (!ext) return send(res, 400, { error: "use a jpg, png, webp or gif image" });
      const data = await readBody(req);
      const file = `${id}--${crypto.randomBytes(4).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, file), data);
      setPhotos(person, [...person.photos, file]);
      person.updatedAt = new Date().toISOString();
      writePerson(person);
      return send(res, 200, person);
    }

    // PUT /api/people/:id/photos/:file — replace one photo with an edited copy (raw image body).
    // It gets a new file name in the same place in the list, so nothing shows the old one from cache.
    if (req.method === "PUT" && parts[3] === "photos" && parts.length === 5) {
      const old = parts[4];
      if (!person.photos.includes(old)) return send(res, 404, { error: "photo not found" });
      const ext = IMAGE_TYPES[(req.headers["content-type"] || "").split(";")[0]];
      if (!ext) return send(res, 400, { error: "use a jpg, png, webp or gif image" });
      const data = await readBody(req);
      const file = `${id}--${crypto.randomBytes(4).toString("hex")}.${ext}`;
      fs.writeFileSync(path.join(PHOTOS_DIR, file), data);
      fs.rmSync(path.join(PHOTOS_DIR, old), { force: true });
      setPhotos(person, person.photos.map((f) => (f === old ? file : f)));
      person.updatedAt = new Date().toISOString();
      writePerson(person);
      return send(res, 200, person);
    }

    // DELETE /api/people/:id/photos/:file — remove one photo
    if (req.method === "DELETE" && parts[3] === "photos" && parts.length === 5) {
      const file = parts[4];
      if (!person.photos.includes(file)) return send(res, 404, { error: "photo not found" });
      fs.rmSync(path.join(PHOTOS_DIR, file), { force: true });
      setPhotos(person, person.photos.filter((f) => f !== file));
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

// hasPassword and newUnlockKey are for main.js, which unlocks the hidden tab with Touch ID.
module.exports = { start, DATA_DIR, hasPassword, newUnlockKey };

if (require.main === module) {
  start().then((port) => console.log(`People in my life → http://localhost:${port}  (data: ${DATA_DIR})`));
}
