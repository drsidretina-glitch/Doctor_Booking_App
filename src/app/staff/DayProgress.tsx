import type { Appointment, Status } from "@/lib/queue";
import styles from "./staff.module.css";

const LINES = 48;
const GROUPS: { status: Status; label: string }[] = [
  { status: "arrived", label: "Waiting" },
  { status: "booked", label: "To come" },
  { status: "done", label: "Done" },
];

type Props = { items: Appointment[]; chosen: Status | null; onChoose: (status: Status | null) => void };

/** The hospital's eye: the lines of the iris turn gold as patients are seen. */
export function DayProgress({ items, chosen, onChoose }: Props) {
  const count = (status: Status) => items.filter((item) => item.status === status).length;
  const done = count("done");
  const gold = items.length ? Math.round((done / items.length) * LINES) : 0;

  return (
    <section aria-label="Progress today" className={styles.progress}>
      <svg viewBox="0 0 120 120" role="img" aria-label={`${done} of ${items.length} patients seen`}>
        {Array.from({ length: LINES }, (_, i) => (
          <line
            key={i}
            x1="60"
            y1="5"
            x2="60"
            y2="22"
            transform={`rotate(${(i * 360) / LINES} 60 60)`}
            className={i < gold ? styles.seen : undefined}
          />
        ))}
        <circle cx="60" cy="60" r="34" />
        <text x="60" y="63" className={styles.ringCount}>
          {done}
        </text>
        <text x="60" y="81">
          of {items.length}
        </text>
      </svg>
      <div role="group" aria-label="Show only">
        {GROUPS.map(({ status, label }) => (
          <button
            key={status}
            type="button"
            aria-pressed={chosen === status}
            onClick={() => onChoose(chosen === status ? null : status)}
          >
            {label} <b>{count(status)}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
