import { expect, it } from "vitest";
import { axisTop, bars, period, sum, totals, type CountRow } from "../src/lib/dashboard";

const rows: CountRow[] = [
  { bucket: "2027-01-01", doctor_id: 1, kind: "cataract_glaucoma", state: "booked", total: 2 },
  { bucket: "2027-01-01", doctor_id: 1, kind: "cataract_glaucoma", state: "seen", total: 3 },
  { bucket: "2027-01-01", doctor_id: 1, kind: null, state: "seen", total: 1 },
  { bucket: "2027-01-02", doctor_id: 2, kind: "retina", state: "booked", total: 4 },
  { bucket: "2027-01-02", doctor_id: 2, kind: "retina", state: "surgery_done", total: 2 },
  { bucket: "2027-01-02", doctor_id: 1, kind: "cataract", state: "surgery_planned", total: 1 },
  { bucket: "2027-01-02", doctor_id: 1, kind: "general", state: "cancelled", total: 5 },
];

it("adds up appointments and surgeries, and counts seen patients as booked too", () => {
  const all = totals(rows);
  expect(all.booked).toEqual({ cataract: 5, retina: 4, general: 0, unknown: 1 });
  expect(all.seen).toEqual({ cataract: 3, retina: 0, general: 0, unknown: 1 });
  expect([sum(all.planned), sum(all.done), all.cancelled]).toEqual([1, 2, 5]);
  expect(all.done.retina).toBe(2);
});

it("splits by doctor without losing anyone", () => {
  const [uma, siddharth] = [totals(rows, 1), totals(rows, 2)];
  expect(sum(uma.booked) + sum(siddharth.booked)).toBe(sum(totals(rows).booked));
  expect([sum(uma.done), sum(siddharth.done)]).toEqual([0, 2]);
});

it("knows the edges of days, months and years", () => {
  expect(period("day", "2027-01-01")).toMatchObject({ previous: "2026-12-31", next: "2027-01-02", unit: "hour" });
  const february = period("month", "2028-02-15");
  expect(february).toMatchObject({ from: "2028-02-01", to: "2028-02-29", previous: "2028-01-01", next: "2028-03-01" });
  expect(february.buckets).toHaveLength(29);
  expect(period("month", "2026-12-31")).toMatchObject({ to: "2026-12-31", next: "2027-01-01" });
  expect(period("year", "2027-06-01").buckets.at(-1)).toBe("2027-12");
});

it("gives every bucket a bar and adds ones outside opening hours", () => {
  const days = bars(rows, period("month", "2027-01-01").buckets);
  expect(days).toHaveLength(31);
  expect([sum(days[0].visits), sum(days[1].visits), sum(days[1].surgeries), sum(days[2].visits)]).toEqual([6, 4, 2, 0]);
  const early = bars([{ ...rows[4], bucket: "07" }], ["09", "10"]);
  expect(early.map(({ bucket }) => bucket)).toEqual(["07", "09", "10"]);
});

it("rounds the axis up to an even number", () => {
  expect([0, 1, 3, 7, 11, 40, 75, 101].map(axisTop)).toEqual([2, 2, 4, 8, 12, 40, 80, 120]);
});
