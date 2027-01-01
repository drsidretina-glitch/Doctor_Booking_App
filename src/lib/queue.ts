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
  /** Only on cancelled ones. */
  cancelled_by_name?: string;
};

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
