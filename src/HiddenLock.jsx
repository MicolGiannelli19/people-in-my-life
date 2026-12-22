import { useEffect, useRef, useState } from "react";
import { request } from "./api.js";

// The hidden tab's password forms. Wrong passwords show inline, not as an alert.

// Set the password the first time (hasPassword false), or unlock the tab.
// `note` explains why it's showing, e.g. who is about to be hidden.
export function HiddenLock({ hasPassword, note, onUnlocked }) {
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [touchId, setTouchId] = useState(false); // can this Mac unlock with Touch ID? (desktop app only)
  const mounted = useRef(false);

  // Ask for a fingerprint as soon as the tab is opened. Not when a note shows: then the tab
  // locked itself, and a Touch ID window shouldn't pop up while you're away.
  useEffect(() => {
    mounted.current = true;
    if (hasPassword && window.touchId) {
      window.touchId.available().then((yes) => {
        if (!mounted.current || !yes) return;
        setTouchId(true);
        if (!note) unlockWithTouchId();
      });
    }
    return () => { mounted.current = false; };
  }, []);

  async function unlockWithTouchId() {
    setError("");
    const key = await window.touchId.unlock();
    if (key && mounted.current) onUnlocked(key); // ignored if you left the tab meanwhile
  }

  async function submit(e) {
    e.preventDefault();
    if (!password) return setError("Type a password.");
    if (!hasPassword && password !== repeat) return setError("The two passwords don't match.");
    const { ok, data } = await request("POST", hasPassword ? "/api/hidden/unlock" : "/api/hidden/password", { password });
    if (!ok) {
      setPassword("");
      return setError(data.error || "Something went wrong.");
    }
    onUnlocked(data.key);
  }

  return (
    <form className="lock" onSubmit={submit}>
      <h2>{hasPassword ? "Hidden people" : "Set a password for hidden people"}</h2>
      {note && <p>{note}</p>}
      <p>
        {hasPassword
          ? `Type the password${touchId ? " or use Touch ID" : ""} to see the people you've hidden.`
          : "People you hide only show up here, after you type this password. If you forget it, there's no way to get it back from the app (see Help)."}
      </p>
      <label>
        Password<br />
        <input type="password" id="hidden-password" autoFocus value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />
      </label>
      {!hasPassword && (
        <label>
          Type it again<br />
          <input type="password" value={repeat} onChange={(e) => { setRepeat(e.target.value); setError(""); }} />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button>{hasPassword ? "Unlock" : "Set password"}</button>
      {touchId && <>{" "}<button type="button" onClick={unlockWithTouchId}>Use Touch ID</button></>}
    </form>
  );
}

// Change the password; needs the current one. A collapsed box under the hidden tab's start page.
export function ChangePassword({ onChanged }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [message, setMessage] = useState(null); // { error, text }

  async function submit(e) {
    e.preventDefault();
    if (!password) return setMessage({ error: true, text: "Type a new password." });
    if (password !== repeat) return setMessage({ error: true, text: "The two new passwords don't match." });
    const { ok, data } = await request("POST", "/api/hidden/password", { current, password });
    if (!ok) return setMessage({ error: true, text: data.error || "Something went wrong." });
    onChanged(data.key);
    setCurrent(""); setPassword(""); setRepeat("");
    setMessage({ text: "Password changed." });
  }

  return (
    <details className="change-password">
      <summary>Change the password</summary>
      <form className="lock" onSubmit={submit}>
        <label>Current password<br /><input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
        <label>New password<br /><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <label>New password again<br /><input type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} /></label>
        {message && <p className={message.error ? "error" : "hint"}>{message.text}</p>}
        <button>Change password</button>
      </form>
    </details>
  );
}
