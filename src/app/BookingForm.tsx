"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { googleCalendarUrl } from "@/lib/calendar";
import { SERVICES, findService } from "@/lib/services";
import { bookingDates, cleanPhone, dateParts, formatDate, formatTime } from "@/lib/slots";
import styles from "./booking.module.css";
import { Eye } from "./Eye";
import { ServiceArt } from "./ServiceArt";

export type Doctor = { id: number; name: string };

type Props = { doctors: Doctor[] };
type SlotResult = { key: string; free: string[]; booked: string[]; error?: string };
type Confirmation = { doctor: string; date: string; time: string; name: string };
type Step = 1 | 2 | 3;

const PERIODS = [
  { label: "Morning", from: "00:00", to: "12:00" },
  { label: "Afternoon", from: "12:00", to: "17:00" },
  { label: "Evening", from: "17:00", to: "24:00" },
];

const OFFLINE = "Could not connect. Check your internet and try again.";

// Each step has its own address, so the phone's back button goes back one step.
const HASHES: Record<Step, string> = { 1: "", 2: "#time", 3: "#details" };

function stepFromAddress(): Step {
  const { hash } = window.location;
  return hash === HASHES[3] ? 3 : hash === HASHES[2] ? 2 : 1;
}

function clearAddress() {
  window.history.replaceState(null, "", window.location.pathname);
}

function initials(name: string) {
  const words = name.replace(/^Dr\.? /, "").split(" ");
  return words.slice(0, 2).map((word) => word[0]).join("");
}

function specialities(doctorId: number) {
  return SERVICES.filter((service) => service.doctorId === doctorId).map(({ short }) => short);
}

