-- TamChet issue #13: the shop's live order screen
-- Run once in Supabase SQL Editor, after 008.

-- 1. Rules for moving an order, checked by the database itself, so a wrong tap,
--    an old screen or a future mobile app can never put an order in a wrong state.
--      new           -> making, ready, cancelled
--      making        -> ready, cancelled
--      ready         -> done, not_collected, cancelled
--      done          -> ready            (undo a "handed over" tapped by mistake)
--      not_collected -> done             (the customer came late after all)
--      cancelled     -> nothing
--    A pickup order must be paid before the shop makes it (no-shows cost the shop).
--    Cancelling needs a reason, which the customer sees.
create or replace function public.check_order_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if not (
         (old.status = 'new'           and new.status in ('making', 'ready', 'cancelled'))
      or (old.status = 'making'        and new.status in ('ready', 'cancelled'))
      or (old.status = 'ready'         and new.status in ('done', 'not_collected', 'cancelled'))
      or (old.status = 'done'          and new.status = 'ready')
      or (old.status = 'not_collected' and new.status = 'done')
    ) then
      raise exception 'tamchet:badStep';
    end if;

    if new.order_type = 'pickup' and new.payment_status = 'unpaid'
       and new.status in ('making', 'ready', 'done') then
      raise exception 'tamchet:payFirst';
    end if;

    if new.status = 'cancelled' and coalesce(btrim(new.cancel_reason), '') = '' then
      raise exception 'tamchet:needReason';
    end if;
  end if;

  if old.status = 'cancelled' and new.payment_status is distinct from old.payment_status then
    raise exception 'tamchet:badStep';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_check_change on public.orders;
create trigger orders_check_change before update on public.orders
  for each row execute function public.check_order_change();

-- 2. Let Supabase Realtime tell the shop's screen about new and changed orders.
-- Realtime still follows the security rules: an owner only hears about their own shop.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end;
$$;
