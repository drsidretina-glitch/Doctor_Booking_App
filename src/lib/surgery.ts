import { addDays, isRealDate } from "./slots";

export type SurgeryKind = "cataract" | "retina";
export type SurgeryStatus = "planned" | "done" | "cancelled";

/** What staff fill in. */
export type SurgeryPlan = {
  kind: SurgeryKind;
  doctor_id: number;
  surgery_date: string;
  surgery_time: string;
};

export type VisitSurgery = Pick<SurgeryPlan, "kind" | "surgery_date" | "surgery_time"> & {
  id: number;
  status: SurgeryStatus;
};

export type Surgery = VisitSurgery & { doctor_id: number; patient_name: string; phone: string };

export const SURGERY_KINDS: { id: SurgeryKind; label: string }[] = [
  { id: "cataract", label: "Cataract" },
  { id: "retina", label: "Retina" },
];

/** Far enough for any real plan, near enough to catch a mistyped year. */
const MAX_DAYS_AHEAD = 730;

export function surgeryLabel(kind: SurgeryKind) {
  return `${SURGERY_KINDS.find(({ id }) => id === kind)?.label ?? kind} surgery`;
}

/** Checks a plan from the browser. `earliest` is the day of the visit. */
export function checkSurgery(input: unknown, earliest: string, today: string): SurgeryPlan | string {
  const plan = (input ?? {}) as Record<string, unknown>;
  const kind = SURGERY_KINDS.find(({ id }) => id === plan.kind)?.id;
  const doctor_id = Number(plan.doctor_id);
  const surgery_date = String(plan.surgery_date ?? "");
  const surgery_time = String(plan.surgery_time ?? "").slice(0, 5);

  if (!kind) return "Please choose cataract or retina.";
  if (!Number.isSafeInteger(doctor_id) || doctor_id < 1) return "Please choose the surgeon.";
  if (!isRealDate(surgery_date)) return "Please choose the surgery date.";
  if (surgery_date < earliest) return "The surgery cannot be before the visit.";
  if (surgery_date > addDays(today, MAX_DAYS_AHEAD)) return "That date is too far away. Please check the year.";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(surgery_time)) return "Please choose the surgery time.";
  return { kind, doctor_id, surgery_date, surgery_time };
}
