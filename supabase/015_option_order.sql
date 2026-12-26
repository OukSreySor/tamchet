-- TamChet issue #55: options in the menu's order, and the cup picture for staff
-- Run once in Supabase SQL Editor, after 014. Running it again does no harm.
--
-- Orders used to save only the names of the picked options. That is not enough to list
-- them in the menu's order, or to draw the cup again: "L" alone doesn't say it is the
-- biggest size. Now each picked option also saves where it was in the menu. These are
-- copies, like the names and prices, so changing the menu never changes an old order.

-- 1. What each picked option was like in the menu
alter table public.order_item_options
  add column if not exists sort_order int not null default 0,  -- place in the whole drink
  add column if not exists option_place int,                   -- place in its group, 0 = first
  add column if not exists option_count int,                   -- how many options the group showed
  add column if not exists preview_layer text;                 -- the cup layer the shop linked

-- 2. Look it up in the menu. Only options that aren't sold out count,
-- because those are the ones the customer saw.
create or replace function public.option_menu_place(p_option_id uuid)
returns table (sort_order int, option_place int, option_count int, preview_layer text)
language sql
stable
set search_path = ''
as $$
  select g.sort_order * 1000 + o.sort_order,
         (select count(*)::int from public.options x
           where x.option_group_id = o.option_group_id and x.is_available
             and (x.sort_order, x.id) < (o.sort_order, o.id)),
         (select count(*)::int from public.options x
           where x.option_group_id = o.option_group_id and x.is_available),
         o.preview_layer
  from public.options o
  join public.option_groups g on g.id = o.option_group_id
  where o.id = p_option_id;
$$;

revoke execute on function public.option_menu_place(uuid) from public, anon, authenticated;

-- 3. Fill it in by itself whenever an order is saved
create or replace function public.set_option_menu_place()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_place record;
begin
  select * into v_place from public.option_menu_place(new.option_id);
  if found then
    new.sort_order := v_place.sort_order;
    new.option_place := v_place.option_place;
    new.option_count := v_place.option_count;
    new.preview_layer := v_place.preview_layer;
  end if;
  return new;
end;
$$;

drop trigger if exists order_item_options_menu_place on public.order_item_options;
create trigger order_item_options_menu_place before insert on public.order_item_options
  for each row execute function public.set_option_menu_place();

-- 4. Orders from before this file: use today's menu, for options that still exist
update public.order_item_options io
   set sort_order = place.sort_order,
       option_place = place.option_place,
       option_count = place.option_count,
       preview_layer = place.preview_layer
  from public.options o
  cross join lateral public.option_menu_place(o.id) place
 where io.option_id = o.id and io.option_place is null;

-- 5. The customer's status page (from 008): only the options' order changed
create or replace function public.get_order_status(p_slug text, p_order_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'orderId', o.id,
    'queueNumber', o.queue_number,
    'status', o.status,
    'paymentStatus', o.payment_status,
    'paymentMethod', o.payment_method,
    'cancelReason', o.cancel_reason,
    'orderType', o.order_type,
    'table', t.label,
    'pickupAt', o.pickup_at,
    'total', o.total,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', i.item_name,
               'quantity', i.quantity,
               'lineTotal', i.line_total,
               'options', coalesce((
                 select jsonb_agg(io.option_name order by io.sort_order, io.group_name, io.option_name)
                 from public.order_item_options io where io.order_item_id = i.id
               ), '[]'::jsonb)
             ) order by i.item_name)
      from public.order_items i where i.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  join public.shops s on s.id = o.shop_id
  left join public.dining_tables t on t.id = o.table_id
  where o.id = p_order_id and s.slug = p_slug;
$$;

-- 6. The Telegram message (from 010): only the options' order changed
create or replace function public.claim_order_alert(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_chat bigint;
begin
  update public.orders
     set alert_sent_at = now()
   where id = p_order_id
     and alert_sent_at is null
     and created_at > now() - interval '5 minutes'
  returning * into v_order;
  if not found then return null; end if;

  select chat_id into v_chat from public.shop_telegram where shop_id = v_order.shop_id;
  if v_chat is null then return null; end if;

  return jsonb_build_object(
    'chatId', v_chat,
    'currency', (select currency from public.shops where id = v_order.shop_id),
    'queueNumber', v_order.queue_number,
    'orderType', v_order.order_type,
    'table', (select label from public.dining_tables where id = v_order.table_id),
    'pickupAt', v_order.pickup_at,
    'customerName', v_order.customer_name,
    'customerPhone', v_order.customer_phone,
    'paymentMethod', v_order.payment_method,
    'total', v_order.total,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'name', i.item_name,
               'quantity', i.quantity,
               'options', coalesce((
                 select jsonb_agg(io.option_name order by io.sort_order, io.group_name, io.option_name)
                 from public.order_item_options io where io.order_item_id = i.id
               ), '[]'::jsonb)
             ) order by i.item_name)
      from public.order_items i where i.order_id = v_order.id
    ), '[]'::jsonb)
  );
end;
$$;
