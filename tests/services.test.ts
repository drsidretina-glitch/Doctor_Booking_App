import { expect, it } from "vitest";
import { SERVICES, findService } from "../src/lib/services";

it("sends each kind of visit to the right doctor", () => {
  // Ids from supabase/migrations/0001_booking.sql.
  const [uma, siddharth] = [1, 2];
  expect(findService("retina")?.doctorId).toBe(siddharth);
  expect(findService("cataract_glaucoma")?.doctorId).toBe(uma);
  expect(findService("general")?.doctorId).toBe(uma);
});

it("uses ids the database accepts and rejects unknown ones", () => {
  for (const { id } of SERVICES) expect(id).toMatch(/^[a-z_]{1,40}$/);
  for (const id of ["dental", "", null, undefined]) expect(findService(id)).toBeUndefined();
});
