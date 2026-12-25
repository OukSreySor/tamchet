-- TamChet issue #14: a Telegram message to the shop for every new order
-- Run once in Supabase SQL Editor, after 009.
--
-- The bot token never goes in the database or the repo. It lives only in the
-- environment variables (.env.local and Vercel). The database only keeps which
-- Telegram chat each shop wants its alerts in.

-- 1. Each shop's Telegram chat. Its own table, because the shops table can be read
--    by anyone (the menu page needs it) and the chat id should stay private.
create table if not exists shop_telegram (
  shop_id uuid primary key references shops(id) on delete cascade,
  chat_id bigint,                 -- the chat that gets the alerts (null = not connected yet)
  chat_title text,                -- the group's name, or the person's name, to show in the dashboard
  link_code text unique,          -- one-time code in the "Connect Telegram" link
  link_expires_at timestamptz,
  connected_at timestamptz
);

alter table shop_telegram enable row level security;

drop policy if exists "owner manages telegram" on shop_telegram;
create policy "owner manages telegram" on shop_telegram
  for all to authenticated
  using (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())))
  with check (exists (select 1 from shops s where s.id = shop_id and s.owner_id = (select auth.uid())));

-- 2. After the owner presses Start in Telegram, the dashboard passes the code and the chat here.
-- Only a fresh, unused code works, and each code works once. Only logged-in owners can call it.
create or replace function public.link_telegram_chat(p_code text, p_chat_id bigint, p_chat_title text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_shop_name text;
begin
  update public.shop_telegram t
     set chat_id = p_chat_id,
         chat_title = left(p_chat_title, 100),
         link_code = null,
         link_expires_at = null,
         connected_at = now()
    from public.shops s
   where s.id = t.shop_id
     and t.link_code = p_code
     and t.link_expires_at > now()
  returning s.name into v_shop_name;
  return v_shop_name;  -- null when the code is wrong or too old
end;
$$;

revoke execute on function public.link_telegram_chat(text, bigint, text) from public, anon;
grant execute on function public.link_telegram_chat(text, bigint, text) to authenticated;

-- 3. Each order is announced once. The website "claims" the alert right after the
-- order is saved, and gets what the message needs. A second claim gets nothing,
-- and so does a claim more than 5 minutes after the order.
alter table orders add column if not exists alert_sent_at timestamptz;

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
                 select jsonb_agg(io.option_name order by io.group_name, io.option_name)
                 from public.order_item_options io where io.order_item_id = i.id
               ), '[]'::jsonb)
             ) order by i.item_name)
      from public.order_items i where i.order_id = v_order.id
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.claim_order_alert(uuid) from public;
grant execute on function public.claim_order_alert(uuid) to anon, authenticated;
