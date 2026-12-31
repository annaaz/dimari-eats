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
  estimated boolean not null default false
);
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

create table if not exists dimari_mentai_settings (
  id smallint primary key check (id = 1),
  -- output_pcs is retained for databases that applied the first calculator schema.
  output_pcs integer not null default 1565 check (output_pcs > 0),
  yield_grams numeric(20, 6)
);
alter table dimari_mentai_settings add column if not exists yield_grams numeric(20, 6);
update dimari_mentai_settings set yield_grams = output_pcs where yield_grams is null;
alter table dimari_mentai_settings alter column yield_grams set not null;

create table if not exists dimari_mentai_ingredients (
  id text primary key,
  name text not null,
  recipe_qty numeric(20, 6) not null check (recipe_qty >= 0),
  unit text not null check (unit in ('gr', 'ml')),
  package_qty numeric(20, 6) not null check (package_qty > 0),
  package_price numeric(20, 4) not null check (package_price >= 0),
  ordinal smallint not null unique check (ordinal >= 0)
);

create table if not exists dimari_mentai_portions (
  id text primary key,
  pcs integer not null check (pcs > 0),
  sauce_grams numeric(20, 6) not null check (sauce_grams >= 0),
  ordinal smallint not null unique check (ordinal >= 0)
);

create table if not exists dimari_mentai_toppings (
  id text primary key,
  name text not null,
  price_per_pc numeric(20, 4) not null check (price_per_pc >= 0),
  ordinal smallint not null unique check (ordinal >= 0)
);

insert into dimari_mentai_settings (id, output_pcs, yield_grams)
values (1, 1565, 1565)
on conflict (id) do nothing;

insert into dimari_mentai_ingredients (id, name, recipe_qty, unit, package_qty, package_price, ordinal)
values
  ('kewpie', 'Kewpie', 550, 'gr', 1000, 65272, 0),
  ('gourmet', 'Gourmet', 450, 'gr', 1000, 23148, 1),
  ('belibis', 'Belibis', 250, 'gr', 1000, 30200, 2),
  ('del-monte-tomat', 'Del Monte Tomat', 100, 'gr', 1000, 17560, 3),
  ('kental-manis', 'Kental Manis', 150, 'gr', 495, 14306, 4),
  ('saus-tiram', 'Saus Tiram', 10, 'gr', 770, 52103, 5),
  ('daikichi', 'Daikichi', 20, 'gr', 200, 24366, 6),
  ('minyak-wijen', 'Minyak Wijen', 25, 'ml', 600, 38917, 7),
  ('gochugaru', 'Gochugaru', 10, 'gr', 250, 30000, 8)
on conflict (id) do nothing;

insert into dimari_mentai_portions (id, pcs, sauce_grams, ordinal)
values
  ('portion-4', 4, 28, 0),
  ('portion-6', 6, 42, 1),
  ('portion-8', 8, 56, 2),
  ('portion-16', 16, 112, 3)
on conflict (id) do nothing;

insert into dimari_mentai_toppings (id, name, price_per_pc, ordinal)
values
  ('cheese', 'Topping Cheese', 101, 0),
  ('mozza', 'Topping Mozza', 287, 1),
  ('katsuboushi', 'Topping Katsuboushi', 340, 2),
  ('beef', 'Topping Beef', 338, 3)
on conflict (id) do nothing;

create table if not exists dimari_final_hpp_settings (
  id smallint primary key check (id = 1),
  production_pcs integer not null check (production_pcs > 0),
  overhead_total numeric(20, 4) not null check (overhead_total >= 0)
);

create table if not exists dimari_final_hpp_packaging (
  portion_pcs integer primary key check (portion_pcs in (4, 6, 8, 10, 16)),
  name text not null,
  price numeric(20, 4) not null check (price >= 0)
);

create table if not exists dimari_final_hpp_extras (
  id text primary key,
  name text not null,
  unit_price numeric(20, 4) not null check (unit_price >= 0),
  units_per_portion numeric(20, 4) not null check (units_per_portion >= 0),
  ordinal smallint not null unique check (ordinal >= 0)
);

