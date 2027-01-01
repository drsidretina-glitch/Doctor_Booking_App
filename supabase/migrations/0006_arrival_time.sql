-- Run once, after 0005, and before deploying the code that uses it.
-- Saves when a patient arrived, so staff can see how long they have waited.
begin;

alter table public.appointments add column arrived_at timestamptz;

-- The database sets the time itself, so the server still may change only the status.
create function public.record_arrival()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'booked' then
    new.arrived_at := null;
  elsif old.status = 'booked' then
    new.arrived_at := now();
  end if;
  return new;
end;
$$;
revoke all on function public.record_arrival() from public, anon, authenticated;

create trigger appointments_record_arrival
  before update of status on public.appointments
  for each row execute function public.record_arrival();

notify pgrst, 'reload schema';

commit;
