"use client";

import "./pages/pages.css";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { salon } from "@/content/salon";
import { ExternalIcon, PinIcon } from "@/components/ui/Icons";
import { cx } from "@/components/ui/cx";

/**
 * Click-to-load map. Until the visitor asks, only a drawn, not-to-scale plan of the square is shown — nothing is
 * requested from Google (no iframe, no script, no image). The Google embed is created after the click.
 */
export function MapBlock({ className }: { className?: string }) {
  const t = useTranslations("site.map");
  const ta = useTranslations("site.a11y");
  const [live, setLive] = useState(false);
  const { lat, lng } = salon.geo;

  return (
    <div className={cx("pg-map", className)}>
      <div className="pg-map-frame">
        {live ? (
          <iframe
            title={t("iframeTitle")}
            src={`https://www.google.com/maps?q=${lat},${lng}&z=17&output=embed`}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <svg className="pg-map-art" viewBox="0 0 800 450" preserveAspectRatio="xMidYMid slice" role="img" aria-label={t("illustrationLabel")}>
            <rect width="800" height="450" fill="#151210" />
            {/* street grid: blocks around the square */}
            <g fill="#1e1a17" stroke="rgb(239 233 225 / 0.1)" strokeWidth="1">
              <path d="M-10 -10H250L230 150H-10Z" />
              <path d="M300 -10H560L575 120H290Z" />
              <path d="M620 -10H810V170H640Z" />
              <path d="M-10 210H200L215 460H-10Z" />
              <path d="M570 330H810V460H560Z" />
              <path d="M260 380H520L515 460H255Z" />
            </g>
            {/* the square */}
            <path d="M250 165L590 140L610 320L270 345Z" fill="rgb(239 233 225 / 0.04)" stroke="rgb(239 233 225 / 0.28)" strokeWidth="1" strokeDasharray="4 6" />
            {/* park with fountain */}
            <g transform="translate(470 245)">
              <circle r="52" fill="none" stroke="rgb(239 233 225 / 0.22)" />
              <circle r="36" fill="none" stroke="rgb(239 233 225 / 0.12)" />
              <circle r="9" fill="none" stroke="#a39a8f" strokeWidth="1.2" />
              <circle r="2.5" fill="#a39a8f" />
              <text y="-66" textAnchor="middle" fontSize="13" fill="#c9c0b4">
                {t("park")}
              </text>
            </g>
            <text x="300" y="325" fontSize="13" fill="#c9c0b4">
              {t("square")}
            </text>
            {/* pin: the arch */}
            <g transform="translate(300 232)">
              <circle r="34" fill="rgb(201 123 54 / 0.12)" />
              <path d="M-13 18V-2a13 13 0 0 1 26 0V18Z" fill="#0c0b0a" stroke="#c97b36" strokeWidth="1.5" />
              <rect x="-74" y="-66" width="148" height="30" rx="3" fill="#efe9e1" />
              <text x="0" y="-46" textAnchor="middle" fontSize="13" fill="#0c0b0a" fontWeight="600">
                {t("pin")} · 2
              </text>
            </g>
            {/* compass */}
            <g transform="translate(760 410)" fill="#c9c0b4" fontSize="12">
              <path d="M0 -24L5 -8L0 -11L-5 -8Z" />
              <text x="0" y="8" textAnchor="middle">
                N
              </text>
            </g>
          </svg>
        )}
        {!live ? (
          <div className="pg-map-cover">
            <button type="button" className="btn btn-primary btn-sm btn-tone-dark" onClick={() => setLive(true)}>
              <PinIcon className="btn-icon" />
              {t("show")}
            </button>
          </div>
        ) : null}
      </div>
      <div className="pg-map-actions">
        <p className="t-small t-muted">{live ? " " : t("notice")}</p>
        <a className="pg-link" href={salon.googleMapsUrl} target="_blank" rel="noopener noreferrer">
          <span className="pg-link-text">{t("openInMaps")}</span>
          <ExternalIcon width={16} height={16} />
          <span className="sr-only">{ta("opensNewTab")}</span>
        </a>
      </div>
    </div>
  );
}
