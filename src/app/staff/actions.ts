"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { searchTerm, type Appointment } from "@/lib/queue";
import { bookingWindow } from "@/lib/slots";
import { endSession, getStaff, startSession } from "@/lib/staff";
import { supabaseAdmin } from "@/lib/supabase";
import { findAppointments } from "./load";

export type SignInState = { error: string; email: string } | null;
export type ActionResult = { error?: string; signedOut?: boolean };

const TRY_AGAIN = "That did not work. Please try again.";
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
