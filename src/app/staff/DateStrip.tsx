import Link from "next/link";
import { useCallback } from "react";
import { dateParts } from "@/lib/slots";
import { countLabel, dayTitle, relativeDay } from "./labels";
import styles from "./staff.module.css";

type Props = { days: { date: string; count: number }[]; date: string; today: string };

export function DateStrip({ days, date, today }: Props) {
  // Open with the chosen day in the middle.
  const showChosen = useCallback((strip: HTMLElement | null) => {
    const chosen = strip?.querySelector<HTMLElement>("[aria-current]");
    if (strip && chosen) strip.scrollLeft = chosen.offsetLeft - (strip.clientWidth - chosen.offsetWidth) / 2;
  }, []);

  return (
    <nav aria-label="Choose a day" className={styles.strip} ref={showChosen}>
      {days.map((day) => {
        const { weekday, day: number, month } = dateParts(day.date);
        const near = relativeDay(day.date, today);
        return (
          <Link
            key={day.date}
            href={day.date === today ? "/staff" : `/staff?date=${day.date}`}
            prefetch={false}
            scroll={false}
            aria-label={`${near && `${near}, `}${dayTitle(day.date, today)}, ${countLabel(day.count)}`}
            aria-current={day.date === date ? "date" : undefined}
          >
            {near === "Today" ? near : weekday.slice(0, 3)}
            <b>
              {number} <small>{month.slice(0, 3)}</small>
            </b>
            <span data-empty={day.count === 0}>{day.count === 0 ? "–" : day.count}</span>
          </Link>
        );
      })}
    </nav>
  );
}
