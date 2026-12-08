import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as AuthSession from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import type { AuthResponse } from "../types/auth";
import { authFetch } from "./authFetch";
import { saveToken } from "./tokenStorage";

WebBrowser.maybeCompleteAuthSession();

export type OAuthProvider = "apple" | "google";

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID;
const USE_PRODUCTION_OAUTH = process.env.EXPO_PUBLIC_OAUTH_MODE === "prod";

// Hands a provider-issued id_token to the backend and returns the resulting
// session. Two code paths:
//
// - USE_PRODUCTION_OAUTH=false (default): builds a stub `stub:email:subject`
//   token. The backend in OAUTH_VERIFY_MODE=stub accepts it. Lets us iterate
//   on the UX without Apple Developer Account / Google OAuth client.
//
// - USE_PRODUCTION_OAUTH=true: invokes the real provider SDK. iOS uses
//   expo-apple-authentication; everywhere else uses expo-auth-session with
//   the Google OIDC endpoint. The backend must be flipped to
//   OAUTH_VERIFY_MODE=prod at the same time.
export async function oauthLogin(provider: OAuthProvider, idToken: string): Promise<AuthResponse> {
  const response = await authFetch(`/auth/oauth/${provider}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: idToken }),
  });
  if (!response.ok) throw new Error(await readError(response));
  const body = (await response.json()) as AuthResponse;
  await saveToken(body.access_token);
  return body;
}

export async function signInWithApple(): Promise<AuthResponse> {
  if (USE_PRODUCTION_OAUTH && Platform.OS === "ios") {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) {
      throw new Error("apple_no_identity_token");
    }
    return oauthLogin("apple", credential.identityToken);
  }
  // Web / Android / dev: stub fallback. The backend in OAUTH_VERIFY_MODE=stub
  // accepts these synthetic tokens so the full flow exercises end-to-end.
  return oauthLogin("apple", buildStubToken(deriveDevEmail("apple"), "apple-stub-dev"));
}

export async function signInWithGoogle(): Promise<AuthResponse> {
  if (USE_PRODUCTION_OAUTH && GOOGLE_CLIENT_ID) {
    const discovery = await AuthSession.fetchDiscoveryAsync("https://accounts.google.com");
    const redirectUri = AuthSession.makeRedirectUri({ scheme: "runclaim", path: "oauth-callback" });
    const request = new AuthSession.AuthRequest({
      clientId: GOOGLE_CLIENT_ID,
      scopes: ["openid", "email", "profile"],
      redirectUri,
      responseType: AuthSession.ResponseType.IdToken,
      extraParams: { nonce: await randomNonce() },
    });
    const result = await request.promptAsync(discovery);
    if (result.type !== "success" || !result.params.id_token) {
      throw new Error("google_oauth_cancelled");
    }
    return oauthLogin("google", result.params.id_token);
  }
  return oauthLogin("google", buildStubToken(deriveDevEmail("google"), "google-stub-dev"));
}

async function randomNonce(): Promise<string> {
  // 16 random bytes hex = 32 chars; cheap enough that we don't depend on
  // expo-crypto for a single-shot value.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function buildStubToken(email: string, subject: string): string {
  return `stub:${email}:${subject}`;
}

function deriveDevEmail(provider: OAuthProvider): string {
  return `${provider}-dev@example.com`;
}

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json();
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
  } catch {
    /* fall through */
  }
  return `oauth_failed_${response.status}`;
}
