/**
 * Admin gate shared by `proxy.ts` (pages), `lib/admin-request.ts` (API routes)
 * and `lib/admin-actions.ts` (login/logout).
 *
 * The password comes from the `ADMIN_PASSWORD` environment variable and never
 * appears in source, in responses or in the browser. The cookie does not hold
 * the password either: it holds a SHA-256 derived session token, so a leaked
 * cookie does not reveal the password.
 *
 * Fails closed: with no `ADMIN_PASSWORD` configured, nobody can sign in.
 */
export const ADMIN_COOKIE_NAME = "admin_auth";

function configuredPassword(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  return password && password.length > 0 ? password : null;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Session token to store in the cookie after a successful login. */
export async function adminSessionToken(): Promise<string | null> {
  const password = configuredPassword();
  return password ? sha256Hex(`admin-session:${password}`) : null;
}

export async function isValidAdminPassword(input: unknown): Promise<boolean> {
  const password = configuredPassword();
  if (!password || typeof input !== "string") return false;
  const [a, b] = await Promise.all([sha256Hex(input), sha256Hex(password)]);
  return safeEqual(a, b);
}

export async function isValidAdminCookie(
  value: string | undefined,
): Promise<boolean> {
  const expected = await adminSessionToken();
  return Boolean(expected && value && safeEqual(value, expected));
}
