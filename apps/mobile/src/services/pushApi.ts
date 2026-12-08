import { Platform } from "react-native";
import { authFetch } from "./authFetch";

let lastRegisteredToken: string | null = null;

export async function registerPushToken(expoToken: string): Promise<void> {
  // Skip the round-trip when the backend already knows this token. The app
  // calls registerPushToken on every cold-start, so most of the time this
  // returns immediately without hitting the API.
  if (lastRegisteredToken === expoToken) return;
  const response = await authFetch("/notifications/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expo_token: expoToken, platform: Platform.OS }),
  });
  if (response.status !== 204 && !response.ok) throw new Error(`register_push_failed_${response.status}`);
  lastRegisteredToken = expoToken;
}

export async function unregisterPushToken(expoToken: string): Promise<void> {
  await authFetch("/notifications/unregister", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expo_token: expoToken }),
  });
  if (lastRegisteredToken === expoToken) lastRegisteredToken = null;
}
