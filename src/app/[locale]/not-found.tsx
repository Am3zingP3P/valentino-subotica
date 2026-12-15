import { getTranslations } from "next-intl/server";
import { Section, Container } from "@/components/ui/Section";
import { LinkButton } from "@/components/ui/Button";

/** Localized 404 inside the site chrome (rendered for notFound() and unknown paths via (site)/[...rest]). */
export default async function NotFound() {
  const t = await getTranslations("site.notFound");
  const tc = await getTranslations("common.cta");
  return (
    <Section tone="saffron" top grain className="page-hero">
      <Container className="grid gap-6 justify-items-start">
        <p className="nf-number" aria-hidden="true">
          {t("label")}
        </p>
        <h1 className="t-d1">{t("title")}</h1>
        <p className="t-lead t-muted">{t("body")}</p>
        <div className="flex flex-wrap gap-3 mt-2">
          <LinkButton href="/" size="lg">
            {t("home")}
          </LinkButton>
          <LinkButton href="/book" variant="secondary" size="lg">
            {tc("book")}
          </LinkButton>
        </div>
      </Container>
    </Section>
  );
}
