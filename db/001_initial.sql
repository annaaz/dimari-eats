-- Dimari Eats ops schema (Postgres / Supabase). Base units: gr, ml, pcs. Currency: IDR.
create extension if not exists pgcrypto;

create type branch_kind    as enum ('kitchen','outlet');
create type item_kind      as enum ('ingredient','packaging','finished','consumable');
create type move_type      as enum ('opening','purchase','production_use','production_output',
                                    'transfer_out','transfer_in','sale_use','waste','count_adjust');
create type spend_category as enum ('ingredient','packaging','operational','capex','personal');
create type pay_status     as enum ('paid','paylater');
create type app_role       as enum ('staff','kitchen','owner');

-- ---------- master data ----------
create table branches  (id uuid primary key default gen_random_uuid(), name text not null unique,
                        kind branch_kind not null, active boolean not null default true);
create table profiles  (user_id uuid primary key references auth.users, role app_role not null,
                        branch_id uuid references branches);           -- staff are pinned to one branch
create table suppliers (id uuid primary key default gen_random_uuid(), name text not null unique, notes text);
create table accounts  (id uuid primary key default gen_random_uuid(), name text not null unique,   -- Cash, blu saving
                        opening_balance numeric(14,2) not null default 0);
create table channels  (id uuid primary key default gen_random_uuid(), name text not null unique,   -- GrabFood, ShopeeFood, QRIS, Cash, WhatsApp
                        fee_pct numeric(5,2) not null default 0,
                        settles text not null check (settles in ('payout','direct')),
                        account_id uuid references accounts);           -- where direct channels land

create table items (id uuid primary key default gen_random_uuid(), name text not null unique,
                    kind item_kind not null, base_unit text not null check (base_unit in ('gr','ml','pcs')),
                    min_stock numeric(14,2) not null default 0, active boolean not null default true);
-- one 'finished' item = "Dimsum Kukus (pcs)"; batches produce it, sales consume it

create table products (id uuid primary key default gen_random_uuid(), name text not null unique,
                       line text not null check (line in ('ori','mentai')),
                       pcs_per_pack int not null check (pcs_per_pack > 0), active boolean not null default true);
create table product_components (product_id uuid references products, item_id uuid references items,
                       qty_base numeric(14,3) not null check (qty_base > 0), primary key (product_id, item_id)); -- box, sticks, sauce, sumpit
create table product_prices (product_id uuid references products, channel_id uuid references channels,  -- channel_id null = offline default
                       price numeric(14,2) not null check (price >= 0), unique nulls not distinct (product_id, channel_id));

-- ---------- purchases and spending ----------
create table purchases (id uuid primary key default gen_random_uuid(), purchased_on date not null,
                        branch_id uuid not null references branches, supplier_id uuid references suppliers,
                        account_id uuid references accounts, status pay_status not null default 'paid',
                        receipt_url text, created_by uuid references auth.users, created_at timestamptz default now());
create table purchase_lines (id uuid primary key default gen_random_uuid(),
                        purchase_id uuid not null references purchases on delete cascade,
                        category spend_category not null, item_id uuid references items, description text,
                        qty_base numeric(14,3), total numeric(14,2) not null check (total >= 0),
                        check (category not in ('ingredient','packaging') or (item_id is not null and qty_base > 0)));
create table paylater_instalments (id uuid primary key default gen_random_uuid(), purchase_id uuid references purchases,
                        due_on date not null, amount numeric(14,2) not null, paid_on date, account_id uuid references accounts);

-- ---------- production (kitchen only) ----------
create table batches (id uuid primary key default gen_random_uuid(), code text not null unique,  -- B001, B002
                      made_on date not null, kitchen_id uuid not null references branches,
                      chicken_supplier_id uuid references suppliers,
                      raw_g numeric(12,1) not null check (raw_g > 0),
                      usable_g numeric(12,1) not null check (usable_g > 0),
                      pcs_produced int not null check (pcs_produced > 0), notes text,
                      yield_pct numeric(5,1) generated always as (round(usable_g / raw_g * 100, 1)) stored,
                      check (usable_g <= raw_g));
create table batch_lines (batch_id uuid references batches on delete cascade, item_id uuid references items,
                      qty_base numeric(14,3) not null check (qty_base > 0),
                      unit_cost numeric(14,4) not null,                -- snapshot of v_item_cost at save time
                      primary key (batch_id, item_id));

