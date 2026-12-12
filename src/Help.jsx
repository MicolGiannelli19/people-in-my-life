import { forwardRef } from "react";

// The shortcuts, shown in the Help window. Keep in step with the handlers in
// App.jsx (anywhere), Profile.jsx (memories, name) and Interests.jsx (tree).
const SHORTCUTS = [
  ["Anywhere, even while typing in a box", [
    ["⌘ /", "Open or close this help"],
    ["⌘ N", "Add someone new"],
    ["⌘ J / ⌘ K", "Next / previous person"],
    ["⌘ E", "Edit the name"],
    ["⌘ P", "Add or change the photo"],
    ["⌘ I", "Add an interest"],
    ["⇧ ⌘ I", "Go to the interests list"],
    ["⌘ D", "Add a thing we did together"],
    ["⇧ ⌘ D", "Go to the things we did together"],
    ["⌘ B", "Add an idea to the to-do list"],
    ["⇧ ⌘ B", "Go to the ideas list"],
    ["⌘ ⌫", "Delete this person (asks first; not while typing in a box)"],
  ]],
  ["In a text box", [
    ["Enter", "Add or save"],
    ["⌘ Enter", "Add the memory (Enter alone starts a new line)"],
    ["Esc", "Leave the box (the name goes back to how it was)"],
  ]],
  ["In the interests list", [
    ["↑ / ↓", "Move up / down"],
    ["→", "Open an interest, or go into it"],
    ["←", "Close an interest, or go up to the one it's in"],
    ["Enter or +", "Add something inside"],
    ["Delete", "Remove it (asks first if it has things inside)"],
  ]],
  ["In the things we did together", [
    ["↑ / ↓", "Move up / down"],
    ["Delete", "Remove it"],
  ]],
  ["In the ideas list", [
    ["↑ / ↓", "Move up / down"],
    ["Space", "Tick it off, or untick it"],
    ["Delete", "Remove it"],
  ]],
];

const Help = forwardRef(function Help(_, ref) {
  return (
    <dialog id="help" ref={ref}>
      <h1>
        Help
        <form method="dialog"><button autoFocus>Close</button></form>
      </h1>
      <div className="help-body">
        <p>
          Keep notes about the people in your life: what they're into, things you did together, and a photo.
          Everything stays on this computer.
        </p>
        <ul>
          <li>Add someone with the box at the top left, then pick them in the list.</li>
          <li>Click a photo to change it.</li>
          <li>Click the name to rename. The change saves when you leave the box.</li>
          <li>Right-click an interest, or press <kbd>+</kbd> next to it, to add something inside it (for example Music → Radiohead → Karma Police).</li>
          <li>The mind map draws itself from the interests and the things you did together.</li>
          <li>Ideas is a to-do list for brainstorming (gifts, plans, things to ask). It stays out of the mind map.</li>
        </ul>

        <h2>Keyboard shortcuts</h2>
        {SHORTCUTS.map(([group, rows]) => (
          <table key={group}>
            <caption>{group}</caption>
            <tbody>
              {rows.map(([keys, what]) => (
                <tr key={keys}>
                  <td>{keys.split(" / ").map((k, i) => <span key={k}>{i > 0 && " / "}<kbd>{k}</kbd></span>)}</td>
                  <td>{what}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}

      </div>
    </dialog>
  );
});

export default Help;
