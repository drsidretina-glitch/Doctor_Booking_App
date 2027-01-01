"use client";

import { useEffect, useRef, useState } from "react";
import { SURGERY_KINDS, type SurgeryKind, type SurgeryPlan } from "@/lib/surgery";
import shared from "../booking.module.css";
import type { Doctor } from "./StaffQueue";
import styles from "./staff.module.css";

type Props = {
  title: string;
  patient: string;
  doctors: Doctor[];
  start: { kind: SurgeryKind | null; doctor_id: number; surgery_date: string; surgery_time: string };
  earliest: string;
  /** Saves, and returns a message if that did not work. */
  onSave: (plan: SurgeryPlan) => Promise<string | null>;
  onClose: () => void;
};

/** Shown while it is mounted. */
export function SurgeryDialog({ title, patient, doctors, start, earliest, onSave, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState(start.kind);
  const [doctorId, setDoctorId] = useState(start.doctor_id);
  const [date, setDate] = useState(start.surgery_date);
  const [time, setTime] = useState(start.surgery_time);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!kind) return setError("Please choose cataract or retina.");
    if (!date || !time) return setError("Please choose the surgery date and time.");
    setSaving(true);
    setError("");
    const problem = await onSave({ kind, doctor_id: doctorId, surgery_date: date, surgery_time: time });
    setSaving(false);
    if (problem) setError(problem);
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="surgery-title"
      className={styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <form onSubmit={save} noValidate className={styles.surgeryForm}>
        <div>
          <h2 id="surgery-title">{title}</h2>
          <strong>{patient}</strong>
        </div>
        <fieldset>
          <legend>Type of surgery</legend>
          <div className={styles.pair}>
            {SURGERY_KINDS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Surgeon</legend>
          <div className={styles.pair}>
            {doctors.map(({ id, name }) => (
              <button key={id} type="button" aria-pressed={doctorId === id} onClick={() => setDoctorId(id)}>
                {name}
              </button>
            ))}
          </div>
        </fieldset>
        <div className={styles.pair}>
          <label className={shared.field}>
            <span>Date</span>
            <input type="date" min={earliest} value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className={shared.field}>
            <span>Time</span>
            <input type="time" step={300} value={time} onChange={(event) => setTime(event.target.value)} />
          </label>
        </div>
        {error && (
          <p role="alert" className={shared.error}>
            {error}
          </p>
        )}
        <div className={styles.choices}>
          <button type="submit" className={shared.primary} disabled={saving}>
            {saving ? "Saving…" : "Save surgery"}
          </button>
          <button type="button" disabled={saving} onClick={onClose}>
            Close
          </button>
        </div>
      </form>
    </dialog>
  );
}
