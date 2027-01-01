-- Run once, after 0004, and before deploying the code that uses it.
-- Saves why the patient is coming. Older bookings have no reason.
begin;

-- The list of reasons lives in src/lib/services.ts, and the server only accepts those.
alter table public.appointments
  add column reason text
  constraint appointments_valid_reason check (reason ~ '^[a-z_]{1,40}$');
alter table public.cancelled_appointments add column reason text;

-- Same as 0004 plus p_reason. It is optional, so the app version already running keeps working.
-- Dropped first: adding a parameter would otherwise leave two functions with the same name.
drop function public.book_appointment(bigint, date, time, text, text, text);
create function public.book_appointment(
  p_doctor_id bigint,
  p_date date,
  p_time time,
  p_name text,
  p_phone text,
  p_connection text,
  p_reason text default null
)
returns text
language plpgsql
set search_path = ''
as $$
begin
  -- Requests from the same phone or connection wait for each other here.
  -- Always phone first, then connection, so two requests cannot block each other forever.
  perform pg_catalog.pg_advisory_xact_lock(1, pg_catalog.hashtext(p_phone));
  if p_connection is not null then
    perform pg_catalog.pg_advisory_xact_lock(2, pg_catalog.hashtext(p_connection));
  end if;

  -- If the reply to a successful booking was lost, the patient taps Confirm again.
  -- Confirm their own booking instead of telling them someone else took it.
  if exists (
    select 1 from public.appointments
    where doctor_id = p_doctor_id and slot_date = p_date and slot_time = p_time
      and phone = p_phone and patient_name = p_name
  ) then
    return 'booked';
  end if;

  if (
    select count(*) from public.appointments
    where phone = p_phone
      and status <> 'done'
      and slot_date >= (now() at time zone 'Asia/Kolkata')::date
  ) >= 3 then
    return 'phone_limit';
  end if;

  delete from public.booking_connections where booked_at < now() - interval '1 day';
  if (
    select count(*) from public.booking_connections
    where connection_hash = p_connection and booked_at > now() - interval '1 hour'
  ) >= 10 then
    return 'connection_limit';
  end if;

  -- The unique rule decides who gets the slot, exactly as before.
  insert into public.appointments (doctor_id, slot_date, slot_time, patient_name, phone, reason)
  values (p_doctor_id, p_date, p_time, p_name, p_phone, p_reason)
  on conflict on constraint appointments_one_per_slot do nothing;
  if not found then
    return 'taken';
  end if;

  if p_connection is not null then
    insert into public.booking_connections (connection_hash) values (p_connection);
  end if;
  return 'booked';
end;
$$;

revoke all on function public.book_appointment(bigint, date, time, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.book_appointment(bigint, date, time, text, text, text, text) to service_role;

-- Same as 0003, but keeps the reason too. Replacing it keeps its permissions.
create or replace function public.cancel_appointment(p_id bigint, p_staff_id uuid)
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
      appointment_id, doctor_id, slot_date, slot_time, patient_name, phone, reason,
      booked_at, cancelled_by, cancelled_by_name
    )
    select r.id, r.doctor_id, r.slot_date, r.slot_time, r.patient_name, r.phone, r.reason,
      r.created_at, s.id, s.name
    from removed r
    join public.staff s on s.id = p_staff_id
    returning 1
  )
  select exists (select 1 from recorded);
$$;

-- Supabase's API must notice the new column and parameter straight away.
notify pgrst, 'reload schema';

commit;
