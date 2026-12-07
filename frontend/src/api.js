// One place that talks to the backend.
// Usage:  const data = await api("/api/donors");
//         await api("/api/auth/login", { method: "POST", body: { email, password } });
export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem("token");
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    // empty or non-JSON response
  }

  // Session expired, account deleted, or blocked by an admin: sign out everywhere
  const dead = response.status === 401 || (response.status === 403 && /blocked/i.test(data.message || ""));
  if (auth && token && dead && !path.includes("/login")) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("auth:expired"));
  }

  if (!response.ok || data.success === false) {
    const err = new Error(data.message || "Something went wrong. Please try again.");
    err.code = data.code;
    throw err;
  }
  return data;
}
