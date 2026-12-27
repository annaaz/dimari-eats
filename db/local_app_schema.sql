-- Standalone schema for the local Next.js app. This is separate from the Supabase schema.
begin;

create table if not exists dimari_schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists dimari_items (
  id text primary key,
  name text not null unique,
  kind text not null check (kind in ('weight', 'liquid', 'count')),
  cost_group text not null check (cost_group in ('isian', 'skin')),
  price_per_base numeric(20, 10) not null default 0 check (price_per_base >= 0),
  base_price numeric(20, 10) not null default 0 check (base_price >= 0),
  grams_per_kg_chicken numeric(20, 8) not null default 0 check (grams_per_kg_chicken >= 0),
  priced_on date
);

create table if not exists dimari_suppliers (
  id text primary key,
  name text not null unique,
  avg_yield_pct numeric(8, 4) not null check (avg_yield_pct >= 0)
);

create table if not exists dimari_purchases (
  id uuid primary key,
  item_id text not null references dimari_items(id),
  purchased_on date not null,
  total_paid numeric(20, 4) not null check (total_paid > 0),
  qty_entered numeric(20, 8) not null check (qty_entered > 0),
  unit_entered text not null check (unit_entered in ('gr', 'ons', 'kg', 'ml', 'L', 'pcs')),
  qty_base numeric(20, 8) not null check (qty_base > 0),
  price_per_base numeric(20, 10) not null check (price_per_base > 0)
);
create index if not exists dimari_purchases_date_idx on dimari_purchases (purchased_on desc);

create table if not exists dimari_batches (
  id text primary key,
  code text not null unique,
  made_on date not null,
  supplier_id text not null references dimari_suppliers(id),
  pcs integer not null check (pcs > 0),
  raw_g numeric(20, 8) not null check (raw_g > 0),
  usable_g numeric(20, 8) not null check (usable_g > 0 and usable_g <= raw_g),
  used_g numeric(20, 8) not null check (used_g > 0 and used_g <= usable_g),
  chicken_total_cost numeric(20, 4) not null check (chicken_total_cost > 0),
  chicken_cost_per_g numeric(20, 10) not null check (chicken_cost_per_g > 0),
  isian_cost numeric(20, 4) not null check (isian_cost >= 0),
  skin_cost numeric(20, 4) not null check (skin_cost >= 0),
  ingredient_breakdown jsonb,
  estimated boolean not null default false
);
alter table dimari_batches add column if not exists ingredient_breakdown jsonb;
create index if not exists dimari_batches_made_on_idx on dimari_batches (made_on desc);

create table if not exists dimari_batch_print_runs (
  batch_id text not null references dimari_batches(id) on delete cascade,
  ordinal integer not null check (ordinal >= 0),
  printed_on date not null,
  pcs integer not null check (pcs > 0),
  primary key (batch_id, ordinal)
);

create table if not exists dimari_batch_drafts (
  id uuid primary key,
  created_on date not null,
  made_on date,
  supplier_id text not null references dimari_suppliers(id),
  total_cost numeric(20, 4) not null check (total_cost > 0),
  raw_g numeric(20, 8) not null check (raw_g > 0),
  usable_g numeric(20, 8) not null check (usable_g > 0 and usable_g <= raw_g),
  used_g numeric(20, 8) not null check (used_g > 0 and used_g <= usable_g),
  qty jsonb not null default '{}'::jsonb,
  item_prices jsonb not null default '{}'::jsonb,
  skin_price numeric(20, 10) not null check (skin_price >= 0)
);
alter table dimari_batch_drafts add column if not exists made_on date;
create index if not exists dimari_batch_drafts_created_on_idx on dimari_batch_drafts (created_on desc);

create table if not exists dimari_draft_print_runs (
  draft_id uuid not null references dimari_batch_drafts(id) on delete cascade,
  ordinal integer not null check (ordinal >= 0),
  printed_on date not null,
  pcs integer not null check (pcs > 0),
  primary key (draft_id, ordinal)
);

insert into dimari_schema_migrations (version) values ('local_app_v1')
on conflict (version) do nothing;

commit;
