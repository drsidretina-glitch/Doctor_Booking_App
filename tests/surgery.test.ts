import { expect, it } from "vitest";
import { checkSurgery } from "../src/lib/surgery";

const plan = { kind: "cataract", doctor_id: 1, surgery_date: "2027-01-05", surgery_time: "10:30" };
const check = (change: object) => checkSurgery({ ...plan, ...change }, "2027-01-01", "2027-01-02");

it("accepts a complete plan, from the day of the visit onwards", () => {
  expect(check({})).toEqual(plan);
  expect(check({ surgery_date: "2027-01-01", surgery_time: "07:00:00", patient_name: "ignored" })).toEqual({
    ...plan,
    surgery_date: "2027-01-01",
    surgery_time: "07:00",
  });
});

it("explains what is wrong with a bad plan", () => {
  expect(check({ kind: "general" })).toMatch("cataract or retina");
  expect(check({ doctor_id: "x" })).toMatch("surgeon");
  expect(check({ surgery_date: "2027-02-30" })).toMatch("date");
  expect(check({ surgery_date: "2026-12-31" })).toMatch("before the visit");
  expect(check({ surgery_date: "2072-01-05" })).toMatch("year");
  expect(check({ surgery_time: "25:00" })).toMatch("time");
  expect(checkSurgery(null, "2027-01-01", "2027-01-02")).toBeTypeOf("string");
});
