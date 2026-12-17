"use client";

import "@fontsource-variable/jetbrains-mono/wght.css";
import "./booking.css";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Catalog, DepartmentId, Service, StaffMember } from "@/lib/types";
import { createBookingAction } from "@/lib/booking/actions";
import type { BookingField, CreateBookingResult, FieldErrorCode, PublicBooking, SlotSuggestion } from "@/lib/booking/public-types";
import { canAddService, qualifiedStaff, resolveSelection } from "@/lib/booking/selection";
import { formatDateLong, formatDateShort, l10n } from "@/lib/booking/format";
import { BOOKING_RULES } from "@/lib/booking/config";
import Image from "next/image";
import { salonImage } from "@/components/site/salon-images";
import { salonMonoData } from "@/components/site/salon-images-mono.generated";
import { AlertIcon, ArrowIcon, CheckIcon, PhoneGlyph, initials, pad2, useDurationText, useLoc, usePriceText } from "./bits";
import { DateTimePicker } from "./DateTimePicker";
import { DetailsForm, validateDetails, type DetailsState } from "./DetailsForm";
import { NotConnectedView, SuccessView } from "./Outcome";
import { DemoNotice } from "./DemoNotice";

export type PublicCatalog = Pick<Catalog, "departments" | "categories" | "services" | "staff">;

interface Props {
  catalog: PublicCatalog;
  sample: boolean;
  phone: { display: string; e164: string };
  /** Demo mode: show the demo label; the success screen says no real appointment was created. */
  demo?: boolean;
}

