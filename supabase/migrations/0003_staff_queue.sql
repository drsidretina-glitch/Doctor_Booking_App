-- Run once, after 0002. Adds the staff queue: logins, statuses and cancelling.
begin;

alter table public.appointments
  add column status text not null default 'booked'
  constraint appointments_valid_status check (status in ('booked', 'arrived', 'done'));

-- Who may open the staff page. Passwords live in Supabase Auth, not here.
-- Deleting the Supabase user removes the row, which also ends their sessions.
create table public.staff (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (btrim(name) <> '')
);

create table public.staff_sessions (
  -- A hash, so a leaked table cannot be used to sign in.
  token_hash text primary key,
  staff_id uuid not null references public.staff (id) on delete cascade,
  expires_at timestamptz not null
);

create table public.staff_login_attempts (
  id bigint generated always as identity primary key,
  email text not null,
  attempted_at timestamptz not null default now()
);
create index staff_login_attempts_email on public.staff_login_attempts (email, attempted_at);

-- Cancelled bookings move here, so the one-booking-per-slot rule stays untouched.
create table public.cancelled_appointments (
  appointment_id bigint primary key,
  doctor_id bigint not null references public.doctors (id),
  slot_date date not null,
  slot_time time not null,
  patient_name text not null,
  phone text not null,
  booked_at timestamptz not null,
  cancelled_at timestamptz not null default now(),
  cancelled_by uuid references public.staff (id) on delete set null,
  -- Kept as text so the record survives when a staff member is removed.
  cancelled_by_name text not null
);

-- Moves a booking in one step. Returns false if it is already gone or done.
create function public.cancel_appointment(p_id bigint, p_staff_id uuid)
returns boolean
language sql
set search_path = ''
as $$
  with removed as (
    delete from public.appointments
    where id = p_id
      and status <> 'done'
      and exists (select 1 from public.staff where id = p_staff_id)
    returning *
  ), recorded as (
    insert into public.cancelled_appointments (
      appointment_id, doctor_id, slot_date, slot_time, patient_name, phone,
      booked_at, cancelled_by, cancelled_by_name
    )
    select r.id, r.doctor_id, r.slot_date, r.slot_time, r.patient_name, r.phone,
      r.created_at, s.id, s.name
    from removed r
    join public.staff s on s.id = p_staff_id
    returning 1
  )
  select exists (select 1 from recorded);
$$;

alter table public.staff enable row level security;
alter table public.staff_sessions enable row level security;
alter table public.staff_login_attempts enable row level security;
alter table public.cancelled_appointments enable row level security;

revoke all on public.staff, public.staff_sessions, public.staff_login_attempts,
  public.cancelled_appointments from anon, authenticated, service_role;
revoke all on function public.cancel_appointment(bigint, uuid) from public, anon, authenticated;

grant select, insert, update on public.staff to service_role;
grant select, insert, delete on public.staff_sessions to service_role;
grant select, insert, delete on public.staff_login_attempts to service_role;
grant select, insert on public.cancelled_appointments to service_role;
grant execute on function public.cancel_appointment(bigint, uuid) to service_role;

-- The server may change an appointment's status and nothing else about it.
revoke update on public.appointments from service_role;
grant update (status) on public.appointments to service_role;

commit;
