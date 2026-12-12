import { useEffect, useRef, useState } from "react";

// Interests are nested: each item has a name and its own items.
// A path like "0.2" means: 3rd item inside the 1st top-level item.

// Returns [the list holding the item at path, its index in that list].
function locate(tree, path) {
  const idx = path.split(".").map(Number);
  let list = tree;
  for (const i of idx.slice(0, -1)) list = list[i].items;
  return [list, idx[idx.length - 1]];
}

// Focus the interest at path, if it's on screen. Returns whether it worked.
function focusPath(path) {
  const el = document.querySelector(`.items [data-path="${path}"]`);
  el?.focus();
  return !!el;
}

const parentOf = (path) => path.split(".").slice(0, -1).join(".");

// Path of the most recently added interest, at any depth. Items from before
// `added` was recorded have none; if none has it, the last top-level interest.
export function latestPath(tree) {
  let best = null, bestAt = "";
  const walk = (list, parent) => list.forEach((it, i) => {
    const path = parent ? `${parent}.${i}` : String(i);
    if (it.added && it.added >= bestAt) { best = path; bestAt = it.added; }
    walk(it.items, path);
  });
  walk(tree, "");
  return best ?? (tree.length ? String(tree.length - 1) : null);
}

export default function Interests({ interests, onChange }) {
  const [openPath, setOpenPath] = useState(null); // which item shows its "add inside" box
  const [collapsed, setCollapsed] = useState(() => new Set()); // paths whose sub-items are hidden

  // ⇧⌘I (in App.jsx) asks for the newest interest: open what it's inside, then select it.
  const latest = useRef(null);
  latest.current = () => {
    const path = latestPath(interests);
    if (!path) return;
    const ancestors = path.split(".").map((_, i, all) => all.slice(0, i).join(".")).slice(1);
    setCollapsed((s) => { const n = new Set(s); ancestors.forEach((a) => n.delete(a)); return n; });
    setTimeout(() => { // after the list redraws with those opened
      const el = document.querySelector(`.items [data-path="${path}"]`);
      el?.focus();
      el?.scrollIntoView({ block: "nearest" });
    });
  };
  useEffect(() => {
    const listener = () => latest.current();
    addEventListener("focus-latest-interest", listener);
    return () => removeEventListener("focus-latest-interest", listener);
  }, []);

  const expand = (path) => setCollapsed((s) => { const n = new Set(s); n.delete(path); return n; });

  function toggle(path) {
    if (collapsed.has(path)) return expand(path);
    setCollapsed((s) => new Set(s).add(path));
    // Close an open "add inside" box on this item or anything under it.
    if (openPath === path || openPath?.startsWith(path + ".")) setOpenPath(null);
  }

  function openAdd(path, { toggleOff = false } = {}) {
    setOpenPath(toggleOff && openPath === path ? null : path);
    expand(path); // show what's inside while adding to it
  }

  function addInside(path, name) {
    const tree = structuredClone(interests);
    const [list, i] = locate(tree, path);
    list[i].items.push({ name, items: [], added: new Date().toISOString() });
    return onChange(tree);
  }

  function remove(path) {
    const tree = structuredClone(interests);
    const [list, i] = locate(tree, path);
    if (list[i].items.length && !confirm(`Remove ${list[i].name} and everything inside it?`)) return false;
    list.splice(i, 1);
    setOpenPath(null);
    setCollapsed(new Set()); // paths shift after a removal
    return onChange(tree).then(() => true);
  }

  // Remove from the keyboard, then keep your place: the next item, else the one before, else the parent.
  async function removeAndRefocus(path) {
    if (!(await remove(path))) return focusPath(path);
    await new Promise((done) => setTimeout(done)); // let the list redraw first
    const i = Number(path.split(".").pop());
    const up = parentOf(path);
    const at = (n) => (up ? `${up}.${n}` : String(n));
    focusPath(at(i)) || (i > 0 && focusPath(at(i - 1))) || (up && focusPath(up));
  }

  // Close the "add inside" box and go back to its interest.
  function closeAdd(path) {
    setOpenPath(null);
    setTimeout(() => focusPath(path));
  }

  // Keys on a selected interest (see Help.jsx).
  function onKey(e, path, item) {
    if (e.target !== e.currentTarget) return;
    const all = [...document.querySelectorAll(".items [data-path]")]; // visible items, top to bottom
    const here = all.findIndex((el) => el.dataset.path === path);
    const open = item.items.length > 0 && !collapsed.has(path);
    const keys = {
      ArrowDown: () => all[here + 1]?.focus(),
      ArrowUp: () => all[here - 1]?.focus(),
      ArrowRight: () => (item.items.length && !open ? expand(path) : open && focusPath(path + ".0")),
      ArrowLeft: () => (open ? toggle(path) : parentOf(path) && focusPath(parentOf(path))),
      Enter: () => openAdd(path),
      "+": () => openAdd(path),
      Delete: () => removeAndRefocus(path),
      Backspace: () => removeAndRefocus(path),
    };
    if (!keys[e.key]) return;
    e.preventDefault();
    keys[e.key]();
  }

  const ctx = { openPath, collapsed, toggle, openAdd, addInside, remove, closeAdd, onKey };
  return <Items items={interests} parent="" ctx={ctx} />;
}

function Items({ items, parent, ctx }) {
  return (
    <ul className="items">
      {items.map((it, i) => {
        const path = parent ? `${parent}.${i}` : String(i);
        return <Item key={path} item={it} path={path} ctx={ctx} />;
      })}
    </ul>
  );
}

function Item({ item: it, path, ctx }) {
  const shut = ctx.collapsed.has(path);
  const hasKids = it.items.length > 0;

  // Right-click an interest to open its "add inside" box (the + only shows once it has sub-items).
  function onContextMenu(e) {
    if (e.target.closest("form")) return; // keep the normal menu inside the text box
    e.preventDefault();
    e.stopPropagation(); // the innermost item wins
    ctx.openAdd(path);
  }

  return (
    <li title={`Right-click to add something inside ${it.name}`} onContextMenu={onContextMenu}>
      {hasKids
        ? <button className="toggle" title={shut ? "Expand" : "Collapse"} onClick={() => ctx.toggle(path)}>{shut ? "▸" : "▾"}</button>
        : <span className="leaf">·</span>}
      <span className="name" tabIndex={0} data-path={path} onKeyDown={(e) => ctx.onKey(e, path, it)}>{it.name}</span>
      {shut && <> <span className="count">({it.items.length})</span></>}
      {hasKids && <button title={`Add something inside ${it.name}`} onClick={() => ctx.openAdd(path, { toggleOff: true })}>+</button>}
      <button title="Remove" onClick={() => ctx.remove(path)}>×</button>
      {hasKids && !shut && <Items items={it.items} parent={path} ctx={ctx} />}
      {ctx.openPath === path && <AddInside name={it.name} onAdd={(name) => ctx.addInside(path, name)} onClose={() => ctx.closeAdd(path)} />}
    </li>
  );
}

function AddInside({ name, onAdd, onClose }) {
  const [value, setValue] = useState("");

  async function submit(e) {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    const input = e.target.querySelector("input");
    await onAdd(v);
    setValue("");
    input.focus();
  }

  return (
    <form onSubmit={submit}>
      <input
        autoFocus
        placeholder={`Add inside ${name}…`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } }}
      />{" "}
      <button>Add</button>
    </form>
  );
}
