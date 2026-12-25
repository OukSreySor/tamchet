-- Issue #18: Khmer and English for the shop side too.
-- The owner picks a language on the dashboard. It is saved here as well, so the
-- Telegram alert for a new order (sent from the server, with no owner page open)
-- uses the same language. Khmer first.
-- Safe to run more than once.

alter table shops add column if not exists staff_lang text not null default 'km';

alter table shops drop constraint if exists shops_staff_lang_check;
alter table shops add constraint shops_staff_lang_check check (staff_lang in ('km', 'en'));
