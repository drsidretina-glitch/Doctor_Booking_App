import { redirect } from "next/navigation";
import { fetchRows, sortAppointments, wholeDays, type Appointment } from "@/lib/queue";
import { bookingWindow, isRealDate } from "@/lib/slots";
import { getStaff } from "@/lib/staff";
import { supabaseAdmin } from "@/lib/supabase";
import { StaffQueue, type Doctor, type View } from "./StaffQueue";

const COLUMNS = "doctor_id, slot_date, slot_time, patient_name, phone, reason";
/** How many past appointments to show at first, and to add with each "Show older". */
const PAST_STEP = 100;

async function loadDoctors() {
  const { data, error } = await supabaseAdmin().from("doctors").select("id, name").order("name");
  if (error) throw error;
  return data as Doctor[];
}

async function loadDay(date: string) {
  const { data, error } = await supabaseAdmin()
    .from("appointments")
    .select(`id, status, ${COLUMNS}`)
    .eq("slot_date", date)
    .order("slot_time")
    .order("doctor_id");
  if (error) throw error;
  return data as Appointment[];
}

/** Everything after or before today, including cancelled appointments. */
async function loadList(view: "upcoming" | "past", today: string, limit?: number) {
  const db = supabaseAdmin();
  const compare = view === "past" ? "lt" : "gt";
  const ascending = view === "upcoming";
  const [live, cancelled] = await Promise.all([
    fetchRows(
      (from, to) =>
        db
          .from("appointments")
          .select(`id, status, ${COLUMNS}`)
          .filter("slot_date", compare, today)
          .order("slot_date", { ascending })
          .order("slot_time", { ascending })
          .order("doctor_id", { ascending })
          .order("id", { ascending })
          .range(from, to),
      limit,
    ),
    fetchRows(
      (from, to) =>
        db
          .from("cancelled_appointments")
          .select(`id:appointment_id, cancelled_by_name, ${COLUMNS}`)
          .filter("slot_date", compare, today)
          .order("slot_date", { ascending })
          .order("slot_time", { ascending })
          .order("doctor_id", { ascending })
          .order("appointment_id", { ascending })
          .range(from, to),
      limit,
    ),
  ]);
  const all = [...live, ...cancelled.map((item) => ({ ...item, status: "cancelled" }))] as Appointment[];
  return sortAppointments(all, view === "past");
}

async function load(view: View, date: string, today: string, show: number) {
  try {
    const [doctors, appointments] = await Promise.all([
      loadDoctors(),
      // One extra past row tells us whether there are older ones.
      view === "day" ? loadDay(date) : loadList(view, today, view === "past" ? show + 1 : undefined),
    ]);
    const more = view === "past" && appointments.length > show;
    return { doctors, appointments: more ? wholeDays(appointments) : appointments, more };
  } catch (error) {
    console.error("Loading the queue failed", (error as { code?: string }).code);
    return null;
  }
}

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const staff = await getStaff();
  if (!staff) redirect("/staff/login");

  const today = bookingWindow(new Date()).first;
  const params = await searchParams;
  const view: View = params.view === "upcoming" || params.view === "past" ? params.view : "day";
  const date = typeof params.date === "string" && isRealDate(params.date) ? params.date : today;
  const asked = Number(params.show);
  const show = Number.isSafeInteger(asked) && asked > PAST_STEP ? asked : PAST_STEP;
  const result = await load(view, date, today, show);

  return (
    <StaffQueue
      key={view === "day" ? date : view}
      staffName={staff.name}
      view={view}
      date={date}
      today={today}
      doctors={result?.doctors ?? []}
      appointments={result?.appointments ?? null}
      olderHref={result?.more ? `/staff?view=past&show=${show + PAST_STEP}` : null}
    />
  );
}
