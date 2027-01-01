import "server-only";
import { fetchRows, sortAppointments, wholeDays, type Appointment, type SearchTerm } from "@/lib/queue";
import { addDays, DAYS_AHEAD } from "@/lib/slots";
import { supabaseAdmin } from "@/lib/supabase";
import type { Doctor, View } from "./StaffQueue";

// Callers must check getStaff() first: everything here returns patient details.

const SHARED = "doctor_id, slot_date, slot_time, patient_name, phone, reason";
const LIVE = `id, status, arrived_at, ${SHARED}`;
const CANCELLED = `id:appointment_id, cancelled_by_name, ${SHARED}`;
const STRIP_DAYS_BACK = 7;
const SEARCH_LIMIT = 50;

function combine(live: unknown[], cancelled: unknown[], newestFirst: boolean) {
  const gone = (cancelled as Appointment[]).map((item) => ({ ...item, status: "cancelled" as const }));
  return sortAppointments([...(live as Appointment[]), ...gone], newestFirst);
}

async function loadDoctors() {
  const { data, error } = await supabaseAdmin().from("doctors").select("id, name").order("name");
  if (error) throw error;
  return data as Doctor[];
}

async function loadDay(date: string) {
  const { data, error } = await supabaseAdmin()
    .from("appointments")
    .select(LIVE)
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
          .select(LIVE)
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
          .select(CANCELLED)
          .filter("slot_date", compare, today)
          .order("slot_date", { ascending })
          .order("slot_time", { ascending })
          .order("doctor_id", { ascending })
          .order("appointment_id", { ascending })
          .range(from, to),
      limit,
    ),
  ]);
  return combine(live, cancelled, view === "past");
}

/** The days in the date strip, with how many bookings each has. */
async function loadDays(today: string) {
  const first = addDays(today, -STRIP_DAYS_BACK);
  const last = addDays(today, DAYS_AHEAD);
  const rows = await fetchRows((from, to) =>
    supabaseAdmin()
      .from("appointments")
      .select("slot_date")
      .gte("slot_date", first)
      .lte("slot_date", last)
      .order("id")
      .range(from, to),
  );
  const counts = new Map<string, number>();
  for (const { slot_date } of rows) counts.set(slot_date, (counts.get(slot_date) ?? 0) + 1);
  return Array.from({ length: STRIP_DAYS_BACK + DAYS_AHEAD + 1 }, (_, i) => {
    const date = addDays(first, i);
    return { date, count: counts.get(date) ?? 0 };
  });
}

export async function loadStaffPage(view: View, date: string, today: string, show: number) {
  try {
    const [doctors, appointments, days] = await Promise.all([
      loadDoctors(),
      // One extra past row tells us whether there are older ones.
      view === "day" ? loadDay(date) : loadList(view, today, view === "past" ? show + 1 : undefined),
      view === "day" ? loadDays(today) : [],
    ]);
    const more = view === "past" && appointments.length > show;
    return { doctors, appointments: more ? wholeDays(appointments) : appointments, days, more };
  } catch (error) {
    console.error("Loading the queue failed", (error as { code?: string }).code);
    return null;
  }
}

/** The newest bookings that match, from any day, including cancelled ones. */
export async function findAppointments({ column, pattern }: SearchTerm) {
  const db = supabaseAdmin();
  const newest = { ascending: false };
  const [live, cancelled] = await Promise.all([
    db
      .from("appointments")
      .select(LIVE)
      .ilike(column, pattern)
      .order("slot_date", newest)
      .order("slot_time", newest)
      .limit(SEARCH_LIMIT),
    db
      .from("cancelled_appointments")
      .select(CANCELLED)
      .ilike(column, pattern)
      .order("slot_date", newest)
      .order("slot_time", newest)
      .limit(SEARCH_LIMIT),
  ]);
  if (live.error) throw live.error;
  if (cancelled.error) throw cancelled.error;
  return combine(live.data, cancelled.data, true).slice(0, SEARCH_LIMIT);
}
