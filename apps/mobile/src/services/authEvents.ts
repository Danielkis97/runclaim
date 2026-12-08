// Decouples the low-level fetch wrapper from the auth store. `authFetch` emits
// on a 401; the app (AppNavigator) registers a handler that clears the auth
// session. Keeping this indirection avoids a userStore <-> authApi <-> authFetch
// import cycle and keeps authFetch free of store/persistence side effects.

type UnauthorizedHandler = () => void;

let handler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(fn: UnauthorizedHandler | null): void {
  handler = fn;
}

export function emitUnauthorized(): void {
  handler?.();
}
