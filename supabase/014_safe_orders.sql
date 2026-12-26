-- TamChet issues #43 to #48: safer orders
-- Run once in Supabase SQL Editor, after 013 and BEFORE the new website code goes live.
-- The old website code keeps working with it. Safe to run again. It deletes nothing.
--
--   #43 the same order sent twice is saved once (orders.request_id)
--   #44 unpaid pickup orders don't count in the wait, and are cancelled after 3 hours
--   #45 how the customer really paid, and when (orders.paid_by, orders.paid_at)
--   #46 refunds (payment_status 'refunded')
--   #47 the phone number is optional at a table
--   #48 at most 3 open unpaid orders per phone, and 10 per table

begin;

-- 1. New columns

alter table public.orders add column if not exists request_id uuid;      -- made by the phone, one per order
alter table public.orders add column if not exists paid_by text;         -- how it was really paid
alter table public.orders add column if not exists paid_at timestamptz;  -- empty for orders paid before this file

create unique index if not exists orders_request_idx on public.orders (shop_id, request_id);
create index if not exists orders_open_idx on public.orders (shop_id, created_at)
  where status in ('new', 'making', 'ready');

alter table public.orders drop constraint if exists orders_paid_by_check;
alter table public.orders add constraint orders_paid_by_check check (paid_by in ('cash', 'khqr'));

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'refunded'));

-- Orders paid before this file: the best guess is what the customer chose.
update public.orders
   set paid_by = case payment_method when 'khqr' then 'khqr' else 'cash' end
 where payment_status = 'paid' and paid_by is null;

-- 2. Rules for changing an order (from 009). New: the refund step.
--    A cancelled order's payment can only go paid -> refunded, or back after a wrong tap.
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

  if new.payment_status is distinct from old.payment_status then
    if old.status = 'cancelled' then
      if not (   (old.payment_status = 'paid'     and new.payment_status = 'refunded')
              or (old.payment_status = 'refunded' and new.payment_status = 'paid')) then
        raise exception 'tamchet:badStep';
      end if;
    elsif new.payment_status = 'refunded' then
      raise exception 'tamchet:badStep';
    end if;
  end if;

  return new;
end;
$$;

-- 3. The first guess of when an order is ready: drinks before it, plus its own, x minutes
--    per drink. Unpaid pickup orders are not in the queue, so they don't count. It looks at
--    the last 24 hours, not today's date, so it keeps working past midnight.
create or replace function public.first_ready_guess(
  p_order_id uuid, p_shop_id uuid, p_order_date date, p_queue_number int, p_pickup_at timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    coalesce(p_pickup_at, now()),
    now() + make_interval(mins => coalesce(sum(i.quantity), 0)::int
      * (select s.avg_minutes_per_item from public.shops s where s.id = p_shop_id)))
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where o.shop_id = p_shop_id
    and (o.id = p_order_id
         or ((o.order_date, o.queue_number) < (p_order_date, p_queue_number)
             and o.created_at > now() - interval '24 hours'
             and o.status in ('new', 'making')
             and (o.order_type <> 'pickup' or o.payment_status = 'paid')
             and (o.pickup_at is null or o.pickup_at <= now() + interval '10 minutes')));
$$;

revoke execute on function public.first_ready_guess(uuid, uuid, date, int, timestamptz) from public, anon, authenticated;

-- When the order is placed (from 012). A pickup order gets its guess when it is paid instead.
create or replace function public.set_expected_ready()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id = new.order_id;
  if v_order.order_type = 'pickup' and v_order.payment_status = 'unpaid' then return new; end if;
  update public.orders
     set expected_ready_at = public.first_ready_guess(
           v_order.id, v_order.shop_id, v_order.order_date, v_order.queue_number, v_order.pickup_at)
   where id = v_order.id;
  return new;
end;
$$;

-- 4. When an order is marked paid or not paid, keep paid_by, paid_at and the guess right.
--    If the website doesn't say how it was paid, use what the customer chose.
create or replace function public.set_payment_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.payment_status = 'unpaid' then
    new.paid_by := null;
    new.paid_at := null;
  elsif old.payment_status = 'unpaid' then
    new.paid_at := now();
    new.paid_by := coalesce(new.paid_by, case new.payment_method when 'khqr' then 'khqr' else 'cash' end);
    if new.order_type = 'pickup' and new.status in ('new', 'making') then
      new.expected_ready_at := public.first_ready_guess(
        new.id, new.shop_id, new.order_date, new.queue_number, new.pickup_at);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_payment_details on public.orders;
create trigger orders_payment_details before update of payment_status, paid_by on public.orders
  for each row execute function public.set_payment_details();

