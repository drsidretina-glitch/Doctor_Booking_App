-- Run once in the Supabase SQL editor.
begin;

create table public.doctors (
  id bigint generated always as identity primary key,
  name text not null check (btrim(name) <> ''),
  active boolean not null default true
);

create table public.appointments (
  id bigint generated always as identity primary key,
  doctor_id bigint not null references public.doctors (id),
  slot_date date not null,
  slot_time time not null,
  patient_name text not null,
  phone text not null,
  created_at timestamptz not null default now(),

  -- The guarantee: one booking per doctor, date and time.
  constraint appointments_one_per_slot unique (doctor_id, slot_date, slot_time),

  -- Without this, 09:00 and 09:01 would count as different slots and overlap.
  constraint appointments_valid_time check (
    slot_time between time '09:00' and time '16:45'
    and extract(minute from slot_time)::int % 15 = 0
    and extract(second from slot_time) = 0
  ),
  constraint appointments_valid_name check (char_length(btrim(patient_name)) between 1 and 100),
  constraint appointments_valid_phone check (phone ~ '^[6-9][0-9]{9}$')
);

-- No public policies on purpose: only the app's server can reach these tables.
alter table public.doctors enable row level security;
alter table public.appointments enable row level security;
revoke all on public.doctors, public.appointments from anon, authenticated;
grant select on public.doctors to service_role;
grant select, insert, delete on public.appointments to service_role;

-- The clinic's doctors. Each has their own independent slots.
insert into public.doctors (name) values ('Dr. Uma Pawar'), ('Dr. Siddharth Pawar');

commit;
