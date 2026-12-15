"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { salon } from "@/content/salon";
import { ExternalIcon } from "@/components/ui/Icons";
import { cx } from "@/components/ui/cx";

/**
 * A drawn, not-to-scale map of the square (no third-party request). The interactive Google map loads
 * only after the visitor asks for it.
 */
export function MapBlock({ className }: { className?: string }) {
  const t = useTranslations("site.map");
  const ta = useTranslations("site.a11y");
  const [live, setLive] = useState(false);
  const { lat, lng } = salon.geo;

  return (
    <div className={cx("map-block", className)}>
      <div className="map-frame">
        {live ? (
          <iframe
            title={t("iframeTitle")}
            src={`https://www.google.com/maps?q=${lat},${lng}&z=17&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="map-iframe"
          />
        ) : (
          <svg className="map-art" viewBox="0 0 600 450" role="img" aria-label={t("illustrationLabel")}>
            <defs>
              <pattern id="map-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#b89456" strokeWidth="1" opacity=".35" />
              </pattern>
            </defs>
            <rect width="600" height="450" fill="#f6e7bf" />
            {/* street blocks */}
            <g fill="#efe2bf" stroke="#b89456" strokeWidth="1">
              <rect x="-10" y="-10" width="190" height="150" rx="4" />
              <rect x="420" y="-10" width="200" height="130" rx="4" />
              <rect x="-10" y="330" width="230" height="140" rx="4" />
              <rect x="440" y="300" width="180" height="170" rx="4" />
            </g>
            <g fill="url(#map-hatch)">
              <rect x="-10" y="-10" width="190" height="150" />
              <rect x="420" y="-10" width="200" height="130" />
              <rect x="-10" y="330" width="230" height="140" />
              <rect x="440" y="300" width="180" height="170" />
            </g>
            {/* the square */}
            <path d="M200 160 L400 140 L420 290 L240 315 Z" fill="#faf5ea" stroke="#5b4636" strokeWidth="1.2" />
            {/* park with fountain */}
            <g transform="translate(330 225)">
              <circle r="44" fill="#a6c43b" opacity=".55" />
              <circle r="44" fill="none" stroke="#3e5a2b" strokeWidth="1" />
              <circle r="11" fill="#faf5ea" stroke="#3e5a2b" strokeWidth="1.2" />
              <circle r="4" fill="#3e5a2b" />
              <text y="-54" textAnchor="middle" fontSize="15" fill="#3e5a2b" fontStyle="italic" fontFamily="Georgia, serif">
                {t("park")}
              </text>
            </g>
            <text x="252" y="296" fontSize="13" fill="#5b4636" fontFamily="system-ui, sans-serif" letterSpacing=".3">
              {t("square")}
            </text>
            {/* pin: an arch with the beam */}
            <g transform="translate(232 238)">
              <ellipse cx="0" cy="36" rx="16" ry="4" fill="#2a211c" opacity=".2" />
              <path d="M-15 34 V-2 a15 15 0 0 1 30 0 V34 Z" fill="#e0a526" stroke="#2a211c" strokeWidth="2" />
              <path d="M-15 8 H15" stroke="#2a211c" strokeWidth="3" />
              <rect x="-62" y="-52" width="124" height="30" rx="3" fill="#2a211c" />
              <text x="0" y="-32" textAnchor="middle" fontSize="15" fill="#faf5ea" fontFamily="Georgia, serif" fontStyle="italic">
                {t("pin")} · 2
              </text>
            </g>
            {/* compass */}
            <g transform="translate(560 410)" fill="#5b4636" fontFamily="system-ui, sans-serif" fontSize="12">
              <path d="M0 -22 L5 -6 L0 -9 L-5 -6 Z" />
              <text x="0" y="8" textAnchor="middle">
                N
              </text>
            </g>
          </svg>
        )}
      </div>
      <div className="map-actions">
        {!live ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLive(true)}>
            {t("show")}
          </button>
        ) : null}
        <a className="link-cta t-small" href={salon.googleMapsUrl} target="_blank" rel="noopener noreferrer">
          <span className="link-cta-text">{t("openInMaps")}</span>
          <ExternalIcon width={16} height={16} />
          <span className="sr-only">{ta("opensNewTab")}</span>
        </a>
      </div>
      {!live ? <p className="t-micro t-muted map-notice">{t("notice")}</p> : null}
    </div>
  );
}
