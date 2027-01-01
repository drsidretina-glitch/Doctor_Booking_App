"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { groupByDate, type Appointment, type Status } from "@/lib/queue";
import { findService } from "@/lib/services";
import { addDays, dateParts, formatTime } from "@/lib/slots";
import shared from "../booking.module.css";
import { cancelAppointment, setStatus, signOut, type ActionResult } from "./actions";
import styles from "./staff.module.css";

export type Doctor = { id: number; name: string };
export type View = "day" | "upcoming" | "past";

type Props = {
  staffName: string;
  view: View;
  /** The day shown in the day view. */
  date: string;
  today: string;
  doctors: Doctor[];
  /** Null when the list could not be loaded. */
  appointments: Appointment[] | null;
  /** Set when there are older past appointments to load. */
  olderHref: string | null;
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

const VIEWS: { view: View; label: string; href: string }[] = [
  { view: "day", label: "Day", href: "/staff" },
  { view: "upcoming", label: "Upcoming", href: "/staff?view=upcoming" },
  { view: "past", label: "Past", href: "/staff?view=past" },
];

function statusLabel(status: Status, date: string, today: string) {
  if (status === "cancelled") return "Cancelled";
  if (status === "done") return "Done";
  if (status === "arrived") return date === today ? "Waiting" : "Arrived";
  // The day is over and nobody marked the patient as arrived.
  return date < today ? "Not marked" : "Booked";
}

function relativeDay(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return "";
}

function dayTitle(date: string, today: string) {
  const { weekday, day, month, year } = dateParts(date);
  return `${weekday}, ${day} ${month}${year === dateParts(today).year ? "" : ` ${year}`}`;
}

function countLabel(count: number) {
  return `${count} ${count === 1 ? "appointment" : "appointments"}`;
}

export function StaffQueue({ staffName, view, date, today, doctors, appointments, olderHref }: Props) {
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
  const relative = relativeDay(date, today);
  const doctorNames = new Map(doctors.map((doctor) => [doctor.id, doctor.name]));
  const shown = (appointments ?? []).filter(({ doctor_id }) => doctorId === null || doctor_id === doctorId);
  const count = (status: Appointment["status"]) => shown.filter((item) => item.status === status).length;

  function renderItem(item: Appointment) {
    const isToday = item.slot_date === today;
    const busy = pending && busyId === item.id;
    return (
      <li key={item.id} data-status={item.status} aria-busy={busy}>
        <p className={styles.time}>{formatTime(item.slot_time.slice(0, 5))}</p>
        <div className={styles.patient}>
          <p>
            <strong>{item.patient_name}</strong>
            {(view !== "day" || item.status !== "booked") && (
              <span className={styles.tag}>{statusLabel(item.status, item.slot_date, today)}</span>
            )}
          </p>
          <p>{doctorNames.get(item.doctor_id)}</p>
          {item.reason && <p>{findService(item.reason)?.label ?? item.reason}</p>}
          {item.cancelled_by_name && <p>Cancelled by {item.cancelled_by_name}</p>}
        </div>
        {item.status !== "cancelled" && (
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
            {item.slot_date >= today && item.status === "booked" && (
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
        )}
      </li>
    );
  }

  return (
    <>
      <div className={styles.top}>
        <h1>
          {view === "day" ? (
            <>
              {relative && <span>{relative}</span>}
              {dayTitle(date, today)}
            </>
          ) : (
            `${view === "upcoming" ? "Upcoming" : "Past"} appointments`
          )}
        </h1>
        <form action={signOut}>
          <button type="submit" aria-label={`Sign out ${staffName}`}>
            Sign out
          </button>
        </form>
      </div>

      <nav aria-label="Choose a list" className={`${styles.days} ${styles.views}`}>
        {VIEWS.map((option) => (
          <Link
            key={option.view}
            href={option.href}
            prefetch={false}
            aria-current={option.view === view ? "page" : undefined}
          >
            {option.label}
          </Link>
        ))}
      </nav>

      {view === "day" && (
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
      )}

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
        <p className={styles.empty}>
          No appointments {doctorId === null ? "" : "for this doctor "}
          {view === "day" ? "on this day" : view === "upcoming" ? "after today" : "before today"}.
        </p>
      ) : view !== "day" ? (
        groupByDate(shown).map((group) => {
          const near = relativeDay(group.date, today);
          const cancelled = group.items.filter((item) => item.status === "cancelled").length;
          return (
            <section key={group.date}>
              <h2 className={styles.date}>
                {near && `${near}, `}
                {dayTitle(group.date, today)}
                <span>
                  {countLabel(group.items.length - cancelled)}
                  {cancelled > 0 && `, ${cancelled} cancelled`}
                </span>
              </h2>
              <ol className={styles.list}>{group.items.map(renderItem)}</ol>
            </section>
          );
        })
      ) : (
        <>
          <p className={styles.counts}>
            {isToday
              ? `${count("arrived")} waiting · ${count("booked")} to come · ${count("done")} done`
              : countLabel(shown.length)}
          </p>
          <ol className={styles.list}>{shown.map(renderItem)}</ol>
        </>
      )}

      {olderHref && (
        <Link href={olderHref} prefetch={false} scroll={false} className={styles.older}>
          Show older
        </Link>
      )}

      <dialog ref={dialogRef} aria-labelledby="cancel-title" className={styles.dialog}>
        <h2 id="cancel-title">Cancel this appointment?</h2>
        {cancelling && (
          <>
            <p>
              <strong>{cancelling.patient_name}</strong>
              <br />
              {formatTime(cancelling.slot_time.slice(0, 5))}, {dayTitle(cancelling.slot_date, today)}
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
