// Small fetch wrapper for the local JSON API in server.js.
export async function api(method, url, body, type = "application/json") {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": type } : {},
    body: body && type === "application/json" ? JSON.stringify(body) : body,
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || "Something went wrong");
    throw new Error(data.error);
  }
  return data;
}

export const photoUrl = (p) => (p.photo ? `/photos/${p.photo}?v=${encodeURIComponent(p.updatedAt)}` : null);
