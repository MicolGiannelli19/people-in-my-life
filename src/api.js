// Small fetch wrapper for the local JSON API in server.js.

// The hidden tab's unlock key, from the server. Kept only in memory, so a reload locks the tab.
let unlockKey = null;
export const setUnlockKey = (key) => { unlockKey = key; };

// Returns { ok, status, data } and never shows an alert.
export async function request(method, url, body, type = "application/json") {
  const headers = body ? { "Content-Type": type } : {};
  if (unlockKey) headers["X-Unlock"] = unlockKey;
  const res = await fetch(url, {
    method,
    headers,
    body: body && type === "application/json" ? JSON.stringify(body) : body,
  });
  return { ok: res.ok, status: res.status, data: await res.json() };
}

// Like request(), but shows an alert and throws when something goes wrong.
export async function api(method, url, body, type) {
  const { ok, data } = await request(method, url, body, type);
  if (!ok) {
    alert(data.error || "Something went wrong");
    throw new Error(data.error);
  }
  return data;
}

// The URL of one of a person's photo files; photoUrl(p) is their profile picture.
// Hidden people's photos need the unlock key too; an <img> can't send headers, so it goes in the URL.
export const photoFileUrl = (p, file) => {
  const key = p.hidden && unlockKey ? `&key=${unlockKey}` : "";
  return `/photos/${file}?v=${encodeURIComponent(p.updatedAt)}${key}`;
};
export const photoUrl = (p) => (p.photo ? photoFileUrl(p, p.photo) : null);
export const photosOf = (p) => p.photos || (p.photo ? [p.photo] : []);
