"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { salon } from "@/content/salon";
import { ExternalIcon } from "@/components/ui/Icons";
import s from "./home.module.css";

/**
 * Click-to-load map. Until the visitor asks, a drawn, not-to-scale night map of the square (no third-party
 * request, no cookies); then the Google Maps embed replaces it in the same reserved box (no layout shift).
 */
export function HomeMap({ squareName }: { squareName: string }) {
  const t = useTranslations("site.home.visit.map");
  const ta = useTranslations("site.a11y");
  const [live, setLive] = useState(false);
  const { lat, lng } = salon.geo;

  return (
    <div className={s.map}>
      <div className={s.mapFrame}>
        {live ? (
          <iframe
            title={t("iframeTitle")}
            src={`https://www.google.com/maps?q=${lat},${lng}&z=17&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className={s.mapIframe}
          />
        ) : (
          <>
            <svg className={s.mapArt} viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice" role="img" aria-label={t("art")}>
              <defs>
                <pattern id="home-map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M40 0H0V40" fill="none" stroke="rgb(239 233 225 / .05)" strokeWidth="1" />
                </pattern>
                <radialGradient id="home-map-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0" stopColor="rgb(201 123 54 / .35)" />
                  <stop offset="1" stopColor="rgb(201 123 54 / 0)" />
                </radialGradient>
              </defs>
              <rect width="1200" height="520" fill="#151210" />
              <rect width="1200" height="520" fill="url(#home-map-grid)" />
              {/* city blocks */}
              <g fill="#1e1a17" stroke="rgb(239 233 225 / .08)" strokeWidth="1">
                <path d="M-20 -20H330L300 150H-20Z" />
                <path d="M370 -20H760L740 120H350Z" />
                <path d="M800 -20H1220V170H780Z" />
                <path d="M-20 200H270L250 360H-20Z" />
                <path d="M860 230H1220V400H880Z" />
                <path d="M-20 410H420L410 540H-20Z" />
                <path d="M470 420H820L840 540H460Z" />
                <path d="M880 450H1220V540H890Z" />
              </g>
              {/* the square */}
              <path d="M330 170L760 145L835 400L420 395Z" fill="#0c0b0a" stroke="rgb(239 233 225 / .22)" strokeWidth="1.2" />
              <circle cx="640" cy="285" r="62" fill="none" stroke="rgb(239 233 225 / .14)" strokeDasharray="3 6" />
              <circle cx="640" cy="285" r="9" fill="none" stroke="rgb(239 233 225 / .3)" />
              <text x="640" y="372" textAnchor="middle" className={s.mapLabelMuted}>
                {squareName.toUpperCase()}
              </text>
              {/* pin: the arch */}
              <circle cx="420" cy="250" r="120" fill="url(#home-map-glow)" />
              <g transform="translate(420 250)">
                <path d="M-16 30V-2a16 16 0 0 1 32 0V30Z" fill="#0c0b0a" stroke="#c97b36" strokeWidth="2" />
                <path d="M-16 8H16" stroke="#c97b36" strokeWidth="2" />
                <circle r="3" cy="-6" fill="#c97b36" />
              </g>
              <g transform="translate(450 214)">
                <rect width="236" height="34" rx="2" fill="#efe9e1" />
                <text x="14" y="22" className={s.mapLabel}>
                  VALENTINO · {salon.address.street.replace("Trg Jakaba i Komora ", "")}
                </text>
              </g>
              <g transform="translate(1140 470)" fill="rgb(239 233 225 / .5)">
                <path d="M0 -24L6 -6L0 -10L-6 -6Z" />
                <text y="10" textAnchor="middle" className={s.mapLabelMuted}>
                  N
                </text>
              </g>
            </svg>
            <div className={s.mapOverlay}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setLive(true)}>
                {t("show")}
              </button>
              <p className={s.mapNotice}>{t("notice")}</p>
            </div>
          </>
        )}
      </div>
      <a className={s.mapLink} href={salon.googleMapsUrl} target="_blank" rel="noopener noreferrer">
        <span>{t("openInMaps")}</span>
        <ExternalIcon width={14} height={14} aria-hidden="true" />
        <span className="sr-only"> {ta("opensNewTab")}</span>
      </a>
    </div>
  );
}