insert into dimari_final_hpp_settings (id, production_pcs, overhead_total)
values (1, 476, 53655)
on conflict (id) do nothing;

insert into dimari_final_hpp_packaging (portion_pcs, name, price)
values
  (4, 'LunchBox Size XS', 365),
  (6, 'LunchBox Size S', 343),
  (8, 'LunchBox Size M', 106),
  (10, 'LunchBox Size M', 406),
  (16, 'Aluminium Foil', 4525)
on conflict (portion_pcs) do nothing;

insert into dimari_final_hpp_extras (id, name, unit_price, units_per_portion, ordinal)
values
  ('sumpit', 'Sumpit', 116, 1, 0),
  ('tusuk-kayu', 'Tusuk Kayu', 76, 0, 1),
  ('finna-sauce', 'Finna Saus', 400, 0, 2),
  ('homemade-sauce', 'Saus Homemade', 250, 0, 3),
  ('chili-oil-35ml', 'Chili Oil 35 ml', 1275, 0, 4),
  ('chili-oil-25ml', 'Chili Oil 25 ml', 975, 0, 5)
on conflict (id) do nothing;

-- Sales module tables
create table if not exists dimari_products (
  id text primary key,
  name text not null unique,
  price numeric(20, 4) not null check (price >= 0),
  cost numeric(20, 4) not null default 0 check (cost >= 0),
  portion_pcs integer check (portion_pcs in (1, 3, 4, 6, 8, 10, 16)),
  category text not null default 'mentai-series',
  product_type text not null default 'dimsum-kukus',
  image_data text,
  stock_qty integer not null default 0 check (stock_qty >= 0),
  add_ons jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  ordinal smallint not null unique check (ordinal >= 0),
  constraint dimari_products_category_check check (
    category in ('classic-series', 'mentai-series', 'signature-series', 'crispy-series', 'party-box', 'mix-box', 'add-ons')
  )
);
alter table dimari_products add column if not exists category text not null default 'mentai-series';
alter table dimari_products add column if not exists product_type text not null default 'dimsum-kukus';
update dimari_products set product_type = 'dimsum-goreng' where lower(name) like '%goreng%' and product_type = 'dimsum-kukus';
alter table dimari_products add column if not exists image_data text;
alter table dimari_products add column if not exists stock_qty integer not null default 0 check (stock_qty >= 0);
create table if not exists dimari_stock_settings (
  branch text not null check (branch in ('Okaz', 'Madusari')),
  product_type text not null check (product_type in ('dimsum-kukus', 'dimsum-goreng')),
  quantity integer not null default 0 check (quantity >= 0),
  primary key (branch, product_type)
);
alter table dimari_stock_settings add column if not exists branch text not null default 'Okaz';
do $$
begin
  alter table dimari_stock_settings drop constraint if exists dimari_stock_settings_pkey;
  alter table dimari_stock_settings add constraint dimari_stock_settings_pkey primary key (branch, product_type);
end $$;
create table if not exists dimari_cashier_sessions (
  id uuid primary key,
  branch text not null check (branch in ('Okaz', 'Madusari')),
  session_date date not null,
  status text not null check (status in ('open', 'closed')),
  opening_kukus integer not null check (opening_kukus >= 0),
  opening_goreng integer not null check (opening_goreng >= 0),
  closing_kukus integer check (closing_kukus >= 0),
  closing_goreng integer check (closing_goreng >= 0),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  initial_stock jsonb not null default '{}'::jsonb,
  unique (branch, session_date),
  check (
    (status = 'open' and closing_kukus is null and closing_goreng is null and closed_at is null)
    or (status = 'closed' and closing_kukus is not null and closing_goreng is not null and closed_at is not null)
  )
);
alter table dimari_cashier_sessions add column if not exists opening_kukus integer;
alter table dimari_cashier_sessions add column if not exists opening_goreng integer;
alter table dimari_cashier_sessions add column if not exists closing_kukus integer;
alter table dimari_cashier_sessions add column if not exists closing_goreng integer;
alter table dimari_cashier_sessions add column if not exists initial_stock jsonb not null default '{}'::jsonb;
update dimari_cashier_sessions
set opening_kukus = coalesce(opening_kukus, (initial_stock->>'dimsum-kukus')::integer, 0),
    opening_goreng = coalesce(opening_goreng, (initial_stock->>'dimsum-goreng')::integer, 0);
