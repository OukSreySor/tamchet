-- TamChet: each shop picks one colour. The customer's cup picture is drawn in it.
-- Safe to run more than once.

alter table shops add column if not exists brand_color text not null default '#8b5e3c';

alter table shops drop constraint if exists shops_brand_color_hex;
alter table shops add constraint shops_brand_color_hex check (brand_color ~ '^#[0-9a-f]{6}$');
