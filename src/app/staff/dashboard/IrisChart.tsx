import { GROUPS, sum, type Tally } from "@/lib/dashboard";
import styles from "./dashboard.module.css";

const LINES = 72;

/** Gives every group its share of the lines, and at least one if it has anyone. */
function share(tally: Tally) {
  const total = sum(tally);
  if (total === 0) return [];
  const used = GROUPS.filter(({ id }) => tally[id] > 0);
  const lines = used.map(({ id }) => Math.max(1, Math.round((tally[id] / total) * LINES)));
  // Rounding can be a line or two out; the largest group takes the difference.
  lines[lines.indexOf(Math.max(...lines))] += LINES - lines.reduce((a, b) => a + b, 0);
  return used.flatMap(({ id }, index) => Array<string>(lines[index]).fill(id));
}

/** The hospital's eye as a chart: each colour of the iris is a type of visit. The table beside it has the numbers. */
export function IrisChart({ tally }: { tally: Tally }) {
  const groups = share(tally);
  const total = sum(tally);
  const text = GROUPS.filter(({ id }) => tally[id] > 0).map(({ id, label }) => `${label} ${tally[id]}`);
  return (
    <svg
      viewBox="0 0 200 200"
      role="img"
      aria-label={`${total} appointments${text.length ? `: ${text.join(", ")}` : ""}`}
      className={styles.iris}
    >
      {Array.from({ length: LINES }, (_, i) => (
        <line
          key={i}
          x1="100"
          y1="5"
          x2="100"
          y2="34"
          transform={`rotate(${(i * 360) / LINES} 100 100)`}
          data-group={groups[i]}
          style={{ animationDelay: `${i * 7}ms` }}
        />
      ))}
      <circle cx="100" cy="100" r="58" />
      <text x="100" y="108" className={styles.big} data-long={total > 999}>
        {total}
      </text>
      <text x="100" y="131">
        booked
      </text>
    </svg>
  );
}