-- 5. What the customer sees about the wait (from 012), with the same queue rules as above.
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
    -- Only an order that is in the queue has a wait. An unpaid pickup order is not in it yet.
    if not found or v_mine.status not in ('new', 'making')
       or (v_mine.order_type = 'pickup' and v_mine.payment_status = 'unpaid')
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
     and o.created_at > now() - interval '24 hours'
     and o.status in ('new', 'making')
     and (o.order_type <> 'pickup' or o.payment_status = 'paid')
     and (o.pickup_at is null or o.pickup_at <= now() + interval '10 minutes')
     and (p_order_id is null or (o.order_date, o.queue_number) < (v_mine.order_date, v_mine.queue_number));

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

-- 6. Pickup orders nobody paid for are cancelled 3 hours after they were placed, or after
--    the pickup time if that is later. The reason is a code: the website shows it in the
--    reader's language.
create or replace function public.cancel_unpaid_pickups()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.orders
     set status = 'cancelled', cancel_reason = 'tamchet:unpaid'
   where order_type = 'pickup' and status = 'new' and payment_status = 'unpaid'
     and greatest(created_at, coalesce(pickup_at, created_at)) + interval '3 hours' < now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke execute on function public.cancel_unpaid_pickups() from public, anon, authenticated;
select cron.schedule('tamchet-cancel-unpaid', '*/5 * * * *', 'select public.cancel_unpaid_pickups()');

