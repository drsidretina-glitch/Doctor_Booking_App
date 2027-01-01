# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Clinic Booking App

Patients book appointment slots from their phones. Staff see today's queue.

## Status
Version one is built: a patient picks what they need (retina, cataract or glaucoma, or general check-up), gets the matching doctor recommended but can switch, picks a date and free 15-minute slot, enters name and phone, and gets a confirmation. Staff sign in at `/staff` to see each day's patients and their reason for visiting, call them, mark them arrived or done, and cancel. They also see who is next, how long patients have waited, and all upcoming and past bookings with their status, and can search by name or phone. They record surgeries the doctor advises, and a dashboard shows appointments and surgeries by day, month, year and doctor.

### Commands
- `npm run dev`: run locally at http://localhost:3000
- `npm test`: all tests. One file: `npm test -- tests/slots.test.ts`. One test: `npm test -- -t "formats times"`
- `npm run lint`, `npm run typecheck`, `npm run build`
- Git worktrees under `.claude/worktrees/` are full copies of the project, and `npm run lint` and `npm test` in the main folder scan them too. While one exists, check only this copy with `npx eslint src tests scripts` and `npm test -- --exclude "**/.claude/**"`.
- `npm run test:race`: 20 simultaneous inserts against the real Supabase in `.env`; removes its own row. It tests the unique rule directly, not `book_appointment`
- `npm run check:live`: waits for Vercel to finish the current commit, then tests the live site without saving a booking
- `/release` (`.claude/skills/release/SKILL.md`): test, commit, push, check the live site. Pushing to `main` updates the live site.
- `npm run staff:add -- email "Name"`: give an existing Supabase login access to `/staff`

### Architecture
- Read `AGENTS.md` before writing Next.js code: this version differs from older ones, and its docs are in `node_modules/next/dist/docs/`.
- The browser never talks to Supabase. `src/app/page.tsx`, the routes in `src/app/api/` and the server code for `/staff` do, through `src/lib/supabase.ts` with the secret key. Row Level Security is on with no public policies.
- The Supabase database is in Sydney, so `vercel.json` runs the server code there (`syd1`). If the database ever moves, move both together: each database call from another continent adds up to a second.
- The patient page is a saved copy, renewed at most every 5 minutes, so it opens quickly everywhere. Nothing in `src/app/page.tsx` may depend on the time or the visitor; `BookingForm` works out the dates itself. A doctor switched off in Supabase can stay visible for a few minutes, but the bookings route refuses them. `npm run build` needs the Supabase settings.
- Files in `supabase/migrations/` are run once each, in order, against Supabase. Never edit one that has been run; add a new file. The unique rule on doctor + date + time prevents double booking; the bookings route calls the `book_appointment` SQL function, which also enforces the limits: 3 upcoming bookings per phone, 10 per hour per connection. The numbers live in the SQL; the messages in the route repeat them.
- `src/lib/slots.ts` holds opening hours (9am to 7pm), India time and phone rules. Hours and phone format are also checked in the SQL, so change both together.
- The booking page (`src/app/BookingForm.tsx`) has three steps: need and doctor, day and time, details. Steps 2 and 3 have their own address (`#time`, `#details`) so the phone's back button goes back one step; a step only opens once its earlier choices are made. On phones the summary is a bar at the bottom; from 60rem wide it is a card beside the steps.
- `src/app/Eye.tsx` is the animated eye on the welcome and confirmation screens. Its lids are the background colour, so keep it on `--deep`.
- `src/lib/services.ts` lists the reasons for a visit and the doctor id recommended for each: retina goes to Dr. Siddharth Pawar; cataract, glaucoma and general go to Dr. Uma Pawar. The chosen id is saved in `appointments.reason` (empty on older bookings), so never rename one that has been used. Adding a reason needs no migration, only a drawing in `src/app/ServiceArt.tsx`.
- `src/lib/staff.ts` handles staff logins: Supabase Auth checks the password, the `staff` table decides who is allowed, and sessions are our own (hashed token, 12 hours). Every page and server action under `src/app/staff/` must call `getStaff()` itself.
- `/staff` has three views: Day (the default, today's queue), `?view=upcoming` (after today) and `?view=past` (before today, newest first, 100 at a time). `src/app/staff/load.ts` reads the data, and its callers must check `getStaff()` first. The lists also include rows from `cancelled_appointments`; "cancelled" is only a label added there, not a stored status.
- `src/lib/queue.ts` holds the queue rules: who is next (longest waiting, else the next booking not more than 15 minutes late), waiting time, search terms, sorting, and reading past Supabase's 1000-row limit.
- A database trigger sets `appointments.arrived_at` when staff mark a patient arrived; the app never writes it. Empty for patients marked before migration 0006.
- Staff pages: `/staff` (patients), `/staff/surgeries` and `/staff/dashboard`. `StaffNav.tsx` links them; `useRefresh.ts` keeps each one up to date.
- Surgeries are in their own `surgeries` table. Staff add one from a patient marked arrived or done, and the server copies the patient from the booking. Status is planned, done or cancelled. A doctor can have many surgeries a day, but a unique rule stops two at the same time. Input rules are in `src/lib/surgery.ts`. Patients never see surgeries.
- The dashboard counts in the database, with the `dashboard_counts` SQL function, which returns numbers only. `src/lib/dashboard.ts` adds them up. "Booked" includes patients already seen and leaves out cancelled ones; the surgery total counts only those marked done; cataract and glaucoma visits are one group because patients choose them as one; old bookings with no reason are "Not recorded".
- Chart colours belong to the type of visit and were checked for colour blindness and contrast. Re-check before changing them, and keep the "Show as a table" view.
- Staff search is a server action, not a link, so patient names and phones never appear in an address or server log.
- Staff screens show a change immediately (`useOptimistic`) and refresh every 30 seconds. Animations are plain CSS and must stay off under `prefers-reduced-motion`.
- Cancelling moves the row to `cancelled_appointments` through the `cancel_appointment` SQL function. Never add a "cancelled" status: the row would keep blocking its slot.
- Patient names, phones and reasons for visiting appear only under `/staff`. The public routes return times only.
- `tests/database.test.ts` runs every file in `supabase/migrations/` in PGlite (in-memory Postgres), so a new migration is tested without touching Supabase.

`Clinic-Booking-App-Guide.pdf` is a copy of these rules made on 2026-12-30. This file is the source of truth; the PDF does not update with it.

## Stack
- Frontend: Next.js
- Backend and database: Supabase
- Deployment: Vercel

## How to work
- Before any feature, show the user a plan and wait for their explicit yes. Do not write or change code until then.
- Before committing to a technical choice, give its trade-off in one line.

## Product rules
- Patients book slots from a phone.
- Staff see today's queue.
- Two people must never get the same slot. Enforce this in the database, not only in the UI.

## Design
- Mobile first, and it must also work well on laptops and desktops.
- Buttons must be big enough to tap easily, and text must be readable.

## Security
- Never put passwords, API keys or other secrets in the code. Keep them all in `.env`.
- Never commit `.env` to git.
