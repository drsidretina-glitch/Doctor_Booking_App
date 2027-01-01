import { SERVICES } from "./services";
import { addDays, dateParts } from "./slots";

export type Span = "day" | "month" | "year";

/** One line from the `dashboard_counts` SQL function. */
export type CountRow = {
  bucket: string;
  doctor_id: number;
  /** A reason for a visit or a kind of surgery. Null on bookings made before reasons were saved. */
  kind: string | null;
  state: "booked" | "seen" | "cancelled" | "surgery_planned" | "surgery_done";
  total: number;
};

export type Group = "cataract" | "retina" | "general" | "unknown";
export type Tally = Record<Group, number>;
export type Totals = { booked: Tally; seen: Tally; planned: Tally; done: Tally; cancelled: number };
export type Bar = { bucket: string; visits: Tally; surgeries: Tally };

export const GROUPS: { id: Group; label: string }[] = [
  { id: "cataract", label: "Cataract, glaucoma" },
  { id: "retina", label: "Retina" },
  { id: "general", label: "General" },
  { id: "unknown", label: "Not recorded" },
];

const empty = (): Tally => ({ cataract: 0, retina: 0, general: 0, unknown: 0 });
const pad = (n: number) => String(n).padStart(2, "0");

export function sum(tally: Tally) {
  return tally.cataract + tally.retina + tally.general + tally.unknown;
}

function groupOf(kind: string | null): Group {
  if (kind === "cataract" || kind === "cataract_glaucoma") return "cataract";
  if (kind === "retina") return "retina";
  return SERVICES.some(({ id }) => id === kind) ? "general" : "unknown";
}

/** The day, month or year around a date, its neighbours, and the bars its chart needs. */
export function period(span: Span, date: string) {
  const year = Number(date.slice(0, 4));
  if (span === "day") {
    return {
      from: date,
      to: date,
      previous: addDays(date, -1),
      next: addDays(date, 1),
      unit: "hour" as const,
      // Opening hours, 9am to 7pm.
      buckets: Array.from({ length: 10 }, (_, i) => pad(9 + i)),
    };
  }
  if (span === "month") {
    const from = `${date.slice(0, 7)}-01`;
    const next = `${addDays(from, 31).slice(0, 7)}-01`;
    const to = addDays(next, -1);
    return {
      from,
      to,
      previous: `${addDays(from, -1).slice(0, 7)}-01`,
      next,
      unit: "day" as const,
      buckets: Array.from({ length: Number(to.slice(8)) }, (_, i) => addDays(from, i)),
    };
  }
  return {
    from: `${year}-01-01`,
    to: `${year}-12-31`,
    previous: `${year - 1}-01-01`,
    next: `${year + 1}-01-01`,
    unit: "month" as const,
    buckets: Array.from({ length: 12 }, (_, i) => `${year}-${pad(i + 1)}`),
  };
}

export function periodTitle(span: Span, date: string) {
  const { weekday, day, month, year } = dateParts(date);
  return span === "day" ? `${weekday}, ${day} ${month} ${year}` : span === "month" ? `${month} ${year}` : `${year}`;
}

/** Adds up the rows, for one doctor or for everyone. "Booked" includes the patients already seen. */
export function totals(rows: CountRow[], doctorId?: number): Totals {
  const result: Totals = { booked: empty(), seen: empty(), planned: empty(), done: empty(), cancelled: 0 };
  for (const { doctor_id, kind, state, total } of rows) {
    if (doctorId !== undefined && doctor_id !== doctorId) continue;
    const group = groupOf(kind);
    if (state === "cancelled") result.cancelled += total;
    else if (state === "surgery_planned") result.planned[group] += total;
    else if (state === "surgery_done") result.done[group] += total;
    else {
      result.booked[group] += total;
      if (state === "seen") result.seen[group] += total;
    }
  }
  return result;
}

/** One bar per bucket, including the empty ones. Surgeries outside opening hours get their own bars. */
export function bars(rows: CountRow[], buckets: string[]): Bar[] {
  const all = [...new Set([...buckets, ...rows.map(({ bucket }) => bucket)])].sort();
  return all.map((bucket) => {
    const { booked, done } = totals(rows.filter((row) => row.bucket === bucket));
    return { bucket, visits: booked, surgeries: done };
  });
}

/** The smallest round number that fits the tallest bar and splits into two whole halves. */
export function axisTop(max: number) {
  if (max <= 2) return 2;
  const size = 10 ** Math.floor(Math.log10(max));
  return [10, 12, 16, 20, 24, 30, 40, 60, 80, 100]
    .map((step) => (step * size) / 10)
    .find((value) => value >= max && value % 2 === 0)!;
}
