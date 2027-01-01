import { redirect } from "next/navigation";
import { bookingWindow, isRealDate } from "@/lib/slots";
import { getStaff } from "@/lib/staff";
import { loadStaffPage } from "./load";
import { StaffQueue, type View } from "./StaffQueue";

/** How many past appointments to show at first, and to add with each "Show older". */
const PAST_STEP = 100;

export default async function StaffPage({ searchParams }: PageProps<"/staff">) {
  const staff = await getStaff();
  if (!staff) redirect("/staff/login");

  const now = new Date();
  const today = bookingWindow(now).first;
  const params = await searchParams;
  const view: View = params.view === "upcoming" || params.view === "past" ? params.view : "day";
  const date = typeof params.date === "string" && isRealDate(params.date) ? params.date : today;
  const asked = Number(params.show);
  const show = Number.isSafeInteger(asked) && asked > PAST_STEP ? asked : PAST_STEP;
  const result = await loadStaffPage(view, date, today, show);

  return (
    <StaffQueue
      key={view === "day" ? date : view}
      staffName={staff.name}
      view={view}
      date={date}
      today={today}
      now={now.getTime()}
      days={result?.days ?? []}
      doctors={result?.doctors ?? []}
      appointments={result?.appointments ?? null}
      olderHref={result?.more ? `/staff?view=past&show=${show + PAST_STEP}` : null}
    />
  );
}
