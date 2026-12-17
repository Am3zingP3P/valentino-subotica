import { getTranslations } from "next-intl/server";
import type { SalonImageId } from "@/components/site/salon-images";
import { salonImage } from "@/components/site/salon-images";
import { Headline } from "@/components/ui/Headline";
import { SectionTag } from "@/components/ui/SectionTag";
import { Photo } from "@/components/ui/Photo";
import { HorizontalStrip } from "./HorizontalStrip";
import s from "./home.module.css";

/** Order + height class (tall / mid / low) — low-resolution detail shots stay smaller. */
const ITEMS: { id: SalonImageId; size: "tall" | "mid" | "low"; pos?: string }[] = [
  { id: "people-under-arch", size: "tall", pos: "50% 30%" },
  { id: "boombox-shelf", size: "low" },
  { id: "gilded-mirror", size: "mid" },
  { id: "barber-in-the-room", size: "tall", pos: "50% 35%" },
  { id: "wall-clock", size: "low" },
  { id: "studded-chair", size: "mid" },
  { id: "green-room", size: "low" },
  { id: "mirror-and-sconce", size: "mid" },
  { id: "people-selfie", size: "tall", pos: "50% 30%" },
  { id: "sink-and-tiles", size: "low" },
  { id: "waiting-chairs", size: "mid" },
];

/** 05 · Inside the salon: horizontal strip of mono photos, colour on hover (pinned on desktop). */
export async function InsideSalon() {
  const t = await getTranslations("site.home.inside");

  const head = (
    <div className={s.head}>
      <div className={s.headMain}>
        <SectionTag no="05">{t("tag")}</SectionTag>
        <Headline as="h2" id="home-inside-title" first={t("titleA")} second={t("titleB")} reveal />
      </div>
      <p className={s.headAside}>{t("intro")}</p>
    </div>
  );

  return (
    <HorizontalStrip head={head} label={t("stripLabel")} count={ITEMS.length} labelledBy="home-inside-title">
      {ITEMS.map((item, i) => {
        const img = salonImage(item.id);
        const ratio = img.width / img.height;
        return (
          <li key={item.id} className={s.stripItem} data-size={item.size} style={{ ["--r" as string]: ratio }}>
            <figure className={s.stripFigure}>
              <Photo
                id={item.id}
                tone="hover"
                ratio={ratio}
                position={item.pos}
                reveal={false}
                sizes="(min-width: 1024px) 34vw, 72vw"
                className={s.stripPhoto}
              />
              <figcaption className={s.stripCaption}>
                <span className={s.stripNo}>{String(i + 1).padStart(2, "0")}</span>
                {t(`items.${item.id}`)}
              </figcaption>
            </figure>
          </li>
        );
      })}
    </HorizontalStrip>
  );
}
