-- Run once, after 0006, and before deploying the code that uses it.
-- Adds surgeries and the counts for the staff dashboard.
begin;

create table public.surgeries (
  id bigint generated always as identity primary key,
  -- The visit where the doctor advised it. The surgery stays if that booking is ever removed.
  appointment_id bigint references public.appointments (id) on delete set null,
  doctor_id bigint not null references public.doctors (id),
  kind text not null constraint surgeries_valid_kind check (kind in ('cataract', 'retina')),
  surgery_date date not null,
  surgery_time time not null constraint surgeries_valid_time check (extract(second from surgery_time) = 0),
  status text not null default 'planned'
    constraint surgeries_valid_status check (status in ('planned', 'done', 'cancelled')),
  -- Copied from the visit, so the record stands on its own.
  patient_name text not null
    constraint surgeries_valid_name check (char_length(btrim(patient_name)) between 1 and 100),
  phone text not null constraint surgeries_valid_phone check (phone ~ '^[6-9][0-9]{9}$'),
  created_at timestamptz not null default now(),
  created_by uuid references public.staff (id) on delete set null
);

-- One surgery per doctor, date and time. A cancelled one frees its time.
create unique index surgeries_one_per_time on public.surgeries (doctor_id, surgery_date, surgery_time)
  where status <> 'cancelled';
create index surgeries_appointment on public.surgeries (appointment_id);

alter table public.surgeries enable row level security;
revoke all on public.surgeries from public, anon, authenticated, service_role;
grant select, insert on public.surgeries to service_role;
-- The patient on a surgery can never be changed.
grant update (doctor_id, kind, surgery_date, surgery_time, status) on public.surgeries to service_role;

-- Counts for the dashboard, never patient details. Counting here avoids reading every row.
-- p_unit groups by 'hour', 'day', 'month', or 'all' for one total.
-- state is booked, seen or cancelled for appointments, and surgery_planned or surgery_done.
create function public.dashboard_counts(p_from date, p_to date, p_unit text)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with events as (
    select doctor_id, slot_date as on_date, slot_time as at_time, reason as kind,
      case when status = 'booked' then 'booked' else 'seen' end as state
    from public.appointments
    where slot_date between p_from and p_to
    union all
    select doctor_id, slot_date, slot_time, reason, 'cancelled'
    from public.cancelled_appointments
    where slot_date between p_from and p_to
    union all
    select doctor_id, surgery_date, surgery_time, kind, 'surgery_' || status
    from public.surgeries
    where surgery_date between p_from and p_to and status <> 'cancelled'
  ), counted as (
    select
      case p_unit
        when 'hour' then lpad(extract(hour from at_time)::int::text, 2, '0')
        when 'day' then to_char(on_date, 'YYYY-MM-DD')
        when 'month' then to_char(on_date, 'YYYY-MM')
        else 'all'
      end as bucket,
      doctor_id, kind, state, count(*)::int as total
    from events
    group by 1, 2, 3, 4
  )
  select coalesce(jsonb_agg(to_jsonb(counted)), '[]'::jsonb) from counted;
$$;
revoke all on function public.dashboard_counts(date, date, text) from public, anon, authenticated;
grant execute on function public.dashboard_counts(date, date, text) to service_role;

notify pgrst, 'reload schema';

commit;
