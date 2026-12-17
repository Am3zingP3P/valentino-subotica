import type { ReactNode } from "react";
import { SectionTag } from "@/components/ui/SectionTag";
import { Headline } from "@/components/ui/Headline";
import { RevealItem } from "@/components/motion/Reveal";
import { cx } from "@/components/ui/cx";

/**
 * Dark page-opening band that sits under the transparent header: tag, big two-line H1, lead; optional aside
 * (right column on desktop) and children (actions/notes under the lead).
 */
export function PageIntro({
  no = "01",
  tag,
  first,
  second,
  lead,
  aside,
  children,
  className,
  id = "page-title",
}: {
  no?: string;
  tag: string;
  first: ReactNode;
  second?: ReactNode;
  lead?: string;
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section data-header-overlay className={cx("world-dark grain pg-hero", className)} aria-labelledby={id}>
      <div className="container-v pg-head" style={{ marginBottom: 0 }}>
        <div className="pg-head-main">
          <SectionTag no={no}>{tag}</SectionTag>
          <Headline as="h1" id={id} className="pg-h1" first={first} second={second} reveal waitForIntro />
          {lead ? (
            <RevealItem delay={250} waitForIntro distance={24}>
              <p className="pg-lead">{lead}</p>
            </RevealItem>
          ) : null}
          {children ? (
            <RevealItem delay={350} waitForIntro distance={24} className="grid gap-5 justify-items-start">
              {children}
            </RevealItem>
          ) : null}
        </div>
        {aside ? <div className="pg-head-aside">{aside}</div> : null}
      </div>
    </section>
  );
}
