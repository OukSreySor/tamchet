-- TamChet: each shop can upload its own KHQR code. Customers who pick "KHQR" at
-- checkout scan it to pay the shop directly. Safe to run more than once.
-- The picture is kept in the menu-photos bucket, in the shop's own folder,
-- so the storage rules from 003_menu_photos.sql already cover it.

alter table shops add column if not exists khqr_url text;
