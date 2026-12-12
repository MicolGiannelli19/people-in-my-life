import { useEffect, useRef, useState } from "react";
import { api, photoUrl } from "./api.js";
import Profile from "./Profile.jsx";
import Help from "./Help.jsx";

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

// True when a key press is meant for a text box, not for a shortcut.
const typing = (el) => el.matches?.("input, textarea, select, [contenteditable]");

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
  const photoInput = useRef(null);
  const photoFor = useRef(null); // id of the person the file picker is for
  const help = useRef(null);

  const current = people.find((p) => p.id === currentId) || null;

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

    const move = (step) => {
      if (!people.length) return;
      const i = people.findIndex((p) => p.id === currentId);
      const next = i < 0 ? (step > 0 ? 0 : people.length - 1) : Math.min(Math.max(i + step, 0), people.length - 1);
      setCurrentId(people[next].id);
      document.querySelectorAll("#list li")[next]?.scrollIntoView({ block: "nearest" });
    };

    // Plain ⌘ letter adds something; with Shift it goes to that list.
    const actions = {
      n: () => focusId("new-name"),
      j: () => move(1),
      k: () => move(-1),
      e: () => current && focusId("name"),
      p: () => current && choosePhoto(current.id),
      i: () => current && focusId("new-interest"),
      I: () => current && document.querySelector(".items [data-path]")?.focus(),
      d: () => current && focusId("new-memory"),
      D: () => current && document.querySelector(".memory")?.focus(),
      b: () => current && focusId("new-idea"),
      B: () => current && document.querySelector(".idea")?.focus(),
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
    setNewName("");
    await load(p.id); // reload so the list stays sorted by name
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
          <button title="Help and keyboard shortcuts (⌘/)" onClick={() => help.current.showModal()}>?</button>
        </h1>
        <form id="new-form" onSubmit={add}>
          <input id="new-name" placeholder="Add someone…" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button>Add</button>
        </form>
        <ul id="list">
          {people.map((p) => (
            <li key={p.id} className={p.id === currentId ? "current" : undefined} onClick={() => setCurrentId(p.id)} onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && setCurrentId(p.id)} tabIndex={0}>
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
          ? <Profile key={current.id} person={current} onSave={save} onDelete={remove} onChoosePhoto={() => choosePhoto(current.id)} />
          : <>
              <p>{people.length ? "Pick someone on the left." : "Add someone on the left to get started."}</p>
              <p className="hint">Press <kbd>⌘ /</kbd> for help and keyboard shortcuts.</p>
            </>}
      </main>

      <Help ref={help} />
      <input type="file" ref={photoInput} accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={uploadPhoto} />
    </>
  );
}
