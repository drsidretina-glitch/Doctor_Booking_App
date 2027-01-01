import type { VisitSurgery } from "./surgery";

export type Status = "booked" | "arrived" | "done" | "cancelled";

export type Appointment = {
  id: number;
  doctor_id: number;
  slot_date: string;
  slot_time: string;
  patient_name: string;
  phone: string;
  status: Status;
  /** Null for bookings made before reasons were saved. */
  reason: string | null;
  /** When staff marked the patient as arrived. */
  arrived_at?: string | null;
  /** Surgeries advised at this visit. Not on cancelled ones. */
  surgeries?: VisitSurgery[];
  /** Only on cancelled ones. */
  cancelled_by_name?: string;
};

/** Patients this late no longer count as the next to arrive, unless nobody else is left. */
const LATE_MINUTES = 15;

/** Who staff should deal with next: whoever has waited longest, else the next booking to arrive. */
export function nextPatient(list: Appointment[], now: number): Appointment | null {
  const waiting = list.filter((item) => item.status === "arrived");
  if (waiting.length > 0) {
    // No arrival time yet means they were marked a moment ago.
    const since = (item: Appointment) => (item.arrived_at ? Date.parse(item.arrived_at) : Infinity);
    return waiting.reduce((first, item) => (since(item) < since(first) ? item : first));
  }
  const coming = list.filter((item) => item.status === "booked");
  const due = (item: Appointment) => Date.parse(`${item.slot_date}T${item.slot_time.slice(0, 5)}:00+05:30`);
  return coming.find((item) => due(item) >= now - LATE_MINUTES * 60_000) ?? coming[0] ?? null;
}

/** Whole minutes since the patient arrived, or null if that is not known. */
export function waitedMinutes(arrivedAt: string | null | undefined, now: number) {
  return arrivedAt ? Math.max(0, Math.floor((now - Date.parse(arrivedAt)) / 60_000)) : null;
}

export type SearchTerm = { column: "patient_name" | "phone"; pattern: string };

/** What to look for, or null while the text is too short. */
export function searchTerm(text: string): SearchTerm | null {
  if (/^[\d\s+()-]+$/.test(text)) {
    const digits = text.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    return digits.length >= 3 ? { column: "phone", pattern: `%${digits}%` } : null;
  }
  // These have a special meaning in a database search.
  const name = text.replace(/[%_*\\]/g, "").trim().slice(0, 100);
  return name.length >= 2 ? { column: "patient_name", pattern: `%${name}%` } : null;
}

/** Supabase returns at most this many rows per request. */
const PAGE = 1000;

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

/** Reads up to `limit` rows, in as many requests as that takes. The query needs a fixed order. */
export async function fetchRows<T>(query: (from: number, to: number) => Page<T>, limit = Infinity): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < limit) {
    const size = Math.min(PAGE, limit - rows.length);
    const { data, error } = await query(rows.length, rows.length + size - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < size) break;
  }
  return rows;
}

/** Sorts by date and time, soonest first or newest first. */
export function sortAppointments(list: Appointment[], newestFirst = false) {
  const key = (item: Appointment) => `${item.slot_date} ${item.slot_time}`;
  const sorted = [...list].sort(
    (a, b) => key(a).localeCompare(key(b)) || a.doctor_id - b.doctor_id || a.id - b.id,
  );
  return newestFirst ? sorted.reverse() : sorted;
}

/** Drops the last day of a list that was cut short, so a day is never shown half complete. */
export function wholeDays(list: Appointment[]) {
  const last = list.at(-1)?.slot_date;
  return list[0]?.slot_date === last ? list : list.filter((item) => item.slot_date !== last);
}

/** Splits a sorted list into days, keeping its order. */
export function groupByDate(list: Appointment[]) {
  const days: { date: string; items: Appointment[] }[] = [];
  for (const item of list) {
    const last = days.at(-1);
    if (last?.date === item.slot_date) last.items.push(item);
    else days.push({ date: item.slot_date, items: [item] });
  }
  return days;
}
