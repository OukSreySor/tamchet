-- TamChet issue #17: how busy the shop is, and a rough wait time
-- Run once in Supabase SQL Editor, after 011.
--
-- Customers can't read the orders table, so this function gives out only counts:
-- how many orders are waiting, and roughly how many minutes. No names, no phones.
--
-- Orders waiting = today's orders that are "new" or "making" and due now
-- (pickup now, or a set pickup time within the next 10 minutes).
-- Wait = drinks before you, plus your own, x the shop's minutes per drink
-- (shops.avg_minutes_per_item, 2 by default). We count drinks, not orders,
-- because an order of 5 drinks takes longer than an order of 1.

-- 1. The first guess, saved on each order when it is placed, so "taking longer than
--    usual" compares with what the customer was first told, not a number that moves.
--    It runs again for each drink line saved with the order, so the last one counts.
alter table orders add column if not exists expected_ready_at timestamptz;

create or replace function public.set_expected_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_minutes integer;
  v_drinks integer;
begin
  select * into v_order from public.orders where id = new.order_id;
  select avg_minutes_per_item into v_minutes from public.shops where id = v_order.shop_id;

  -- Drinks in this order, plus drinks in orders before it that are still waiting.
  select coalesce(sum(i.quantity), 0) into v_drinks
    from public.order_items i
    join public.orders o on o.id = i.order_id
   where o.shop_id = v_order.shop_id
     and o.order_date = v_order.order_date
     and (o.id = v_order.id
          or (o.queue_number < v_order.queue_number
              and o.status in ('new', 'making')
              and (o.pickup_at is null or o.pickup_at <= now() + interval '10 minutes')));

  update public.orders
     set expected_ready_at = greatest(coalesce(v_order.pickup_at, now()), now() + make_interval(mins => v_drinks * v_minutes))
   where id = v_order.id;
  return new;
end;
$$;

drop trigger if exists set_expected_ready on order_items;
create trigger set_expected_ready
  after insert on order_items
  for each row execute function public.set_expected_ready();

-- 2. What the customer sees
create or replace function public.get_wait(p_slug text, p_order_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_shop public.shops%rowtype;
  v_mine public.orders%rowtype;
  v_waiting integer;
  v_drinks integer;
  v_my_drinks integer := 1;  -- a new customer will order at least one drink
begin
  select * into v_shop from public.shops where slug = p_slug;
  if not found then return null; end if;

  if p_order_id is not null then
    select * into v_mine from public.orders where id = p_order_id and shop_id = v_shop.id;
    -- Only an order that is still waiting to be made has a wait.
    if not found or v_mine.status not in ('new', 'making')
       or (v_mine.pickup_at is not null and v_mine.pickup_at > now() + interval '10 minutes') then
      return null;
    end if;
    select coalesce(sum(quantity), 0) into v_my_drinks from public.order_items where order_id = v_mine.id;
  end if;

  -- Orders waiting before this one (or all waiting orders, for someone not ordered yet).
  select count(*), coalesce(sum((select sum(i.quantity) from public.order_items i where i.order_id = o.id)), 0)
    into v_waiting, v_drinks
    from public.orders o
   where o.shop_id = v_shop.id
     and o.order_date = (now() at time zone 'Asia/Phnom_Penh')::date
     and o.status in ('new', 'making')
     and (o.pickup_at is null or o.pickup_at <= now() + interval '10 minutes')
     and (p_order_id is null or (o.id <> v_mine.id and o.queue_number < v_mine.queue_number));

  return jsonb_build_object(
    'ordersAhead', v_waiting,
    -- true when this order is 2+ minutes past its first guess and still not ready
    'late', p_order_id is not null and v_mine.expected_ready_at is not null
            and now() > v_mine.expected_ready_at + interval '2 minutes',
    'waitMinutes', (v_drinks + v_my_drinks) * v_shop.avg_minutes_per_item,
    'level', case when v_waiting <= 2 then 'quiet' when v_waiting <= 6 then 'busy' else 'veryBusy' end
  );
end;
$$;

revoke execute on function public.get_wait(text, uuid) from public;
grant execute on function public.get_wait(text, uuid) to anon, authenticated;
