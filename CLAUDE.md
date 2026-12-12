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

`main.js` starts `server.js` inside the app on a free port and opens a window on it. The `.app` holds only `main.js`, `server.js`, `package.json` and `dist/` (see `forge.config.js`). React is bundled into `dist/`, so all npm packages are dev dependencies.

Needs Node 18+.

## Layout

- `server.js` — plain Node `http` server: the JSON API, photos, and the built UI from `dist/`. No dependencies. Binds to `127.0.0.1` only.
- `index.html` — Vite entry page; it just loads `src/main.jsx`.
- `src/` — the React UI:
  - `App.jsx` — people list, add person, photo upload, which person is selected.
  - `Profile.jsx` — one person's page: name, interests, memories, ideas, delete.
  - `Interests.jsx` — the interests tree: collapse/expand, right-click or `+` to add inside, remove.
  - `MindMap.jsx` — the SVG mind map.
  - `api.js` — fetch wrapper and `photoUrl()`.
  - `styles.css` — all the CSS (plain early-2000s look, no animation).
- `main.js`, `forge.config.js` — the Electron desktop app and its packaging.
- `vite.config.mjs`, `dev.js` — dev tooling.

## Data

On macOS, data lives in `~/Library/Application Support/People in my life/data/`, shared by the desktop app, `npm run dev` and `npm start`. Set `DATA_DIR` to use another folder. On other systems it defaults to `data/` in the project.

`mock-data/` holds three made-up people for trying the app (`npm run dev:mock`). It is committed; keep it fictional.

- `people/<id>.json` — one file per person. The id is a slug of the name, set at creation, and does not change on rename.
- `photos/<id>.<ext>` — one photo per person (jpg, png, webp or gif).

## Person file shape

```json
{
  "id": "anna",
  "name": "Anna",
  "photo": "anna.jpg",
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

`memories[].date` is optional (empty string when unset). Memories are stored newest-added first.

## API

- `GET /api/people` lists everyone, sorted by name
- `POST /api/people` with `{ name }` creates a person
- `GET | PUT | DELETE /api/people/:id`; PUT accepts `name`, `interests`, `memories`, `ideas`
- `POST /api/people/:id/photo` takes the raw image bytes as the body, with an image `Content-Type`
- `GET /photos/:file`

## Conventions

- The UI is React, built with Vite. Keep dependencies to those (react, react-dom, vite, @vitejs/plugin-react) unless there's a strong reason; `server.js` stays dependency-free.
- Everything stays local. No external requests, CDNs or analytics at runtime (installing packages from npm is fine).
- The data folder is personal content: never commit it or send it anywhere (the contents of project `data/` are in `.gitignore`).
- Validate ids (`^[a-z0-9-]+$`) before touching the filesystem.
