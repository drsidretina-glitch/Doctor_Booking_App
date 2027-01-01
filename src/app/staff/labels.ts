import { addDays, dateParts } from "@/lib/slots";

export function relativeDay(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return "";
}

export function dayTitle(date: string, today: string) {
  const { weekday, day, month, year } = dateParts(date);
  return `${weekday}, ${day} ${month}${year === dateParts(today).year ? "" : ` ${year}`}`;
}

export function countLabel(count: number) {
  return `${count} ${count === 1 ? "appointment" : "appointments"}`;
}

export function formatPhone(phone: string) {
  return `${phone.slice(0, 5)} ${phone.slice(5)}`;
}
