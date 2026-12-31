import { describe, expect, it } from "vitest";
import { ALL_SLOTS, addDays, bookingDates, bookingWindow, cleanPhone, daySlots, formatDate, formatTime, isBookableDate, isRealDate } from "../src/lib/slots";

const at = (ist: string) => new Date(`${ist}+05:30`);

describe("slots", () => {
  it("has 40 slots from 09:00 to 18:45", () => {
    expect(ALL_SLOTS).toHaveLength(40);
    expect(ALL_SLOTS[0]).toBe("09:00");
    expect(ALL_SLOTS.at(-1)).toBe("18:45");
  });

  it("uses the Indian date, not the UTC date", () => {
    expect(bookingWindow(at("2026-12-31T23:59:00")).first).toBe("2026-12-31");
    expect(bookingWindow(at("2027-01-01T00:00:00"))).toEqual({ first: "2027-01-01", last: "2027-01-31" });
  });

  it("splits free from booked and hides slots that have started today", () => {
    const now = at("2027-01-04T18:00:00");
    expect(daySlots("2027-01-04", ["09:00:00", "18:30:00"], now)).toEqual({
      free: ["18:15", "18:45"],
      booked: ["18:30"],
    });
    expect(daySlots("2027-01-05", [], now).free).toHaveLength(40);
    expect(daySlots("2027-01-04", [], at("2027-01-04T19:00:00"))).toEqual({ free: [], booked: [] });
  });

  it("reports a fully booked day", () => {
    const all = ALL_SLOTS.map((slot) => `${slot}:00`);
    expect(daySlots("2027-01-05", all, at("2027-01-04T16:00:00"))).toEqual({ free: [], booked: ALL_SLOTS });
  });

  it("accepts only real dates within the next 30 days", () => {
    const now = at("2027-02-01T10:00:00");
    expect(isBookableDate("2027-02-01", now)).toBe(true);
    expect(isBookableDate("2027-03-03", now)).toBe(true);
    for (const bad of ["2027-01-31", "2027-03-04", "2027-02-30", "2027-13-01", "", "tomorrow"]) {
      expect(isBookableDate(bad, now), bad).toBe(false);
    }
  });

  it("lets staff open past days that patients cannot book", () => {
    expect(isRealDate("2020-01-01")).toBe(true);
    expect(isRealDate("2027-02-30")).toBe(false);
    expect(isBookableDate("2020-01-01", at("2027-02-01T10:00:00"))).toBe(false);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("cleans Indian mobile numbers", () => {
    for (const good of ["9876543210", "+91 98765 43210", "09876543210", "919876543210", "98765-43210"]) {
      expect(cleanPhone(good), good).toBe("9876543210");
    }
    expect(cleanPhone("9123456789")).toBe("9123456789");
    for (const bad of ["", "12345", "5876543210", "98765432101", "98765abcde"]) {
      expect(cleanPhone(bad), bad).toBeNull();
    }
  });

  it("lists 31 bookable dates in order", () => {
    const now = at("2026-12-31T23:59:00");
    const dates = bookingDates(now);
    expect(dates).toHaveLength(31);
    expect(dates.slice(0, 2)).toEqual(["2026-12-31", "2027-01-01"]);
    expect(dates.at(-1)).toBe(bookingWindow(now).last);
    expect(dates.every((date) => isBookableDate(date, now))).toBe(true);
  });

  it("formats dates", () => {
    expect(formatDate("2027-01-01")).toBe("Friday, 1 January 2027");
  });

  it("formats times", () => {
    expect(["09:00", "12:15", "16:45"].map(formatTime)).toEqual(["9:00 am", "12:15 pm", "4:45 pm"]);
  });
});