update dimari_cashier_sessions as session
set closing_kukus = coalesce(
      closing_kukus,
      (select next_session.opening_kukus from dimari_cashier_sessions as next_session
       where next_session.branch = session.branch and next_session.session_date > session.session_date
       order by next_session.session_date limit 1),
      (select quantity from dimari_stock_settings
       where branch = session.branch and product_type = 'dimsum-kukus'),
      session.opening_kukus
    ),
    closing_goreng = coalesce(
      closing_goreng,
      (select next_session.opening_goreng from dimari_cashier_sessions as next_session
       where next_session.branch = session.branch and next_session.session_date > session.session_date
       order by next_session.session_date limit 1),
      (select quantity from dimari_stock_settings
       where branch = session.branch and product_type = 'dimsum-goreng'),
      session.opening_goreng
    )
where session.status = 'closed';
alter table dimari_cashier_sessions alter column opening_kukus set not null;
alter table dimari_cashier_sessions alter column opening_goreng set not null;
create index if not exists dimari_cashier_sessions_date_idx on dimari_cashier_sessions (session_date desc, branch);
create unique index if not exists dimari_cashier_sessions_one_open_per_branch_idx
  on dimari_cashier_sessions (branch) where status = 'open';
create table if not exists dimari_stock_history (
  id uuid primary key,
  session_id uuid references dimari_cashier_sessions(id),
  branch text not null default 'Okaz',
  product_type text not null check (product_type in ('dimsum-kukus', 'dimsum-goreng')),
  restock_date date not null,
  previous_quantity integer not null check (previous_quantity >= 0),
  quantity integer not null check (quantity >= 0),
  recorded_at timestamptz not null default now()
);
alter table dimari_stock_history add column if not exists session_id uuid references dimari_cashier_sessions(id);
alter table dimari_stock_history add column if not exists branch text not null default 'Okaz';
create index if not exists dimari_stock_history_date_idx on dimari_stock_history (restock_date desc, recorded_at desc);
insert into dimari_stock_settings (branch, product_type, quantity)
select 'Okaz', product_type, coalesce(sum(stock_qty), 0)
from dimari_products
where product_type in ('dimsum-kukus', 'dimsum-goreng')
group by product_type
on conflict (branch, product_type) do update set quantity = excluded.quantity;
drop table if exists dimari_product_stock;
alter table dimari_products add column if not exists add_ons jsonb not null default '[]'::jsonb;
do $$
begin
  if exists (
    select 1 from pg_constraint where conname = 'dimari_products_portion_pcs_check'
  ) then
    alter table dimari_products drop constraint dimari_products_portion_pcs_check;
  end if;
  alter table dimari_products add constraint dimari_products_portion_pcs_check
    check (portion_pcs in (1, 3, 4, 6, 8, 10, 16));
end $$;
do $$
begin
  alter table dimari_products drop constraint if exists dimari_products_category_check;
  alter table dimari_products drop constraint if exists dimari_products_product_type_check;
  alter table dimari_products drop constraint if exists dimari_products_addon_type_portion_check;
  update dimari_products
  set product_type = 'add-on', portion_pcs = 1
  where category = 'add-ons';
  alter table dimari_products add constraint dimari_products_category_check check (
    category in ('classic-series', 'mentai-series', 'signature-series', 'crispy-series', 'party-box', 'mix-box', 'add-ons')
  );
  alter table dimari_products add constraint dimari_products_product_type_check check (
    product_type in ('dimsum-kukus', 'dimsum-goreng', 'add-on')
  );
  alter table dimari_products add constraint dimari_products_addon_type_portion_check check (
    (category = 'add-ons' and product_type = 'add-on' and portion_pcs = 1)
    or (category <> 'add-ons' and product_type in ('dimsum-kukus', 'dimsum-goreng'))
  );
