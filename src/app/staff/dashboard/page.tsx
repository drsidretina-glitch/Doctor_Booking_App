import { redirect } from "next/navigation";
import { bars, period, periodTitle, type Span } from "@/lib/dashboard";
import { bookingWindow, isRealDate } from "@/lib/slots";
import { getStaff } from "@/lib/staff";
import { loadDashboard } from "../load";
import { Dashboard } from "./Dashboard";

export default async function DashboardPage({ searchParams }: PageProps<"/staff/dashboard">) {
  const staff = await getStaff();
  if (!staff) redirect("/staff/login");

  const today = bookingWindow(new Date()).first;
  const params = await searchParams;
  const span: Span = params.by === "day" || params.by === "year" ? params.by : "month";
  // Keeps the year within what a date can hold when moving back and forth.
  const asked = typeof params.date === "string" && isRealDate(params.date) ? params.date : today;
  const date = asked >= "2000-01-01" && asked <= "2100-12-31" ? asked : today;
  const { from, to, previous, next, unit, buckets } = period(span, date);
  const data = await loadDashboard(from, to, unit);

  return (
    <Dashboard
      span={span}
      date={date}
      today={today}
      isNow={from <= today && today <= to}
      title={periodTitle(span, date)}
      previous={previous}
      next={next}
      data={data && { ...data, bars: bars(data.rows, buckets) }}
    />
  );
}
