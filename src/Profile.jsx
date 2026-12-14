import { useEffect, useRef, useState } from "react";
import { photoFileUrl, photosOf } from "./api.js";
import Interests from "./Interests.jsx";
import MindMap from "./MindMap.jsx";

// One person's page. Mounted with key={person.id}, so its local state resets when you switch people.
// A profile section whose heading collapses and expands it (also ⌘1–⌘4, see App.jsx).
// `note` stays in the heading when it's collapsed, e.g. how many things are inside.
function Section({ id, title, shortcut, note, closed, onToggle, children }) {
  return (
    <section>
      <h2>
        <button className="section-toggle" aria-expanded={!closed} title={`${closed ? "Expand" : "Collapse"} (⌘${shortcut})`} onClick={() => onToggle(id)}>
          {closed ? "▸" : "▾"} {title}
        </button>
        {note && <> <span className="count">{note}</span></>}
      </h2>
      {!closed && children}
    </section>
  );
}

export default function Profile({ person: p, onSave, onDelete, onToggleHidden, onChoosePhoto, onViewPhoto, closed, onToggleSection }) {
  const sec = (id) => ({ id, closed: closed.has(id), onToggle: onToggleSection });
  const [interest, setInterest] = useState("");
  const [memory, setMemory] = useState("");
  const [memoryDate, setMemoryDate] = useState("");
  const [idea, setIdea] = useState("");
  const photos = photosOf(p);
  const [photoIndex, setPhotoIndex] = useState(0); // which photo the head shows; 0 is the profile picture
  const shownPhoto = photos[Math.min(photoIndex, photos.length - 1)];
  useEffect(() => setPhotoIndex(0), [p.photo]); // a new profile picture: show it
  const flick = (step) => setPhotoIndex((i) => (Math.min(i, photos.length - 1) + step + photos.length) % photos.length);
  const interestInput = useRef(null);
  const ideas = p.ideas || [];

  function saveName(e) {
    const name = e.target.value.trim();
    if (name && name !== p.name) onSave({ name });
    else e.target.value = p.name;
  }

  async function addInterest(e) {
    e.preventDefault();
    const name = interest.trim();
    if (!name) return;
    await onSave({ interests: [...p.interests, { name, items: [], added: new Date().toISOString() }] });
    setInterest("");
    interestInput.current?.focus();
  }

  async function addMemory(e) {
    e?.preventDefault();
    const text = memory.trim();
    if (!text) return;
    await onSave({ memories: [{ text, date: memoryDate }, ...p.memories] });
    setMemory("");
    setMemoryDate("");
  }

  const removeMemory = (i) => onSave({ memories: p.memories.filter((_, j) => j !== i) });

  // In the memories list: ↑/↓ move, Delete removes and keeps your place.
  async function onMemoryKey(e, i) {
    const rows = () => [...document.querySelectorAll(".memory")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      rows()[i + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      await removeMemory(i);
      await new Promise((done) => setTimeout(done)); // let the list redraw first
      const left = rows();
      left[Math.min(i, left.length - 1)]?.focus();
    }
  }

  // Ideas: a to-do list for brainstorming. Not drawn in the mind map.
  async function addIdea(e) {
    e.preventDefault();
    const text = idea.trim();
    if (!text) return;
    await onSave({ ideas: [...ideas, { text, done: false }] });
    setIdea(""); // focus stays in the box, so you can keep adding
  }

  const toggleIdea = (i) => onSave({ ideas: ideas.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) });
  const removeIdea = (i) => onSave({ ideas: ideas.filter((_, j) => j !== i) });

  // In the ideas list: ↑/↓ move, Space ticks, Delete removes and keeps your place.
  async function onIdeaKey(e, i) {
    if (e.target !== e.currentTarget) return; // let the checkbox handle its own keys
    const rows = () => [...document.querySelectorAll(".idea")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      rows()[i + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
    } else if (e.key === " ") {
      e.preventDefault();
      toggleIdea(i);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      await removeIdea(i);
      await new Promise((done) => setTimeout(done));
      const left = rows();
      left[Math.min(i, left.length - 1)]?.focus();
    }
  }

  function onNameKey(e) {
    if (e.key === "Enter") e.target.blur();
    if (e.key === "Escape") {
      e.preventDefault();
      e.target.value = p.name; // leave without renaming
      e.target.blur();
    }
  }

  return (
    <div>
      <div className="profile-head">
        {shownPhoto
          ? <div className="head-photo">
              <img src={photoFileUrl(p, shownPhoto)} width="120" title="Click to see it bigger (⇧⌘P)" onClick={() => onViewPhoto(photos.indexOf(shownPhoto))} />
              {photos.length > 1 && (
                <div className="flicker">
                  <button title="Previous photo" onClick={() => flick(-1)}>‹</button>
                  <span className="count">{photos.indexOf(shownPhoto) + 1} / {photos.length}</span>
                  <button title="Next photo" onClick={() => flick(1)}>›</button>
                </div>
              )}
            </div>
          : <button onClick={onChoosePhoto}>Add photos</button>}
        <input
          id="name"
          defaultValue={p.name}
          key={p.name}
          onBlur={saveName}
          onKeyDown={onNameKey}
        />
      </div>

      {(p.interests.length > 0 || p.memories.length > 0) && (
        <Section {...sec("map")} title="Mind map" shortcut="1">
          <MindMap person={p} />
        </Section>
      )}

      <Section {...sec("interests")} title="Interests" shortcut="2" note={closed.has("interests") && p.interests.length > 0 && `(${p.interests.length})`}>
        {p.interests.length
          ? <>
              <Interests interests={p.interests} onChange={(interests) => onSave({ interests })} />
              <p className="hint">Right-click an interest, or select it and press Enter, to add something inside it.</p>
            </>
          : <p>None yet</p>}
        <form onSubmit={addInterest}>
          <input id="new-interest" ref={interestInput} placeholder="e.g. music, climbing, Studio Ghibli" value={interest} onChange={(e) => setInterest(e.target.value)} />
          <button>Add</button>
        </form>
      </Section>

      <Section {...sec("memories")} title="Things we did together" shortcut="3" note={closed.has("memories") && p.memories.length > 0 && `(${p.memories.length})`}>
        {p.memories.map((m, i) => (
          <div className="memory" key={i} tabIndex={0} title="Delete key removes it" onKeyDown={(e) => onMemoryKey(e, i)}>
            <div>
              {m.text}
              {m.date && <div className="date">{m.date}</div>}
            </div>
            <button title="Remove" tabIndex={-1} onClick={() => removeMemory(i)}>×</button>
          </div>
        ))}
        <form onSubmit={addMemory}>
          <textarea
            id="new-memory"
            rows="2"
            onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && addMemory(e)}
            placeholder="That trip to the lake when it rained all weekend…" value={memory} onChange={(e) => setMemory(e.target.value)} />
          <div>
            <input type="date" value={memoryDate} onChange={(e) => setMemoryDate(e.target.value)} />
            <button>Add memory</button>
          </div>
        </form>
      </Section>

      <Section {...sec("ideas")} title="Ideas" shortcut="4" note={ideas.length > 0 && `${ideas.filter((x) => x.done).length} of ${ideas.length} done`}>
        {ideas.map((x, i) => (
          <div className={x.done ? "idea done" : "idea"} key={i} tabIndex={0} title="Space ticks it, Delete removes it" onKeyDown={(e) => onIdeaKey(e, i)}>
            <label>
              <input type="checkbox" tabIndex={-1} checked={x.done} onChange={() => toggleIdea(i)} />
              {x.text}
            </label>
            <button title="Remove" tabIndex={-1} onClick={() => removeIdea(i)}>×</button>
          </div>
        ))}
        <form onSubmit={addIdea}>
          <input id="new-idea" placeholder="Gift ideas, plans, things to ask them…" value={idea} onChange={(e) => setIdea(e.target.value)} />
          <button>Add</button>
        </form>
      </Section>

      <div className="profile-actions">
        <button onClick={onToggleHidden} title={p.hidden ? "Move back to People (⇧⌘H)" : "Move to the password-protected Hidden tab (⇧⌘H)"}>
          {p.hidden ? `Unhide ${p.name}` : `Hide ${p.name}`}
        </button>
        <button onClick={onDelete}>Delete {p.name}</button>
      </div>
    </div>
  );
}
