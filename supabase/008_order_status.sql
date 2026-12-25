-- TamChet issue #12: the customer's live order status page
-- Run once in Supabase SQL Editor, after 007.
--
-- Orders stay private (only the shop owner can read the table). A customer can only
-- see their own order, by its id, which is a long random code that nobody can guess.
-- Nothing private goes out: no phone number and no name.

-- 1. Read one order's status (for the page when it opens, and as a backup check)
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
                 select jsonb_agg(io.option_name order by io.group_name, io.option_name)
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

revoke execute on function public.get_order_status(text, uuid) from public;
grant execute on function public.get_order_status(text, uuid) to anon, authenticated;

-- 2. Keep updated_at right whenever an order changes
create or replace function public.touch_order()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_order();

-- 3. Tell the customer's page the moment the status or payment changes.
-- Supabase Realtime "broadcast": the message goes to the topic order:{id},
-- which only the customer with that order's page knows.
create or replace function public.broadcast_order_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object(
      'status', new.status,
      'paymentStatus', new.payment_status,
      'cancelReason', new.cancel_reason
    ),
    'status',                  -- event name
    'order:' || new.id::text,  -- topic
    false                      -- public topic: the order id is the secret
  );
  return new;
end;
$$;

drop trigger if exists orders_broadcast_status on public.orders;
create trigger orders_broadcast_status after update of status, payment_status, cancel_reason on public.orders
  for each row
  when (old.status is distinct from new.status
        or old.payment_status is distinct from new.payment_status
        or old.cancel_reason is distinct from new.cancel_reason)
  execute function public.broadcast_order_status();
