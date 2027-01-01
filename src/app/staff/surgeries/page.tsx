import { redirect } from "next/navigation";
import { bookingWindow } from "@/lib/slots";
import { getStaff } from "@/lib/staff";
import type { SurgeryStatus } from "@/lib/surgery";
import { loadSurgeries } from "../load";
import { SurgeryList } from "./SurgeryList";

/** How many finished surgeries to show at first, and to add with each "Show older". */
const STEP = 100;

export default async function SurgeriesPage({ searchParams }: PageProps<"/staff/surgeries">) {
  const staff = await getStaff();
  if (!staff) redirect("/staff/login");

  const params = await searchParams;
  const view: SurgeryStatus = params.view === "done" || params.view === "cancelled" ? params.view : "planned";
  const asked = Number(params.show);
  const show = Number.isSafeInteger(asked) && asked > STEP ? asked : STEP;
  const result = await loadSurgeries(view, view === "planned" ? undefined : show);

  return (
    <SurgeryList
      key={view}
      view={view}
      today={bookingWindow(new Date()).first}
      doctors={result?.doctors ?? []}
      surgeries={result?.surgeries ?? null}
      olderHref={result?.more ? `/staff/surgeries?view=${view}&show=${show + STEP}` : null}
    />
  );
}
