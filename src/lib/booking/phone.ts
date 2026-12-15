/**
 * Phone normalisation to E.164 for a salon in Subotica, Serbia.
 *
 * Accepted (spaces, dashes, dots, slashes and parentheses are ignored):
 *  - International: +381 64 123 4567, 00381641234567, +36 30 123 4567, +43 …, any +CC with 8–15 digits
 *  - Serbian national: 064 123 4567, 024 554 992 (trunk prefix 0 → +381)
 *  - Hungarian national mobile: 06 30 123 4567 (Hungarian trunk "06" + 20/30/31/50/70 + 7 digits → +36)
 *  - Country code typed without "+": 381641234567, 36301234567
 *  - Serbian mobile without trunk 0: 641234567 → +381641234567
 */

export type PhoneResult = { ok: true; e164: string } | { ok: false; reason: "empty" | "invalid" };

const SR_NSN = /^[1-9]\d{7,9}$/; // 8–10 digits after +381
const HU_NSN = /^[1-9]\d{7,8}$/; // 8–9 digits after +36
const HU_MOBILE = /^(20|30|31|50|70)\d{7}$/;

export function normalizePhone(input: string): PhoneResult {
  const trimmed = (input ?? "").trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  if (/[^\d\s+\-./()]/.test(trimmed)) return { ok: false, reason: "invalid" };
  let s = trimmed.replace(/[\s\-./()]/g, "");
  if (s.indexOf("+") > 0 || (s.match(/\+/g)?.length ?? 0) > 1) return { ok: false, reason: "invalid" };

  if (s.startsWith("00")) s = "+" + s.slice(2);

  if (s.startsWith("+")) return validateInternational(s.slice(1));

  // Hungarian domestic format "06 30 123 4567" (11 digits) — longer than any Serbian national number.
  if (s.length === 11 && s.startsWith("06") && HU_MOBILE.test(s.slice(2))) return { ok: true, e164: "+36" + s.slice(2) };

  if (s.startsWith("0")) {
    const nsn = s.slice(1);
    return SR_NSN.test(nsn) ? { ok: true, e164: "+381" + nsn } : { ok: false, reason: "invalid" };
  }

  if (s.startsWith("381") && SR_NSN.test(s.slice(3))) return { ok: true, e164: "+" + s };
  if (s.startsWith("36") && s.length === 11 && HU_NSN.test(s.slice(2))) return { ok: true, e164: "+" + s };

  // Serbian mobile typed without the trunk zero.
  if (/^6\d{7,8}$/.test(s)) return { ok: true, e164: "+381" + s };

  return { ok: false, reason: "invalid" };
}

function validateInternational(digits: string): PhoneResult {
  if (!/^[1-9]\d{7,14}$/.test(digits)) return { ok: false, reason: "invalid" };
  if (digits.startsWith("381")) {
    const nsn = digits.slice(3).replace(/^0/, ""); // tolerate "+381 064 …"
    return SR_NSN.test(nsn) ? { ok: true, e164: "+381" + nsn } : { ok: false, reason: "invalid" };
  }
  if (digits.startsWith("36")) {
    let nsn = digits.slice(2);
    if (nsn.length === 11 && nsn.startsWith("06")) nsn = nsn.slice(2); // tolerate "+36 06 30 …"
    return HU_NSN.test(nsn) ? { ok: true, e164: "+36" + nsn } : { ok: false, reason: "invalid" };
  }
  return { ok: true, e164: "+" + digits };
}

/** Human-friendly display of an E.164 number (Serbian and Hungarian numbers grouped, others as-is). */
export function formatPhone(e164: string): string {
  if (e164.startsWith("+381")) {
    const nsn = e164.slice(4);
    if (nsn.startsWith("6")) return `+381 ${nsn.slice(0, 2)} ${nsn.slice(2, 5)} ${nsn.slice(5)}`.trim();
    return `+381 ${nsn.slice(0, 2)} ${nsn.slice(2)}`;
  }
  if (e164.startsWith("+36")) {
    const nsn = e164.slice(3);
    return `+36 ${nsn.slice(0, 2)} ${nsn.slice(2, 5)} ${nsn.slice(5)}`.trim();
  }
  return e164;
}
