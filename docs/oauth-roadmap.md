# OAuth Sign-In Roadmap (Apple + Google)

**Status (2026-05-25):** Both backend and mobile are now production-ready
for OAuth. The remaining work is **provider-console setup** — registering
the bundle id with Apple Developer + Google Cloud, then flipping two env
flags. No further code changes needed.

**Backend modes (`OAUTH_VERIFY_MODE`):**

- `stub` (default): accepts tokens of the form `stub:<email>:<subject>` so
  the flow can be exercised on Web + Expo Go without provider keys.
- `prod`: validates id_tokens against Apple JWKS (RS256, audience =
  `APPLE_BUNDLE_IDS`) and Google's tokeninfo endpoint (audience =
  `GOOGLE_CLIENT_IDS`).

**Mobile modes (`EXPO_PUBLIC_OAUTH_MODE`):**

- not-set / anything else: synthetic stub tokens (works in Expo Go + Web).
- `prod`: real `expo-apple-authentication` on iOS, real `expo-auth-session`
  Google OIDC flow elsewhere. Requires `EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID`
  to be set for Google.

To go live: set up the provider consoles below, then in `.env`:

```
EXPO_PUBLIC_OAUTH_MODE=prod
EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID=...apps.googleusercontent.com
```

Backend env:

```
OAUTH_VERIFY_MODE=prod
APPLE_BUNDLE_IDS=com.runclaim.app
GOOGLE_CLIENT_IDS=...apps.googleusercontent.com
```

## Goal

Long-term, RunClaim users only sign in via Apple ID or Google. Email +
password stays around as a developer / beta-tester fallback but isn't
promoted in the UI. New installs should hit the SSO buttons first.

## Mobile (apps/mobile)

### Dependencies

- `expo-apple-authentication` — only ships on iOS. Hide the Apple
  button on Android + web at the component layer (Platform.OS check).
- `@react-native-google-signin/google-signin` for native, or
  `expo-auth-session` if we want a single cross-platform flow. The
  React Native Google sign-in module needs an iOS URL scheme +
  Android SHA-1 fingerprint per build.
- Both providers require a configured Bundle ID / package name; the
  current `app.json` is `runclaim` and that needs to be claimed in
  both Apple and Google consoles before tokens can be issued.

### Screens

- `AuthScreen` + `RegisterScreen` already render `SocialButtons` and
  call a single callback. Replace the "Coming soon" toast with the
  actual provider call:
  - Apple: `AppleAuthentication.signInAsync(...)` → resolves with an
    `identityToken` (JWT signed by Apple).
  - Google: `GoogleSignin.signIn()` → resolves with an `idToken`.
- On success, hand the token to the backend (see below). On failure,
  surface `humanizeAuthError` like the email flow does.

### app.json

- `ios.usesAppleSignIn: true` for the Apple side.
- Google needs `expo.scheme` + iOS URL scheme matching the reversed
  client ID; Android needs `googleServicesFile` once a Firebase
  project (or pure OAuth client) is in place.

## Backend (services/api/app)

### New endpoints

- `POST /auth/apple`:
  - Body: `{ identity_token: string }`.
  - Verify the JWT against Apple's JWKS endpoint
    (https://appleid.apple.com/auth/keys), checking issuer, audience
    (== Bundle ID), expiry, and nonce if we mint one.
  - Pull `sub` (Apple user ID) + `email` (only sent on first sign-in).
  - Upsert a `User` row keyed by `apple_sub`, returning the standard
    `TokenResponse`.
- `POST /auth/google`:
  - Body: `{ id_token: string }`.
  - Verify against Google's JWKS at
    https://www.googleapis.com/oauth2/v3/certs, audience == OAuth
    client ID. Pull `sub`, `email`, `name`, `picture`.
  - Upsert a `User` row keyed by `google_sub`.
- Both endpoints should be rate-limited per IP to slow credential
  stuffing against the verify path (the JWT crypto is cheap, but the
  surface is public).

### Schema

Migration `0005_user_oauth_links` adds:

- `users.apple_sub` (String, nullable, unique).
- `users.google_sub` (String, nullable, unique).
- Indexes on both.

`User.email` / `User.username` stay required for legacy accounts;
OAuth-only accounts get an auto-generated username on first sign-in
and a placeholder email if the provider doesn't share one (Apple lets
users hide their address — store the relay address verbatim).

### Linking

If a user signs in via Apple with an email that already maps to an
email-password account, we link the two (set `apple_sub` on the
existing row) instead of creating a duplicate. Same for Google.

## Mobile config matrix

| Surface | Apple button | Google button |
| --- | --- | --- |
| iOS (TestFlight / App Store) | visible, native flow | visible, native flow |
| Android (Google Play) | hidden | visible, native flow |
| Web (expo start --web) | hidden | visible, web OAuth via expo-auth-session |

Hiding is a `Platform.OS` check on the Apple side; Google's web flow
needs the `redirectUri` + the OAuth client to be configured for the
hosting origin (localhost in dev, our deployed host in prod).

## Documents to update once it lands

- `README.md` — mention the SSO flows in the Auth section.
- `docs/auth.md` — extend with the JWT verification details.
- `docs/api.md` — document the two new endpoints with request /
  response samples.

## Out of scope until OAuth is in

- Tearing out email/password sign-in. We keep it around for beta
  testing and for users whose accounts predate the SSO switch.
- Apple's "Sign in with Apple"-required app-store policy enforcement
  (we'll need it once the iOS app actually ships).
