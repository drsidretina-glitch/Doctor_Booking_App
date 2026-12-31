import { calendarFile } from "@/lib/calendar";
import { ALL_SLOTS, isBookableDate } from "@/lib/slots";
import { supabaseAdmin } from "@/lib/supabase";

/** Calendar file for iPhone and Mac. Holds only the doctor, date and time, never the patient. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const doctorId = Number(params.get("doctor"));
  const date = params.get("date") ?? "";
  const time = params.get("time") ?? "";
  const now = new Date();

  if (
    !Number.isSafeInteger(doctorId) ||
    doctorId < 1 ||
    !isBookableDate(date, now) ||
    !ALL_SLOTS.includes(time)
  ) {
    return new Response("Appointment not found.", { status: 400 });
  }

  try {
    const { data, error } = await supabaseAdmin()
      .from("doctors")
      .select("name")
      .eq("id", doctorId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return new Response("Appointment not found.", { status: 404 });

    return new Response(calendarFile({ doctor: data.name, date, time }, now), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="appointment.ics"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Calendar file failed", error);
    return new Response("Please try again.", { status: 500 });
  }
}
