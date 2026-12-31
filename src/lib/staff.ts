import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { supabaseAdmin } from "./supabase";

const COOKIE = "staff_session";
const SESSION_HOURS = 12;
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export type Staff = { id: string; name: string };

function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** The signed-in staff member, or null. Pages and actions must both call this. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;

  const { data, error } = await supabaseAdmin()
    .from("staff_sessions")
    .select("expires_at, staff(id, name)")
    .eq("token_hash", hash(token))
    .maybeSingle();
  if (error) throw error;
  if (!data || new Date(data.expires_at) <= new Date()) return null;
  return data.staff as unknown as Staff;
});

/** Signs in and sets the cookie. Returns a message to show if it did not work. */
export async function startSession(email: string, password: string): Promise<string | null> {
  const db = supabaseAdmin();
  const now = Date.now();

  // Record the attempt before checking the password, so parallel guesses are counted too.
  const attempt = await db.from("staff_login_attempts").insert({ email }).select("id").single();
  if (attempt.error) throw attempt.error;
  const forgetAttempt = () => db.from("staff_login_attempts").delete().eq("id", attempt.data.id);

  const recent = await db
    .from("staff_login_attempts")
    .select("id")
    .eq("email", email)
    .gte("attempted_at", new Date(now - LOCK_MINUTES * 60 * 1000).toISOString())
    .lte("id", attempt.data.id);
  if (recent.error) throw recent.error;
  if (recent.data.length > MAX_ATTEMPTS) {
    // Not counted, otherwise trying again would keep extending the wait.
    await forgetAttempt();
    return `Too many wrong passwords. Please wait ${LOCK_MINUTES} minutes and try again.`;
  }

  // A separate client: signing in changes who the client acts as.
  const auth = supabaseAdmin().auth;
  const login = await auth.signInWithPassword({ email, password });
  if (login.error) {
    if (login.error.status === 400) return "The email or password is not correct.";
    await forgetAttempt();
    throw login.error;
  }
  // We keep our own session, so end the Supabase one.
  await auth.signOut({ scope: "local" });

  const staff = await db.from("staff").select("id").eq("id", login.data.user.id).maybeSingle();
  if (staff.error) throw staff.error;
  await db.from("staff_login_attempts").delete().eq("email", email);
  if (!staff.data) return "This login has not been given access to the staff page.";

  await db.from("staff_sessions").delete().lt("expires_at", new Date(now).toISOString());
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(now + SESSION_HOURS * 60 * 60 * 1000);
  const session = await db
    .from("staff_sessions")
    .insert({ token_hash: hash(token), staff_id: staff.data.id, expires_at: expires.toISOString() });
  if (session.error) throw session.error;

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/staff",
    expires,
  });
  return null;
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  store.delete({ name: COOKIE, path: "/staff" });
  if (token) {
    const { error } = await supabaseAdmin().from("staff_sessions").delete().eq("token_hash", hash(token));
    if (error) throw error;
  }
}
