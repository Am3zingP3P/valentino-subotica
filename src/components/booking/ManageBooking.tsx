"use client";

import "./booking.css";
import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import * as Dialog from "@radix-ui/react-dialog";
import { Link } from "@/i18n/navigation";
import { salon } from "@/content/salon";
import { BOOKING_RULES } from "@/lib/booking/config";
import { cancelBookingAction, rescheduleBookingAction } from "@/lib/booking/actions";
import { formatDateLong, formatDateShort, formatInstant } from "@/lib/booking/format";
import type { ManageResult, PublicBooking, SlotSuggestion } from "@/lib/booking/public-types";
import { icsPath } from "@/lib/booking/urls";
import { DemoNotice } from "./DemoNotice";
import "@fontsource-variable/jetbrains-mono/wght.css";
import { AlertIcon, ArrowIcon, CalendarGlyph, PhoneGlyph, useLoc } from "./bits";
import { DateTimePicker } from "./DateTimePicker";
import { BookingDetailsList, VisitBlock } from "./Outcome";

export function ManageBooking({ initial, token, demo = false }: { initial: PublicBooking; token: string; demo?: boolean }) {
  const t = useTranslations("booking.manage");
  const te = useTranslations("booking.errors");
  const locale = useLoc();
  const [booking, setBooking] = useState(initial);
  const [busy, setBusy] = useState<"cancel" | "reschedule" | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [pick, setPick] = useState<{ date: string | null; time: string | null }>({ date: null, time: null });
  const [alternatives, setAlternatives] = useState<SlotSuggestion[] | null>(null);
  const phone = salon.phone;

  const errorText = (r: Exclude<ManageResult, { ok: true }>) => {
    switch (r.code) {
      case "too_late":
        return t("tooLate", { hours: BOOKING_RULES.cancelWindowHours, phone: phone.display });
      case "not_active":
        return t("inactive");
      case "not_reschedulable":
        return t("notReschedulable", { phone: phone.display });
      case "rate_limited":
        return te("rate_limited", { phone: phone.display });
      case "slot_taken":
        return r.alternatives.length ? te("slot_taken") : te("slot_taken_none");
      default:
        return te("generic", { phone: phone.display });
    }
  };

  const cancel = async () => {
    setBusy("cancel");
    setMessage(null);
    try {
      const r = await cancelBookingAction(token);
      if (r.ok) {
        setBooking(r.booking);
        setMessage({ kind: "success", text: t("cancelled") });
        setRescheduling(false);
      } else setMessage({ kind: "error", text: errorText(r) });
    } catch {
      setMessage({ kind: "error", text: te("network") });
    }
    setBusy(null);
    setConfirmOpen(false);
  };

  const reschedule = async () => {
    if (!pick.date || !pick.time) return;
    setBusy("reschedule");
    setMessage(null);
    try {
      const r = await rescheduleBookingAction(token, { date: pick.date, time: pick.time });
      if (r.ok) {
        setBooking(r.booking);
        setRescheduling(false);
        setAlternatives(null);
        setPick({ date: null, time: null });
        setMessage({ kind: "success", text: t("rescheduled") });
      } else {
        if (r.code === "slot_taken") {
          setAlternatives(r.alternatives);
          setPick((p) => ({ ...p, time: null }));
        }
        setMessage({ kind: "error", text: errorText(r) });
      }
    } catch {
      setMessage({ kind: "error", text: te("network") });
    }
    setBusy(null);
  };

  const onPick = useCallback((date: string | null, time: string | null) => setPick({ date, time }), []);
  const active = booking.status === "booked" || booking.status === "confirmed";

  return (
    <section className="bk" data-header="cream">
      <div className="bk-wrap">
        {demo ? <DemoNotice /> : null}
        <div className="bk-done">
          <p className="bk-eyebrow">
            <span className="bk-dot" aria-hidden="true" />
            {t("eyebrow")}
          </p>
          <h1 className="bk-title">{t("title")}</h1>
          <p>
            <span className="bk-status" data-status={booking.status} data-testid="manage-status">
              {t(`status.${booking.status}`)}
            </span>
          </p>
          <div className="bk-mt">
            <BookingDetailsList booking={booking} />
          </div>

          <div aria-live="polite">
            {message ? (
              <div className={`bk-alert bk-mt ${message.kind === "success" ? "bk-alert--success" : "bk-alert--error"}`} role={message.kind === "error" ? "alert" : "status"}>
                <p className="bk-alert-line">
                  {message.kind === "error" ? <AlertIcon /> : null} {message.text}
                </p>
                {alternatives?.length ? (
                  <div className="bk-alert-actions">
                    {alternatives.map((a) => (
                      <button key={a.start} type="button" className="bk-chip" onClick={() => setPick({ date: a.date, time: a.time })}>
                        {formatDateShort(a.date, locale)} · {a.time}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {active && booking.canChange ? (
            <>
              <p className="bk-note">{t("deadline", { deadline: formatInstant(booking.changeDeadline, locale, { dateStyle: "full", timeStyle: "short" }) })}</p>
              {rescheduling ? (
                <div className="bk-mt-xl">
                  <h2 className="bk-h2">{t("rescheduleHeading")}</h2>
                  {!booking.anyStaff ? <p className="bk-hint">{t("rescheduleSameStaff")}</p> : null}
                  <div className="bk-mt">
                    <DateTimePicker source={{ kind: "token", token }} date={pick.date ?? booking.date} time={pick.time} onSelect={onPick} />
                  </div>
                  <div className="bk-actions">
                    <button type="button" className="bk-btn bk-btn--primary" disabled={!pick.date || !pick.time || busy !== null} onClick={reschedule} aria-busy={busy === "reschedule"}>
                      {busy === "reschedule"
                        ? t("rescheduling")
                        : pick.date && pick.time
                          ? t("rescheduleConfirm", { date: formatDateLong(pick.date, locale), time: pick.time })
                          : t("rescheduleHeading")}
                    </button>
                    <button type="button" className="bk-btn bk-btn--secondary" onClick={() => setRescheduling(false)}>
                      {t("closeReschedule")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bk-actions">
                  <button type="button" className="bk-btn bk-btn--primary" onClick={() => { setRescheduling(true); setMessage(null); }}>
                    {t("reschedule")}
                  </button>
                  <a className="bk-btn bk-btn--secondary" href={icsPath(token)} download>
                    <CalendarGlyph /> {t("addToCalendar")}
                  </a>
                  <Dialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
                    <Dialog.Trigger asChild>
                      <button type="button" className="bk-back">
                        {t("cancel")}
                      </button>
                    </Dialog.Trigger>
                    <Dialog.Portal>
                      <Dialog.Overlay className="bk-overlay" />
                      <Dialog.Content className="bk-dialog">
                        <Dialog.Title>{t("cancelTitle")}</Dialog.Title>
                        <Dialog.Description>{t("cancelBody")}</Dialog.Description>
                        <div className="bk-actions" style={{ marginBottom: 0 }}>
                          <button type="button" className="bk-btn bk-btn--primary" onClick={cancel} disabled={busy !== null} aria-busy={busy === "cancel"}>
                            {busy === "cancel" ? t("cancelling") : t("cancelConfirm")}
                          </button>
                          <Dialog.Close asChild>
                            <button type="button" className="bk-btn bk-btn--secondary">
                              {t("keep")}
                            </button>
                          </Dialog.Close>
                        </div>
                      </Dialog.Content>
                    </Dialog.Portal>
                  </Dialog.Root>
                </div>
              )}
            </>
          ) : active ? (
            <div className="bk-alert bk-alert--info bk-mt">
              <p>{t("tooLate", { hours: BOOKING_RULES.cancelWindowHours, phone: phone.display })}</p>
              <a className="bk-tel" href={`tel:${phone.e164}`}>
                <PhoneGlyph /> {phone.display}
              </a>
            </div>
          ) : (
            <div className="bk-actions">
              <Link className="bk-btn bk-btn--primary" href="/book">
                {t("bookAgain")}
              </Link>
            </div>
          )}
          <VisitBlock />
        </div>
      </div>
    </section>
  );
}
