-- Run once, after 0003. Limits how many bookings one phone or connection can make.
begin;

create table public.booking_connections (
  id bigint generated always as identity primary key,
  -- A keyed hash made by the server, never the address itself.
  connection_hash text not null,
  booked_at timestamptz not null default now()
);
create index booking_connections_recent on public.booking_connections (connection_hash, booked_at);

-- Checks the limits and books in one step, so simultaneous requests cannot slip past them.
-- Returns 'booked', 'taken', 'phone_limit' or 'connection_limit'.
create function public.book_appointment(
  p_doctor_id bigint,
  p_date date,
  p_time time,
  p_name text,
  p_phone text,
  p_connection text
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
  insert into public.appointments (doctor_id, slot_date, slot_time, patient_name, phone)
  values (p_doctor_id, p_date, p_time, p_name, p_phone)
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

alter table public.booking_connections enable row level security;
revoke all on public.booking_connections from anon, authenticated, service_role;
revoke all on function public.book_appointment(bigint, date, time, text, text, text)
  from public, anon, authenticated;
grant select, insert, delete on public.booking_connections to service_role;
grant execute on function public.book_appointment(bigint, date, time, text, text, text) to service_role;

-- Speeds up counting one phone's bookings.
create index appointments_phone on public.appointments (phone, slot_date);

commit;
