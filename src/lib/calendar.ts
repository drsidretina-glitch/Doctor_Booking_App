import { HOSPITAL } from "./hospital";
import { SLOT_MINUTES } from "./slots";

type Appointment = { doctor: string; date: string; time: string };

/** "20270101T044500Z": the UTC form calendars expect. */
function stamp(moment: Date) {
  return moment.toISOString().replace(/[-:]|\.\d{3}/g, "");
}

// The patient's name is left out on purpose: calendars are often shared.
function event({ doctor, date, time }: Appointment) {
  const start = new Date(`${date}T${time}:00+05:30`);
  const end = new Date(start.getTime() + SLOT_MINUTES * 60 * 1000);
  return { title: `Appointment with ${doctor}`, start: stamp(start), end: stamp(end) };
}

export function googleCalendarUrl(appointment: Appointment) {
  const { title, start, end } = event(appointment);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${start}/${end}`,
    location: HOSPITAL,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export function calendarFile(appointment: Appointment, now: Date) {
  const { title, start, end } = event(appointment);
  const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, " ");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Clinic Booking//EN",
    "BEGIN:VEVENT",
    `UID:${start}-${encodeURIComponent(appointment.doctor)}@clinic-booking`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escape(title)}`,
    `LOCATION:${escape(HOSPITAL)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
