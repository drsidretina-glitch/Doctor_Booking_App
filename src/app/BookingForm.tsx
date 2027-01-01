"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { googleCalendarUrl } from "@/lib/calendar";
import { SERVICES, findService } from "@/lib/services";
import { cleanPhone, dateParts, formatDate, formatTime } from "@/lib/slots";
import styles from "./booking.module.css";

export type Doctor = { id: number; name: string };

type Props = { doctors: Doctor[]; dates: string[] };
type SlotResult = { key: string; free: string[]; booked: string[]; error?: string };
type Confirmation = { doctor: string; date: string; time: string; name: string };

const PERIODS = [
  { label: "Morning", from: "00:00", to: "12:00" },
  { label: "Afternoon", from: "12:00", to: "17:00" },
  { label: "Evening", from: "17:00", to: "24:00" },
];

const OFFLINE = "Could not connect. Check your internet and try again.";

export function BookingForm({ doctors, dates }: Props) {
  const [serviceId, setServiceId] = useState<string | null>(null);
  const [doctorId, setDoctorId] = useState<number | null>(null);
  const [date, setDate] = useState(dates[0]);
  const [time, setTime] = useState<string | null>(null);
  const [chosenPeriod, setChosenPeriod] = useState<string | null>(null);
  const [enteringDetails, setEnteringDetails] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<SlotResult | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Results carry the choice they belong to, so a late reply never shows under another date.
  const key = `${doctorId}|${date}|${refresh}`;
  const ready = doctorId !== null;
  const service = findService(serviceId);
  const doctorName = doctors.find((doctor) => doctor.id === doctorId)?.name;
  const current = result?.key === key ? result : null;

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

  // The "just taken" message sits above the slots and could be off screen.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error]);

  // Start each new step at its heading.
  useEffect(() => {
    if (!confirmed && !enteringDetails) return;
    headingRef.current?.focus({ preventScroll: true });
    headingRef.current?.scrollIntoView({ block: "start" });
  }, [confirmed, enteringDetails]);

  // Coming back from the details step, show the chosen day rather than the first one.
  const showChosenDay = useCallback((strip: HTMLDivElement | null) => {
    const chosen = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && chosen) strip.scrollLeft = chosen.offsetLeft - 20;
  }, []);

  function choose(change: () => void) {
    change();
    setTime(null);
    setError("");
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

  function bookAnother() {
    setConfirmed(null);
    setEnteringDetails(false);
    setTime(null);
    setServiceId(null);
    setDoctorId(null);
    setName("");
    setRefresh((n) => n + 1);
    window.scrollTo(0, 0);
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
        setConfirmed(data);
      } else {
        setError(data.error);
        if (response.status === 409) {
          setTime(null);
          setEnteringDetails(false);
          setRefresh((n) => n + 1);
        }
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
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#f3b63f" />
            <path
              d="M19 33l9 9 18-20"
              fill="none"
              stroke="#063f4a"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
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
        <button type="button" className={styles.another} onClick={bookAnother}>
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

  const errorMessage = error && (
    <p ref={errorRef} role="alert" className={styles.error}>
      {error}
    </p>
  );

  if (enteringDetails && time) {
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1}>
          Your details
        </h1>
        <div className={styles.summary}>
          <p>
            <strong>{formatTime(time)}</strong>
            {formatDate(date)}
            <br />
            {doctorName}
            <br />
            {service?.label}
          </p>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setEnteringDetails(false);
              setError("");
            }}
          >
            Change
          </button>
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
          {errorMessage}
          <button type="submit" className={styles.primary} disabled={saving}>
            {saving ? "Booking…" : "Confirm booking"}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <h1>Book an appointment</h1>

      <fieldset>
        <legend>What do you need?</legend>
        <div className={styles.services}>
          {SERVICES.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={id === serviceId} onClick={() => chooseService(id)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>

      {service && (
        <fieldset>
          <legend>Doctor</legend>
          <div className={styles.doctors}>
            {doctors.map((doctor) => {
              const recommended = doctor.id === service.doctorId;
              return (
                <button
                  key={doctor.id}
                  type="button"
                  aria-label={recommended ? `${doctor.name}, recommended` : doctor.name}
                  aria-pressed={doctor.id === doctorId}
                  onClick={() => choose(() => setDoctorId(doctor.id))}
                >
                  {/^Dr\.? /.test(doctor.name) && <span>Dr.</span>}
                  {doctor.name.replace(/^Dr\.? /, "")}
                  {recommended && <span className={styles.recommended}>Recommended</span>}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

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

      {errorMessage}

      <section aria-live="polite" aria-busy={ready && !current} className={styles.times}>
        <h2>Time</h2>
        {!ready && <p>{service ? "Choose a doctor to see free times." : "Choose what you need to see free times."}</p>}
        {ready && !current && <p>Loading free times…</p>}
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
            {booked.size > 0 ? "All times are booked" : "No free times"} on this date. Please choose another
            date.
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
                      setError("");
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

      {time && (
        <div className={styles.bar}>
          <p>
            <strong>{formatTime(time)}</strong>
            {dayName(date)}, {dateParts(date).day} {dateParts(date).month.slice(0, 3)}
          </p>
          <button type="button" className={styles.primary} onClick={() => setEnteringDetails(true)}>
            Continue
          </button>
        </div>
      )}
    </>
  );
}