-- 7. Saving an order (from 007). New: the same request is saved once, the phone is optional
--    at a table, and there are limits on open unpaid orders.
create or replace function public.place_order(p_order jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop public.shops%rowtype;
  v_today date := (now() at time zone 'Asia/Phnom_Penh')::date;
  v_type text := p_order->>'orderType';
  v_payment text := p_order->>'payment';
  v_phone text := nullif(btrim(coalesce(p_order->>'phone', '')), '');
  v_request text := p_order->>'requestId';
  v_existing public.orders%rowtype;
  v_name text := nullif(left(btrim(coalesce(p_order->>'name', '')), 40), '');
  v_pickup text := p_order->>'pickupAt';
  v_lines jsonb := p_order->'lines';
  v_table_id uuid;
  v_pickup_at timestamptz;
  v_order_id uuid;
  v_queue int;
  v_total int := 0;
  v_line jsonb;
  v_item public.menu_items%rowtype;
  v_qty int;
  v_option_ids uuid[];
  v_extra int;
  v_line_total int;
  v_order_item_id uuid;
begin
  -- The shop
  select * into v_shop from public.shops where slug = p_order->>'slug';
  if not found then raise exception 'tamchet:errorGeneric'; end if;

  -- One order at a time per shop, so two copies sent together can't both be saved,
  -- and the limits below can't be passed by sending many at once.
  perform pg_advisory_xact_lock(hashtextextended('tamchet:place_order:' || v_shop.id::text, 0));

  -- The same request again (weak signal, second tap): give back the order it already made.
  -- Checked before anything else, so it works even if the shop has closed since.
  if v_request is not null then
    if v_request !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then raise exception 'tamchet:errorGeneric'; end if;
    select * into v_existing from public.orders where shop_id = v_shop.id and request_id = v_request::uuid;
    if found then
      return jsonb_build_object('orderId', v_existing.id, 'queueNumber', v_existing.queue_number, 'total', v_existing.total);
    end if;
  end if;

  if not v_shop.is_open then raise exception 'tamchet:closed'; end if;

  -- Dine-in at a real table of this shop, or pickup now or at a time today
  if v_type = 'dine_in' then
    select id into v_table_id from public.dining_tables
      where shop_id = v_shop.id and label = p_order->>'table';
    if v_table_id is null then raise exception 'tamchet:errorTable'; end if;
  elsif v_type = 'pickup' then
    if v_pickup is not null then
      if v_pickup !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'tamchet:errorTime'; end if;
      v_pickup_at := (v_today + v_pickup::time) at time zone 'Asia/Phnom_Penh';
      if v_pickup_at < date_trunc('minute', now()) + interval '10 minutes' then
        raise exception 'tamchet:errorTime';
      end if;
    end if;
  else
    raise exception 'tamchet:errorGeneric';
  end if;

  -- Phone as 0 + 8 or 9 digits (the website tidies it first). Optional at a table.
  if v_phone is null then
    if v_type <> 'dine_in' then raise exception 'tamchet:errorPhone'; end if;
  elsif v_phone !~ '^0[0-9]{8,9}$' then
    raise exception 'tamchet:errorPhone';
  end if;

  -- Fake orders: at most 3 open unpaid orders per phone, and 10 per table
  if (select count(*) from public.orders o
       where o.shop_id = v_shop.id and o.customer_phone = v_phone and o.payment_status = 'unpaid'
         and o.status in ('new', 'making', 'ready') and o.created_at > now() - interval '24 hours') >= 3
     or (select count(*) from public.orders o
       where o.shop_id = v_shop.id and o.table_id = v_table_id and o.payment_status = 'unpaid'
         and o.status in ('new', 'making', 'ready') and o.created_at > now() - interval '24 hours') >= 10 then
    raise exception 'tamchet:errorTooMany';
  end if;

  -- KHQR only if the shop uploaded one
  if v_payment = 'counter' then null;
  elsif v_payment = 'khqr' and v_shop.khqr_url is not null then null;
  else raise exception 'tamchet:errorPayment';
  end if;

  -- 1 to 20 lines
  if jsonb_typeof(v_lines) is distinct from 'array'
     or jsonb_array_length(v_lines) not between 1 and 20 then
    raise exception 'tamchet:errorCart';
  end if;

  -- Queue number and the order itself. The total is filled in after the lines.
  v_queue := public.next_queue_number(v_shop.id);
  insert into public.orders (shop_id, order_date, queue_number, order_type, table_id, pickup_at,
                             customer_name, customer_phone, payment_method, request_id, total)
  values (v_shop.id, v_today, v_queue, v_type, v_table_id, v_pickup_at,
          v_name, v_phone, v_payment, v_request::uuid, 0)
  returning id into v_order_id;

  for v_line in select value from jsonb_array_elements(v_lines) loop
    -- The drink: this shop's, and available
    select * into v_item from public.menu_items
      where id = (v_line->>'menuItemId')::uuid and shop_id = v_shop.id and is_available;
    if not found then raise exception 'tamchet:errorCart'; end if;

    -- Quantity 1 to 20
    if jsonb_typeof(v_line->'quantity') is distinct from 'number' then raise exception 'tamchet:errorCart'; end if;
    v_qty := (v_line->>'quantity')::int;
    if v_qty not between 1 and 20 then raise exception 'tamchet:errorCart'; end if;

    -- Option ids: a list of at most 40, no repeats
    if jsonb_typeof(v_line->'optionIds') is distinct from 'array'
       or jsonb_array_length(v_line->'optionIds') > 40 then
      raise exception 'tamchet:errorCart';
    end if;
    select coalesce(array_agg(x::uuid), '{}') into v_option_ids
      from jsonb_array_elements_text(v_line->'optionIds') as x;
    if cardinality(v_option_ids) <> (select count(distinct o) from unnest(v_option_ids) as o) then
      raise exception 'tamchet:errorCart';
    end if;

    -- Every option must be an available option of this drink
    if exists (
      select 1 from unnest(v_option_ids) as picked(id)
      where not exists (
        select 1 from public.options o
        join public.option_groups g on g.id = o.option_group_id
        where o.id = picked.id and o.is_available
          and g.menu_item_id = v_item.id and g.shop_id = v_shop.id
      )
    ) then
      raise exception 'tamchet:errorCart';
    end if;

    -- Every group of this drink: number of picks between min_select and max_select
    if exists (
      select 1 from public.option_groups g
      where g.menu_item_id = v_item.id
        and (select count(*) from public.options o
             where o.option_group_id = g.id and o.id = any (v_option_ids))
            not between g.min_select and g.max_select
    ) then
      raise exception 'tamchet:errorCart';
    end if;

    -- Price from the database: (base + extras) x quantity
    select coalesce(sum(extra_price), 0) into v_extra from public.options where id = any (v_option_ids);
    v_line_total := (v_item.base_price + v_extra) * v_qty;
    v_total := v_total + v_line_total;

    -- Save the line with copies of the names and prices
    insert into public.order_items (shop_id, order_id, menu_item_id, item_name, base_price, quantity, line_total)
    values (v_shop.id, v_order_id, v_item.id, v_item.name, v_item.base_price, v_qty, v_line_total)
    returning id into v_order_item_id;

    insert into public.order_item_options (shop_id, order_item_id, option_id, group_name, option_name, extra_price)
    select v_shop.id, v_order_item_id, o.id, g.name, o.name, o.extra_price
    from public.options o
    join public.option_groups g on g.id = o.option_group_id
    where o.id = any (v_option_ids)
    order by g.sort_order, o.sort_order;
  end loop;

  update public.orders set total = v_total where id = v_order_id;

  return jsonb_build_object('orderId', v_order_id, 'queueNumber', v_queue, 'total', v_total);
exception
  -- A broken id or number in what the phone sent
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'tamchet:errorCart';
end;
$$;

-- Customers (not signed in) may call it. It checks everything itself.
revoke execute on function public.place_order(jsonb) from public;
grant execute on function public.place_order(jsonb) to anon, authenticated;

commit;