export function BookingForm({ doctors }: Props) {
  // Worked out on the phone, because the page itself can be a copy from yesterday.
  // Only shown from step 2, so it never differs from what the server sent.
  const [dates] = useState(() => bookingDates(new Date()));
  const [wantedStep, setWantedStep] = useState<Step>(1);
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [date, setDate] = useState(dates[0]);
  const [time, setTime] = useState<string | null>(null);
  const [chosenPeriod, setChosenPeriod] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<SlotResult | null>(null);
  // Shown with the times: why the patient was sent back to choose again.
  const [slotError, setSlotError] = useState("");
  // Shown with the patient's details.
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const doctorsRef = useRef<HTMLFieldSetElement>(null);
  const moved = useRef(false);

  // Results carry the choice they belong to, so a late reply never shows under another date.
  const key = `${doctorId}|${date}|${refresh}`;
  const ready = doctorId !== null;
  const service = findService(serviceId);
  const doctorName = doctors.find((doctor) => doctor.id === doctorId)?.name;
  const current = result?.key === key ? result : null;
  // The address can ask for a step whose choices are missing, for example after "forward".
  const allowed: Step = !service || !ready ? 1 : !time ? 2 : 3;
  const step = Math.min(wantedStep, allowed) as Step;

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/slots?doctor=${doctorId}&date=${date}`, {
          signal: controller.signal,
        });
        const data = await response.json();
        setResult({
          key,
          free: data.free ?? [],
          booked: data.booked ?? [],
          error: response.ok ? undefined : data.error,
        });
      } catch {
        if (!controller.signal.aborted) setResult({ key, free: [], booked: [], error: OFFLINE });
      }
    }
    load();
    return () => controller.abort();
  }, [key, ready, doctorId, date]);

  useEffect(() => {
    // After a reload the choices are gone, so the address must start again too.
    if (window.location.hash) clearAddress();
  }, []);

  useEffect(() => {
    const onBack = () => {
      moved.current = true;
      if (confirmed) startAgain();
      else setWantedStep(stepFromAddress());
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, [confirmed]);

  // The message could be off screen.
  useEffect(() => {
    if (error || slotError) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error, slotError, step]);

  // Start each new step at its heading.
  useEffect(() => {
    if (!moved.current) return;
    headingRef.current?.focus({ preventScroll: true });
    if (!errorRef.current) window.scrollTo(0, 0);
  }, [confirmed, step]);

  // The doctors appear below the choice, which on a phone can be off screen.
  useEffect(() => {
    if (!serviceId) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    doctorsRef.current?.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" });
  }, [serviceId]);

  // Coming back to the dates, show the chosen day rather than the first one.
  const showChosenDay = useCallback((strip: HTMLDivElement | null) => {
    const chosen = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && chosen) strip.scrollLeft = chosen.offsetLeft - 20;
  }, []);

  function goTo(next: Step) {
    window.history.pushState(null, "", HASHES[next]);
    moved.current = true;
    setError("");
    setWantedStep(next);
  }

  function choose(change: () => void) {
    change();
    setTime(null);
    setSlotError("");
  }

  function chooseService(id: string) {
    // The recommended doctor may be away; then the patient picks, unless only one is left.
    const recommended = doctors.find((doctor) => doctor.id === findService(id)?.doctorId);
    const doctor = recommended ?? (doctors.length === 1 ? doctors[0] : null);
    choose(() => {
      setServiceId(id);
      setDoctorId(doctor?.id ?? null);
    });
  }

  function startAgain() {
    clearAddress();
    moved.current = true;
    setConfirmed(null);
    setWantedStep(1);
    setTime(null);
    setServiceId(null);
    setDoctorId(null);
    setName("");
    setRefresh((n) => n + 1);
  }

  function dayName(option: string) {
    if (option === dates[0]) return "Today";
    if (option === dates[1]) return "Tomorrow";
    return dateParts(option).weekday.slice(0, 3);
  }

  async function book(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) return setError("Please enter your name.");
    if (!cleanPhone(phone)) return setError("Please enter a 10-digit mobile number.");

    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorId, date, time, name, phone, reason: serviceId }),
      });
      const data = await response.json();
      if (response.ok) {
        window.history.replaceState(null, "", "#booked");
        moved.current = true;
        setConfirmed(data);
      } else if (response.status === 409) {
        setSlotError(data.error);
        setRefresh((n) => n + 1);
        setTime(null);
        window.history.back();
      } else {
        setError(data.error);
      }
    } catch {
      setError(OFFLINE);
    } finally {
      setSaving(false);
    }
  }

  if (confirmed) {
    // iPhone and Mac open calendar files directly; elsewhere Google Calendar is more reliable.
    const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent);
    const calendarUrl = apple
      ? `/api/calendar?doctor=${doctorId}&date=${confirmed.date}&time=${confirmed.time}`
      : googleCalendarUrl(confirmed);

    return (
      <section className={styles.confirmed}>
        <div className={styles.success}>
          <Eye tick />
          <h1 ref={headingRef} tabIndex={-1}>
            Your appointment is booked
          </h1>
        </div>
        <div className={styles.ticket}>
          <p className={styles.when}>{formatTime(confirmed.time)}</p>
          <p className={styles.day}>{formatDate(confirmed.date)}</p>
          <div className={styles.cut} />
          <dl>
            <dt>Doctor</dt>
            <dd>{confirmed.doctor}</dd>
            <dt>Visit</dt>
            <dd>{service?.label}</dd>
            <dt>Patient</dt>
            <dd>{confirmed.name}</dd>
          </dl>
        </div>
        <a
          className={styles.primary}
          href={calendarUrl}
          target={apple ? undefined : "_blank"}
          rel="noopener noreferrer"
        >
          Add to calendar
        </a>
        <button type="button" className={styles.another} onClick={startAgain}>
          Book another appointment
        </button>
        <p>Take a screenshot to keep these details. We do not send a text message.</p>
      </section>
    );
  }

  const booked = new Set(current?.booked);
  const daySlots = [...(current?.free ?? []), ...booked].sort();
  const periods = PERIODS.map(({ label, from, to }) => {
    const slots = daySlots.filter((slot) => slot >= from && slot < to);
    return { label, slots, free: slots.filter((slot) => !booked.has(slot)).length };
  });
  const period =
    periods.find(({ label, slots }) => label === chosenPeriod && slots.length > 0) ??
    periods.find(({ free }) => free > 0) ??
    periods.find(({ slots }) => slots.length > 0);

  const titles: Record<Step, string> = { 1: "What do you need?", 2: "Choose a day and time", 3: "Your details" };

  return (
    <div className={styles.book}>
      {step === 1 && (
        <section className={styles.hero}>
          <h1>
            See clearly. <span>Book in a minute.</span>
          </h1>
          <Eye />
        </section>
      )}

      <div className={styles.sheet}>
        <div key={step} className={styles.step}>
          <div className={styles.guide}>
            {step > 1 && (
              <button type="button" disabled={saving} onClick={() => window.history.back()}>
                ‹ Back
              </button>
            )}
            <p>Step {step} of 3</p>
            <div aria-hidden="true" data-step={step}>
              <i />
              <i />
              <i />
            </div>
          </div>
          <h2 ref={headingRef} tabIndex={-1} className={styles.title}>
            {titles[step]}
          </h2>

          {step === 1 && (
            <>
              <div role="group" aria-label={titles[1]} className={styles.services}>
                {SERVICES.map(({ id, label, hint }) => (
                  <button key={id} type="button" aria-pressed={id === serviceId} onClick={() => chooseService(id)}>
                    <ServiceArt id={id} />
                    <span>
                      <b>{label}</b>
                      {hint}
                    </span>
                  </button>
                ))}
              </div>

              {service && (
                <fieldset ref={doctorsRef} className={styles.doctors}>
                  <legend>Your doctor</legend>
                  {doctors.map((doctor) => {
                    const recommended = doctor.id === service.doctorId;
                    return (
                      <button
                        key={doctor.id}
                        type="button"
                        aria-pressed={doctor.id === doctorId}
                        onClick={() => choose(() => setDoctorId(doctor.id))}
                      >
                        <span aria-hidden="true" className={styles.initials}>
                          {initials(doctor.name)}
                        </span>
                        <span>
                          <b>{doctor.name}</b>
                          {specialities(doctor.id).join(" · ")}
                          {recommended && <span className={styles.recommended}>Recommended</span>}
                        </span>
                      </button>
                    );
                  })}
                </fieldset>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <fieldset>
                <legend>Date</legend>
                <div className={styles.days} ref={showChosenDay}>
                  {dates.map((option) => {
                    const { day, month } = dateParts(option);
                    return (
                      <button
                        key={option}
                        type="button"
                        aria-label={`${dayName(option)}, ${formatDate(option)}`}
                        aria-pressed={option === date}
                        onClick={() => choose(() => setDate(option))}
                      >
                        {dayName(option)}
                        <b>{day}</b>
                        {month.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {slotError && (
                <p ref={errorRef} role="alert" className={styles.error}>
                  {slotError}
                </p>
              )}

              <section aria-live="polite" aria-busy={!current} className={styles.times}>
                <h3>Time</h3>
                {!current && <p>Loading free times…</p>}
                {current?.error && (
                  <>
                    <p className={styles.error}>{current.error}</p>
                    <button type="button" onClick={() => setRefresh((n) => n + 1)}>
                      Try again
                    </button>
                  </>
                )}
                {current && !current.error && current.free.length === 0 && (
                  <p>
                    {booked.size > 0 ? "All times are booked" : "No free times"} on this date. Please choose
                    another date.
                  </p>
                )}
                {period && (
                  <>
                    <div className={styles.periods}>
                      {periods.map(({ label, slots, free }) => (
                        <button
                          key={label}
                          type="button"
                          aria-pressed={label === period.label}
                          disabled={slots.length === 0}
                          onClick={() => setChosenPeriod(label)}
                        >
                          {label} <span>{slots.length === 0 ? "Finished" : `${free} free`}</span>
                        </button>
                      ))}
                    </div>
                    <div className={styles.slots}>
                      {period.slots.map((slot) =>
                        booked.has(slot) ? (
                          <button key={slot} type="button" disabled className={styles.booked}>
                            {formatTime(slot)} <span>Booked</span>
                          </button>
                        ) : (
                          <button
                            key={slot}
                            type="button"
                            aria-pressed={slot === time}
                            onClick={() => {
                              setTime(slot);
                              setSlotError("");
                            }}
                          >
                            {formatTime(slot)}
                          </button>
                        ),
                      )}
                    </div>
                  </>
                )}
              </section>
            </>
          )}

          {step === 3 && time && (
            <>
              <div className={styles.chosen}>
                <strong>{formatTime(time)}</strong>
                {formatDate(date)}
                <br />
                {doctorName}
                <br />
                {service?.label}
              </div>
              <form onSubmit={book} noValidate className={styles.details}>
                <label className={styles.field}>
                  <span>Patient name</span>
                  <input
                    autoComplete="name"
                    maxLength={100}
                    value={name}
                    disabled={saving}
                    onChange={(event) => {
                      setName(event.target.value);
                      setError("");
                    }}
                  />
                </label>
                <label className={styles.field}>
                  <span>Mobile number</span>
                  <span className={styles.phone}>
                    <span aria-hidden="true">+91</span>
                    <input
                      type="tel"
                      autoComplete="tel-national"
                      value={phone}
                      disabled={saving}
                      onChange={(event) => {
                        // Autofill and paste often include the +91 that is already shown.
                        setPhone(event.target.value.replace(/^\s*\+91\s*/, ""));
                        setError("");
                      }}
                    />
                  </span>
                </label>
                {error && (
                  <p ref={errorRef} role="alert" className={styles.error}>
                    {error}
                  </p>
                )}
                <button type="submit" className={styles.primary} disabled={saving}>
                  {saving ? "Booking…" : "Confirm booking"}
                </button>
              </form>
            </>
          )}
        </div>

        {/* A bar at the bottom of a phone; a summary card beside the steps on a computer. */}
        <aside aria-label="Your appointment" className={styles.summary} data-step={step} data-ready={allowed > step}>
          <h2>Your appointment</h2>
          <dl>
            <dt>Visit</dt>
            <dd data-empty={!service}>{service?.label ?? "Not chosen yet"}</dd>
            <dt>Doctor</dt>
            <dd data-empty={!doctorName}>{doctorName ?? "Not chosen yet"}</dd>
            <dt>Date</dt>
            <dd data-empty={step === 1}>{step === 1 ? "Not chosen yet" : formatDate(date)}</dd>
            <dt>Time</dt>
            <dd data-empty={!time}>{time ? formatTime(time) : "Not chosen yet"}</dd>
          </dl>
          {step < 3 && (
            <>
              <p>
                <strong>{step === 2 && time ? formatTime(time) : doctorName}</strong>
                {step === 2
                  ? `${dayName(date)}, ${dateParts(date).day} ${dateParts(date).month.slice(0, 3)}`
                  : service?.label}
              </p>
              <button
                type="button"
                className={styles.primary}
                disabled={allowed <= step}
                onClick={() => goTo((step + 1) as Step)}
              >
                Continue
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
