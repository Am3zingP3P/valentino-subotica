import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { can, requireUser } from "@/lib/auth";
import { isDemoMode } from "@/lib/db";
import { getAdminLocale } from "@/lib/auth/locale";
import { AdminShell, type NavItem } from "@/components/admin/AdminShell";

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const t = await getTranslations({ locale: await getAdminLocale(), namespace: "admin" });
  const items: NavItem[] = [
    { href: "/admin", key: "calendar" },
    { href: "/admin/new", key: "newBooking" },
    ...(can(user, "customers.view") ? [{ href: "/admin/customers", key: "customers" }] : []),
    ...(can(user, "services.manage") ? [{ href: "/admin/services", key: "services" }] : []),
    ...(can(user, "staff.manage") || can(user, "staff.ownTime") ? [{ href: "/admin/staff", key: "staff" }] : []),
    ...(can(user, "closures.manage") ? [{ href: "/admin/closures", key: "closures" }] : []),
    ...(can(user, "users.manage") ? [{ href: "/admin/users", key: "users" }] : []),
    ...(can(user, "audit.view") ? [{ href: "/admin/audit", key: "audit" }] : []),
    { href: "/admin/account", key: "account" },
  ];
  return (
    <AdminShell items={items} userName={user.name} roleLabel={t(`roles.${user.role}`)} demo={isDemoMode()}>
      {children}
    </AdminShell>
  );
}
