"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { formatTime } from "@/lib/slots";
import { surgeryLabel, type Surgery, type SurgeryStatus } from "@/lib/surgery";
import shared from "../../booking.module.css";
import { changeSurgery, setSurgeryStatus } from "../actions";
import { dayTitle, formatPhone, relativeDay } from "../labels";
import { StaffNav } from "../StaffNav";
import type { Doctor } from "../StaffQueue";
import styles from "../staff.module.css";
import { SurgeryDialog } from "../SurgeryDialog";
import { Toast, type ToastMessage } from "../Toast";
import { useRefresh } from "../useRefresh";

type Props = {
  view: SurgeryStatus;
  today: string;
  doctors: Doctor[];
  /** Null when the list could not be loaded. */
  surgeries: Surgery[] | null;
  olderHref: string | null;
};

const VIEWS: { view: SurgeryStatus; label: string; href: string }[] = [
  { view: "planned", label: "Planned", href: "/staff/surgeries" },
  { view: "done", label: "Done", href: "/staff/surgeries?view=done" },
  { view: "cancelled", label: "Cancelled", href: "/staff/surgeries?view=cancelled" },
];

const TOLD: Record<SurgeryStatus, string> = { planned: "is planned again", done: "is done", cancelled: "is cancelled" };

function groupByDate(list: Surgery[]) {
  const days = new Map<string, Surgery[]>();
  for (const item of list) days.set(item.surgery_date, [...(days.get(item.surgery_date) ?? []), item]);
  return [...days];
}

export function SurgeryList({ view, today, doctors, surgeries, olderHref }: Props) {
  const router = useRouter();
  const online = useRefresh();
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const [changing, setChanging] = useState<Surgery | null>(null);
  const [pending, startTransition] = useTransition();
  const doctorNames = new Map(doctors.map(({ id, name }) => [id, name]));

  function mark(item: Surgery, status: SurgeryStatus, canUndo = true) {
    setError("");
    setToast(null);
    startTransition(async () => {
      try {
        const result = await setSurgeryStatus(item.id, status);
        if (result.signedOut) return router.push("/staff/login");
        if (result.error) return setError(result.error);
        setToast({
          message: `${item.patient_name}'s surgery ${TOLD[status]}`,
          undo: canUndo ? () => mark(item, item.status, false) : undefined,
        });
      } catch {
        setError("Could not connect. Check your internet and try again.");
      }
    });
  }

  function renderItem(item: Surgery) {
    return (
      <li key={item.id} data-status={item.status}>
        <p className={styles.time}>{formatTime(item.surgery_time.slice(0, 5))}</p>
        <div className={styles.patient}>
          <p>
            <strong>{item.patient_name}</strong>
          </p>
          <p className={styles.kind} data-group={item.kind}>
            {surgeryLabel(item.kind)}
          </p>
          <p>{doctorNames.get(item.doctor_id)}</p>
          <p>{formatPhone(item.phone)}</p>
        </div>
        <div className={styles.actions}>
          {item.status === "planned" && item.surgery_date <= today && (
            <button type="button" className={styles.next} disabled={pending} onClick={() => mark(item, "done")}>
              Mark done
            </button>
          )}
          <a href={`tel:+91${item.phone}`} aria-label={`Call ${item.patient_name}, ${formatPhone(item.phone)}`}>
            Call
          </a>
          {item.status === "planned" ? (
            <>
              <button type="button" disabled={pending} onClick={() => setChanging(item)}>
                Change
              </button>
              <button
                type="button"
                className={styles.cancel}
                disabled={pending}
                onClick={() => mark(item, "cancelled")}
              >
                Cancel
              </button>
            </>
          ) : (
            <button type="button" disabled={pending} onClick={() => mark(item, "planned")}>
              {item.status === "done" ? "Not done" : "Plan again"}
            </button>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className={styles.board}>
      <StaffNav current="surgeries" />
      <div className={styles.top}>
        <h1>Surgeries</h1>
      </div>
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

      {surgeries === null ? (
        <p role="alert" className={shared.error}>
          Could not load the surgeries. Trying again in a few seconds.
        </p>
      ) : surgeries.length === 0 ? (
        <p className={styles.empty}>
          {view === "planned"
            ? "No surgeries planned. To add one, mark a patient as arrived, then tap Advise surgery."
            : `No ${view} surgeries.`}
        </p>
      ) : (
        groupByDate(surgeries).map(([date, items]) => {
          const near = relativeDay(date, today);
          return (
            <section key={date}>
              <h2 className={styles.date}>
                {near && `${near}, `}
                {dayTitle(date, today)}
                {view === "planned" && date < today && <em>Needs an update</em>}
                <span>
                  {items.length} {items.length === 1 ? "surgery" : "surgeries"}
                  {doctors
                    .map(({ id, name }) => ({ name, count: items.filter((item) => item.doctor_id === id).length }))
                    .filter(({ count }) => count > 0)
                    .map(({ name, count }) => ` · ${name} ${count}`)}
                </span>
              </h2>
              <ol className={styles.list}>{items.map(renderItem)}</ol>
            </section>
          );
        })
      )}

      {olderHref && (
        <Link href={olderHref} prefetch={false} scroll={false} className={styles.older}>
          Show older
        </Link>
      )}

      <Toast toast={toast} busy={pending} onClose={closeToast} />

      {changing && (
        <SurgeryDialog
          title="Change surgery"
          patient={changing.patient_name}
          doctors={doctors}
          start={{ ...changing, surgery_time: changing.surgery_time.slice(0, 5) }}
          earliest={today}
          onClose={() => setChanging(null)}
          onSave={async (plan) => {
            try {
              const result = await changeSurgery(changing.id, plan);
              if (result.signedOut) router.push("/staff/login");
              if (result.error) return result.error;
              setChanging(null);
              setToast({ message: `${changing.patient_name}'s surgery is updated` });
              return null;
            } catch {
              return "Could not connect. Check your internet and try again.";
            }
          }}
        />
      )}
    </div>
  );
}
