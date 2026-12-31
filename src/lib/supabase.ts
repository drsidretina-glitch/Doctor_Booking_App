import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Uses the secret key, which bypasses Row Level Security. Server only. */
export function supabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
