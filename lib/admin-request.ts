import { cookies } from "next/headers";
import { ADMIN_COOKIE_NAME, isValidAdminCookie } from "@/lib/admin-auth";

/**
 * `proxy.ts` only guards `/admin/*` pages, not API routes, so every admin API
 * route checks the same session cookie itself.
 */
export async function isAdminRequest(): Promise<boolean> {
  const store = await cookies();
  return isValidAdminCookie(store.get(ADMIN_COOKIE_NAME)?.value);
}
