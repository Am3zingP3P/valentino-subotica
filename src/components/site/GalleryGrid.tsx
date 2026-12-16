"use client";

import { useCallback, useRef, useState } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslations } from "next-intl";
import { ChevronIcon, CloseIcon } from "@/components/ui/Icons";

export interface GalleryPhoto {
  id: string;
  src: string;
  width: number;
  height: number;
  category: "salon" | "people";
  blurDataURL: string;
  alt: string;
  shape: "arch" | "rect";
}

type Filter = "all" | "salon" | "people";

/** Filterable masonry + accessible lightbox (Radix Dialog: focus trap, Esc, focus return; arrows; swipe). */
export function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
  const t = useTranslations("site.galleryPage");
  const [filter, setFilter] = useState<Filter>("all");
  const [index, setIndex] = useState<number | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);

  const visible = filter === "all" ? photos : photos.filter((p) => p.category === filter);
  const current = index !== null ? visible[index] : null;

  const step = useCallback(
    (dir: 1 | -1) => setIndex((i) => (i === null ? i : (i + dir + visible.length) % visible.length)),
    [visible.length],
  );

  return (
    <>
      <div className="gallery-filters" role="group" aria-label={t("filterLabel")}>
        {(["all", "salon", "people"] as const).map((f) => (
          <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {t(`filters.${f}`)}
            <span className="ml-2 opacity-75 t-num" aria-hidden="true">
              {f === "all" ? photos.length : photos.filter((p) => p.category === f).length}
            </span>
          </button>
        ))}
      </div>

      <ul className="gallery-grid" aria-live="polite">
        {visible.map((p, i) => (
          <li key={p.id} className="gallery-item" data-shape={p.shape}>
            <button type="button" className="gallery-btn frame-img" onClick={(e) => {
                opener.current = e.currentTarget;
                setIndex(i);
              }} style={{ aspectRatio: `${p.width} / ${p.height}` }}>
              <Image
                src={p.src}
                alt={t("open", { alt: p.alt })}
                fill
                sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 46vw"
                placeholder="blur"
                blurDataURL={p.blurDataURL}
                className="object-cover"
              />
            </button>
          </li>
        ))}
      </ul>

      <Dialog.Root open={current !== null} onOpenChange={(o) => !o && setIndex(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="lightbox-overlay" />
          <Dialog.Content
            className="lightbox"
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              opener.current?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") step(1);
              if (e.key === "ArrowLeft") step(-1);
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
            <div className="lightbox-bar">
              <span aria-live="polite">
                {index !== null ? t("counter", { index: index + 1, total: visible.length }) : null}
              </span>
              <Dialog.Close className="icon-btn">
                <CloseIcon />
                <span className="sr-only">{t("close")}</span>
              </Dialog.Close>
            </div>
            <div className="lightbox-stage">
              {current ? (
                // the phone photos are small: never show them above ~1.25x their own pixels
                <div className="lightbox-frame" style={{ maxWidth: Math.round(current.width * 1.25), maxHeight: Math.round(current.height * 1.25) }}>
                  <Image
                    key={current.id}
                    src={current.src}
                    alt={current.alt}
                    fill
                    sizes={`min(100vw, ${Math.round(current.width * 1.25)}px)`}
                    placeholder="blur"
                    blurDataURL={current.blurDataURL}
                  />
                </div>
              ) : null}
            </div>
            <div>
              <p className="lightbox-caption">{current?.alt}</p>
              <div className="lightbox-nav">
                <button type="button" className="icon-btn" onClick={() => step(-1)}>
                  <ChevronIcon dir="left" />
                  <span className="sr-only">{t("prev")}</span>
                </button>
                <button type="button" className="icon-btn" onClick={() => step(1)}>
                  <ChevronIcon />
                  <span className="sr-only">{t("next")}</span>
                </button>
              </div>
              <p className="sr-only">{t("swipeHint")}</p>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
