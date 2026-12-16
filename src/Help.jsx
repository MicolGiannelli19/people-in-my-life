import { forwardRef } from "react";

// The shortcuts, shown in the Help window. Keep in step with the handlers in
// App.jsx (anywhere), Profile.jsx (memories, name) and Interests.jsx (tree).
const SHORTCUTS = [
  ["Anywhere, even while typing in a box", [
    ["⌘ /", "Open or close this help"],
    ["⌘ N", "Add someone new (opens the + box)"],
    ["⌘ F", "Search people by name"],
    ["⌘ J / ⌘ K", "Next / previous person"],
    ["⌘ E", "Edit the name"],
    ["⌘ P", "Add photos"],
    ["⇧ ⌘ P", "Open the photos big, to flick through and edit them"],
    ["⇧ ⌘ H", "Hide this person, or unhide them in the Hidden tab"],
    ["⌘ T", "Switch between the People and Hidden tabs"],
    ["⌘ I", "Add an interest"],
    ["⇧ ⌘ I", "Go to the interest you added last"],
    ["⌘ D", "Add a thing we did together"],
    ["⇧ ⌘ D", "Go to the things we did together"],
    ["⌘ B", "Add an idea to the to-do list"],
    ["⇧ ⌘ B", "Go to the ideas list"],
    ["⌘ 1 / ⌘ 2 / ⌘ 3 / ⌘ 4", "Collapse or expand Mind map / Interests / Things we did together / Ideas"],
    ["⌘ ⌫", "Delete this person (asks first; not while typing in a box)"],
  ]],
  ["In a text box", [
    ["Enter", "Add or save"],
    ["⌘ Enter", "Add the memory (Enter alone starts a new line)"],
    ["Esc", "Leave the box (the name goes back to how it was)"],
  ]],
  ["In the search box and the people list", [
    ["Enter", "Open the top match, or the person selected"],
    ["↑ / ↓", "Move between the search box and the people it found"],
    ["Esc", "Clear the search"],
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
  ["In the big photo window", [
    ["← / →", "Previous / next photo"],
    ["P", "Make this photo the profile picture"],
    ["E", "Crop or rotate this photo"],
    ["Delete", "Remove this photo (asks first)"],
    ["⌘ P", "Add photos"],
    ["Esc", "Close"],
  ]],
  ["In the crop window (when adding or editing a photo)", [
    ["Enter", "Use the cropped photo"],
    ["Esc", "Skip this photo"],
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
          <li>Press <kbd>+</kbd> at the top left to add someone, then pick them in the list.</li>
          <li>Type in the search box above the list to find someone, then press Enter to open them.</li>
          <li>A person can have several photos. Use ‹ › under their photo to flick through them, or click it to see it bigger. There you can add photos (pick several at once), crop or rotate one with Edit…, make one the profile picture, or remove one. New photos open in a crop window first, where you can also rotate them. ← and → flick through them there too.</li>
          <li>Click a section's heading (Interests, Ideas…) to collapse or expand it.</li>
          <li>Click the name to rename. The change saves when you leave the box.</li>
          <li>Right-click an interest, or press <kbd>+</kbd> next to it, to add something inside it (for example Music → Radiohead → Karma Police).</li>
          <li>The mind map draws itself from the interests and the things you did together.</li>
          <li>Ideas is a to-do list for brainstorming (gifts, plans, things to ask). It stays out of the mind map.</li>
          <li>Press <b>Hide</b> at the bottom of someone's page to move them to the <b>Hidden</b> tab, which needs a password. The first time, you set the password. Open them there and press <b>Unhide</b> to move them back.</li>
          <li>In the Mac app you can open the Hidden tab with Touch ID instead of the password, if your Mac has it. Any fingerprint set up for your Mac account works.</li>
          <li>The Hidden tab locks again when you go back to People, press Lock, quit the app, or after 3 minutes without activity. If you forget the password, quit the app and delete <code>settings.json</code> in the data folder, then set a new one. Your hidden people stay hidden.</li>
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
