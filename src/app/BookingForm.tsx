"use client";

import { useEffect, useRef, useState } from "react";
import { cleanPhone, formatDate, formatTime } from "@/lib/slots";
import styles from "./booking.module.css";

export type Doctor = { id: number; name: string };

type Props = { doctors: Doctor[]; firstDate: string; lastDate: string };
type SlotResult = { key: string; free: string[]; booked: string[]; error?: string };
type Confirmation = { doctor: string; date: string; time: string; name: string };

const OFFLINE = "Could not connect. Check your internet and try again.";

export function BookingForm({ doctors, firstDate, lastDate }: Props) {
  const [doctorId, setDoctorId] = useState<number | null>(doctors.length === 1 ? doctors[0].id : null);
  const [date, setDate] = useState(firstDate);
  const [time, setTime] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<SlotResult | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);
  const detailsRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Results carry the choice they belong to, so a late reply never shows under another date.
  const key = `${doctorId}|${date}|${refresh}`;
  const ready = doctorId !== null && date !== "";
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

  useEffect(() => {
    if (time) detailsRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [time]);

  // The "just taken" message sits above the slots, far from the Book button.
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error]);

  useEffect(() => {
    if (confirmed) headingRef.current?.focus();
  }, [confirmed]);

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
        <h1 ref={headingRef} tabIndex={-1}>
          Your appointment is booked
        </h1>
        <dl>
          <dt>Doctor</dt>
          <dd>{confirmed.doctor}</dd>
          <dt>Date</dt>
          <dd>{formatDate(confirmed.date)}</dd>
          <dt>Time</dt>
          <dd>{formatTime(confirmed.time)}</dd>
          <dt>Name</dt>
          <dd>{confirmed.name}</dd>
        </dl>
        <p>Take a screenshot to keep these details. We do not send a text message.</p>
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

  return (
    <>
      <h1>Book an appointment</h1>

      <fieldset disabled={saving}>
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
            </button>
          ))}
        </div>
      </fieldset>

      <label className={styles.field}>
        <span>Date</span>
        <input
          type="date"
          value={date}
          min={firstDate}
          max={lastDate}
          disabled={saving}
          onChange={(event) => choose(() => setDate(event.target.value))}
        />
      </label>

      {!time && errorMessage}

      <section aria-live="polite" aria-busy={ready && !current}>
        <h2>Time</h2>
        {!ready && <p>{doctorId === null ? "Choose a doctor to see free times." : "Choose a date to see free times."}</p>}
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
          <fieldset key={group.label} disabled={saving}>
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

      {time && (
        <form ref={detailsRef} onSubmit={book} noValidate className={styles.details}>
          <h2>Your details</h2>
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
      )}
    </>
  );
}
