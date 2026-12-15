import { getTranslations } from "next-intl/server";
import { getDb } from "@/lib/db";
import { can, requireUser } from "@/lib/auth";
import { getAdminLocale } from "@/lib/auth/locale";
import { loadAdminCatalog } from "@/lib/booking/admin";
import { isLocalDate, todayLocal } from "@/lib/booking/time";
import { NewBookingForm } from "@/components/admin/NewBookingForm";

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requireUser();
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  const db = await getDb();
  if (!db) return <p className="adm-msg adm-msg--err">{t("errors.no_database")}</p>;
  const { date } = await searchParams;
  const catalog = await loadAdminCatalog(db);
  const staff = catalog.staff.filter((m) => m.active && (can(user, "appointments.manage") || m.id === user.staffId));
  return (
    <>
      <div className="adm-head">
        <h1 className="adm-title">{t("newBooking.title")}</h1>
      </div>
      <p className="adm-sub">{t("newBooking.intro")}</p>
      {staff.length === 0 ? (
        <p className="adm-msg adm-msg--err">{t("errors.forbidden")}</p>
      ) : (
        <NewBookingForm
          services={catalog.services}
          departments={catalog.departments}
          staff={staff}
          defaultDate={date && isLocalDate(date) ? date : todayLocal(new Date(), "Europe/Belgrade")}
          ownStaffId={can(user, "appointments.manage") ? null : user.staffId}
        />
      )}
    </>
  );
}
