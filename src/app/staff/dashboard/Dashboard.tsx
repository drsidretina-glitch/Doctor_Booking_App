"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { GROUPS, sum, totals, type Bar, type CountRow, type Span, type Tally, type Totals } from "@/lib/dashboard";
import { dateParts, formatTime } from "@/lib/slots";
import shared from "../../booking.module.css";
import { StaffNav } from "../StaffNav";
import type { Doctor } from "../StaffQueue";
import staff from "../staff.module.css";
import { useRefresh } from "../useRefresh";
import styles from "./dashboard.module.css";
import { FlowChart, type Column } from "./FlowChart";
import { IrisChart } from "./IrisChart";

type Props = {
  span: Span;
  date: string;
  today: string;
  /** Whether the period includes today. */
  isNow: boolean;
  title: string;
  previous: string;
  next: string;
  /** Null when the numbers could not be loaded. */
  data: { doctors: Doctor[]; rows: CountRow[]; allRows: CountRow[]; bars: Bar[] } | null;
};

const SPANS: { span: Span; label: string; now: string }[] = [
  { span: "day", label: "Day", now: "Today" },
  { span: "month", label: "Month", now: "This month" },
  { span: "year", label: "Year", now: "This year" },
];

function bucketNames(span: Span, bucket: string) {
  if (span === "day") {
    const label = formatTime(`${bucket}:00`).replace(":00", "");
    return { short: String(Number(bucket) % 12 || 12), long: `from ${label}` };
  }
  const { weekday, day, month } = dateParts(span === "year" ? `${bucket}-01` : bucket);
  return span === "year"
    ? { short: month.slice(0, 1), long: month }
    : { short: String(day), long: `${weekday.slice(0, 3)}, ${day} ${month.slice(0, 3)}` };
}

