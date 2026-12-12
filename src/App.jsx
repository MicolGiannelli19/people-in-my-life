import { useEffect, useRef, useState } from "react";
import { api, photoUrl } from "./api.js";
import Profile from "./Profile.jsx";
import Help from "./Help.jsx";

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

export default function App() {
  const [people, setPeople] = useState([]);
  const [currentId, setCurrentId] = useState(null);
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false); // the "Add someone" box, opened with + or ⌘N
  const [query, setQuery] = useState("");
  const photoInput = useRef(null);
  const photoFor = useRef(null); // id of the person the file picker is for
  const help = useRef(null);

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

  async function load(selectId) {
    const list = await api("GET", "/api/people");
    setPeople(list);
    if (selectId !== undefined) setCurrentId(selectId);
  }

  useEffect(() => { load(); }, []);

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

    const move = (step) => { // through the people the list is showing
      if (!shown.length) return;
      const i = shown.findIndex((p) => p.id === currentId);
      const next = i < 0 ? (step > 0 ? 0 : shown.length - 1) : Math.min(Math.max(i + step, 0), shown.length - 1);
      setCurrentId(shown[next].id);
      document.querySelectorAll("#list li")[next]?.scrollIntoView({ block: "nearest" });
    };

    // Plain ⌘ letter adds something; with Shift it goes to that list.
    const actions = {
      n: () => { setAdding(true); setTimeout(() => focusId("new-name")); },
      f: () => { const el = document.getElementById("search"); el?.focus(); el?.select(); },
      j: () => move(1),
      k: () => move(-1),
      e: () => current && focusId("name"),
      p: () => current && choosePhoto(current.id),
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
    const p = await api("POST", "/api/people", { name });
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

  function choosePhoto(id) {
    photoFor.current = id;
    photoInput.current.click();
  }

  async function uploadPhoto(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    replace(await api("POST", `/api/people/${photoFor.current}/photo`, file, file.type));
  }

  return (
    <>
      <aside>
        <h1>
          People in my life
          <span className="head-buttons">
            <button title="Add someone (⌘N)" aria-expanded={adding} onClick={() => (adding ? closeAdd() : setAdding(true))}>+</button>
            <button title="Help and keyboard shortcuts (⌘/)" onClick={() => help.current.showModal()}>?</button>
          </span>
        </h1>
        {/* Always open when there's no one yet, so there's a place to start. */}
        {(adding || !people.length) && (
          <form id="new-form" onSubmit={add}>
            <input
              id="new-name"
              autoFocus={adding}
              placeholder="Add someone…"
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
                ? <img src={photoUrl(p)} width="60" title="Click to change photo" onClick={() => choosePhoto(p.id)} />
                : <button onClick={() => choosePhoto(p.id)}>Add photo</button>}
              <span>{p.name}</span>
            </li>
          ))}
        </ul>
      </aside>

      <main id="main">
        {current
          ? <Profile key={current.id} person={current} onSave={save} onDelete={remove} onChoosePhoto={() => choosePhoto(current.id)} closed={closed} onToggleSection={toggleSection} />
          : <>
              <p>{people.length ? "Pick someone on the left, or press + to add someone." : "Add someone on the left to get started."}</p>
              <p className="hint">Press <kbd>⌘ /</kbd> for help and keyboard shortcuts.</p>
            </>}
      </main>

      <Help ref={help} />
      <input type="file" ref={photoInput} accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={uploadPhoto} />
    </>
  );
}
