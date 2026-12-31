import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();

beforeAll(async () => {
  // Supabase creates these roles; plain Postgres does not have them.
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  for (const file of readdirSync("supabase/migrations").sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
}, 60_000);

afterAll(() => db.close());

function book(doctor: number, time: string, { date = "2027-01-04", name = "Asha", phone = "9876543210" } = {}) {
  return db.query(
    "insert into appointments (doctor_id, slot_date, slot_time, patient_name, phone) values ($1, $2, $3, $4, $5)",
    [doctor, date, time, name, phone],
  );
}

it("allows one booking per doctor, date and time", async () => {
  await book(1, "09:00");
  await expect(book(1, "09:00", { name: "Ravi", phone: "9123456789" })).rejects.toMatchObject({ code: "23505" });
  await book(2, "09:00");
  await book(1, "09:15");
  await book(1, "09:00", { date: "2027-01-05" });
});

it("rejects times that are not real slots", async () => {
  for (const time of ["08:45", "19:00", "10:05", "10:00:30"]) {
    await expect(book(1, time), time).rejects.toMatchObject({ code: "23514" });
  }
  await book(1, "18:45");
});

it("rejects bad names, phones and doctors", async () => {
  await expect(book(1, "11:00", { name: "  " })).rejects.toMatchObject({ code: "23514" });
  await expect(book(1, "11:00", { phone: "123" })).rejects.toMatchObject({ code: "23514" });
  await expect(book(99, "11:00")).rejects.toMatchObject({ code: "23503" });
});

it("hides both tables from the public roles", async () => {
  for (const role of ["anon", "authenticated"]) {
    for (const table of ["appointments", "doctors"]) {
      await db.exec(`set role ${role}`);
      await expect(db.query(`select * from ${table}`)).rejects.toMatchObject({ code: "42501" });
      await db.exec("reset role");
    }
  }
});

it("lets the server role read, book and clean up", async () => {
  await db.exec("set role service_role");
  await db.query("select * from doctors");
  await book(1, "12:00");
  await db.query("delete from appointments where slot_time = '12:00'");
  await db.exec("reset role");
});
