import { expect, it } from "vitest";
import { fetchRows, groupByDate, nextPatient, searchTerm, sortAppointments, waitedMinutes, wholeDays, type Appointment } from "../src/lib/queue";

function item(id: number, slot_date: string, slot_time: string, doctor_id = 1): Appointment {
  return { id, doctor_id, slot_date, slot_time, patient_name: "Asha", phone: "9876543210", status: "booked", reason: null };
}

const list = [
  item(1, "2027-01-03", "09:00:00"),
  item(2, "2027-01-02", "18:45:00"),
  item(3, "2027-01-02", "09:00:00", 2),
  item(4, "2027-01-02", "09:00:00", 1),
];

it("sorts soonest first or newest first", () => {
  expect(sortAppointments(list).map(({ id }) => id)).toEqual([4, 3, 2, 1]);
  expect(sortAppointments(list, true).map(({ id }) => id)).toEqual([1, 2, 3, 4]);
});

it("groups a sorted list by day", () => {
  const days = groupByDate(sortAppointments(list));
  expect(days.map(({ date, items }) => [date, items.length])).toEqual([["2027-01-02", 3], ["2027-01-03", 1]]);
  expect(groupByDate([])).toEqual([]);
});

it("picks who is next", () => {
  const now = Date.parse("2027-01-02T10:00:00+05:30");
  const day = [
    item(1, "2027-01-02", "09:00:00"),
    item(2, "2027-01-02", "09:45:00"),
    item(3, "2027-01-02", "10:15:00"),
  ];
  // 09:00 is long overdue; 09:45 is exactly 15 minutes late.
  expect(nextPatient(day, now)?.id).toBe(2);
  expect(nextPatient(day, now + 60_000)?.id).toBe(3);
  expect(nextPatient(day.slice(0, 1), now)?.id).toBe(1);

  const arrived = (i: number, at: string | null): Appointment => ({ ...day[i], status: "arrived", arrived_at: at });
  // First come, first served, whatever the booked time.
  expect(nextPatient([arrived(0, null), arrived(1, "2027-01-02T04:20:00Z"), arrived(2, "2027-01-02T04:10:00Z")], now)?.id).toBe(3);
  expect(nextPatient([{ ...day[0], status: "done" }], now)).toBeNull();
});

it("counts whole minutes waited", () => {
  const now = Date.parse("2027-01-02T10:00:00Z");
  expect(waitedMinutes("2027-01-02T09:47:30Z", now)).toBe(12);
  expect(waitedMinutes("2027-01-02T10:00:05Z", now)).toBe(0);
  expect(waitedMinutes(null, now)).toBeNull();
});

it("understands names and phone numbers in a search", () => {
  expect(searchTerm(" Ash ")).toEqual({ column: "patient_name", pattern: "%Ash%" });
  expect(searchTerm("+91 98765 43210")).toEqual({ column: "phone", pattern: "%9876543210%" });
  expect(searchTerm("432")).toEqual({ column: "phone", pattern: "%432%" });
  for (const text of ["", "a", "98", "%%%", "_*"]) expect(searchTerm(text), text).toBeNull();
});

it("drops a last day that may be incomplete, unless it is the only one", () => {
  expect(wholeDays(sortAppointments(list, true)).map(({ id }) => id)).toEqual([1]);
  expect(wholeDays(list.slice(1))).toHaveLength(3);
});

it("reads past Supabase's 1000-row limit and stops at the limit asked for", async () => {
  const all = Array.from({ length: 2300 }, (_, i) => i);
  const query = async (from: number, to: number) => ({ data: all.slice(from, Math.min(to + 1, from + 1000)), error: null });
  expect(await fetchRows(query)).toEqual(all);
  expect(await fetchRows(query, 1101)).toEqual(all.slice(0, 1101));
  await expect(fetchRows(async () => ({ data: null, error: new Error("down") }))).rejects.toThrow("down");
});
