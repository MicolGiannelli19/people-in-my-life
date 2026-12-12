import { useRef, useState } from "react";
import { photoUrl } from "./api.js";
import Interests from "./Interests.jsx";
import MindMap from "./MindMap.jsx";

// One person's page. Mounted with key={person.id}, so its local state resets when you switch people.
export default function Profile({ person: p, onSave, onDelete, onChoosePhoto }) {
  const [interest, setInterest] = useState("");
  const [memory, setMemory] = useState("");
  const [memoryDate, setMemoryDate] = useState("");
  const interestInput = useRef(null);

  function saveName(e) {
    const name = e.target.value.trim();
    if (name && name !== p.name) onSave({ name });
    else e.target.value = p.name;
  }

  async function addInterest(e) {
    e.preventDefault();
    const name = interest.trim();
    if (!name) return;
    await onSave({ interests: [...p.interests, { name, items: [] }] });
    setInterest("");
    interestInput.current?.focus();
  }

  async function addMemory(e) {
    e.preventDefault();
    const text = memory.trim();
    if (!text) return;
    await onSave({ memories: [{ text, date: memoryDate }, ...p.memories] });
    setMemory("");
    setMemoryDate("");
  }

  return (
    <div>
      <div className="profile-head">
        {photoUrl(p)
          ? <img src={photoUrl(p)} width="120" title="Click to change photo" onClick={onChoosePhoto} />
          : <button onClick={onChoosePhoto}>Add a photo</button>}
        <input
          id="name"
          defaultValue={p.name}
          key={p.name}
          onBlur={saveName}
          onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
        />
      </div>

      {(p.interests.length > 0 || p.memories.length > 0) && (
        <section>
          <h2>Mind map</h2>
          <MindMap person={p} />
        </section>
      )}

      <section>
        <h2>Interests</h2>
        {p.interests.length
          ? <>
              <Interests interests={p.interests} onChange={(interests) => onSave({ interests })} />
              <p className="hint">Right-click an interest to add something inside it.</p>
            </>
          : <p>None yet</p>}
        <form onSubmit={addInterest}>
          <input ref={interestInput} placeholder="e.g. music, climbing, Studio Ghibli" value={interest} onChange={(e) => setInterest(e.target.value)} />
          <button>Add</button>
        </form>
      </section>

      <section>
        <h2>Things we did together</h2>
        {p.memories.map((m, i) => (
          <div className="memory" key={i}>
            <div>
              {m.text}
              {m.date && <div className="date">{m.date}</div>}
            </div>
            <button title="Remove" onClick={() => onSave({ memories: p.memories.filter((_, j) => j !== i) })}>×</button>
          </div>
        ))}
        <form onSubmit={addMemory}>
          <textarea rows="2" placeholder="That trip to the lake when it rained all weekend…" value={memory} onChange={(e) => setMemory(e.target.value)} />
          <div>
            <input type="date" value={memoryDate} onChange={(e) => setMemoryDate(e.target.value)} />
            <button>Add memory</button>
          </div>
        </form>
      </section>

      <div><button onClick={onDelete}>Delete {p.name}</button></div>
    </div>
  );
}