end $$;

create table if not exists dimari_sales (
  id uuid primary key,
  session_id uuid references dimari_cashier_sessions(id),
  sold_on date not null,
  sold_at timestamptz,
  total_revenue numeric(20, 4) not null check (total_revenue >= 0),
  total_cost numeric(20, 4) not null default 0 check (total_cost >= 0),
  payment_method text not null check (payment_method in ('cash', 'cashless', 'transfer', 'ewallet')),
  order_platform text not null default 'direct' check (order_platform in ('direct', 'grabfood', 'shopeefood')),
  cash_received numeric(20, 4) check (cash_received >= 0),
  cash_change numeric(20, 4) check (cash_change >= 0),
  session_name text not null default 'Sesi 1',
  branch text not null default 'Main',
  notes text
);
alter table dimari_sales add column if not exists session_id uuid references dimari_cashier_sessions(id);
alter table dimari_sales add column if not exists cashier_session_id uuid references dimari_cashier_sessions(id) on delete set null;
alter table dimari_sales add column if not exists session_name text not null default 'Sesi 1';
alter table dimari_sales add column if not exists branch text not null default 'Main';
alter table dimari_sales add column if not exists sold_at timestamptz;
alter table dimari_sales add column if not exists order_platform text not null default 'direct';
alter table dimari_sales add column if not exists cash_received numeric(20, 4) check (cash_received >= 0);
alter table dimari_sales add column if not exists cash_change numeric(20, 4) check (cash_change >= 0);
alter table dimari_sales drop constraint if exists dimari_sales_order_platform_check;
alter table dimari_sales add constraint dimari_sales_order_platform_check
  check (order_platform in ('direct', 'grabfood', 'shopeefood'));
alter table dimari_sales drop constraint if exists dimari_sales_payment_method_check;
update dimari_sales set payment_method = 'cashless' where payment_method in ('transfer', 'ewallet');
alter table dimari_sales add constraint dimari_sales_payment_method_check check (payment_method in ('cash', 'cashless'));
create index if not exists dimari_sales_sold_on_idx on dimari_sales (sold_on desc);

create table if not exists dimari_sale_items (
  id uuid primary key,
  sale_id uuid not null references dimari_sales(id) on delete cascade,
  product_id text not null references dimari_products(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(20, 4) not null check (unit_price >= 0),
  unit_cost numeric(20, 4) not null default 0 check (unit_cost >= 0),
  subtotal_revenue numeric(20, 4) not null check (subtotal_revenue >= 0),
  subtotal_cost numeric(20, 4) not null default 0 check (subtotal_cost >= 0),
  add_ons jsonb not null default '[]'::jsonb
);
alter table dimari_sale_items add column if not exists add_ons jsonb not null default '[]'::jsonb;
create index if not exists dimari_sale_items_sale_id_idx on dimari_sale_items (sale_id);

insert into dimari_products (id, name, price, cost, portion_pcs, category, active, ordinal)
values
  ('mentai-4', 'Mentai 4 pcs', 45000, 0, 4, 'mentai-series', true, 0),
  ('mentai-6', 'Mentai 6 pcs', 65000, 0, 6, 'mentai-series', true, 1),
  ('mentai-8', 'Mentai 8 pcs', 85000, 0, 8, 'mentai-series', true, 2),
  ('mentai-10', 'Mentai 10 pcs', 105000, 0, 10, 'mentai-series', true, 3),
  ('mentai-16', 'Mentai 16 pcs', 165000, 0, 16, 'mentai-series', true, 4)
on conflict do nothing;

insert into dimari_schema_migrations (version) values ('local_app_v1')
on conflict (version) do nothing;

insert into dimari_schema_migrations (version) values ('local_app_v2_sales')
on conflict (version) do nothing;

insert into dimari_schema_migrations (version) values ('local_app_v3_product_catalog')
on conflict (version) do nothing;

commit;
