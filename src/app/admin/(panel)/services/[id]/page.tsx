import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { loadAdminCatalog, type ServiceInput } from "@/lib/booking/admin";
import { ServiceEditor } from "@/components/admin/Forms";

export default async function ServicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("services.manage");
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const { id } = await params;
  const c = await loadAdminCatalog(db);
  let initial: ServiceInput;
  if (id === "new") {
    initial = {
      department: "men",
      categoryId: c.categories.find((x) => x.department === "men")?.id ?? "",
      name: { hu: "", sr: "", en: "" },
      description: { hu: "", sr: "", en: "" },
      durationMin: 30,
      bufferMin: 5,
      priceRsd: null,
      priceFrom: false,
      requiresConsultation: false,
      combinable: true,
      active: true,
      sort: 50,
      staffIds: [],
    };
  } else {
    const s = c.services.find((x) => x.id === id);
    if (!s) notFound();
    initial = { ...s, staffIds: c.staff.filter((m) => m.serviceIds.includes(s.id)).map((m) => m.id) };
  }
  return (
    <>
      <div className="adm-head">
        <Link className="adm-btn adm-btn--ghost adm-btn--sm" href="/admin/services">
          ← {t("common.back")}
        </Link>
        <h1 className="adm-title">{id === "new" ? t("services.new") : t("services.edit")}</h1>
      </div>
      <ServiceEditor initial={initial} categories={c.categories} staff={c.staff.map((m) => ({ id: m.id, name: m.displayName.hu, department: m.department }))} />
    </>
  );
}
