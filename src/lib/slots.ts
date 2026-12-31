export const DAYS_AHEAD = 30;

const OPEN_MINUTE = 9 * 60;
const CLOSE_MINUTE = 19 * 60;
export const SLOT_MINUTES = 15;
// India has no daylight saving, so its offset from UTC never changes.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Every slot start as "HH:MM", 09:00 to 18:45. */
export const ALL_SLOTS: string[] = [];
for (let m = OPEN_MINUTE; m < CLOSE_MINUTE; m += SLOT_MINUTES) {
  const hours = String(Math.floor(m / 60)).padStart(2, "0");
  const minutes = String(m % 60).padStart(2, "0");
  ALL_SLOTS.push(`${hours}:${minutes}`);
}

function istNow(now: Date) {
  const iso = new Date(now.getTime() + IST_OFFSET_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** First and last bookable dates in India, as "YYYY-MM-DD". */
export function bookingWindow(now: Date) {
  const last = new Date(now.getTime() + DAYS_AHEAD * 24 * 60 * 60 * 1000);
  return { first: istNow(now).date, last: istNow(last).date };
}

/** Every bookable date in India, first to last. */
export function bookingDates(now: Date) {
  return Array.from(
    { length: DAYS_AHEAD + 1 },
    (_, i) => istNow(new Date(now.getTime() + i * 24 * 60 * 60 * 1000)).date,
  );
}

/** True for "YYYY-MM-DD" dates that exist, so not 2027-02-30. */
export function isRealDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function addDays(date: string, days: number) {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

export function isBookableDate(date: string, now: Date) {
  if (!isRealDate(date)) return false;
  const { first, last } = bookingWindow(now);
  return date >= first && date <= last;
}

/** Slots on a date that have not started yet, split into free and booked. */
export function daySlots(date: string, bookedTimes: string[], now: Date) {
  if (!isBookableDate(date, now)) return { free: [], booked: [] };
  const today = istNow(now);
  // Postgres returns times as "HH:MM:SS".
  const taken = new Set(bookedTimes.map((time) => time.slice(0, 5)));
  const upcoming = ALL_SLOTS.filter((slot) => date !== today.date || slot > today.time);
  return {
    free: upcoming.filter((slot) => !taken.has(slot)),
    booked: upcoming.filter((slot) => taken.has(slot)),
  };
}

/** Returns the 10-digit Indian mobile number, or null if it is not one. */
export function cleanPhone(input: string) {
  const digits = input.replace(/[\s().-]/g, "").replace(/^(\+91|91(?=\d{10}$)|0)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

export function formatTime(slot: string) {
  const [hours, minutes] = slot.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "am" : "pm"}`;
}

// Spelled out rather than using Intl, whose wording can differ between server and phone.
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function dateParts(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  return {
    weekday: WEEKDAYS[parsed.getUTCDay()],
    day: parsed.getUTCDate(),
    month: MONTHS[parsed.getUTCMonth()],
    year: parsed.getUTCFullYear(),
  };
}

export function formatDate(date: string) {
  const { weekday, day, month, year } = dateParts(date);
  return `${weekday}, ${day} ${month} ${year}`;
}
