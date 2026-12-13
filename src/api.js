async function request(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => request("/api/health"),
  getMe: () => request("/api/auth/me"),
  login: (username, password) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),
  register: (payload) =>
    request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  logout: () => request("/api/auth/logout", { method: "POST" }),
  listMembers: () => request("/api/members"),
  updateMember: (id, payload) =>
    request(`/api/members/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  listConnections: () => request("/api/connections"),
  requestConnection: (targetId) =>
    request("/api/connections/request", {
      method: "POST",
      body: JSON.stringify({ targetId }),
    }),
  actOnConnection: (connectionId, action) =>
    request(`/api/connections/${encodeURIComponent(connectionId)}/action`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  actOnLinkSharing: (connectionId, action) =>
    request(`/api/connections/${encodeURIComponent(connectionId)}/link-sharing`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
};
