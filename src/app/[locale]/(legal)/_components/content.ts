/**
 * Structure + parameters of the legal documents. Copy lives in messages/<locale>/legal.json.
 * Numbers that appear in the text come from code, so the copy and the booking engine cannot drift apart.
 */
import { routing } from "@/i18n/routing";
import { BOOKING_RULES } from "@/lib/booking/config";

export type LegalDoc = "privacy" | "cookies" | "terms";

/** Date shown as "Last updated". Bump when the text changes materially. */
export const LEGAL_LAST_UPDATED = "2026-12-15";

export const SECTIONS: Record<LegalDoc, readonly string[]> = {
  privacy: [
    "controller",
    "scope",
    "data",
    "technical",
    "purposes",
    "recipients",
    "transfers",
    "retention",
    "rights",
    "complaint",
    "security",
    "others",
    "changes",
  ],
  cookies: ["what", "list", "consent", "thirdParty", "storage", "control", "changes"],
  terms: [
    "scope",
    "how",
    "prices",
    "consultation",
    "cancel",
    "late",
    "noShow",
    "salon",
    "data",
    "complaints",
    "law",
  ],
};

export const LEGAL_PARAMS = {
  /** Proposed retention for bookings/customer records after the last appointment (owner to approve). */
  months: 24,
  /** Free online cancel/reschedule window — the booking engine's own setting. */
  hours: BOOKING_RULES.cancelWindowHours,
  /** Lateness tolerance before a service may be shortened (proposal, owner to approve). */
  minutes: 15,
};

const localeCookie = routing.localeCookie;
/** Cookies the site can set. `name: null` = not final yet → rendered as "to be confirmed". */
export const COOKIES: { id: "locale" | "staff"; name: string | null }[] = [
  { id: "locale", name: localeCookie && typeof localeCookie === "object" && localeCookie.name ? localeCookie.name : "NEXT_LOCALE" },
  // Staff session cookie name is defined by the booking/admin auth module (src/lib/auth) — fill in when final.
  { id: "staff", name: null },
];

export const RELATED: Record<LegalDoc, LegalDoc[]> = {
  privacy: ["cookies", "terms"],
  cookies: ["privacy", "terms"],
  terms: ["privacy", "cookies"],
};
