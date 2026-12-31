# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Clinic Booking App

Patients book appointment slots from their phones. Staff see today's queue.

## Status
No application code exists yet: no build, lint or test commands, and no architecture to describe. When the app is scaffolded, replace this section with the real commands (including how to run a single test) and the architecture.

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
- Mobile first.
- Buttons must be big enough to tap easily, and text must be readable.

## Security
- Never put passwords, API keys or other secrets in the code. Keep them all in `.env`.
- Never commit `.env` to git.
