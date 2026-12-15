import { salon } from "@/content/salon";

export type DayHours = { day: number; open: string; close: string };

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Current ISO weekday (1 = Mon) and minutes since midnight in Europe/Belgrade. */
export function belgradeNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: salon.timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { day, minutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export type OpenState =
  | { open: true; closesAt: string }
  | { open: false; opensToday: boolean; opensDay: number; opensAt: string };

export function openState(hours: readonly DayHours[] = salon.openingHours, date = new Date()): OpenState {
  const now = belgradeNow(date);
  const today = hours.find((h) => h.day === now.day);
  if (today && now.minutes >= toMin(today.open) && now.minutes < toMin(today.close)) {
    return { open: true, closesAt: today.close };
  }
  if (today && now.minutes < toMin(today.open)) {
    return { open: false, opensToday: true, opensDay: now.day, opensAt: today.open };
  }
  for (let i = 1; i <= 7; i++) {
    const d = ((now.day - 1 + i) % 7) + 1;
    const h = hours.find((x) => x.day === d);
    if (h) return { open: false, opensToday: false, opensDay: d, opensAt: h.open };
  }
  return { open: false, opensToday: false, opensDay: 1, opensAt: "08:00" };
}

/** Mon–Sun rows for display; closed days have null hours. */
export function weekRows(hours: readonly DayHours[] = salon.openingHours) {
  return [1, 2, 3, 4, 5, 6, 7].map((day) => {
    const h = hours.find((x) => x.day === day);
    return { day, open: h?.open ?? null, close: h?.close ?? null };
  });
}
