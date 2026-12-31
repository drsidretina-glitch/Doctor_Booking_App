import { expect, it } from "vitest";
import { calendarFile, googleCalendarUrl } from "../src/lib/calendar";

const appointment = { doctor: "Dr. Rao, MS", date: "2027-01-01", time: "10:15" };

it("builds a Google Calendar link with the India time converted to UTC", () => {
  const params = new URL(googleCalendarUrl(appointment)).searchParams;
  expect(params.get("dates")).toBe("20270101T044500Z/20270101T050000Z");
  expect(params.get("text")).toBe("Appointment with Dr. Rao, MS");
});

it("builds a calendar file", () => {
  const lines = calendarFile(appointment, new Date("2026-12-31T00:00:00Z")).split("\r\n");
  expect(lines[0]).toBe("BEGIN:VCALENDAR");
  expect(lines).toContain("DTSTART:20270101T044500Z");
  expect(lines).toContain("DTEND:20270101T050000Z");
  expect(lines).toContain("SUMMARY:Appointment with Dr. Rao\\, MS");
});
