"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { Photo } from "@/components/ui/Photo";
import { ChevronIcon, CloseIcon } from "@/components/ui/Icons";
import { useSmoothScroll } from "@/components/motion/SmoothScroll";
import type { SalonImageId } from "./salon-images";

export interface GalleryPhoto {
  id: SalonImageId;
  src: string;
  width: number;
  height: number;
  category: "salon" | "people";
  blurDataURL: string;
  alt: string;
}

type Filter = "all" | "salon" | "people";

/**
 * Dark masonry of mono photos (colour on hover, keyboard focus or tap) + full-screen viewer:
 * Radix Dialog (focus trap, Escape, focus returns to the tile), arrow keys, swipe, counter announced politely.
 */
export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  const t = useTranslations("site.galleryPage");
  const tf = useTranslations("site.galleryPage.filters");
  const [filter, setFilter] = useState<Filter>("all");
  const [index, setIndex] = useState<number | null>(null);
  const [touched, setTouched] = useState<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const { stop, start } = useSmoothScroll();

  const visible = filter === "all" ? photos : photos.filter((p) => p.category === filter);
  const current = index !== null ? visible[index] : null;
  const open = current !== null;

  useEffect(() => {
    if (open) stop();
    else start();
  }, [open, stop, start]);

  const step = useCallback(
    (dir: 1 | -1) => setIndex((i) => (i === null ? i : (i + dir + visible.length) % visible.length)),
    [visible.length],
  );

  return (
    <>
      <div className="pg-filters" role="group" aria-label={t("filterLabel")}>
        {(["all", "salon", "people"] as const).map((f) => (
          <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {tf(f)}
            <span className="t-num" style={{ opacity: 0.7 }} aria-hidden="true">
              {String(f === "all" ? photos.length : photos.filter((p) => p.category === f).length).padStart(2, "0")}
            </span>
          </button>
        ))}
      </div>

      <ul className="pg-masonry">
        {visible.map((p, i) => (
          <li key={p.id} className="pg-tile">
            <button
              type="button"
              className="pg-tile-btn"
              data-touched={touched === p.id || undefined}
              onPointerDown={(e) => {
                if (e.pointerType !== "mouse") setTouched(p.id);
              }}
              onClick={(e) => {
                opener.current = e.currentTarget;
                setIndex(i);
              }}
            >
              <span className="sr-only">{t("open", { alt: p.alt })}</span>
              <Photo id={p.id} tone="hover" decorative sizes="(min-width: 1280px) 21vw, (min-width: 768px) 30vw, 46vw" />
              <span className="pg-tile-cap pg-meta" aria-hidden="true">
                <span>{String(i + 1).padStart(2, "0")}</span>
                <span>{tf(p.category)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog.Root open={open} onOpenChange={(o) => !o && setIndex(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="pg-viewer-overlay" />
          <Dialog.Content
            className="pg-viewer"
            aria-describedby="pg-viewer-hint"
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              opener.current?.focus();
              setTouched(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                e.preventDefault();
                step(1);
              }
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                step(-1);
              }
            }}
            onTouchStart={(e) => {
              touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            }}
            onTouchEnd={(e) => {
              const s = touch.current;
              touch.current = null;
              if (!s) return;
              const dx = e.changedTouches[0].clientX - s.x;
              const dy = e.changedTouches[0].clientY - s.y;
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
            }}
          >
            <Dialog.Title className="sr-only">{t("dialogLabel")}</Dialog.Title>
            <p id="pg-viewer-hint" className="sr-only">
              {t("swipeHint")}
            </p>
            <div className="pg-viewer-bar">
              <span className="pg-meta" aria-live="polite" style={{ color: "var(--color-fog)" }}>
                {index !== null ? t("counter", { index: String(index + 1).padStart(2, "0"), total: String(visible.length).padStart(2, "0") }) : null}
              </span>
              <Dialog.Close className="pg-iconbtn">
                <CloseIcon />
                <span className="sr-only">{t("close")}</span>
              </Dialog.Close>
            </div>
            <div className="pg-viewer-stage">
              {current ? (
                // the phone photos are small: never show them above ~1.25x their own pixels
                <div
                  key={current.id}
                  className="pg-viewer-frame"
                  style={{ maxWidth: Math.round(current.width * 1.25), maxHeight: Math.round(current.height * 1.25) }}
                >
                  <Image
                    src={current.src}
                    alt={current.alt}
                    fill
                    sizes={`min(100vw, ${Math.round(current.width * 1.25)}px)`}
                    placeholder="blur"
                    blurDataURL={current.blurDataURL}
                    style={{ objectFit: "contain" }}
                  />
                </div>
              ) : null}
            </div>
            <div className="pg-viewer-foot">
              <p className="pg-viewer-cap">{current?.alt}</p>
              <div className="pg-viewer-nav">
                <button type="button" className="pg-iconbtn" onClick={() => step(-1)}>
                  <ChevronIcon dir="left" />
                  <span className="sr-only">{t("prev")}</span>
                </button>
                <button type="button" className="pg-iconbtn" onClick={() => step(1)}>
                  <ChevronIcon />
                  <span className="sr-only">{t("next")}</span>
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
