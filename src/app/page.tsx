import { supabaseAdmin } from "@/lib/supabase";
import { BookingForm, type Doctor } from "./BookingForm";
import styles from "./booking.module.css";

// Visitors get a saved copy from a server near them, renewed at most every 5 minutes.
// So nothing here may depend on the time or the visitor.
export const revalidate = 300;

async function loadDoctors(): Promise<Doctor[]> {
  const { data, error } = await supabaseAdmin().from("doctors").select("id, name").eq("active", true).order("name");
  // Failing here keeps the last good copy, instead of saving a page that says booking is down.
  if (error) throw new Error(`Loading doctors failed: ${error.code}`);
  return data;
}

export default async function Page() {
  const doctors = await loadDoctors();

  return (
    <main className={styles.main}>
      {doctors.length > 0 ? (
        <BookingForm doctors={doctors} />
      ) : (
        <>
          <h1>Book an appointment</h1>
          <p role="alert" className={styles.error}>
            No doctors are taking bookings right now.
          </p>
        </>
      )}
    </main>
  );
}
