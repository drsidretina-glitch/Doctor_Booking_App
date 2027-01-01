"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { groupByDate, nextPatient, searchTerm, waitedMinutes, type Appointment, type Status } from "@/lib/queue";
import { findService } from "@/lib/services";
import { formatTime } from "@/lib/slots";
import shared from "../booking.module.css";
import { cancelAppointment, searchAppointments, setStatus, signOut, type ActionResult } from "./actions";
import { DateStrip } from "./DateStrip";
import { DayProgress } from "./DayProgress";
import { countLabel, dayTitle, formatPhone, relativeDay } from "./labels";
import styles from "./staff.module.css";

export type Doctor = { id: number; name: string };
export type View = "day" | "upcoming" | "past";

type Props = {
  staffName: string;
  view: View;
  /** The day shown in the day view. */
  date: string;
  today: string;
  /** The server's clock, renewed with every refresh. */
  now: number;
  days: { date: string; count: number }[];
  doctors: Doctor[];
  /** Null when the list could not be loaded. */
  appointments: Appointment[] | null;
  /** Set when there are older past appointments to load. */
  olderHref: string | null;
};

type Found = { text: string; items: Appointment[]; error?: string };
type Toast = { message: string; undo?: { item: Appointment; status: Settable } };
type Settable = "booked" | "arrived" | "done";

const REFRESH_MS = 30_000;
const TOAST_MS = 7_000;
const LONG_WAIT_MINUTES = 30;
const OFFLINE = "Could not connect. Check your internet and try again.";

const VIEWS: { view: View; label: string; href: string }[] = [
  { view: "day", label: "Day", href: "/staff" },
  { view: "upcoming", label: "Upcoming", href: "/staff?view=upcoming" },
  { view: "past", label: "Past", href: "/staff?view=past" },
];

const SECTIONS: { status: Status; label: string }[] = [
  { status: "arrived", label: "Waiting" },
  { status: "booked", label: "To come" },
  { status: "done", label: "Done" },
];

const TOLD: Record<Settable, string> = { booked: "moved back to To come", arrived: "marked as arrived", done: "marked as done" };

