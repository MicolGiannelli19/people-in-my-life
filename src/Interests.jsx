import { useState } from "react";

// Interests are nested: each item has a name and its own items.
// A path like "0.2" means: 3rd item inside the 1st top-level item.

// Returns [the list holding the item at path, its index in that list].
function locate(tree, path) {
  const idx = path.split(".").map(Number);
  let list = tree;
  for (const i of idx.slice(0, -1)) list = list[i].items;
  return [list, idx[idx.length - 1]];
}

export default function Interests({ interests, onChange }) {
  const [openPath, setOpenPath] = useState(null); // which item shows its "add inside" box
  const [collapsed, setCollapsed] = useState(() => new Set()); // paths whose sub-items are hidden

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
    list[i].items.push({ name, items: [] });
    return onChange(tree);
  }

  function remove(path) {
    const tree = structuredClone(interests);
    const [list, i] = locate(tree, path);
    if (list[i].items.length && !confirm(`Remove ${list[i].name} and everything inside it?`)) return;
    list.splice(i, 1);
    setOpenPath(null);
    setCollapsed(new Set()); // paths shift after a removal
    onChange(tree);
  }

  const ctx = { openPath, collapsed, toggle, openAdd, addInside, remove };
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
      <span>{it.name}</span>
      {shut && <> <span className="count">({it.items.length})</span></>}
      {hasKids && <button title={`Add something inside ${it.name}`} onClick={() => ctx.openAdd(path, { toggleOff: true })}>+</button>}
      <button title="Remove" onClick={() => ctx.remove(path)}>×</button>
      {hasKids && !shut && <Items items={it.items} parent={path} ctx={ctx} />}
      {ctx.openPath === path && <AddInside name={it.name} onAdd={(name) => ctx.addInside(path, name)} />}
    </li>
  );
}

function AddInside({ name, onAdd }) {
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
      <input autoFocus placeholder={`Add inside ${name}…`} value={value} onChange={(e) => setValue(e.target.value)} />{" "}
      <button>Add</button>
    </form>
  );
}
