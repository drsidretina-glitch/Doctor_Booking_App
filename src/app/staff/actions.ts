"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { searchTerm, type Appointment } from "@/lib/queue";
import { bookingWindow } from "@/lib/slots";
import { endSession, getStaff, startSession } from "@/lib/staff";
import { checkSurgery } from "@/lib/surgery";
import { supabaseAdmin } from "@/lib/supabase";
import { findAppointments } from "./load";

export type SignInState = { error: string; email: string } | null;
export type ActionResult = { error?: string; signedOut?: boolean };

const TRY_AGAIN = "That did not work. Please try again.";
const SURGERY_GONE = "This surgery was already changed by someone else. The list is now up to date.";
const SURGERY_CLASH = "That doctor already has a surgery at this time. Please choose another time.";
const GONE = "This appointment was already changed by someone else. The list is now up to date.";

// Log only the code: database messages can contain patient details.
function log(what: string, error: unknown) {
  console.error(what, (error as { code?: string }).code ?? (error as Error).name);
}

export async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Please enter your email and password.", email };

  let error: string | null;
  try {
    error = await startSession(email, password);
  } catch (cause) {
    log("Staff sign-in failed", cause);
    error = "Could not sign in right now. Please try again.";
  }
  if (error) return { error, email };
  redirect("/staff");
}

export async function signOut() {
  try {
    await endSession();
  } catch (cause) {
    log("Staff sign-out failed", cause);
  }
  redirect("/staff/login");
}

export async function setStatus(id: number, status: string): Promise<ActionResult> {
  try {
    if (!(await getStaff())) return { signedOut: true };
    if (!Number.isSafeInteger(id) || !["booked", "arrived", "done"].includes(status)) {
      return { error: TRY_AGAIN };
    }
    const { data, error } = await supabaseAdmin()
      .from("appointments")
      .update({ status })
      .eq("id", id)
      .eq("slot_date", bookingWindow(new Date()).first)
      .select("id");
    if (error) throw error;
    revalidatePath("/staff");
    return data.length > 0 ? {} : { error: GONE };
  } catch (cause) {
    log("Changing a status failed", cause);
    return { error: TRY_AGAIN };
  }
}

/** An action rather than a link, so patient names never appear in an address or a server log. */
export async function searchAppointments(text: string): Promise<ActionResult & { items?: Appointment[] }> {
  try {
    if (!(await getStaff())) return { signedOut: true };
    const term = searchTerm(String(text));
    return { items: term ? await findAppointments(term) : [] };
  } catch (cause) {
    log("Searching failed", cause);
    return { error: TRY_AGAIN };
  }
}

/** Turns a database refusal into a message, or logs it. */
function surgeryProblem(what: string, cause: unknown): ActionResult {
  // The unique rule: one surgery per doctor, date and time.
  if ((cause as { code?: string }).code === "23505") return { error: SURGERY_CLASH };
  log(what, cause);
  return { error: TRY_AGAIN };
}

/** Adds a surgery for a patient who has been seen. The patient's details come from the booking. */
export async function planSurgery(appointmentId: number, input: unknown): Promise<ActionResult> {
  try {
    const staff = await getStaff();
    if (!staff) return { signedOut: true };
    if (!Number.isSafeInteger(appointmentId)) return { error: TRY_AGAIN };
    const db = supabaseAdmin();
    const visit = await db
      .from("appointments")
      .select("slot_date, patient_name, phone")
      .eq("id", appointmentId)
      .in("status", ["arrived", "done"])
      .maybeSingle();
    if (visit.error) throw visit.error;
    if (!visit.data) return { error: GONE };

    const { slot_date, patient_name, phone } = visit.data;
    const plan = checkSurgery(input, slot_date, bookingWindow(new Date()).first);
    if (typeof plan === "string") return { error: plan };
    const { error } = await db
      .from("surgeries")
      .insert({ ...plan, patient_name, phone, appointment_id: appointmentId, created_by: staff.id });
    if (error) throw error;
    revalidatePath("/staff");
    return {};
  } catch (cause) {
    return surgeryProblem("Planning a surgery failed", cause);
  }
}

export async function changeSurgery(id: number, input: unknown): Promise<ActionResult> {
  try {
    if (!(await getStaff())) return { signedOut: true };
    if (!Number.isSafeInteger(id)) return { error: TRY_AGAIN };
    const today = bookingWindow(new Date()).first;
    const plan = checkSurgery(input, "2000-01-01", today);
    if (typeof plan === "string") return { error: plan };
    const { data, error } = await supabaseAdmin()
      .from("surgeries")
      .update(plan)
      .eq("id", id)
      .eq("status", "planned")
      .select("id");
    if (error) throw error;
    revalidatePath("/staff/surgeries");
    return data.length > 0 ? {} : { error: SURGERY_GONE };
  } catch (cause) {
    return surgeryProblem("Changing a surgery failed", cause);
  }
}

export async function setSurgeryStatus(id: number, status: string): Promise<ActionResult> {
  try {
    if (!(await getStaff())) return { signedOut: true };
    if (!Number.isSafeInteger(id) || !["planned", "done", "cancelled"].includes(status)) return { error: TRY_AGAIN };
    // A surgery cannot be done before its day, and only a planned one can be finished or cancelled.
    let change = supabaseAdmin().from("surgeries").update({ status }).eq("id", id);
    change = status === "planned" ? change.neq("status", "planned") : change.eq("status", "planned");
    if (status === "done") change = change.lte("surgery_date", bookingWindow(new Date()).first);
    const { data, error } = await change.select("id");
    if (error) throw error;
    revalidatePath("/staff/surgeries");
    return data.length > 0 ? {} : { error: SURGERY_GONE };
  } catch (cause) {
    return surgeryProblem("Updating a surgery failed", cause);
  }
}

export async function cancelAppointment(id: number): Promise<ActionResult> {
  try {
    const staff = await getStaff();
    if (!staff) return { signedOut: true };
    if (!Number.isSafeInteger(id)) return { error: TRY_AGAIN };
    const { data, error } = await supabaseAdmin().rpc("cancel_appointment", {
      p_id: id,
      p_staff_id: staff.id,
    });
    if (error) throw error;
    revalidatePath("/staff");
    return data ? {} : { error: GONE };
  } catch (cause) {
    log("Cancelling failed", cause);
    return { error: TRY_AGAIN };
  }
}
