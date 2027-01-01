import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";

const db = new PGlite();
const STAFF_ID = "00000000-0000-0000-0000-000000000001";
const TABLES = [
  "appointments",
  "doctors",
  "staff",
  "staff_sessions",
  "staff_login_attempts",
  "cancelled_appointments",
  "booking_connections",
  "surgeries",
];

beforeAll(async () => {
  // Supabase provides these; plain Postgres does not have them.
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  await db.exec("create schema auth; create table auth.users (id uuid primary key);");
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

it("hides every table from the public roles", async () => {
  for (const role of ["anon", "authenticated"]) {
    for (const table of TABLES) {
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

async function cancel(id: number, staff = STAFF_ID) {
  const { rows } = await db.query<{ ok: boolean }>("select cancel_appointment($1, $2) as ok", [id, staff]);
  return rows[0].ok;
}

it("cancels once, keeps a record and frees the slot", async () => {
  await db.query("insert into auth.users values ($1)", [STAFF_ID]);
  await db.query("insert into staff values ($1, 'Reception')", [STAFF_ID]);
  await book(1, "14:00");
  const { rows } = await db.query<{ id: number }>("select id from appointments where slot_time = '14:00'");
  const { id } = rows[0];

  await db.exec("set role service_role");
  expect(await cancel(id, "00000000-0000-0000-0000-000000000002")).toBe(false);
  expect(await cancel(id)).toBe(true);
  expect(await cancel(id)).toBe(false);
  await book(1, "14:00", { name: "Ravi" });
  await expect(book(1, "14:00")).rejects.toMatchObject({ code: "23505" });
  await db.exec("reset role");

  const record = await db.query("select patient_name, cancelled_by_name from cancelled_appointments");
  expect(record.rows).toEqual([{ patient_name: "Asha", cancelled_by_name: "Reception" }]);
});

it("lets the server change only the status, and only to a real one", async () => {
  await db.exec("set role service_role");
  await db.query("update appointments set status = 'done' where slot_time = '14:00'");
  await expect(db.query("update appointments set status = 'lost'")).rejects.toMatchObject({ code: "23514" });
  await expect(db.query("update appointments set phone = '9000000000'")).rejects.toMatchObject({ code: "42501" });
  const { rows } = await db.query<{ id: number }>("select id from appointments where status = 'done'");
  expect(await cancel(rows[0].id)).toBe(false);
  await db.exec("reset role");
});

it("records when a patient arrived, by itself", async () => {
  await book(1, "17:00");
  const mark = async (status: string) => {
    const { rows } = await db.query<{ arrived_at: Date | null }>(
      "update appointments set status = $1 where slot_time = '17:00' returning arrived_at",
      [status],
    );
    return rows[0].arrived_at?.getTime() ?? null;
  };
  await db.exec("set role service_role");
  const arrived = await mark("arrived");
  expect(arrived).not.toBeNull();
  // Done, and undoing done, keep the first arrival time.
  expect(await mark("done")).toBe(arrived);
  expect(await mark("arrived")).toBe(arrived);
  expect(await mark("booked")).toBeNull();
  await expect(db.query("update appointments set arrived_at = now()")).rejects.toMatchObject({ code: "42501" });
  await db.query("delete from appointments where slot_time = '17:00'");
  await db.exec("reset role");
});

it("stops the public roles from cancelling", async () => {
  await db.exec("set role anon");
  await expect(cancel(1)).rejects.toMatchObject({ code: "42501" });
  await db.exec("reset role");
});

it("ends a staff member's sessions when their login is deleted", async () => {
  await db.query("insert into staff_sessions values ('hash', $1, now() + interval '1 hour')", [STAFF_ID]);
  await db.query("delete from auth.users where id = $1", [STAFF_ID]);
  expect((await db.query("select * from staff_sessions")).rows).toEqual([]);
  expect((await db.query("select cancelled_by_name from cancelled_appointments")).rows).toHaveLength(1);
});

const PHONE = "9000000001";

async function reserve(time: string, { name = "Asha", phone = PHONE, connection = "home", date = "2099-01-05" } = {}) {
  const { rows } = await db.query<{ outcome: string }>("select book_appointment(2, $1, $2, $3, $4, $5) as outcome", [
    date,
    time,
    name,
    phone,
    connection,
  ]);
  return rows[0].outcome;
}

it("allows 3 upcoming bookings per phone and frees the allowance again", async () => {
  await db.exec("set role service_role");
  const times = Array.from({ length: 20 }, (_, i) => `${10 + Math.floor(i / 4)}:${(i % 4) * 15 || "00"}`);
  const outcomes = await Promise.all(times.map((time) => reserve(time)));
  expect(outcomes.filter((outcome) => outcome === "booked")).toHaveLength(3);
  expect(outcomes.filter((outcome) => outcome === "phone_limit")).toHaveLength(17);

  // Repeating a booking whose reply was lost still confirms it.
  expect(await reserve("10:00")).toBe("booked");
  // Past visits do not count, and neither do finished ones.
  await db.query("update appointments set status = 'done' where phone = $1 and slot_time = '10:00'", [PHONE]);
  await book(2, "09:00", { date: "2020-01-01", phone: PHONE });
  expect(await reserve("16:00")).toBe("booked");
  expect(await reserve("16:15")).toBe("phone_limit");
  await db.exec("reset role");
});

it("reports a taken slot without using up the connection's allowance", async () => {
  expect(await reserve("16:00", { name: "Ravi", phone: "9000000002", connection: "ravi" })).toBe("taken");
  expect((await db.query("select * from booking_connections where connection_hash = 'ravi'")).rows).toEqual([]);
});

it("allows 10 bookings an hour per connection", async () => {
  const outcomes = [];
  for (let i = 0; i < 11; i++) {
    const time = `${9 + Math.floor(i / 4)}:${(i % 4) * 15 || "00"}`;
    outcomes.push(await reserve(time, { phone: `91000000${10 + i}`, connection: "office", date: "2099-02-01" }));
  }
  expect(outcomes).toEqual([...Array(10).fill("booked"), "connection_limit"]);
  const next = { phone: "9200000000", date: "2099-02-01" };
  expect(await reserve("15:00", { ...next, connection: "elsewhere" })).toBe("booked");

  await db.query("update booking_connections set booked_at = now() - interval '61 minutes'");
  expect(await reserve("15:15", { ...next, connection: "office" })).toBe("booked");
  await db.query("update booking_connections set booked_at = now() - interval '25 hours'");
  expect(await reserve("15:30", { ...next, connection: "office" })).toBe("booked");
  expect((await db.query("select * from booking_connections")).rows).toHaveLength(1);
});

it("saves the reason for the visit and keeps it when cancelled", async () => {
  await db.query("insert into auth.users values ($1)", [STAFF_ID]);
  await db.query("insert into staff values ($1, 'Reception')", [STAFF_ID]);
  const reserveFor = (time: string, reason: string) =>
    db.query("select book_appointment(2, '2099-03-01', $1, 'Meera', '9300000000', null, $2)", [time, reason]);

  await db.exec("set role service_role");
  await reserveFor("10:00", "retina");
  await expect(reserveFor("10:15", "Not valid!")).rejects.toMatchObject({ code: "23514" });
  const { rows } = await db.query<{ id: number; reason: string }>(
    "select id, reason from appointments where phone = '9300000000'",
  );
  expect(rows).toMatchObject([{ reason: "retina" }]);
  expect(await cancel(rows[0].id)).toBe(true);
  await db.exec("reset role");

  const record = await db.query("select reason from cancelled_appointments where phone = '9300000000'");
  expect(record.rows).toEqual([{ reason: "retina" }]);
});

function operate(time: string, { kind = "cataract", doctor = 1, appointment = null as number | null, date = "2098-05-04" } = {}) {
  return db.query<{ id: number }>(
    `insert into surgeries (appointment_id, doctor_id, kind, surgery_date, surgery_time, patient_name, phone)
     values ($1, $2, $3, $4, $5, 'Asha', '9876543210') returning id`,
    [appointment, doctor, kind, date, time],
  );
}

it("allows one surgery per doctor, date and time, and frees a cancelled one", async () => {
  await db.exec("set role service_role");
  const { rows } = await operate("10:00");
  await expect(operate("10:00", { kind: "retina" })).rejects.toMatchObject({ code: "23505" });
  await operate("10:00", { doctor: 2, kind: "retina" });
  await db.query("update surgeries set status = 'cancelled' where id = $1", [rows[0].id]);
  await operate("10:00");
  // Bringing the cancelled one back would clash again.
  await expect(db.query("update surgeries set status = 'planned' where id = $1", [rows[0].id])).rejects.toMatchObject({
    code: "23505",
  });
  await db.exec("reset role");
});

it("rejects bad surgeries and never changes or deletes the patient", async () => {
  await db.exec("set role service_role");
  await expect(operate("11:00", { kind: "general" })).rejects.toMatchObject({ code: "23514" });
  await expect(operate("11:00", { doctor: 99 })).rejects.toMatchObject({ code: "23503" });
  await expect(db.query("update surgeries set status = 'lost'")).rejects.toMatchObject({ code: "23514" });
  await expect(db.query("update surgeries set patient_name = 'x'")).rejects.toMatchObject({ code: "42501" });
  await expect(db.query("delete from surgeries")).rejects.toMatchObject({ code: "42501" });
  await db.exec("reset role");
});

it("keeps a surgery when its booking is cancelled", async () => {
  await book(1, "09:30", { date: "2098-05-01" });
  const visit = await db.query<{ id: number }>("select id from appointments where slot_date = '2098-05-01'");
  const { rows } = await operate("15:00", { appointment: visit.rows[0].id });
  await db.exec("set role service_role");
  expect(await cancel(visit.rows[0].id)).toBe(true);
  await db.exec("reset role");
  const kept = await db.query("select appointment_id from surgeries where id = $1", [rows[0].id]);
  expect(kept.rows).toEqual([{ appointment_id: null }]);
});

it("counts visits and surgeries for the dashboard", async () => {
  await book(1, "09:00", { date: "2097-03-01" });
  await book(1, "09:15", { date: "2097-03-01" });
  await book(2, "14:00", { date: "2097-04-10" });
  await db.query("update appointments set reason = 'retina', status = 'done' where slot_date = '2097-04-10'");
  await operate("07:30", { date: "2097-04-10", doctor: 2, kind: "retina" });
  await db.query("update surgeries set status = 'done' where surgery_date = '2097-04-10'");

  await db.exec("set role service_role");
  const counts = async (from: string, to: string, unit: string) => {
    const { rows } = await db.query<{ counts: { bucket: string; state: string; total: number }[] }>(
      "select dashboard_counts($1, $2, $3) as counts",
      [from, to, unit],
    );
    return rows[0].counts.map(({ bucket, state, total }) => `${bucket} ${state} ${total}`).sort();
  };
  expect(await counts("2097-01-01", "2097-12-31", "month")).toEqual([
    "2097-03 booked 2",
    "2097-04 seen 1",
    "2097-04 surgery_done 1",
  ]);
  expect(await counts("2097-04-10", "2097-04-10", "hour")).toEqual(["07 surgery_done 1", "14 seen 1"]);
  expect(await counts("2097-03-01", "2097-03-31", "day")).toEqual(["2097-03-01 booked 2"]);
  expect(await counts("2097-01-01", "2097-12-31", "all")).toHaveLength(3);
  expect(await counts("2096-01-01", "2096-12-31", "day")).toEqual([]);
  await db.exec("reset role");

  await db.exec("set role anon");
  await expect(counts("2097-01-01", "2097-12-31", "month")).rejects.toMatchObject({ code: "42501" });
  await db.exec("reset role");
});

it("stops the public roles from booking directly", async () => {
  await db.exec("set role anon");
  await expect(reserve("18:00")).rejects.toMatchObject({ code: "42501" });
  await db.exec("reset role");
});
