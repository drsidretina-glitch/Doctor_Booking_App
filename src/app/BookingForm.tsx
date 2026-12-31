"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cleanPhone, dateParts, formatDate, formatTime } from "@/lib/slots";
import styles from "./booking.module.css";

export type Doctor = { id: number; name: string };

type Props = { doctors: Doctor[]; dates: string[] };
type SlotResult = { key: string; free: string[]; booked: string[]; error?: string };
type Confirmation = { doctor: string; date: string; time: string; name: string };

const OFFLINE = "Could not connect. Check your internet and try again.";

export function BookingForm({ doctors, dates }: Props) {
  const [doctorId, setDoctorId] = useState<number | null>(doctors.length === 1 ? doctors[0].id : null);
  const [date, setDate] = useState(dates[0]);
  const [time, setTime] = useState<string | null>(null);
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
        body: JSON.stringify({ doctorId, date, time, name, phone }),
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
    return (
      <section className={styles.confirmed}>
        <svg viewBox="0 0 64 64" aria-hidden="true" className={styles.tick}>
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
        <p className={styles.when}>{formatTime(confirmed.time)}</p>
        <p className={styles.day}>{formatDate(confirmed.date)}</p>
        <dl>
          <dt>Doctor</dt>
          <dd>{confirmed.doctor}</dd>
          <dt>Patient</dt>
          <dd>{confirmed.name}</dd>
        </dl>
        <p className={styles.note}>
          Take a screenshot to keep these details. We do not send a text message.
        </p>
      </section>
    );
  }

  const booked = new Set(current?.booked);
  const daySlots = [...(current?.free ?? []), ...booked].sort();
  const groups = [
    { label: "Morning", slots: daySlots.filter((slot) => slot < "12:00") },
    { label: "Afternoon", slots: daySlots.filter((slot) => slot >= "12:00" && slot < "17:00") },
    { label: "Evening", slots: daySlots.filter((slot) => slot >= "17:00") },
  ].filter((group) => group.slots.length > 0);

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
            <strong>{doctorName}</strong>
            {formatDate(date)}, {formatTime(time)}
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
            <span>Name</span>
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
            <input
              type="tel"
              autoComplete="tel"
              value={phone}
              disabled={saving}
              onChange={(event) => {
                setPhone(event.target.value);
                setError("");
              }}
            />
          </label>
          {errorMessage}
          <button type="submit" className={styles.primary} disabled={saving}>
            {saving ? "Booking…" : `Book ${formatTime(time)}`}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <h1>Book an appointment</h1>

      <fieldset>
        <legend>Doctor</legend>
        <div className={styles.doctors}>
          {doctors.map((doctor) => (
            <button
              key={doctor.id}
              type="button"
              aria-pressed={doctor.id === doctorId}
              onClick={() => choose(() => setDoctorId(doctor.id))}
            >
              {doctor.name}
              {doctor.id === doctorId && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Date</legend>
        <div className={styles.days} ref={showChosenDay}>
          {dates.map((option) => {
            const { weekday, day, month } = dateParts(option);
            return (
              <button
                key={option}
                type="button"
                aria-label={formatDate(option)}
                aria-pressed={option === date}
                onClick={() => choose(() => setDate(option))}
              >
                {weekday.slice(0, 3)}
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
        {!ready && <p>Choose a doctor to see free times.</p>}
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
        {groups.map((group) => (
          <fieldset key={group.label}>
            <legend className={styles.period}>{group.label}</legend>
            <div className={styles.slots}>
              {group.slots.map((slot) =>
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
          </fieldset>
        ))}
      </section>

      {doctorName && (
        <div className={styles.bar}>
          <p>
            <strong>{doctorName}</strong>
            {formatDate(date)}
            {time ? `, ${formatTime(time)}` : ""}
          </p>
          {time && (
            <button type="button" className={styles.primary} onClick={() => setEnteringDetails(true)}>
              Continue
            </button>
          )}
        </div>
      )}
    </>
  );
}
