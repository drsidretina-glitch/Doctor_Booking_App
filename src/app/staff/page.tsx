import { redirect } from "next/navigation";
import { bookingWindow, isRealDate } from "@/lib/slots";
import { getStaff } from "@/lib/staff";
import { supabaseAdmin } from "@/lib/supabase";
import { StaffQueue, type Appointment, type Doctor } from "./StaffQueue";

async function loadDay(date: string) {
  try {
    const db = supabaseAdmin();
    const [doctors, appointments] = await Promise.all([
      db.from("doctors").select("id, name").order("name"),
      db
        .from("appointments")
        .select("id, doctor_id, slot_time, patient_name, phone, status, reason")
        .eq("slot_date", date)
        .order("slot_time")
        .order("doctor_id"),
    ]);
    if (doctors.error) throw doctors.error;
    if (appointments.error) throw appointments.error;
    return { doctors: doctors.data as Doctor[], appointments: appointments.data as Appointment[] };
  } catch (error) {
    console.error("Loading the queue failed", (error as { code?: string }).code);
    return null;
  }
}

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const staff = await getStaff();
  if (!staff) redirect("/staff/login");

  const today = bookingWindow(new Date()).first;
  const asked = (await searchParams).date;
  const date = typeof asked === "string" && isRealDate(asked) ? asked : today;
  const day = await loadDay(date);

  return (
    <StaffQueue
      key={date}
      staffName={staff.name}
      date={date}
      today={today}
      doctors={day?.doctors ?? []}
      appointments={day?.appointments ?? null}
    />
  );
}
