const KNOWN_CODES: Record<string, string> = {
  email_already_registered: "That email is already in use. Try signing in instead.",
  username_already_registered: "That username is taken. Pick another one.",
  invalid_credentials: "Wrong email or password.",
  invalid_old_password: "Current password is wrong.",
  invalid_token: "Session expired. Please sign in again.",
  authentication_required: "Please sign in again.",
  email_invalid: "Please enter a valid email address.",
  password_too_short: "Password needs at least 8 characters.",
  password_too_long: "Password is too long (max 128 characters).",
  username_too_short: "Username needs at least 3 characters.",
  username_too_long: "Username is too long (max 40 characters).",
  display_name_too_short: "Display name can't be empty.",
  display_name_too_long: "Display name is too long (max 64 characters).",
};

const FIELD_LABELS: Record<string, string> = {
  email: "Email",
  username: "Username",
  password: "Password",
  display_name: "Display name",
  new_password: "New password",
  old_password: "Current password",
};

const GENERIC_FALLBACK = "Something went wrong. Try again.";

type RawError = {
  field?: string;
  pydanticType?: string;
  message?: string;
  raw: string;
};

export function humanizeAuthError(raw: string | undefined): string {
  if (!raw) return GENERIC_FALLBACK;
  const known = KNOWN_CODES[raw];
  if (known) return known;
  const parsed = parseFieldError(raw);
  if (parsed) {
    const explicit = translateFieldError(parsed);
    if (explicit) return explicit;
  }
  return GENERIC_FALLBACK;
}

function parseFieldError(raw: string): RawError | null {
  const match = raw.match(/^([a-z_]+):\s*(.+)$/);
  if (!match) return null;
  return { field: match[1], message: match[2], raw };
}

function translateFieldError({ field, message }: RawError): string | null {
  if (!field || !message) return null;
  const label = FIELD_LABELS[field];
  if (!label) return null;

  const lower = message.toLowerCase();

  if (field === "email" && (lower.includes("valid email") || lower.includes("email address"))) {
    return "Please enter a valid email address.";
  }
  const tooShort = lower.match(/at least (\d+) character/);
  if (tooShort) {
    return `${label} needs at least ${tooShort[1]} characters.`;
  }
  const tooLong = lower.match(/at most (\d+) character/);
  if (tooLong) {
    return `${label} is too long (max ${tooLong[1]} characters).`;
  }
  if (lower.includes("string should have")) {
    return `${label} doesn't meet the requirements.`;
  }
  if (lower.includes("missing") || lower.includes("required")) {
    return `${label} is required.`;
  }
  return `${label}: ${message}`;
}

// Password requirement helpers — shared between RegisterScreen + ProfileScreen
export const PASSWORD_RULES: Array<{ id: string; label: string; check: (value: string) => boolean }> = [
  { id: "min", label: "At least 8 characters", check: (v) => v.length >= 8 },
  { id: "max", label: "Under 128 characters", check: (v) => v.length <= 128 },
  { id: "mix", label: "A letter and a number help", check: (v) => /[a-zA-Z]/.test(v) && /\d/.test(v) },
];

export function passwordIsValid(value: string): boolean {
  return value.length >= 8 && value.length <= 128;
}
