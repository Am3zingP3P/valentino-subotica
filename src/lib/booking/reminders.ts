/** 24 h reminder e-mails. Idempotent: each appointment is claimed (reminder_sent_at) before sending. */
import { sql, type Db } from "@/lib/db/sql";
import { BOOKING_RULES } from "./config";
import type { PublicBooking } from "./public-types";
import { getServerSecret, manageTokenFor, sha256 } from "./security";
import { toPublicBooking } from "./service";

export interface DueReminder {
  id: string;
  to: string;
  booking: PublicBooking;
  manageToken: string;
  uid: string;
}

/** Claims appointments starting within the reminder window that have an e-mail and no reminder yet. */
export async function claimDueReminders(db: Db, now = new Date(), limit = 50): Promise<DueReminder[]> {
  const until = new Date(now.getTime() + BOOKING_RULES.reminderHoursBefore * 3_600_000);
  const secret = await getServerSecret(db);
  const claimed = await db.query<{ id: string }>(sql`
    update appointments set reminder_sent_at = ${now}
    where id in (
      select id from appointments
      where status in ('booked', 'confirmed') and customer_email is not null and reminder_sent_at is null
        and starts_at > ${now} and starts_at <= ${until}
        and created_at < starts_at - interval '3 hours'
      order by starts_at limit ${limit}
    ) and reminder_sent_at is null
    returning id`);
  if (claimed.length === 0) return [];
  const rows = await db.query<Parameters<typeof toPublicBooking>[0] & { id: string }>(sql`
    select a.id, a.status, a.starts_at, a.ends_at, a.department_id, a.staff_id, s.display_name as staff_name, a.any_staff,
      a.customer_name, a.customer_email, a.locale, a.total_price_rsd, a.price_from,
      coalesce((select json_agg(json_build_object('id', x.service_id, 'name', x.name, 'durationMin', x.duration_min,
        'priceRsd', x.price_rsd, 'priceFrom', x.price_from) order by x.position)
        from appointment_services x where x.appointment_id = a.id), '[]'::json) as services
    from appointments a join staff s on s.id = a.staff_id where a.id = any(${claimed.map((c) => c.id)})`);
  return rows.map((row) => {
    const token = manageTokenFor(row.id, secret);
    return { id: row.id, to: row.customer_email!, booking: toPublicBooking(row, now), manageToken: token, uid: sha256(token).slice(0, 32) };
  });
}

export async function releaseReminder(db: Db, id: string): Promise<void> {
  await db.query(sql`update appointments set reminder_sent_at = null where id = ${id}`);
}
