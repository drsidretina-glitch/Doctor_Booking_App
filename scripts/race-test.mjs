// Fires 20 simultaneous bookings for one slot at the real database. Exactly one must win.
import { createClient } from "@supabase/supabase-js";

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env first.");
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const doctor = await db.from("doctors").select("id").limit(1).single();
if (doctor.error) {
  console.error("Could not read doctors:", doctor.error.message);
  process.exit(1);
}

// A date in the past, so it can never clash with a real booking.
const slot = { doctor_id: doctor.data.id, slot_date: "2000-01-01", slot_time: "09:00" };
const removeTestRow = () => db.from("appointments").delete().match(slot);

await removeTestRow();
const results = await Promise.all(
  Array.from({ length: 20 }, (_, i) =>
    db.from("appointments").insert({ ...slot, patient_name: `Race test ${i}`, phone: "9999999999" }),
  ),
);
const cleanup = await removeTestRow();

const won = results.filter((r) => !r.error).length;
const refused = results.filter((r) => r.error?.code === "23505").length;
console.log(`Booked: ${won}, refused as already taken: ${refused}, other errors: ${20 - won - refused}`);
if (cleanup.error) console.error("Could not remove the test row:", cleanup.error.message);

const passed = won === 1 && refused === 19 && !cleanup.error;
console.log(passed ? "PASS" : "FAIL");
process.exitCode = passed ? 0 : 1;
