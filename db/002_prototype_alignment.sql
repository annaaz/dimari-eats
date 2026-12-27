-- 002: align the schema with the prototype. Run after 001_initial.sql.
-- Changes: chicken costed per usable gram per LOT, master price = latest purchase,
-- remember what the user typed ("1,3 kg"), isian vs skin cost groups, supplier yield averages.

alter table items add column cost_group text not null default 'isian' check (cost_group in ('isian','skin'));
alter table purchase_lines
  add column qty_entered  numeric(14,3),                       -- what was typed, e.g. 1.3
  add column unit_entered text check (unit_entered in ('gr','ons','kg','ml','L'));  -- qty_base stays in gr/ml/pcs

-- Chicken lot: yield and effective price belong to the lot, not the batch.
create table chicken_lots (
  id uuid primary key default gen_random_uuid(),
  received_on date not null, supplier_id uuid references suppliers,
  total_cost numeric(14,2) not null check (total_cost > 0),
  raw_g numeric(12,1) not null check (raw_g > 0),
  usable_g numeric(12,1),                                       -- null = not processed yet (replaces #DIV/0!)
  check (usable_g is null or (usable_g > 0 and usable_g <= raw_g)),
  yield_pct  numeric(5,1)  generated always as (round(usable_g / raw_g * 100, 1)) stored,
  cost_per_g numeric(14,4) generated always as (total_cost / usable_g) stored,
  notes text);
create table batch_chicken (
  batch_id uuid references batches on delete cascade, lot_id uuid references chicken_lots,
  used_g numeric(12,1) not null check (used_g > 0),
  cost_per_g numeric(14,4) not null,                            -- snapshot from the lot at save time
  primary key (batch_id, lot_id));
-- Standard recipe: grams of each item per 1 kg of usable chicken (batch form pre-fills from this).
create table recipe_standards (item_id uuid primary key references items,
  grams_per_kg_chicken numeric(10,2) not null check (grams_per_kg_chicken >= 0));

-- Chicken no longer lives on batches. batch_lines holds non-chicken items only.
drop view if exists v_product_cost;
drop view if exists v_batch_summary;
alter table batches drop column yield_pct;
alter table batches drop column usable_g;
alter table batches drop column raw_g;
alter table batches drop column chicken_supplier_id;

-- Master price = latest purchase per item (swap for a weighted average via an app setting if preferred).
create or replace view v_item_cost as
  select distinct on (pl.item_id) pl.item_id, pl.total / pl.qty_base as unit_cost, p.purchased_on as priced_on
  from purchase_lines pl join purchases p on p.id = pl.purchase_id
  where pl.item_id is not null and pl.qty_base > 0
  order by pl.item_id, p.purchased_on desc, p.created_at desc;

create view v_batch_summary as
  select b.id, b.code, b.made_on, b.pcs_produced,
    coalesce(c.chicken_g, 0) as chicken_g, c.avg_yield as yield_pct,
    round(b.pcs_produced / nullif(c.chicken_g, 0) * 1000, 1) as pcs_per_kg,
    round(c.chicken_cost / nullif(c.chicken_g, 0) * 1000, 0) as chicken_price_per_kg,
    coalesce(c.chicken_cost, 0) + coalesce(l.isian_other, 0) as isian_cost,
    coalesce(l.skin_cost, 0) as skin_cost,
    round((coalesce(c.chicken_cost, 0) + coalesce(l.isian_other, 0)) / b.pcs_produced, 2) as hpp_isian_per_pcs,
    round((coalesce(c.chicken_cost, 0) + coalesce(l.isian_other, 0) + coalesce(l.skin_cost, 0)) / b.pcs_produced, 2) as hpp_per_pcs
  from batches b
  left join (select bc.batch_id, sum(bc.used_g) chicken_g, sum(bc.used_g * bc.cost_per_g) chicken_cost,
                    round(sum(bc.used_g * cl.yield_pct) / nullif(sum(bc.used_g), 0), 1) avg_yield
             from batch_chicken bc join chicken_lots cl on cl.id = bc.lot_id group by 1) c on c.batch_id = b.id
  left join (select bl.batch_id,
                    sum(bl.qty_base * bl.unit_cost) filter (where i.cost_group = 'isian') isian_other,
                    sum(bl.qty_base * bl.unit_cost) filter (where i.cost_group = 'skin')  skin_cost
             from batch_lines bl join items i on i.id = bl.item_id group by 1) l on l.batch_id = b.id;

create view v_product_cost as
  select p.id as product_id, p.name,
    p.pcs_per_pack * (select hpp_per_pcs from v_batch_summary order by made_on desc, code desc limit 1)
    + coalesce((select sum(pc.qty_base * c.unit_cost) from product_components pc
                join v_item_cost c on c.item_id = pc.item_id where pc.product_id = p.id), 0) as hpp
  from products p;

create view v_supplier_yield as   -- replaces the hard-coded supplier averages in the prototype
  select supplier_id, round(avg(yield_pct), 1) as avg_yield_pct, count(*) as lots
  from chicken_lots where usable_g is not null group by 1;
