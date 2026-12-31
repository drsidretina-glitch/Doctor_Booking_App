import { daySlots, isBookableDate } from "@/lib/slots";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const doctorId = Number(params.get("doctor"));
  const date = params.get("date") ?? "";
  const now = new Date();

  if (!Number.isSafeInteger(doctorId) || doctorId < 1 || !isBookableDate(date, now)) {
    return Response.json({ error: "Please choose a doctor and a valid date." }, { status: 400 });
  }

  try {
    const { data, error } = await supabaseAdmin()
      .from("appointments")
      .select("slot_time")
      .eq("doctor_id", doctorId)
      .eq("slot_date", date);
    if (error) throw error;

    // Times only: never send patient details to the browser.
    const bookedTimes = data.map((row) => row.slot_time as string);
    return Response.json(daySlots(date, bookedTimes, now), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Loading slots failed", error);
    return Response.json({ error: "We could not load the times. Please try again." }, { status: 500 });
  }
}