/** Appointments and surgeries for each type of visit. */
function Breakdown({ totals: { booked, seen, planned, done }, caption }: { totals: Totals; caption: string }) {
  const columns: [string, Tally, boolean][] = [
    ["Booked", booked, false],
    ["Seen", seen, false],
    ["Planned", planned, true],
    ["Done", done, true],
  ];
  const rows = GROUPS.filter(({ id }) => id !== "unknown" || booked.unknown > 0);
  return (
    <table className={styles.breakdown}>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <td />
          <th colSpan={2} scope="colgroup">
            Appointments
          </th>
          <th colSpan={2} scope="colgroup">
            Surgeries
          </th>
        </tr>
        <tr>
          <td />
          {columns.map(([label]) => (
            <th key={label} scope="col">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, label }) => (
          <tr key={id}>
            <th scope="row">
              <i data-group={id} />
              {label}
            </th>
            {columns.map(([name, tally, surgery]) => (
              // There is no surgery for a general check-up.
              <td key={name}>{surgery && (id === "general" || id === "unknown") ? "–" : tally[id]}</td>
            ))}
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total</th>
          {columns.map(([name, tally]) => (
            <td key={name}>{sum(tally)}</td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

export function Dashboard({ span, date, today, isNow, title, previous, next, data }: Props) {
  const router = useRouter();
  const online = useRefresh();
  const link = (by: Span, day: string) => `/staff/dashboard?by=${by}&date=${day}`;
  const now = totals(data?.rows ?? []);
  const ever = totals(data?.allRows ?? []);
  const columns = (pick: "visits" | "surgeries"): Column[] =>
    (data?.bars ?? []).map((bar) => ({ id: bar.bucket, ...bucketNames(span, bar.bucket), values: bar[pick] }));
  const every = span === "month" ? 5 : 1;
  const per = { day: "hour by hour", month: "day by day", year: "month by month" }[span];

  return (
    <div className={staff.board}>
      <StaffNav current="dashboard" />
      <div className={staff.top}>
        <h1>
          <span>Dashboard</span>
          {title}
        </h1>
        {!isNow && (
          <Link href={link(span, today)} prefetch={false} scroll={false} className={staff.older}>
            {SPANS.find((option) => option.span === span)?.now}
          </Link>
        )}
      </div>

      <div className={styles.filters}>
        <nav aria-label="Show by" className={staff.views}>
          {SPANS.map((option) => (
            <Link
              key={option.span}
              href={link(option.span, date)}
              prefetch={false}
              scroll={false}
              aria-current={option.span === span ? "page" : undefined}
            >
              {option.label}
            </Link>
          ))}
        </nav>
        <div className={styles.move}>
          <Link href={link(span, previous)} prefetch={false} scroll={false} aria-label={`Previous ${span}`}>
            ‹
          </Link>
          <input
            type="date"
            aria-label={`Show the ${span} of this date`}
            key={date}
            defaultValue={date}
            min="2000-01-01"
            max="2100-12-31"
            onChange={(event) => {
              const { value, validity } = event.target;
              if (value && validity.valid) router.push(link(span, value), { scroll: false });
            }}
          />
          <Link href={link(span, next)} prefetch={false} scroll={false} aria-label={`Next ${span}`}>
            ›
          </Link>
        </div>
      </div>

      {!online && (
        <p role="alert" className={shared.error}>
          No internet connection. These numbers may be out of date.
        </p>
      )}

      {!data ? (
        <p role="alert" className={shared.error}>
          Could not load the dashboard. Trying again in a few seconds.
        </p>
      ) : (
        <>
          <section className={`${styles.card} ${styles.overview}`}>
            <IrisChart key={title} tally={now.booked} />
            <div>
              <Breakdown totals={now} caption={title} />
              {now.cancelled > 0 && (
                <p className={styles.muted}>
                  {now.cancelled} cancelled {now.cancelled === 1 ? "appointment is" : "appointments are"} not counted.
                </p>
              )}
            </div>
          </section>

          <div className={styles.charts}>
            <FlowChart
              key={`visits ${title}`}
              title={`Patient flow, ${per}`}
              noun={["appointment", "appointments"]}
              columns={columns("visits")}
              labelEvery={every}
            />
            <FlowChart
              key={`surgeries ${title}`}
              title={`Surgeries done, ${per}`}
              surgeries
              noun={["surgery", "surgeries"]}
              columns={columns("surgeries")}
              labelEvery={every}
            />
          </div>

          <section>
            <h2 className={staff.group}>Each doctor</h2>
            <div className={styles.doctors}>
              {data.doctors.map(({ id, name }) => {
                const own = totals(data.rows, id);
                return (
                  <div key={id} className={styles.card}>
                    <h3>{name}</h3>
                    <p className={styles.surgeries}>
                      <b>{sum(own.done)}</b> {sum(own.done) === 1 ? "surgery" : "surgeries"} done
                    </p>
                    <dl>
                      <dt>
                        <i data-group="cataract" />
                        Cataract surgeries
                      </dt>
                      <dd>{own.done.cataract}</dd>
                      <dt>
                        <i data-group="retina" />
                        Retina surgeries
                      </dt>
                      <dd>{own.done.retina}</dd>
                      <dt>Surgeries planned</dt>
                      <dd>{sum(own.planned)}</dd>
                      <dt>Appointments booked</dt>
                      <dd>{sum(own.booked)}</dd>
                      <dt>Patients seen</dt>
                      <dd>{sum(own.seen)}</dd>
                    </dl>
                  </div>
                );
              })}
            </div>
          </section>

          <section className={styles.ever}>
            <h2>Overall, since the beginning</h2>
            <div className={styles.pairs}>
              <p>
                <b>{sum(ever.done)}</b> surgeries done
              </p>
              <p>
                <b>{sum(ever.booked)}</b> appointments booked
              </p>
            </div>
            <Breakdown totals={ever} caption="Overall, since the beginning" />
          </section>
        </>
      )}
    </div>
  );
}
