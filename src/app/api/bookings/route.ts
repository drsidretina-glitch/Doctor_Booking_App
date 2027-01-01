import { connectionHash } from "@/lib/connection";
import { findService } from "@/lib/services";
import { cleanPhone, daySlots } from "@/lib/slots";
import { supabaseAdmin } from "@/lib/supabase";

// What book_appointment() in the database can answer besides "booked".
const REFUSALS: Record<string, [status: number, message: string]> = {
  taken: [409, "That slot was just taken, please pick another."],
  phone_limit: [
    429,
    "This mobile number already has 3 upcoming appointments. Please call the hospital to book another.",
  ],
  connection_limit: [
    429,
    "Too many bookings from this connection. Please try again in an hour, or call the hospital.",
  ],
};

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
  // Missing only from a page opened before reasons existed.
  const reason = body?.reason ?? null;

  if (!Number.isSafeInteger(doctorId) || doctorId < 1) return fail(400, "Please choose a doctor.");
  if (!name || name.length > 100) return fail(400, "Please enter your name.");
  if (!phone) return fail(400, "Please enter a 10-digit mobile number.");
  if (reason !== null && !findService(reason)) return fail(400, "Please choose what you need.");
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

    // One step in the database: it checks the limits, and its unique rule decides who gets the slot.
    const { data: outcome, error } = await db.rpc("book_appointment", {
      p_doctor_id: doctorId,
      p_date: date,
      p_time: time,
      p_name: name,
      p_phone: phone,
      p_connection: connectionHash(request.headers, process.env.SUPABASE_SECRET_KEY!),
      p_reason: reason,
    });
    if (error) throw error;
    if (outcome === "booked") {
      return Response.json({ doctor: doctor.data.name, date, time, name }, { status: 201 });
    }
    const refusal = REFUSALS[outcome];
    if (!refusal) throw new Error("Unknown booking outcome");
    return fail(...refusal);
  } catch (error) {
    // Log only the code: database messages can contain patient details.
    console.error("Booking failed", (error as { code?: string }).code ?? (error as Error).name);
    return fail(500, "We could not confirm your booking. Please tap Book again.");
  }
}
