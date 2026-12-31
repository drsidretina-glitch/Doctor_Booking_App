import { bookingWindow } from "@/lib/slots";
import { supabaseAdmin } from "@/lib/supabase";
import { BookingForm, type Doctor } from "./BookingForm";
import styles from "./booking.module.css";

export const dynamic = "force-dynamic";

async function loadDoctors(): Promise<Doctor[] | null> {
  try {
    const { data, error } = await supabaseAdmin()
      .from("doctors")
      .select("id, name")
      .eq("active", true)
      .order("name");
    if (error) throw error;
    return data;
  } catch (error) {
    console.error("Loading doctors failed", error);
    return null;
  }
}

export default async function Page() {
  const doctors = await loadDoctors();
  const { first, last } = bookingWindow(new Date());

  return (
    <main className={styles.main}>
      {doctors?.length ? (
        <BookingForm doctors={doctors} firstDate={first} lastDate={last} />
      ) : (
        <>
          <h1>Book an appointment</h1>
          <p role="alert" className={styles.error}>
            {doctors
              ? "No doctors are taking bookings right now."
              : "Booking is not available right now. Please try again in a few minutes."}
          </p>
        </>
      )}
    </main>
  );
}
