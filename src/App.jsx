import { useEffect, useRef, useState } from "react";
import { api, photoUrl } from "./api.js";
import Profile from "./Profile.jsx";

export default function App() {
  const [people, setPeople] = useState([]);
  const [currentId, setCurrentId] = useState(null);
  const [newName, setNewName] = useState("");
  const photoInput = useRef(null);
  const photoFor = useRef(null); // id of the person the file picker is for

  const current = people.find((p) => p.id === currentId) || null;

  async function load(selectId) {
    const list = await api("GET", "/api/people");
    setPeople(list);
    if (selectId !== undefined) setCurrentId(selectId);
  }

  useEffect(() => { load(); }, []);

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
        <h1>People in my life</h1>
        <form id="new-form" onSubmit={add}>
          <input id="new-name" placeholder="Add someone…" autoComplete="off" value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button>Add</button>
        </form>
        <ul id="list">
          {people.map((p) => (
            <li key={p.id} className={p.id === currentId ? "current" : undefined} onClick={() => setCurrentId(p.id)}>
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
          : <p>{people.length ? "Pick someone on the left." : "Add someone on the left to get started."}</p>}
      </main>

      <input type="file" ref={photoInput} accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={uploadPhoto} />
    </>
  );
}
