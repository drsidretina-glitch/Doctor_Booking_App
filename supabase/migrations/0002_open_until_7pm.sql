-- Run once, after 0001. Extends the last slot from 16:45 to 18:45 (closing at 19:00).
begin;

alter table public.appointments drop constraint appointments_valid_time;
alter table public.appointments add constraint appointments_valid_time check (
  slot_time between time '09:00' and time '18:45'
  and extract(minute from slot_time)::int % 15 = 0
  and extract(second from slot_time) = 0
);

commit;