-- ---------- stock: append-only ledger, corrections are reversal rows ----------
create table stock_movements (id bigint generated always as identity primary key, occurred_on date not null,
                      branch_id uuid not null references branches, item_id uuid not null references items,
                      qty numeric(14,3) not null,                      -- signed
                      type move_type not null, ref_table text, ref_id uuid, note text,
                      created_by uuid references auth.users, created_at timestamptz default now());
create index on stock_movements (branch_id, item_id);
create table stock_transfers (id uuid primary key default gen_random_uuid(), moved_on date not null,
                      from_branch uuid references branches, to_branch uuid references branches, item_id uuid references items,
                      qty numeric(14,3) not null check (qty > 0), check (from_branch <> to_branch));
create table stock_counts (id uuid primary key default gen_random_uuid(), branch_id uuid references branches,
                      counted_on date not null, item_id uuid references items,
                      counted numeric(14,3) not null, expected numeric(14,3) not null,
                      diff numeric(14,3) generated always as (counted - expected) stored);

-- ---------- sales (daily summary) and money ----------
create table daily_sales (id uuid primary key default gen_random_uuid(), branch_id uuid not null references branches,
                      sale_date date not null, channel_id uuid not null references channels, product_id uuid not null references products,
                      qty int not null check (qty > 0), gross numeric(14,2) not null,
                      fee numeric(14,2) not null default 0,            -- snapshot: gross * channel.fee_pct at entry
                      net numeric(14,2) generated always as (gross - fee) stored,
                      unique (branch_id, sale_date, channel_id, product_id));
create table payouts (id uuid primary key default gen_random_uuid(), paid_on date not null,
                      channel_id uuid not null references channels, branch_id uuid references branches,
                      amount numeric(14,2) not null check (amount > 0), account_id uuid not null references accounts, ref text);
create table daily_closings (branch_id uuid references branches, closing_date date, cash_counted numeric(14,2) not null,
                      cash_expected numeric(14,2), closed_by uuid references auth.users, primary key (branch_id, closing_date));

-- ---------- views ----------
create view v_stock as
  select branch_id, item_id, sum(qty) as on_hand from stock_movements group by 1, 2;

create view v_item_cost as            -- weighted average over last 60 days; add last-price fallback if empty
  select pl.item_id, sum(pl.total) / nullif(sum(pl.qty_base), 0) as unit_cost
  from purchase_lines pl join purchases p on p.id = pl.purchase_id
  where pl.item_id is not null and p.purchased_on >= current_date - 60 group by 1;

create view v_batch_summary as
  select b.id, b.code, b.made_on, b.yield_pct, b.pcs_produced,
         coalesce(sum(bl.qty_base * bl.unit_cost), 0) as batch_cost,
         round(coalesce(sum(bl.qty_base * bl.unit_cost), 0) / b.pcs_produced, 2) as hpp_per_pcs
  from batches b left join batch_lines bl on bl.batch_id = b.id group by b.id;

create view v_product_cost as         -- pcs_per_pack x latest HPP/pcs + components (box, sauce, etc.)
  select p.id as product_id, p.name,
    p.pcs_per_pack * (select hpp_per_pcs from v_batch_summary order by made_on desc, code desc limit 1)
    + coalesce((select sum(pc.qty_base * c.unit_cost) from product_components pc
                join v_item_cost c on c.item_id = pc.item_id where pc.product_id = p.id), 0) as hpp
  from products p;

create view v_payout_pending as
  select c.id as channel_id, c.name, coalesce(s.net, 0) as net_sales, coalesce(p.paid, 0) as received,
         coalesce(s.net, 0) - coalesce(p.paid, 0) as pending
  from channels c
  left join (select channel_id, sum(net) net from daily_sales group by 1) s on s.channel_id = c.id
  left join (select channel_id, sum(amount) paid from payouts group by 1) p on p.channel_id = c.id
  where c.settles = 'payout';

create view v_account_balance as
  select a.id, a.name, a.opening_balance
    + coalesce((select sum(amount) from payouts where account_id = a.id), 0)
    + coalesce((select sum(ds.net) from daily_sales ds join channels c on c.id = ds.channel_id
                where c.settles = 'direct' and c.account_id = a.id), 0)
    - coalesce((select sum(pl.total) from purchase_lines pl join purchases p on p.id = pl.purchase_id
                where p.account_id = a.id and p.status = 'paid'), 0)
    - coalesce((select sum(amount) from paylater_instalments where account_id = a.id and paid_on is not null), 0)
    as balance
  from accounts a;
