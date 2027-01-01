"use client";

import { useState } from "react";
import { axisTop, GROUPS, sum, type Group, type Tally } from "@/lib/dashboard";
import styles from "./dashboard.module.css";

export type Column = { id: string; short: string; long: string; values: Tally };

type Props = { title: string; noun: [one: string, many: string]; columns: Column[]; labelEvery: number; surgeries?: boolean };

/** Stacked columns. Touch, point at, or use the arrow keys to read one column. */
export function FlowChart({ title, noun, columns, labelEvery, surgeries = false }: Props) {
  const [chosen, setChosen] = useState<number | null>(null);
  const counts = columns.map(({ values }) => sum(values));
  const highest = Math.max(...counts);
  const top = axisTop(highest);
  const used = GROUPS.filter(({ id }) => columns.some(({ values }) => values[id] > 0)).map((group) =>
    // Glaucoma is a reason to visit, not a surgery recorded here.
    surgeries && group.id === "cataract" ? { ...group, label: "Cataract" } : group,
  );
  const active = chosen !== null && chosen < columns.length ? chosen : null;
  const shown = active ?? counts.indexOf(highest);
  const many = (n: number) => `${n} ${n === 1 ? noun[0] : noun[1]}`;

  function onKeyDown(event: React.KeyboardEvent) {
    const move = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    setChosen(Math.min(columns.length - 1, Math.max(0, (active ?? shown) + move)));
  }

  if (highest === 0) {
    return (
      <section className={styles.card}>
        <h2>{title}</h2>
        <p className={styles.muted}>No {noun[1]} in this period.</p>
      </section>
    );
  }

  return (
    <section className={styles.card}>
      <h2>{title}</h2>
      <p className={styles.readout} role="status">
        <b>{many(counts[shown])}</b> {active === null && "at the busiest: "}
        {columns[shown].long}
        <span>
          {used
            .filter(({ id }) => columns[shown].values[id] > 0)
            .map(({ id, label }) => `${label} ${columns[shown].values[id]}`)
            .join(" · ")}
        </span>
      </p>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${title}. Use the left and right arrow keys to read each column.`}
        className={styles.plot}
        onKeyDown={onKeyDown}
        onPointerLeave={(event) => event.pointerType === "mouse" && setChosen(null)}
      >
        {[top, top / 2, 0].map((tick) => (
          <span key={tick} className={styles.tick} style={{ bottom: `${(tick / top) * 100}%` }}>
            {tick}
          </span>
        ))}
        <div className={styles.columns}>
          {columns.map(({ id, values }, index) => (
            <div
              key={id}
              data-active={index === active}
              onPointerEnter={() => setChosen(index)}
              onPointerDown={() => setChosen(index)}
            >
              <div className={styles.stack} style={{ height: `${(counts[index] / top) * 100}%` }}>
                {used.map(
                  (group) =>
                    values[group.id] > 0 && <i key={group.id} data-group={group.id} style={{ flexGrow: values[group.id] }} />,
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className={styles.axis}>
        {columns.map(({ id, short }, index) => (
          <span key={id}>{index % labelEvery === 0 && <b>{short}</b>}</span>
        ))}
      </div>
      {used.length > 1 && <Legend groups={used} />}
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">When</th>
              {used.map(({ id, label }) => (
                <th key={id} scope="col">
                  {label}
                </th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {columns.map(
              ({ id, long, values }, index) =>
                counts[index] > 0 && (
                  <tr key={id}>
                    <th scope="row">{long}</th>
                    {used.map((group) => (
                      <td key={group.id}>{values[group.id]}</td>
                    ))}
                    <td>{counts[index]}</td>
                  </tr>
                ),
            )}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function Legend({ groups }: { groups: { id: Group; label: string }[] }) {
  return (
    <ul className={styles.legend}>
      {groups.map(({ id, label }) => (
        <li key={id}>
          <i data-group={id} />
          {label}
        </li>
      ))}
    </ul>
  );
}
