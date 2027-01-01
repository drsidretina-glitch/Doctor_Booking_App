import { expect, it } from "vitest";
import { fetchRows, groupByDate, sortAppointments, wholeDays, type Appointment } from "../src/lib/queue";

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
