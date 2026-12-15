import "server-only";
import { cookies } from "next/headers";

export type AdminLocale = "hu" | "sr" | "en";
export const ADMIN_LOCALE_COOKIE = "vlt_admin_locale";

/** Admin UI language: cookie, default Hungarian. */
export async function getAdminLocale(): Promise<AdminLocale> {
  const value = (await cookies()).get(ADMIN_LOCALE_COOKIE)?.value;
  return value === "sr" || value === "en" ? value : "hu";
}
