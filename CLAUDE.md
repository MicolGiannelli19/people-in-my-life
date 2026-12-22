# People in my life

A small, personal, local-only app for keeping notes about the people in my life: their interests, things we did together, and a photo.

## Run

```
npm install      # once
npm run dev      # then open http://localhost:5173
```

`npm run dev` (`dev.js`) runs two things together, and Ctrl-C stops both:
- `node --watch server.js` on port 3000, which restarts when `server.js` changes;
- the Vite dev server on port 5173, which hot-reloads the React UI and forwards `/api` and `/photos` to port 3000.

Without the dev server: `npm run build` writes the UI to `dist/`, then `npm start` serves it at http://localhost:3000.

## Desktop app (macOS)

- `npm run app` builds the UI and opens it in an Electron window, without packaging.
- `npm run package` builds `out/People in my life-darwin-arm64/People in my life.app`. Drag it to Applications. It isn't signed, so the first time: right-click → Open → Open.
- `npm run install-app` (`install-app.js`) packages, quits the running app, backs up the data folder to `~/Library/Application Support/People in my life/backups/<timestamp>/` (keeps the newest 10), replaces `/Applications/People in my life.app` and opens it. Use this to update the installed app.

`main.js` starts `server.js` inside the app on a free port and opens a window on it. The `.app` holds only `main.js`, `preload.js`, `server.js`, `package.json` and `dist/` (see `forge.config.js`). React is bundled into `dist/`, so all npm packages are dev dependencies.

The app icon is `icon.icns`, made from `icon.png` (1024×1024, a frog from my own drawing). To change it, replace `icon.png` and rebuild the `.icns` with `sips` and `iconutil`.

Needs Node 18+.

## Layout

- `server.js` — plain Node `http` server: the JSON API, photos, and the built UI from `dist/`. No dependencies. Binds to `127.0.0.1` only.
- `index.html` — Vite entry page; it just loads `src/main.jsx`.
- `src/` — the React UI:
  - `App.jsx` — people list, People / Hidden tabs and the hidden tab's auto-lock, add person, photo upload and the big-photo window, which person is selected.
  - `HiddenLock.jsx` — the hidden tab's set-password, unlock and change-password forms.
  - `Cropper.jsx` — the crop-and-rotate window, done in the browser with a canvas. Every photo picked goes through it before upload; "Edit…" in the big-photo window uses it on an existing photo.
  - `Profile.jsx` — one person's page: name, interests, memories, ideas, delete.
  - `Interests.jsx` — the interests tree: collapse/expand, right-click or `+` to add inside, remove.
  - `MindMap.jsx` — the SVG mind map.
  - `api.js` — fetch wrapper and `photoUrl()`.
  - `styles.css` — all the CSS (plain early-2000s look, no animation).
- `main.js`, `preload.js`, `forge.config.js` — the Electron desktop app and its packaging. `preload.js` gives the UI `window.touchId`.
- `vite.config.mjs`, `dev.js` — dev tooling.

## Data

On macOS, data lives in `~/Library/Application Support/People in my life/data/`, shared by the desktop app, `npm run dev` and `npm start`. Set `DATA_DIR` to use another folder. On other systems it defaults to `data/` in the project.

`mock-data/` holds three made-up people for trying the app (`npm run dev:mock`). It is committed; keep it fictional.

- `people/<id>.json` — one file per person. The id is a slug of the name, set at creation, and does not change on rename.
- `photos/<id>--<random>.<ext>` — a person's photos (jpg, png, webp or gif). Older single photos are `<id>.<ext>`. Ids never contain `--`, so the server finds a photo's owner from its name.
- `settings.json` — the hidden tab's password, as a salted scrypt hash (`hiddenPassword`). Deleting it resets the password; hidden people stay hidden.

## Person file shape

```json
{
  "id": "anna",
  "name": "Anna",
  "photo": "anna--3f9a01c2.jpg",
  "photos": ["anna--3f9a01c2.jpg", "anna--b71e44d0.png"],
  "hidden": true,
  "interests": [
    { "name": "Music", "items": [
      { "name": "Radiohead", "items": [{ "name": "Karma Police", "items": [] }] }
    ] },
    { "name": "Climbing", "items": [] }
  ],
  "memories": [{ "text": "Rainy weekend at the lake", "date": "2025-08-14" }],
  "ideas": [{ "text": "Get her the new Radiohead vinyl", "done": false }],
  "createdAt": "…",
  "updatedAt": "…"
}
```

`interests` is a tree: every item has a `name` and its own `items`, nested to any depth (the server caps it at 10). Items also have `added` (ISO time) when they were added, which ⇧⌘I uses to jump to the newest one; older items have none. Old flat string interests are converted to items when read. In the UI, items are addressed by index paths like `"0.2.1"`.

Each profile shows a mind map: an SVG radial tree drawn by `src/MindMap.jsx`. The person is in the centre, with interests and a "Things we did together" branch around them.

`ideas` is a brainstorming to-do list shown under "Ideas" on the profile. It is kept out of the mind map. Files without it read as `[]`.

`photos` lists the person's photos; the first is the profile picture, and `photo` always equals it. Files with only `photo` read as `photos: [photo]`.

`hidden` is only written when true. Hidden people are left out of `GET /api/people` and answer 404 everywhere (photos included) unless the request carries an unlock key: the `X-Unlock` header, or `?key=` on photo URLs. `POST /api/hidden/unlock` returns a key. In the desktop app, `main.js` can also hand the page one after a Touch ID check, over Electron IPC; it is deliberately not an HTTP endpoint, and needs a password to be set. Keys live in server memory and expire after 3 minutes without use; the UI also locks itself after 3 minutes without mouse or keyboard activity, and when you leave the Hidden tab.

`memories[].date` is optional (empty string when unset). Memories are stored newest-added first.

## API

- `GET /api/people` lists everyone not hidden, sorted by name; `?hidden=1` lists only the hidden (needs a key)
- `POST /api/people` with `{ name, hidden? }` creates a person (hidden needs a key)
- `GET | PUT | DELETE /api/people/:id`; PUT accepts `name`, `interests`, `memories`, `ideas`, `hidden`, and `photos` (a reorder of their own photos only). Hiding needs a password to be set.
- `POST /api/people/:id/photo` adds a photo: the raw image bytes as the body, with an image `Content-Type`
- `PUT /api/people/:id/photos/:file` replaces one photo with an edited copy (raw image body); it gets a new file name in the same place in the list
- `DELETE /api/people/:id/photos/:file` removes one photo
- `POST /api/convert` turns HEIC/HEIF bytes (iPhone photos) into JPEG with macOS's `sips`, keeping nothing; the UI does this before cropping, since browsers can't open HEIC. Mac only.
- `GET /api/hidden` → `{ hasPassword, unlocked }`; `POST /api/hidden/password` with `{ password, current? }` sets or changes it and returns `{ key }`; `POST /api/hidden/unlock` with `{ password }` returns `{ key }`; `POST /api/hidden/lock` forgets the key
- `GET /photos/:file`

## Conventions

- The UI is React, built with Vite. Keep dependencies to those (react, react-dom, vite, @vitejs/plugin-react) unless there's a strong reason; `server.js` stays dependency-free.
- Everything stays local. No external requests, CDNs or analytics at runtime (installing packages from npm is fine).
- The data folder is personal content: never commit it or send it anywhere (the contents of project `data/` are in `.gitignore`).
- Validate ids (`^[a-z0-9-]+$`) before touching the filesystem.
