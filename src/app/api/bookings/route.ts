import { cleanPhone, daySlots } from "@/lib/slots";
import { supabaseAdmin } from "@/lib/supabase";

const UNIQUE_VIOLATION = "23505";

function fail(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const doctorId = Number(body?.doctorId);
  const date = String(body?.date ?? "");
  const time = String(body?.time ?? "");
  const name = String(body?.name ?? "").trim();
  const phone = cleanPhone(String(body?.phone ?? ""));

  if (!Number.isSafeInteger(doctorId) || doctorId < 1) return fail(400, "Please choose a doctor.");
  if (!name || name.length > 100) return fail(400, "Please enter your name.");
  if (!phone) return fail(400, "Please enter a 10-digit mobile number.");
  // Also covers bad dates, bad times and slots that have already started.
  if (!daySlots(date, [], new Date()).free.includes(time)) {
    return fail(409, "That time is no longer available, please pick another.");
  }

  try {
    const db = supabaseAdmin();
    const doctor = await db
      .from("doctors")
      .select("name")
      .eq("id", doctorId)
      .eq("active", true)
      .maybeSingle();
    if (doctor.error) throw doctor.error;
    if (!doctor.data) return fail(400, "That doctor is not available. Please choose another.");

    const confirmation = { doctor: doctor.data.name, date, time, name };

    // Insert without checking first: the unique rule in the database decides who gets the slot.
    const { error } = await db.from("appointments").insert({
      doctor_id: doctorId,
      slot_date: date,
      slot_time: time,
      patient_name: name,
      phone,
    });
    if (!error) return Response.json(confirmation, { status: 201 });
    if (error.code !== UNIQUE_VIOLATION) throw error;

    // If the reply to a successful booking was lost, the patient taps Book again.
    // Confirm their own booking instead of telling them someone else took it.
    const own = await db
      .from("appointments")
      .select("id")
      .eq("doctor_id", doctorId)
      .eq("slot_date", date)
      .eq("slot_time", time)
      .eq("phone", phone)
      .eq("patient_name", name)
      .maybeSingle();
    if (own.error) throw own.error;
    if (own.data) return Response.json(confirmation);

    return fail(409, "That slot was just taken, please pick another.");
  } catch (error) {
    // Log only the code: database messages can contain patient details.
    console.error("Booking failed", (error as { code?: string }).code ?? (error as Error).name);
    return fail(500, "We could not confirm your booking. Please tap Book again.");
  }
}
