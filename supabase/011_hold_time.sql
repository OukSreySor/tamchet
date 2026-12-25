-- TamChet issue #15: ready orders that nobody picks up become "not collected"
-- Run once in Supabase SQL Editor, after 010.
--
-- How it works: when staff mark an order ready, the database writes down the time.
-- Every 5 minutes a timed job (pg_cron, free and built into Supabase) looks for
-- orders that have been ready longer than the shop's hold time (shops.hold_minutes,
-- 30 by default) and marks them not_collected. The customer's page and the shop's
-- order screen update by themselves, and the phone number stays on the order so
-- repeat no-shows can be seen.

-- 1. When each order became ready.
alter table orders add column if not exists ready_at timestamptz;

create or replace function public.set_ready_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'ready' and old.status is distinct from 'ready' then
    new.ready_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists set_ready_at on orders;
create trigger set_ready_at
  before update of status on orders
  for each row execute function public.set_ready_at();

-- Orders that are ready right now get their last change time as a starting point.
update orders set ready_at = updated_at where status = 'ready' and ready_at is null;

-- 2. The job itself. The hold time starts when the order became ready, or at the
-- customer's chosen pickup time if staff made it early.
create or replace function public.mark_not_collected()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.orders o
     set status = 'not_collected'
    from public.shops s
   where s.id = o.shop_id
     and o.status = 'ready'
     and o.ready_at is not null
     and greatest(o.ready_at, coalesce(o.pickup_at, o.ready_at)) + make_interval(mins => s.hold_minutes) < now();
  get diagnostics v_count = row_count;
  return v_count;  -- how many orders it marked, handy when testing by hand
end;
$$;

-- Only the timed job runs it, not customers or the website.
revoke execute on function public.mark_not_collected() from public, anon, authenticated;

-- 3. Run it every 5 minutes. Running this file again just updates the same job.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('tamchet-not-collected', '*/5 * * * *', 'select public.mark_not_collected()');
