import { useEffect, useRef, useState } from "react";
import { api, request, photoUrl, photoFileUrl, photosOf, setUnlockKey } from "./api.js";
import Profile from "./Profile.jsx";
import Help from "./Help.jsx";
import { HiddenLock, ChangePassword } from "./HiddenLock.jsx";
import Cropper from "./Cropper.jsx";

// The hidden tab locks after this long without a click, key press or scroll.
const HIDDEN_TIMEOUT = 3 * 60 * 1000;

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

// True when a key press is meant for a text box, not for a shortcut.
const typing = (el) => el.matches?.("input, textarea, select, [contenteditable]");

// For search: lower case, without accents, so "jose" finds "José".
const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Focus an element by id, scrolled into view.
function focusId(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.focus();
  el.scrollIntoView({ block: "nearest" });
}

// A grey person shape in the photo's place, the same size, so the names line up.
const BlankPhoto = () => (
  <svg className="blank-photo" viewBox="0 0 40 40" aria-hidden="true">
    <rect width="40" height="40" fill="#e8e8e8" />
    <circle cx="20" cy="15" r="7" fill="#b0b0b0" />
    <path d="M6 40c0-9 6-14 14-14s14 5 14 14z" fill="#b0b0b0" />
  </svg>
);

export default function App() {
  const [people, setPeople] = useState([]);
  const [currentId, setCurrentId] = useState(null);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false); // the "Add someone" box, opened with + or ⌘N
  const [query, setQuery] = useState("");
  const photoInput = useRef(null);
  const photoFor = useRef(null); // id of the person the file picker is for
  const help = useRef(null);
  const photoView = useRef(null); // the big-photo window
  const [viewId, setViewId] = useState(null); // whose photos it shows
  const [viewIndex, setViewIndex] = useState(0); // which of their photos
  // The crop-and-rotate window: { file, title, n, total, resolve }. cropOrSkip() opens it and
  // resolves with the edited image, or null if skipped.
  const [cropping, setCropping] = useState(null);
  const cropOrSkip = (file, extra) => new Promise((resolve) => setCropping({ file, ...extra, resolve }));

  // Two tabs: "people", and "hidden", which needs the password. `people` holds the open tab's list.
  // The hidden tab locks again when you leave it (and when the app restarts).
  const [tab, setTab] = useState("people");
  const [hasPassword, setHasPassword] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [pendingHide, setPendingHide] = useState(null); // { id, name } to hide once a password is set
  const [notice, setNotice] = useState(""); // e.g. "Anna is now hidden."
  const [lockNote, setLockNote] = useState(""); // why the tab locked itself
  const inHidden = tab === "hidden";
  const canSee = !inHidden || unlocked;

  // Which profile sections are collapsed ("map", "interests", "memories", "ideas").
  // The same for everyone, and remembered between visits.
  const [closed, setClosed] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem("closedSections")) || []); } catch { return new Set(); }
  });
  useEffect(() => { localStorage.setItem("closedSections", JSON.stringify([...closed])); }, [closed]);
  const toggleSection = (id) => setClosed((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  // Open a section if it's collapsed, then run `then` once it's on screen.
  function reveal(id, then) {
    if (!closed.has(id)) return then();
    setClosed((s) => { const n = new Set(s); n.delete(id); return n; });
    setTimeout(then);
  }

  const current = people.find((p) => p.id === currentId) || null;
  const shown = query.trim() ? people.filter((p) => fold(p.name).includes(fold(query.trim()))) : people;

  // Open someone from the list and leave the search.
  function open(id) {
    setCurrentId(id);
    setQuery("");
    setNotice("");
  }

  // Keys in the search box: Enter opens the top match, ↓ goes into the matches, Esc clears.
  function onSearchKey(e) {
    if (e.key === "Enter" && shown.length) { e.preventDefault(); open(shown[0].id); e.target.blur(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); document.querySelector("#list li")?.focus(); }
    else if (e.key === "Escape") { e.preventDefault(); setQuery(""); e.target.blur(); }
  }

  // Keys on a person in the list: Enter opens them, ↑ / ↓ move (↑ from the top goes back to search).
  function onPersonKey(e, i, id) {
    if (e.target !== e.currentTarget) return;
    const items = document.querySelectorAll("#list li");
    if (e.key === "Enter") open(id);
    else if (e.key === "ArrowDown") items[i + 1]?.focus();
    else if (e.key === "ArrowUp") (i > 0 ? items[i - 1] : document.getElementById("search"))?.focus();
    else return;
    e.preventDefault();
  }

  async function load(selectId, hidden = inHidden) {
    const { ok, data } = await request("GET", hidden ? "/api/people?hidden=1" : "/api/people");
    if (!ok) { // the hidden tab got locked, e.g. the app restarted
      if (hidden) forgetUnlock();
      return setPeople([]);
    }
    setPeople(data);
    if (selectId !== undefined) setCurrentId(selectId);
  }

  useEffect(() => {
    load();
    request("GET", "/api/hidden").then(({ data }) => setHasPassword(!!data.hasPassword));
  }, []);

  function forgetUnlock() {
    setUnlockKey(null);
    setUnlocked(false);
  }

  // Lock the hidden tab: the server forgets the key, and so do we.
  function lockHidden() {
    if (!unlocked) return;
    request("POST", "/api/hidden/lock"); // sends the key before forgetUnlock clears it
    forgetUnlock();
    if (inHidden) { setPeople([]); setCurrentId(null); setQuery(""); }
  }

  // Lock the hidden tab after HIDDEN_TIMEOUT without activity. Checked every few seconds
  // against the time of the last activity, so it also locks after the computer sleeps.
  // While you're active it pings the server now and then, which keeps the key alive there.
  const autoLock = useRef(null);
  autoLock.current = () => { lockHidden(); setLockNote("Locked after 3 minutes without activity."); };
  useEffect(() => {
    if (!unlocked) return;
    let lastActive = Date.now(), lastPing = Date.now();
    const active = () => {
      lastActive = Date.now();
      if (lastActive - lastPing > 60 * 1000) { lastPing = lastActive; request("GET", "/api/hidden"); }
    };
    const check = setInterval(() => { if (Date.now() - lastActive > HIDDEN_TIMEOUT) autoLock.current(); }, 5000);
    const events = ["mousedown", "mousemove", "keydown", "wheel", "touchstart"];
    events.forEach((e) => addEventListener(e, active, { passive: true }));
    return () => {
      clearInterval(check);
      events.forEach((e) => removeEventListener(e, active));
    };
  }, [unlocked]);

  function switchTab(next) {
    if (next === tab) return;
    if (inHidden) lockHidden();
    setTab(next);
    setCurrentId(null);
    setQuery("");
    setAdding(false);
    setNotice("");
    setPendingHide(null);
    setLockNote("");
    if (next === "people") load(undefined, false);
    else setPeople([]); // locked until the password is typed
  }

  async function onUnlocked(key) {
    setUnlockKey(key);
    setUnlocked(true);
    setHasPassword(true);
    setLockNote("");
    if (pendingHide) {
      await api("PUT", `/api/people/${pendingHide.id}`, { hidden: true });
      setNotice(`${pendingHide.name} is now hidden.`);
      setPendingHide(null);
    }
    await load(undefined, true);
  }

  // Hide moves someone to the hidden tab; Unhide moves them back to People.
  async function toggleHidden() {
    const { id, name } = current;
    if (current.hidden) {
      await api("PUT", `/api/people/${id}`, { hidden: false });
      setNotice(`${name} is back in People.`);
      return load(null, true);
    }
    if (!hasPassword) { // set a password first; onUnlocked then hides them
      setTab("hidden");
      setCurrentId(null);
      setPeople([]);
      setQuery("");
      setPendingHide({ id, name });
      return;
    }
    await api("PUT", `/api/people/${id}`, { hidden: true });
    setNotice(`${name} is now hidden. Find them in the Hidden tab.`);
    await load(null, false);
  }

  // ⌘ shortcuts (Ctrl on Windows/Linux), listed in Help.jsx. They work while typing
  // in a box too. They skip the keys the Mac and the app menu already use
  // (⌘C/V/X/Z/A, ⌘M, ⌘W, ⌘H, ⌘Q, ⌘R, ⌘+/−/0).
  // Kept in a ref so the listener always sees the latest state.
  const onKey = useRef(null);
  onKey.current = (e) => {
    if (e.defaultPrevented) return;
    const cmd = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
    if (!cmd) {
      if (e.key === "Escape" && typing(e.target)) e.target.blur();
      return;
    }
    if (e.altKey) return;
    if (e.key === "/" || e.key === "?") {
      e.preventDefault();
      return help.current.open ? help.current.close() : help.current.showModal();
    }
    if (help.current.open) return;
    // In the big-photo window only ⌘P (add photos) works; its other keys are on the dialog.
    if (photoView.current.open && e.key.toLowerCase() !== "p") return;
    if (cropping) return; // the crop window has its own keys

    const move = (step) => { // through the people the list is showing
      if (!shown.length) return;
      const i = shown.findIndex((p) => p.id === currentId);
      const next = i < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.min(Math.max(i + step, 0), shown.length - 1);
      setCurrentId(shown[next].id);
      document.querySelectorAll("#list li")[next]?.scrollIntoView({ block: "nearest" });
    };

    // Plain ⌘ letter adds something; with Shift it goes to that list.
    const actions = {
      n: () => { if (!canSee) return; setAdding(true); setTimeout(() => focusId("new-name")); },
      f: () => { const el = document.getElementById("search"); el?.focus(); el?.select(); },
      j: () => move(1),
      k: () => move(-1),
      e: () => current && focusId("name"),
      p: () => current && choosePhoto(photoView.current.open ? viewId : current.id),
      P: () => current && (photosOf(current).length ? viewPhoto(current.id) : choosePhoto(current.id)),
      H: () => current && toggleHidden(),
      t: () => switchTab(inHidden ? "people" : "hidden"),
      i: () => current && reveal("interests", () => focusId("new-interest")),
      I: () => current && reveal("interests", () => dispatchEvent(new Event("focus-latest-interest"))),
      d: () => current && reveal("memories", () => focusId("new-memory")),
      D: () => current && reveal("memories", () => document.querySelector(".memory")?.focus()),
      b: () => current && reveal("ideas", () => focusId("new-idea")),
      B: () => current && reveal("ideas", () => document.querySelector(".idea")?.focus()),
      1: () => toggleSection("map"),
      2: () => toggleSection("interests"),
      3: () => toggleSection("memories"),
      4: () => toggleSection("ideas"),
      // ⌘⌫ deletes text in a box, so it only deletes the person outside one.
      Backspace: () => current && remove(),
    };
    const letter = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const action = actions[e.shiftKey ? letter.toUpperCase() : letter];
    if (!action || (e.key === "Backspace" && typing(e.target))) return;
    e.preventDefault(); // keep the browser's own ⌘P, ⌘D, ⌘B… from firing
    action();
  };
  useEffect(() => {
    const listener = (e) => onKey.current(e);
    addEventListener("keydown", listener);
    return () => removeEventListener("keydown", listener);
  }, []);

  // Swap the saved person into the list.
  const replace = (p) => setPeople((list) => list.map((x) => (x.id === p.id ? p : x)));

  async function save(changes) {
    replace(await api("PUT", `/api/people/${current.id}`, { ...current, ...changes }));
  }

  async function add(e) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const p = await api("POST", "/api/people", { name, hidden: inHidden });
    closeAdd();
    await load(p.id); // reload so the list stays sorted by name
  }

  function closeAdd() {
    setNewName("");
    setAdding(false);
  }

  async function remove() {
    if (!confirm(`Delete ${current.name}? This removes their file and photo.`)) return;
    await api("DELETE", `/api/people/${current.id}`);
    await load(null);
  }

  // Click a photo to see it big and flick through the person's photos.
  function viewPhoto(id, index = 0) {
    setViewId(id);
    setViewIndex(index);
    photoView.current.showModal();
  }
  const viewed = people.find((p) => p.id === viewId);
  const viewedPhotos = viewed ? photosOf(viewed) : [];
  const viewedFile = viewedPhotos[Math.min(viewIndex, viewedPhotos.length - 1)];
  const flick = (step) => viewedPhotos.length > 1 && setViewIndex((i) => (i + step + viewedPhotos.length) % viewedPhotos.length);

  async function makeProfilePicture() {
    replace(await api("PUT", `/api/people/${viewId}`, { photos: [viewedFile, ...viewedPhotos.filter((f) => f !== viewedFile)] }));
    setViewIndex(0);
  }

  // Crop or rotate a photo already added; it replaces the old one in the same place.
  async function editPhoto() {
    const file = await (await fetch(photoFileUrl(viewed, viewedFile))).blob();
    const image = await cropOrSkip(file, { title: "Crop or rotate the photo" });
    setCropping(null);
    if (image) replace(await api("PUT", `/api/people/${viewId}/photos/${viewedFile}`, image, image.type));
  }

  async function removePhoto() {
    if (!confirm("Remove this photo?")) return;
    replace(await api("DELETE", `/api/people/${viewId}/photos/${viewedFile}`));
    setViewIndex((i) => Math.max(0, Math.min(i, viewedPhotos.length - 2)));
  }

  function choosePhoto(id) {
    photoFor.current = id;
    photoInput.current.click();
  }

  // iPhone photos are often HEIC, which the browser can't show. The server turns them into JPEG.
  // Returns the file unchanged if it isn't HEIC, or null (after an alert) if conversion fails.
  async function toJpegIfHeic(file) {
    if (!/^image\/hei[cf]/.test(file.type) && !/\.hei[cf]$/i.test(file.name)) return file;
    const res = await fetch("/api/convert", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
    if (!res.ok) {
      alert((await res.json().catch(() => ({}))).error || "Couldn't convert that photo.");
      return null;
    }
    return new File([await res.blob()], file.name.replace(/\.hei[cf]$/i, "") + ".jpg", { type: "image/jpeg" });
  }

  // Crop and rotate the chosen photos one by one, uploading each. If the big-photo window
  // is open, show the last one added.
  async function uploadPhoto(e) {
    const files = [...e.target.files];
    e.target.value = "";
    let p;
    for (const [i, picked] of files.entries()) {
      const file = await toJpegIfHeic(picked);
      if (!file) continue;
      const image = await cropOrSkip(file, { n: i + 1, total: files.length });
      if (!image) continue;
      p = await api("POST", `/api/people/${photoFor.current}/photo`, image, image.type);
      replace(p);
    }
    setCropping(null);
    if (p && photoView.current.open && viewId === p.id) setViewIndex(p.photos.length - 1);
  }

  return (
    <>
      <aside>
        <h1>
          People in my life
          <span className="head-buttons">
            {canSee && <button title="Add someone (⌘N)" aria-expanded={adding} onClick={() => (adding ? closeAdd() : setAdding(true))}>+</button>}
            <button title="Help and keyboard shortcuts (⌘/)" onClick={() => help.current.showModal()}>?</button>
          </span>
        </h1>
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={!inHidden} title="⌘T switches tabs" onClick={() => switchTab("people")}>People</button>
          <button role="tab" aria-selected={inHidden} title="⌘T switches tabs" onClick={() => switchTab("hidden")}>Hidden</button>
        </div>
        {/* Always open when there's no one yet, so there's a place to start. */}
        {canSee && (adding || (!inHidden && !people.length)) && (
          <form id="new-form" onSubmit={add}>
            <input
              id="new-name"
              autoFocus={adding}
              placeholder={inHidden ? "Add someone hidden…" : "Add someone…"}
              autoComplete="off"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); closeAdd(); } }}
            />
            <button>Add</button>
          </form>
        )}
        {people.length > 0 && (
          <input id="search" type="search" placeholder="Search people… (⌘F)" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} />
        )}
        {query.trim() && !shown.length && <p className="hint">No one called “{query.trim()}”.</p>}
        <ul id="list">
          {shown.map((p, i) => (
            <li key={p.id} className={p.id === currentId ? "current" : undefined} onClick={() => open(p.id)} onKeyDown={(e) => onPersonKey(e, i, p.id)} tabIndex={0}>
              {photoUrl(p)
                ? <img src={photoUrl(p)} width="60" title="Click to see it bigger" onClick={() => viewPhoto(p.id)} />
                : <BlankPhoto />}
              <span>{p.name}</span>
              {!photoUrl(p) && <button className="add-photo" onClick={() => choosePhoto(p.id)}>Add photo</button>}
            </li>
          ))}
        </ul>
        {inHidden && (unlocked
          ? <p className="lock-row"><button title="Lock the hidden tab" onClick={lockHidden}>Lock</button></p>
          : <p className="hint lock-row">Locked.</p>)}
      </aside>

      <main id="main">
        {inHidden && !unlocked
          ? <HiddenLock
              key={hasPassword ? "unlock" : "set"}
              hasPassword={hasPassword}
              note={pendingHide ? `To hide ${pendingHide.name}, first set a password for the hidden tab.` : lockNote}
              onUnlocked={onUnlocked}
            />
          : current
          ? <Profile key={current.id} person={current} onSave={save} onDelete={remove} onToggleHidden={toggleHidden} onChoosePhoto={() => choosePhoto(current.id)} onViewPhoto={(i) => viewPhoto(current.id, i)} closed={closed} onToggleSection={toggleSection} />
          : <>
              {notice && <p className="notice">{notice}</p>}
              {inHidden
                ? <>
                    <p>{people.length ? "Pick someone hidden on the left." : "No one is hidden. Open someone in People and press Hide at the bottom of their page."}</p>
                    <p className="hint">This tab locks again when you go back to People, press Lock, quit the app, or after 3 minutes without activity.</p>
                    <ChangePassword onChanged={setUnlockKey} />
                  </>
                : <>
                    <p>{people.length ? "Pick someone on the left, or press + to add someone." : "Add someone on the left to get started."}</p>
                    <p className="hint">Press <kbd>⌘ /</kbd> for help and keyboard shortcuts.</p>
                  </>}
            </>}
      </main>

      <Help ref={help} />
      <dialog
        id="photo-view"
        ref={photoView}
        onClick={(e) => e.target === e.currentTarget && photoView.current.close()}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          if (e.key === "ArrowLeft") { e.preventDefault(); flick(-1); }
          else if (e.key === "ArrowRight") { e.preventDefault(); flick(1); }
          else if ((e.key === "p" || e.key === "P") && viewedFile && viewedFile !== viewed.photo) { e.preventDefault(); makeProfilePicture(); }
          else if ((e.key === "Delete" || e.key === "Backspace") && viewedFile) { e.preventDefault(); removePhoto(); }
          else if ((e.key === "e" || e.key === "E") && viewedFile) { e.preventDefault(); editPhoto(); }
        }}
      >
        <h1>
          {viewed?.name}
          <form method="dialog"><button autoFocus>Close</button></form>
        </h1>
        {viewedFile
          ? <div className="viewer">
              <button className="flick" tabIndex={-1} title="Previous (←)" disabled={viewedPhotos.length < 2} onClick={() => flick(-1)}>‹</button>
              <img src={photoFileUrl(viewed, viewedFile)} alt={viewed.name} />
              <button className="flick" tabIndex={-1} title="Next (→)" disabled={viewedPhotos.length < 2} onClick={() => flick(1)}>›</button>
            </div>
          : <p>No photos yet.</p>}
        <p className="viewer-buttons">
          {viewedFile && <span className="count">{viewedPhotos.indexOf(viewedFile) + 1} of {viewedPhotos.length}{viewedFile === viewed.photo && " · profile picture"}</span>}
          <button title="⌘P" onClick={() => choosePhoto(viewId)}>Add photos…</button>
          {viewedFile && viewedFile !== viewed.photo && <button title="P" onClick={makeProfilePicture}>Make profile picture</button>}
          {viewedFile && <button title="E" onClick={editPhoto}>Edit…</button>}
          {viewedFile && <button title="Delete" onClick={removePhoto}>Remove this photo</button>}
        </p>
      </dialog>
      {cropping && <Cropper key={cropping.n || 0} file={cropping.file} title={cropping.title} n={cropping.n} total={cropping.total} onDone={cropping.resolve} />}
      <input type="file" ref={photoInput} accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif" multiple hidden onChange={uploadPhoto} />
    </>
  );
}
