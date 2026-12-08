import { clearToken, getToken } from "./tokenStorage";
import { emitUnauthorized } from "./authEvents";

export async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (!API_BASE_URL) throw new Error("backend_not_connected");
  const token = await getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const finalInit: RequestInit = { ...init };
  if (Array.from(headers.keys()).length > 0) finalInit.headers = Object.fromEntries(headers.entries());
  const response = Object.keys(finalInit).length > 0 ? await fetch(`${API_BASE_URL}${path}`, finalInit) : await fetch(`${API_BASE_URL}${path}`);
  if (response.status === 401) {
    await clearToken();
    // Notify the app so it can clear the in-memory auth session. Without this
    // the store still holds accessToken/authUser, so the navigator never routes
    // back to the auth screen and every later call fails silently with a
    // tokenless 401 — the app looks hung. Decoupled via a handler so this
    // low-level fetch wrapper has no dependency on the store.
    emitUnauthorized();
    throw new Error("authentication_required");
  }
  return response;
}
