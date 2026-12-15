/** Sends booking notifications (confirmation / reschedule / cancellation / reminder). Never throws. */
import { createTranslator } from "next-intl";
import { buildIcs } from "@/lib/booking/ics";
import { l10n } from "@/lib/booking/format";
import type { PublicBooking } from "@/lib/booking/public-types";
import { bookPath, managePath } from "@/lib/booking/urls";
import { renderBookingEmail, type BookingEmailKind } from "./templates";
import { sendEmail, type SendResult } from "./send";
import hu from "../../../messages/hu/booking.json";
import sr from "../../../messages/sr/booking.json";
import en from "../../../messages/en/booking.json";

const MESSAGES = { hu, sr, en } as const;

export function icsForBooking(booking: PublicBooking, uid: string, origin: string, manageToken?: string): string {
  const t = createTranslator({ locale: booking.locale, messages: MESSAGES[booking.locale] as unknown as Record<string, unknown>, namespace: "email" as never }) as unknown as (
    key: string,
    values?: Record<string, string>,
  ) => string;
  const services = booking.services.map((s) => l10n(s.name, booking.locale)).join(", ");
  return buildIcs({
    uid: `${uid}@valentino-subotica`,
    start: new Date(booking.startsAt),
    end: new Date(booking.endsAt),
    summary: t("icsTitle", { services }),
    description: [`${t("labels.staff")}: ${l10n(booking.staff.name, booking.locale)}`, manageToken ? `${t("manage")}: ${origin}${managePath(booking.locale, manageToken)}` : ""]
      .filter(Boolean)
      .join("\n"),
    cancelled: booking.status === "cancelled",
    url: manageToken ? `${origin}${managePath(booking.locale, manageToken)}` : undefined,
  });
}

export async function sendBookingEmail(
  kind: BookingEmailKind,
  payload: { to: string | null; booking: PublicBooking; manageToken: string; uid: string },
  origin: string,
): Promise<SendResult | null> {
  if (!payload.to) return null;
  try {
    const { booking, manageToken } = payload;
    const rendered = renderBookingEmail(kind, booking, {
      manageUrl: `${origin}${managePath(booking.locale, manageToken)}`,
      bookUrl: `${origin}${bookPath(booking.locale)}`,
    });
    const ics = kind === "reminder" ? null : icsForBooking(booking, payload.uid, origin, manageToken);
    return await sendEmail({
      to: payload.to,
      ...rendered,
      attachments: ics ? [{ filename: "valentino.ics", content: Buffer.from(ics, "utf8").toString("base64"), contentType: "text/calendar; charset=utf-8" }] : undefined,
      idempotencyKey: `${kind}:${payload.uid}:${booking.startsAt}:${booking.status}`,
    });
  } catch (error) {
    console.error(`[email] ${kind} failed:`, error);
    return null;
  }
}
