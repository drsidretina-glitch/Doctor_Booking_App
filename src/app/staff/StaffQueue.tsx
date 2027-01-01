"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { findService } from "@/lib/services";
import { addDays, dateParts, formatTime } from "@/lib/slots";
import shared from "../booking.module.css";
import { cancelAppointment, setStatus, signOut, type ActionResult } from "./actions";
import styles from "./staff.module.css";

export type Doctor = { id: number; name: string };
export type Appointment = {
  id: number;
  doctor_id: number;
  slot_time: string;
  patient_name: string;
  phone: string;
  status: "booked" | "arrived" | "done";
  /** Null for bookings made before reasons were saved. */
  reason: string | null;
};

type Props = {
  staffName: string;
  date: string;
  today: string;
  doctors: Doctor[];
  /** Null when the list could not be loaded. */
  appointments: Appointment[] | null;
};

const REFRESH_MS = 30_000;

function watchConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function formatPhone(phone: string) {
  return `${phone.slice(0, 5)} ${phone.slice(5)}`;
}

export function StaffQueue({ staffName, date, today, doctors, appointments }: Props) {
  const router = useRouter();
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    // Refreshing while offline would replace the list with the browser's error page.
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [router]);

  function run(id: number, action: () => Promise<ActionResult>) {
    setBusyId(id);
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (result.signedOut) router.push("/staff/login");
        else if (result.error) setError(result.error);
      } catch {
        setError("Could not connect. Check your internet and try again.");
      }
    });
  }

  function askToCancel(appointment: Appointment) {
    setCancelling(appointment);
    dialogRef.current?.showModal();
  }

  const isToday = date === today;
  const { weekday, day, month, year } = dateParts(date);
  const relative =
    date === today ? "Today" : date === addDays(today, 1) ? "Tomorrow" : date === addDays(today, -1) ? "Yesterday" : "";
  const doctorNames = new Map(doctors.map((doctor) => [doctor.id, doctor.name]));
  const shown = (appointments ?? []).filter(({ doctor_id }) => doctorId === null || doctor_id === doctorId);
  const count = (status: Appointment["status"]) => shown.filter((item) => item.status === status).length;

  return (
    <>
      <div className={styles.top}>
        <h1>
          {relative && <span>{relative}</span>}
          {weekday}, {day} {month}
          {year !== dateParts(today).year && ` ${year}`}
        </h1>
        <form action={signOut}>
          <button type="submit" aria-label={`Sign out ${staffName}`}>
            Sign out
          </button>
        </form>
      </div>

      <nav aria-label="Choose a day" className={styles.days}>
        <Link href={`/staff?date=${addDays(date, -1)}`} prefetch={false} aria-label="Previous day">
          ‹
        </Link>
        <Link href="/staff" prefetch={false} aria-current={isToday ? "date" : undefined}>
          Today
        </Link>
        <Link href={`/staff?date=${addDays(date, 1)}`} prefetch={false} aria-label="Next day">
          ›
        </Link>
      </nav>

      {doctors.length > 1 && (
        <div role="group" aria-label="Show patients of" className={styles.filter}>
          <button type="button" aria-pressed={doctorId === null} onClick={() => setDoctorId(null)}>
            All
          </button>
          {doctors.map((doctor) => (
            <button
              key={doctor.id}
              type="button"
              aria-label={doctor.name}
              aria-pressed={doctor.id === doctorId}
              onClick={() => setDoctorId(doctor.id)}
            >
              {doctor.name.replace(/^Dr\.? /, "")}
            </button>
          ))}
        </div>
      )}

      {!online && (
        <p role="alert" className={shared.error}>
          No internet connection. This list may be out of date.
        </p>
      )}
      {error && (
        <p role="alert" className={shared.error}>
          {error}
        </p>
      )}

      {appointments === null ? (
        <p role="alert" className={shared.error}>
          Could not load the appointments. Trying again in a few seconds.
        </p>
      ) : shown.length === 0 ? (
        <p className={styles.empty}>No appointments {doctorId === null ? "" : "for this doctor "}on this day.</p>
      ) : (
        <>
          <p className={styles.counts}>
            {isToday
              ? `${count("arrived")} waiting · ${count("booked")} to come · ${count("done")} done`
              : `${shown.length} ${shown.length === 1 ? "appointment" : "appointments"}`}
          </p>
          <ol className={styles.list}>
            {shown.map((item) => {
              const busy = pending && busyId === item.id;
              return (
                <li key={item.id} data-status={item.status} aria-busy={busy}>
                  <p className={styles.time}>{formatTime(item.slot_time.slice(0, 5))}</p>
                  <div className={styles.patient}>
                    <p>
                      <strong>{item.patient_name}</strong>
                      {item.status !== "booked" && (
                        <span className={styles.tag}>
                          {item.status === "done" ? "Done" : isToday ? "Waiting" : "Arrived"}
                        </span>
                      )}
                    </p>
                    <p>{doctorNames.get(item.doctor_id)}</p>
                    {item.reason && <p>{findService(item.reason)?.label ?? item.reason}</p>}
                  </div>
                  <div className={styles.actions}>
                    <a href={`tel:+91${item.phone}`} aria-label={`Call ${item.patient_name}, ${formatPhone(item.phone)}`}>
                      Call {formatPhone(item.phone)}
                    </a>
                    {isToday && item.status === "booked" && (
                      <button
                        type="button"
                        className={styles.next}
                        disabled={pending}
                        onClick={() => run(item.id, () => setStatus(item.id, "arrived"))}
                      >
                        Arrived
                      </button>
                    )}
                    {isToday && item.status === "arrived" && (
                      <button
                        type="button"
                        className={styles.next}
                        disabled={pending}
                        onClick={() => run(item.id, () => setStatus(item.id, "done"))}
                      >
                        Mark done
                      </button>
                    )}
                    {isToday && item.status !== "booked" && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          run(item.id, () => setStatus(item.id, item.status === "done" ? "arrived" : "booked"))
                        }
                      >
                        Undo
                      </button>
                    )}
                    {date >= today && item.status === "booked" && (
                      <button
                        type="button"
                        className={styles.cancel}
                        disabled={pending}
                        onClick={() => askToCancel(item)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <dialog ref={dialogRef} aria-labelledby="cancel-title" className={styles.dialog}>
        <h2 id="cancel-title">Cancel this appointment?</h2>
        {cancelling && (
          <>
            <p>
              <strong>{cancelling.patient_name}</strong>
              <br />
              {formatTime(cancelling.slot_time.slice(0, 5))}, {weekday}, {day} {month}
              <br />
              {doctorNames.get(cancelling.doctor_id)}
            </p>
            <p>
              The time becomes free for another patient. The patient gets no message, so please call them on{" "}
              {formatPhone(cancelling.phone)}.
            </p>
          </>
        )}
        <div className={styles.choices}>
          <button type="button" onClick={() => dialogRef.current?.close()}>
            Keep it
          </button>
          <button
            type="button"
            className={styles.danger}
            onClick={() => {
              dialogRef.current?.close();
              if (cancelling) run(cancelling.id, () => cancelAppointment(cancelling.id));
            }}
          >
            Cancel appointment
          </button>
        </div>
      </dialog>
    </>
  );
}