function watchConnection(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

// Wide enough for the doctors' queues to sit side by side.
const WIDE = "(min-width: 60rem)";

function watchWidth(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function waitLabel(minutes: number) {
  if (minutes < 1) return "Just arrived";
  if (minutes < 60) return `Waiting ${minutes} min`;
  return `Waiting ${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

export function StaffQueue(props: Props) {
  const { staffName, view, date, today, now, days, doctors, appointments, olderHref } = props;
  const router = useRouter();
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine, () => true);
  const wide = useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => false);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [only, setOnly] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const [pending, startTransition] = useTransition();
  // Shows a change straight away. It is dropped once the real list arrives, or if saving fails.
  const [changed, showChange] = useOptimistic<Record<number, Status>, [number, Status]>({}, (all, [id, status]) => ({
    ...all,
    [id]: status,
  }));
  const [cancelling, setCancelling] = useState<Appointment | null>(null);
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  // Bookings that were here when the page opened; later ones are marked New.
  const [known] = useState(() => appointments && new Set(appointments.map(({ id }) => id)));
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

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const canSearch = searching && searchTerm(text) !== null;

  useEffect(() => {
    if (!canSearch) return;
    let stale = false;
    const timer = setTimeout(async () => {
      let result: Found;
      try {
        const reply = await searchAppointments(text);
        if (reply.signedOut) return router.push("/staff/login");
        result = { text, items: reply.items ?? [], error: reply.error };
      } catch {
        result = { text, items: [], error: OFFLINE };
      }
      if (!stale) setFound(result);
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [canSearch, text, router]);

  function run(item: Appointment, status: Status, action: () => Promise<ActionResult>, success: Toast) {
    setError("");
    setToast(null);
    startTransition(async () => {
      showChange([item.id, status]);
      try {
        const result = await action();
        if (result.signedOut) return router.push("/staff/login");
        if (result.error) setError(result.error);
        else setToast(success);
        if (canSearch) {
          const reply = await searchAppointments(text);
          if (reply.items) startTransition(() => setFound({ text, items: reply.items! }));
        }
      } catch {
        setError(OFFLINE);
      }
    });
  }

  function change(item: Appointment, status: Settable, canUndo = true) {
    run(item, status, () => setStatus(item.id, status), {
      message: `${item.patient_name} ${TOLD[status]}`,
      undo: canUndo ? { item: { ...item, status }, status: item.status as Settable } : undefined,
    });
  }

  function askToCancel(appointment: Appointment) {
    setCancelling(appointment);
    dialogRef.current?.showModal();
  }

  function closeSearch() {
    setSearching(false);
    setText("");
    setFound(null);
  }

  const withChanges = (list: Appointment[]) =>
    list.map((item) => (changed[item.id] ? { ...item, status: changed[item.id] } : item));
  const ofDoctor = (list: Appointment[], id: number | null) =>
    id === null ? list : list.filter((item) => item.doctor_id === id);

  const isToday = view === "day" && date === today;
  const doctorNames = new Map(doctors.map((doctor) => [doctor.id, doctor.name]));
  const shown = withChanges(ofDoctor(appointments ?? [], doctorId));
  const columns = wide && doctorId === null && doctors.length > 1 ? doctors : null;

  function renderTag(item: Appointment) {
    if (item.status === "cancelled") return <span className={styles.tag}>Cancelled</span>;
    if (item.status === "done") return <span className={styles.tag}>Done</span>;
    if (item.status === "arrived") {
      if (item.slot_date !== today) return <span className={styles.tag}>Arrived</span>;
      const minutes = waitedMinutes(item.arrived_at, now);
      return (
        <span className={styles.tag} data-long={minutes !== null && minutes >= LONG_WAIT_MINUTES}>
          {minutes === null ? "Waiting" : waitLabel(minutes)}
        </span>
      );
    }
    if (view !== "past" && !canSearch && known && !known.has(item.id)) {
      return <span className={`${styles.tag} ${styles.fresh}`}>New</span>;
    }
    // A past day that nobody marked. On today's list the heading already says it.
    if (item.slot_date < today) return <span className={styles.tag}>Not marked</span>;
    return isToday && !canSearch ? null : <span className={styles.tag}>Booked</span>;
  }

  function renderActions(item: Appointment) {
    if (item.status === "cancelled") return null;
    const now = item.slot_date === today;
    return (
      <div className={styles.actions}>
        {now && item.status === "booked" && (
          <button type="button" className={styles.next} disabled={pending} onClick={() => change(item, "arrived")}>
            Arrived
          </button>
        )}
        {now && item.status === "arrived" && (
          <button type="button" className={styles.next} disabled={pending} onClick={() => change(item, "done")}>
            Mark done
          </button>
        )}
        <a href={`tel:+91${item.phone}`} aria-label={`Call ${item.patient_name}, ${formatPhone(item.phone)}`}>
          Call
        </a>
        {now && item.status !== "booked" && (
          <button
            type="button"
            disabled={pending}
            onClick={() => change(item, item.status === "done" ? "arrived" : "booked", false)}
          >
            Undo
          </button>
        )}
        {item.slot_date >= today && item.status === "booked" && (
          <button type="button" className={styles.cancel} disabled={pending} onClick={() => askToCancel(item)}>
            Cancel
          </button>
        )}
      </div>
    );
  }

  function renderPerson(item: Appointment) {
    return (
      <>
        <p className={styles.time}>{formatTime(item.slot_time.slice(0, 5))}</p>
        <div className={styles.patient}>
          <p>
            <strong>{item.patient_name}</strong> {renderTag(item)}
          </p>
          {item.reason && <p>{findService(item.reason)?.label ?? item.reason}</p>}
          <p>{doctorNames.get(item.doctor_id)}</p>
          <p>{formatPhone(item.phone)}</p>
          {item.cancelled_by_name && <p>Cancelled by {item.cancelled_by_name}</p>}
        </div>
      </>
    );
  }

  function renderItem(item: Appointment) {
    return (
      <li key={item.id} data-status={item.status}>
        {renderPerson(item)}
        {renderActions(item)}
      </li>
    );
  }

  function renderByDate(list: Appointment[]) {
    return groupByDate(list).map((group) => {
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
    });
  }

  /** One queue: the next patient large, then everyone else by status. `progress` goes in between. */
  function renderQueue(list: Appointment[], progress?: React.ReactNode) {
    const next = only ? null : nextPatient(list, now);
    const groups = SECTIONS.map(({ status, label }) => ({
      label,
      items: list.filter((item) => item.status === status && item !== next),
      wanted: !only || only === status,
    })).filter(({ items, wanted }) => wanted && items.length > 0);

    return (
      <>
        {next && (
          <section key={next.id} aria-label="Next patient" className={styles.hero} data-status={next.status}>
            <h2>{next.status === "arrived" ? "Ready to be seen" : "Next to arrive"}</h2>
            {renderPerson(next)}
            {renderActions(next)}
          </section>
        )}
        {!next && !only && list.length > 0 && <p className={styles.finished}>Everyone has been seen.</p>}
        {progress}
        {groups.map(({ label, items }) => (
          <section key={label}>
            <h2 className={styles.group}>
              {label} <span>{items.length}</span>
            </h2>
            <ol className={styles.list}>{items.map(renderItem)}</ol>
          </section>
        ))}
        {only && groups.length === 0 && <p className={styles.empty}>Nobody here right now.</p>}
      </>
    );
  }

  function renderSearch() {
    if (!canSearch) return <p className={styles.empty}>Type at least 2 letters of a name, or 3 digits of a number.</p>;
    if (!found) return <p className={styles.empty}>Searching…</p>;
    if (found.error) {
      return (
        <p role="alert" className={shared.error}>
          {found.error}
        </p>
      );
    }
    const items = withChanges(found.items);
    return (
      <div aria-busy={found.text !== text} className={styles.results}>
        <p role="status" className={styles.counts}>
          {items.length === 0
            ? `${found.text === text ? "No bookings found" : "Searching…"}`
            : `${items.length === 50 ? "Newest 50" : items.length} found`}
        </p>
        {renderByDate(items)}
      </div>
    );
  }

  function renderList() {
    if (appointments === null) {
      return (
        <p role="alert" className={shared.error}>
          Could not load the appointments. Trying again in a few seconds.
        </p>
      );
    }
    if (shown.length === 0) {
      return (
        <p className={styles.empty}>
          No appointments {doctorId === null ? "" : "for this doctor "}
          {view === "day" ? "on this day" : view === "upcoming" ? "after today" : "before today"}.
        </p>
      );
    }
    if (view !== "day") return renderByDate(shown);
    if (!isToday) {
      return (
        <>
          <p className={styles.counts}>{countLabel(shown.length)}</p>
          <ol className={styles.list}>{shown.map(renderItem)}</ol>
        </>
      );
    }
    const progress = <DayProgress items={shown} chosen={only} onChoose={setOnly} />;
    // On a phone the next patient comes first, so staff see them without scrolling.
    if (!columns) return renderQueue(shown, progress);
    return (
      <>
        {progress}
        <div className={styles.columns}>
          {columns.map((doctor) => {
            const list = ofDoctor(shown, doctor.id);
            return (
              <section key={doctor.id} aria-label={doctor.name}>
                <h2 className={styles.doctor}>{doctor.name}</h2>
                {list.length === 0 ? <p className={styles.empty}>No appointments today.</p> : renderQueue(list)}
              </section>
            );
          })}
        </div>
      </>
    );
  }

  return (
    <div className={styles.board}>
      <div className={styles.top}>
        {searching ? (
          <input
            type="search"
            autoFocus
            aria-label="Search by patient name or mobile number"
            placeholder="Name or mobile number"
            autoComplete="off"
            maxLength={100}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        ) : (
          <h1>
            {view === "day" ? (
              <>
                <span>{relativeDay(date, today) || "Appointments"}</span>
                {dayTitle(date, today)}
              </>
            ) : (
              `${view === "upcoming" ? "Upcoming" : "Past"} appointments`
            )}
          </h1>
        )}
        <button type="button" onClick={() => (searching ? closeSearch() : setSearching(true))}>
          {searching ? "Close" : "Search"}
        </button>
      </div>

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

      {searching ? (
        renderSearch()
      ) : (
        <>
          <nav aria-label="Choose a list" className={styles.views}>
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

          {view === "day" && days.length > 0 && <DateStrip days={days} date={date} today={today} />}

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
                  {/* "Dr. Uma Pawar" becomes "Dr. Uma", so it fits on one line. */}
                  {doctor.name.split(" ").slice(0, 2).join(" ")}
                </button>
              ))}
            </div>
          )}

          {renderList()}

          {olderHref && (
            <Link href={olderHref} prefetch={false} scroll={false} className={styles.older}>
              Show older
            </Link>
          )}
        </>
      )}

      <form action={signOut} className={styles.signOut}>
        <p>Signed in as {staffName}</p>
        <button type="submit">Sign out</button>
      </form>

      <div role="status" className={styles.toastArea}>
        {toast && (
          <div className={styles.toast}>
            <p>{toast.message}</p>
            {toast.undo && (
              <button
                type="button"
                disabled={pending}
                onClick={() => toast.undo && change(toast.undo.item, toast.undo.status, false)}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>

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
              if (!cancelling) return;
              run(cancelling, "cancelled", () => cancelAppointment(cancelling.id), {
                message: `${cancelling.patient_name}'s appointment is cancelled`,
              });
            }}
          >
            Cancel appointment
          </button>
        </div>
      </dialog>
    </div>
  );
}
