/** Role → capability matrix (docs/PLAN.md "Admin"). Enforced on the server for every admin action. */
export type Role = "owner" | "reception" | "stylist";

export type Capability =
  | "calendar.all" // see every stylist's calendar
  | "appointments.manage" // create / move / cancel / status for any stylist
  | "appointments.own" // same, but only for the user's own staff profile
  | "customers.view"
  | "customers.edit"
  | "services.manage"
  | "staff.manage"
  | "staff.ownTime" // block own time off
  | "closures.manage"
  | "users.manage"
  | "audit.view"
  | "export";

const MATRIX: Record<Role, Capability[]> = {
  owner: [
    "calendar.all",
    "appointments.manage",
    "appointments.own",
    "customers.view",
    "customers.edit",
    "services.manage",
    "staff.manage",
    "staff.ownTime",
    "closures.manage",
    "users.manage",
    "audit.view",
    "export",
  ],
  reception: ["calendar.all", "appointments.manage", "customers.view", "customers.edit", "export"],
  stylist: ["appointments.own", "staff.ownTime"],
};

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  staffId: string | null;
  locale: "hu" | "sr" | "en";
}

export function can(user: Pick<SessionUser, "role"> | null | undefined, cap: Capability): boolean {
  return !!user && MATRIX[user.role].includes(cap);
}

/** May the user act on appointments/time of this staff member? */
export function canActForStaff(user: SessionUser, staffId: string): boolean {
  return can(user, "appointments.manage") || (can(user, "appointments.own") && user.staffId === staffId);
}

export function canSeeStaff(user: SessionUser, staffId: string): boolean {
  return can(user, "calendar.all") || user.staffId === staffId;
}