const STEPS = ["department", "services", "staff", "datetime", "details", "review"] as const;
type Step = (typeof STEPS)[number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function addMinutes(hm: string, minutes: number): string {
  const total = Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3)) + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function newKey(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID().replace(/-/g, "");
  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Mono photos for the department cards (no people; colour only through hover elsewhere on the site). */
const DEPT_PHOTO: Partial<Record<DepartmentId, { src: string; blur: string; width: number; height: number }>> = (() => {
  const pick = (id: keyof typeof salonMonoData) => {
    const meta = salonImage(id as Parameters<typeof salonImage>[0]);
    return { src: salonMonoData[id].monoSrc, blur: salonMonoData[id].monoBlur, width: meta.width, height: meta.height };
  };
  try {
    return { men: pick("arch-and-beam"), women: pick("gilded-mirror") };
  } catch {
    return {};
  }
})();

export function BookingFlow({ catalog, sample, phone, demo = false }: Props) {
  const t = useTranslations("booking");
  const tc = useTranslations("common");
  const locale = useLoc();
  const reduce = useReducedMotion();
  const price = usePriceText();
  const duration = useDurationText();
  const sp = useSearchParams();

  // ---------- state derived from the URL (deep-linkable, back button works) ----------
  const servicesById = useMemo(() => new Map(catalog.services.map((s) => [s.id, s])), [catalog.services]);
  // Only services that can really be booked online (deep links to consultation-only or inactive services are ignored).
  const serviceIds = useMemo(
    () => [...new Set(sp.getAll("service"))].filter((id) => { const s = servicesById.get(id); return !!s && s.active && !s.requiresConsultation; }),
    [sp, servicesById],
  );
  const selected = serviceIds.map((id) => servicesById.get(id)!) as Service[];
  const deptParam = sp.get("dept");
  const dept: DepartmentId | null =
    deptParam === "men" || deptParam === "women" ? deptParam : selected[0]?.department ?? null;
  const staffParam = sp.get("staff");
  const dateParam = sp.get("date");
  const timeParam = sp.get("time");
  const date = dateParam && DATE_RE.test(dateParam) ? dateParam : null;
  const time = date && timeParam && TIME_RE.test(timeParam) ? timeParam : null;

  const selection = useMemo(() => (selected.length ? resolveSelection(catalog, serviceIds, "any") : null), [catalog, serviceIds, selected.length]);
  const servicesOk = !!selection?.ok && selection.value.department === dept;
  const qualified: StaffMember[] = servicesOk && selection?.ok ? selection.value.staff : [];
  const staffId = staffParam === "any" || qualified.some((m) => m.id === staffParam) ? staffParam : null;
  const staffMember = qualified.find((m) => m.id === staffId) ?? null;

  const [details, setDetails] = useState<DetailsState>({ name: "", phone: "", email: "", note: "", marketing: false, website: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<BookingField, FieldErrorCode>>>({});
  const detailsOk = Object.keys(validateDetails(details)).length === 0;

  const complete: Record<Step, boolean> = {
    department: !!dept,
    services: servicesOk,
    staff: !!staffId,
    datetime: !!(date && time),
    details: detailsOk,
    review: false,
  };
  const firstIncomplete = STEPS.findIndex((s) => !complete[s]);
  const requested = STEPS.indexOf((sp.get("step") as Step) ?? "department");
  const stepIndex = sp.get("step") && requested >= 0 ? Math.min(requested, firstIncomplete) : firstIncomplete;
  const step: Step = STEPS[stepIndex];

  const [outcome, setOutcome] = useState<
    | { kind: "success"; booking: PublicBooking; token: string; email: string | null }
    | { kind: "notConnected" }
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [alternatives, setAlternatives] = useState<SlotSuggestion[] | null>(null);
  const idem = useRef<{ sig: string; key: string } | null>(null);

  const navigate = useCallback((patch: Record<string, string | string[] | null>, replace = false) => {
    const next = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      next.delete(k);
      if (v == null) continue;
      (Array.isArray(v) ? v : [v]).forEach((x) => next.append(k, x));
    }
    const qs = next.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    if (replace) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);

  const goStep = (s: Step) => navigate({ step: s });

  // ---------- focus + scroll management on step change ----------
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const top = (panelRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 120;
    if (window.scrollY > top) window.scrollTo({ top: Math.max(0, top), behavior: reduce ? "auto" : "smooth" });
    // Move focus to the new step heading once it is mounted (AnimatePresence keeps the old step during its exit).
    const target = outcome ? "outcome" : step;
    let tries = 0;
    const id = window.setInterval(() => {
      const h = headingRef.current;
      if ((h && h.dataset.step === target) || ++tries > 40) {
        window.clearInterval(id);
        h?.focus({ preventScroll: true });
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [step, outcome, reduce]);

  // ---------- actions ----------
  const chooseDept = (d: DepartmentId) => navigate({ dept: d, service: null, staff: null, date: null, time: null, step: "services" });

  const toggleService = (s: Service) => {
    let next: Service[];
    if (serviceIds.includes(s.id)) next = selected.filter((x) => x.id !== s.id);
    else if (canAddService(selected, s)) next = [...selected, s];
    else next = [s];
    const ids = next.map((x) => x.id);
    const stillQualified =
      staffParam && staffParam !== "any" && ids.length
        ? qualifiedStaff(catalog, next, next[0].department).some((m) => m.id === staffParam)
        : staffParam === "any";
    // Pin the step: without it a deep link (?dept=…) would jump to the next step on the first tap and
    // make combining services impossible.
    navigate({ service: ids, staff: stillQualified ? staffParam : null, time: null, step: "services" }, true);
  };

  const chooseStaff = (id: string) => navigate({ staff: id, time: null, step: "datetime" });

  const onSlot = useCallback(
    (d: string | null, tm: string | null) => {
      setAlternatives(null);
      navigate({ date: d, time: tm }, true);
    },
    [navigate],
  );

  const continueFromDetails = () => {
    const errs = validateDetails(details);
    setFieldErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
      return;
    }
    goStep("review");
  };

  const submit = async () => {
    if (submitting || !selection?.ok || !staffId || !date || !time) return;
    const payload = {
      serviceIds,
      staffId,
      date,
      time,
      name: details.name,
      phone: details.phone,
      email: details.email || null,
      note: details.note || null,
      marketingConsent: details.marketing,
      locale,
      website: details.website,
    };
    const sig = JSON.stringify(payload);
    if (idem.current?.sig !== sig) idem.current = { sig, key: newKey() };
    setSubmitting(true);
    setSubmitError(null);
    let result: CreateBookingResult;
    try {
      result = await createBookingAction({ ...payload, idempotencyKey: idem.current.key });
    } catch {
      setSubmitting(false);
      setSubmitError(t("errors.network"));
      return;
    }
    setSubmitting(false);
    if (result.ok) {
      setOutcome({ kind: "success", booking: result.booking, token: result.manageToken, email: payload.email });
      window.history.replaceState(null, "", window.location.pathname);
      return;
    }
    switch (result.code) {
      case "not_connected":
        setOutcome({ kind: "notConnected" });
        return;
      case "validation":
        setFieldErrors(result.fieldErrors);
        goStep(result.fieldErrors.date || result.fieldErrors.time ? "datetime" : "details");
        return;
      case "slot_taken":
        idem.current = null;
        setAlternatives(result.alternatives);
        navigate({ time: null, step: "datetime" });
        return;
      case "unavailable_selection":
        setSubmitError(t("errors.unavailable_selection", { phone: phone.display }));
        return;
      case "rate_limited":
        setSubmitError(t("errors.rate_limited", { phone: phone.display }));
        return;
      case "rejected":
        setSubmitError(t("errors.rejected", { phone: phone.display }));
        return;
      default:
        setSubmitError(t("errors.generic", { phone: phone.display }));
    }
  };

  // ---------- derived display values ----------
  const sel = selection?.ok ? selection.value : null;
  const total = sel ? price(sel.priceRsd, sel.priceFrom) : null;
  const staffName = staffId === "any" ? t("staff.any") : staffMember ? l10n(staffMember.displayName, locale) : null;
  const deptName = dept ? l10n(catalog.departments.find((d) => d.id === dept)?.name, locale) : null;

  const motionProps = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.12 } }
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -8 },
        transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const },
      };

  if (outcome) {
    return (
      <section className="bk" data-header="cream">
        <div className="bk-wrap" ref={panelRef}>
          {demo ? <DemoNotice /> : null}
          {outcome.kind === "success" ? (
            <SuccessView demo={demo} booking={outcome.booking} token={outcome.token} email={outcome.email} headingRef={headingRef} onAnother={() => { setOutcome(null); idem.current = null; navigate({ dept: null, service: null, staff: null, date: null, time: null, step: null }); }} />
          ) : (
            <NotConnectedView
              headingRef={headingRef}
              phone={phone}
              lines={[
                deptName ?? "",
                sel ? sel.services.map((s) => l10n(s.name, locale)).join(" + ") : "",
                staffName ?? "",
                date && time ? `${formatDateLong(date, locale)}, ${time}` : "",
              ].filter(Boolean)}
            />
          )}
        </div>
      </section>
    );
  }

  const heading = (key: string, hint?: ReactNode) => (
    <div className="bk-panel-head">
      <h2 className="bk-h2" ref={headingRef} tabIndex={-1} data-step={step}>
        {t(key)}
      </h2>
      {hint ? <p className="bk-hint">{hint}</p> : null}
    </div>
  );

  const canContinue = (step === "services" && servicesOk) || (step === "datetime" && !!date && !!time) || step === "details";
  const onContinue = () => {
    if (step === "services") goStep("staff");
    else if (step === "datetime") goStep("details");
    else if (step === "details") continueFromDetails();
  };
  const prevStep = stepIndex > 0 ? STEPS[stepIndex - 1] : null;

  return (
    <section className="bk" data-header="cream">
      <div className="bk-wrap">
        {demo ? <DemoNotice /> : null}
        <header className="bk-head">
          <p className="bk-eyebrow">
            <span className="bk-dot" aria-hidden="true" />
            {t("page.eyebrow")}
          </p>
          <h1 className="bk-title">{t("page.title")}</h1>
          <p className="bk-intro">{t("page.intro")}</p>
        </header>

        <nav className="bk-progress" aria-label={t("steps.label")}>
          <p className="bk-counter" aria-hidden="true">
            <span className="bk-counter-now">{pad2(stepIndex + 1)}</span>
            <span className="bk-counter-total">/ {pad2(STEPS.length)}</span>
            <span className="bk-counter-label">{t(`steps.${step}`)}</span>
          </p>
          <ol className="bk-steps">
            {STEPS.map((s, i) => {
              const state = i < stepIndex ? "done" : i === stepIndex ? "current" : "todo";
              const label = (
                <>
                  <span className="bk-step-bar" aria-hidden="true" />
                  <span className="bk-step-label">
                    <span className="bk-step-no" aria-hidden="true">
                      {state === "done" ? <CheckIcon size={12} /> : pad2(i + 1)}
                    </span>
                    <span className="bk-step-text">{t(`steps.${s}`)}</span>
                    <span className="sr-only">
                      {" "}
                      ({state === "done" ? t("steps.completed") : state === "current" ? t("steps.current") : t("steps.stepOf", { current: i + 1, total: STEPS.length })})
                    </span>
                  </span>
                </>
              );
              return (
                <li key={s} className="bk-step" data-state={state} aria-current={state === "current" ? "step" : undefined}>
                  {state === "done" ? (
                    <button type="button" className="bk-step-btn" onClick={() => goStep(s)}>
                      {label}
                    </button>
                  ) : (
                    label
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="bk-grid">
          <div className="bk-panel" ref={panelRef}>
            <p className="sr-only" aria-live="polite">
              {t("steps.stepOf", { current: stepIndex + 1, total: STEPS.length })}: {t(`steps.${step}`)}
            </p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={step} {...motionProps}>
                {step === "department" && (
                  <>
                    {heading("department.heading", t("department.hint"))}
                    <div className="bk-depts">
                      {catalog.departments.map((d, i) => {
                        const photo = DEPT_PHOTO[d.id];
                        return (
                          <button key={d.id} type="button" className={`bk-dept bk-dept--${d.id === "men" ? "ink" : "cream"}`} onClick={() => chooseDept(d.id)}>
                            {photo ? (
                              <span className="bk-dept-photo" aria-hidden="true">
                                <Image src={photo.src} alt="" width={photo.width} height={photo.height} sizes="(min-width: 1024px) 22rem, 90vw" placeholder="blur" blurDataURL={photo.blur} />
                              </span>
                            ) : null}
                            <span className="bk-dept-body">
                              <span className="bk-dept-no" aria-hidden="true">
                                {pad2(i + 1)}
                              </span>
                              <span className="bk-dept-name">{l10n(d.name, locale)}</span>
                              <span className="bk-dept-tag">{l10n(d.tagline, locale)}</span>
                              <span className="bk-dept-cta" aria-hidden="true">
                                {t("department.choose")} <ArrowIcon size={16} />
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {step === "services" && dept && (
                  <>
                    {heading("services.heading", t("services.hint"))}
                    <ServiceList
                      catalog={catalog}
                      dept={dept}
                      selectedIds={serviceIds}
                      onToggle={toggleService}
                      phone={phone}
                      sample={sample}
                    />
                  </>
                )}

                {step === "staff" && (
                  <>
                    {heading("staff.heading", t("staff.hint"))}
                    {qualified.length === 0 ? (
                      <div className="bk-alert bk-alert--info">
                        <p>{t("staff.none")}</p>
                      </div>
                    ) : (
                      <ul className="bk-options">
                        <li>
                          <button type="button" className="bk-option" aria-pressed={staffId === "any"} onClick={() => chooseStaff("any")}>
                            <span className="bk-staff-row">
                              <span className="bk-avatar bk-avatar--any" aria-hidden="true">
                                <span className="bk-dot" />
                              </span>
                              <span>
                                <span className="bk-option-title">{t("staff.any")}</span>
                                <span className="bk-option-desc bk-block">
                                  {t("staff.anyHint")}
                                </span>
                              </span>
                            </span>
                          </button>
                        </li>
                        {qualified.map((m) => (
                          <li key={m.id}>
                            <button type="button" className="bk-option" aria-pressed={staffId === m.id} onClick={() => chooseStaff(m.id)}>
                              <span className="bk-staff-row">
                                <span className="bk-avatar" aria-hidden="true">
                                  {initials(l10n(m.displayName, locale))}
                                </span>
                                <span>
                                  <span className="bk-option-title">{l10n(m.displayName, locale)}</span>
                                  <span className="bk-option-desc bk-block">
                                    {l10n(m.role, locale)}
                                  </span>
                                </span>
                                {m.isSample ? <span className="bk-tag bk-tag--muted bk-push">{t("staff.sample")}</span> : null}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}

                {step === "datetime" && staffId && (
                  <>
                    {heading("datetime.heading", t("datetime.hint"))}
                    {alternatives ? (
                      <div className="bk-alert bk-alert--error bk-mb" role="alert">
                        <p className="bk-alert-line">
                          <AlertIcon /> {alternatives.length ? t("errors.slot_taken") : t("errors.slot_taken_none")}
                        </p>
                        {alternatives.length ? (
                          <div className="bk-alert-actions">
                            {alternatives.map((a) => (
                              <button key={a.start} type="button" className="bk-chip" onClick={() => onSlot(a.date, a.time)}>
                                {formatDateShort(a.date, locale)} · {a.time}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    <DateTimePicker source={{ kind: "selection", serviceIds, staffId }} date={date} time={time} onSelect={onSlot} />
                  </>
                )}

                {step === "details" && (
                  <>
                    {heading("details.heading", t("details.hint"))}
                    <DetailsForm value={details} onChange={setDetails} errors={fieldErrors} setErrors={setFieldErrors} onSubmit={continueFromDetails} />
                  </>
                )}

                {step === "review" && sel && date && time && (
                  <>
                    {heading("review.heading")}
                    <dl className="bk-review">
                      <ReviewRow label={t("review.department")} onEdit={() => goStep("department")} editLabel={`${t("nav.edit")}: ${t("review.department")}`}>
                        {deptName}
                      </ReviewRow>
                      <ReviewRow label={t("review.services")} onEdit={() => goStep("services")} editLabel={`${t("nav.edit")}: ${t("review.services")}`}>
                        {sel.services.map((s) => (
                          <span key={s.id} className="bk-review-svc">
                            <span>{l10n(s.name, locale)}</span> <span className="bk-mono bk-muted">{price(s.priceRsd, s.priceFrom)}</span>
                          </span>
                        ))}
                      </ReviewRow>
                      <ReviewRow label={t("review.staff")} onEdit={() => goStep("staff")} editLabel={`${t("nav.edit")}: ${t("review.staff")}`}>
                        {staffName}
                      </ReviewRow>
                      <ReviewRow label={t("review.when")} onEdit={() => goStep("datetime")} editLabel={`${t("nav.edit")}: ${t("review.when")}`}>
                        {formatDateLong(date, locale)}, <span className="bk-mono">{time}–{addMinutes(time, sel.durationMin)}</span>
                      </ReviewRow>
                      <ReviewRow label={t("review.duration")}><span className="bk-mono">{duration(sel.durationMin)}</span></ReviewRow>
                      <ReviewRow label={t("review.total")}>
                        <strong className="bk-mono bk-total">{total}</strong>
                        {sample ? <span className="bk-sample bk-block">{tc("preview.samplePrices")}</span> : null}
                      </ReviewRow>
                      <ReviewRow label={t("review.contact")} onEdit={() => goStep("details")} editLabel={`${t("nav.edit")}: ${t("review.contact")}`}>
                        {details.name}
                        <span className="bk-block bk-mono bk-muted">{details.phone}</span>
                        {details.email ? <span className="bk-block bk-muted">{details.email}</span> : null}
                      </ReviewRow>
                      {details.note ? <ReviewRow label={t("review.note")}>{details.note}</ReviewRow> : null}
                    </dl>
                    <p className="bk-note">{t("review.policy", { hours: BOOKING_RULES.cancelWindowHours })}</p>
                    <p className="bk-note bk-note--tight">
                      {t("review.payment")}
                    </p>
                    <div aria-live="assertive">
                      {submitError ? (
                        <div className="bk-alert bk-alert--error bk-mt" role="alert">
                          <p className="bk-alert-line">
                            <AlertIcon /> {submitError}
                          </p>
                          <div className="bk-alert-actions">
                            <a className="bk-tel" href={`tel:${phone.e164}`}>
                              <PhoneGlyph /> {phone.display}
                            </a>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </>
                )}
              </motion.div>
            </AnimatePresence>

            {step !== "department" && (
              <div className="bk-foot">
                {prevStep ? (
                  <button type="button" className="bk-back" onClick={() => goStep(prevStep)}>
                    <ArrowIcon dir="left" size={16} /> {t("nav.back")}
                  </button>
                ) : null}
                {sel && step !== "review" ? (
                  <p className="bk-foot-total" aria-hidden="true">
                    <span className="bk-foot-label">{t("summary.total")}</span>
                    <strong>{total}</strong>
                    <small>{duration(sel.durationMin)}</small>
                  </p>
                ) : null}
                <div className="bk-foot-actions">
                  {step === "review" ? (
                    <button type="button" className="bk-btn bk-btn--primary bk-btn--lg" onClick={submit} disabled={submitting} aria-busy={submitting}>
                      {submitting ? t("review.submitting") : t("review.submit")}
                      {submitting ? null : <ArrowIcon size={16} />}
                    </button>
                  ) : step === "staff" ? null : (
                    <button type="button" className="bk-btn bk-btn--primary" onClick={onContinue} disabled={!canContinue}>
                      {t("nav.continue")} <ArrowIcon size={16} />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <aside className="bk-aside" aria-label={t("summary.title")}>
            <div className="bk-summary">
              <p className="bk-summary-tag">
                <span className="bk-dot" aria-hidden="true" />
                {t("summary.title")}
              </p>
              {!dept ? (
                <p className="bk-summary-empty">{t("summary.empty")}</p>
              ) : (
                <dl>
                  <div>
                    <dt>{t("review.department")}</dt>
                    <dd>{deptName}</dd>
                  </div>
                  {selected.length ? (
                    <div>
                      <dt>{t("review.services")}</dt>
                      <dd>
                        <ul>
                          {selected.map((s) => (
                            <li key={s.id}>
                              <span>{l10n(s.name, locale)}</span>
                              <span className="bk-mono">{duration(s.durationMin)}</span>
                            </li>
                          ))}
                        </ul>
                      </dd>
                    </div>
                  ) : null}
                  {staffName ? (
                    <div>
                      <dt>{t("review.staff")}</dt>
                      <dd>{staffName}</dd>
                    </div>
                  ) : null}
                  {date && time ? (
                    <div>
                      <dt>{t("review.when")}</dt>
                      <dd>
                        {formatDateLong(date, locale)}
                        <span className="bk-mono bk-summary-time">{time}</span>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              )}
              {sel ? (
                <>
                  <div className="bk-summary-total">
                    <span>
                      {t("summary.total")}
                      <span className="bk-mono bk-summary-dur">{duration(sel.durationMin)}</span>
                    </span>
                    <span className="bk-mono">{total}</span>
                  </div>
                  {sample ? <p className="bk-sample">{tc("preview.samplePrices")}</p> : null}
                </>
              ) : null}
              <p className="bk-summary-help">
                <PhoneGlyph size={16} />
                <a href={`tel:${phone.e164}`}>{phone.display}</a>
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function ReviewRow({ label, children, onEdit, editLabel }: { label: string; children: ReactNode; onEdit?: () => void; editLabel?: string }) {
  const t = useTranslations("booking.nav");
  return (
    <div className="bk-review-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
      {onEdit ? (
        <button type="button" className="bk-edit" onClick={onEdit} aria-label={editLabel}>
          {t("edit")}
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

function ServiceList({
  catalog,
  dept,
  selectedIds,
  onToggle,
  phone,
  sample,
}: {
  catalog: PublicCatalog;
  dept: DepartmentId;
  selectedIds: string[];
  onToggle: (s: Service) => void;
  phone: { display: string; e164: string };
  sample: boolean;
}) {
  const t = useTranslations("booking.services");
  const tc = useTranslations("common");
  const locale = useLoc();
  const price = usePriceText();
  const duration = useDurationText();
  const categories = catalog.categories.filter((c) => c.department === dept).sort((a, b) => a.sort - b.sort);
  const services = catalog.services.filter((s) => s.department === dept && s.active);
  if (services.length === 0) {
    return (
      <div className="bk-alert bk-alert--info">
        <p>{t("none")}</p>
        <a className="bk-tel" href={`tel:${phone.e164}`}>
          <PhoneGlyph /> {phone.display}
        </a>
      </div>
    );
  }
  return (
    <div>
      {sample ? <p className="bk-tag bk-tag--warn bk-mb">{tc("preview.samplePrices")}</p> : null}
      <p className="sr-only" aria-live="polite">
        {t("selectedCount", { count: selectedIds.length })}
      </p>
      {categories.map((c, ci) => {
        const items = services.filter((s) => s.categoryId === c.id).sort((a, b) => a.sort - b.sort);
        if (!items.length) return null;
        return (
          <div key={c.id}>
            <h3 className="bk-cat" id={`cat-${c.id}`}>
              <span className="bk-cat-no" aria-hidden="true">
                {pad2(ci + 1)}
              </span>
              {l10n(c.name, locale)}
            </h3>
            <ul className="bk-options" aria-labelledby={`cat-${c.id}`}>
              {items.map((s) => {
                const isSel = selectedIds.includes(s.id);
                const meta = (
                  <span className="bk-option-meta">
                    <span className="duration bk-mono">{duration(s.durationMin)}</span>
                    {s.combinable ? <span className="bk-tag">{t("combinable")}</span> : <span className="bk-tag bk-tag--muted">{t("soloHint")}</span>}
                  </span>
                );
                if (s.requiresConsultation) {
                  return (
                    <li key={s.id}>
                      <div className="bk-option" aria-disabled="true">
                        <span className="bk-option-title">{l10n(s.name, locale)}</span>
                        <span className="bk-option-side">
                          <span className="bk-tag bk-tag--warn">{t("consultation")}</span>
                        </span>
                        <p className="bk-option-desc">
                          {l10n(s.description, locale)} {t("consultationHint")}
                        </p>
                        <a className="bk-tel bk-span" href={`tel:${phone.e164}`}>
                          <PhoneGlyph /> {t("call", { phone: phone.display })}
                        </a>
                      </div>
                    </li>
                  );
                }
                return (
                  <li key={s.id}>
                    <button type="button" className="bk-option" aria-pressed={isSel} onClick={() => onToggle(s)}>
                      <span className="bk-option-title">{l10n(s.name, locale)}</span>
                      <span className="bk-option-side">
                        <span className="price bk-mono">{price(s.priceRsd, s.priceFrom)}</span>
                        <span className="bk-check" aria-hidden="true">
                          <CheckIcon />
                        </span>
                      </span>
                      <span className="bk-option-desc">{l10n(s.description, locale)}</span>
                      {meta}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
