-- Local development seed: zones, categories, a starter rate card and commission rules.
--
-- PLACEHOLDER NUMBERS. Prices, commissions and transport advances below are illustrative only.
-- The real rate card comes from the agency price survey (strategy: "How to build the rate card"),
-- and commissions are an open decision for Isaac. Do not copy these to production unchanged.

insert into public.zones (code, name, enabled, transport_advance_pesewas, sort_order) values
  ('east_legon', 'East Legon',  true,  3000, 10),
  ('airport',    'Airport',     true,  3000, 20),
  ('cantonments','Cantonments', true,  3000, 30),
  ('osu',        'Osu',         true,  2500, 40),
  ('labone',     'Labone',      true,  2500, 50),
  ('spintex',    'Spintex',     false, 3500, 60),
  ('dzorwulu',   'Dzorwulu',    false, 3000, 70),
  ('tema',       'Tema',        false, 4500, 80);

insert into public.service_categories (code, name, description, enabled, pricing_model, sort_order) values
  ('cleaning_regular', 'Regular cleaning', 'Homes, short-lets and small business premises', true,  'rate_card', 10),
  ('laundry',          'Laundry and ironing', 'Wash, dry, fold and iron, with pickup',       true,  'rate_card', 20),
  ('cleaning_deep',    'Deep cleaning', 'Deep, move-in and post-construction cleans',       false, 'rate_card', 30),
  ('ac_servicing',     'AC servicing', 'Split-unit cleaning and servicing',                 false, 'rate_card', 40),
  ('repairs',          'Plumbing and electrical', 'Call-out fee, then a quote you approve', false, 'quote',     50);

with card as (
  insert into public.rate_cards (name, status, activated_at)
  values ('Starter card (placeholder prices)', 'active', now())
  returning id
),
cat as (select id, code from public.service_categories)
insert into public.rate_items
  (rate_card_id, category_id, code, name, description, unit, unit_price_pesewas,
   min_quantity, max_quantity, quantity_step, is_addon, sort_order)
select card.id, cat.id, v.code, v.name, v.description, v.unit::public.pricing_unit, v.price,
       v.min_q, v.max_q, v.step, v.addon, v.sort
from card
cross join (values
  ('cleaning_regular', 'standard_room',     'Standard clean, per room',   'Bedroom, living room or office room', 'per_room', 6000, 1, 12, 1, false, 10),
  ('cleaning_regular', 'standard_bathroom', 'Bathroom',                   null,                                  'per_item', 4000, 1, 8, 1, false, 20),
  ('cleaning_regular', 'standard_kitchen',  'Kitchen',                    null,                                  'per_item', 5000, 1, 3, 1, false, 30),
  ('cleaning_regular', 'addon_fridge',      'Inside the fridge',          null,                                  'per_item', 4000, 1, 3, 1, true,  40),
  ('cleaning_regular', 'addon_oven',        'Inside the oven',            null,                                  'per_item', 5000, 1, 2, 1, true,  50),
  ('cleaning_regular', 'addon_balcony',     'Balcony or veranda',         null,                                  'per_item', 3000, 1, 4, 1, true,  60),
  ('cleaning_regular', 'addon_linen_change','Change bed linen',           'Short-let turnover',                  'per_item', 1500, 1, 12, 1, true, 70),
  ('laundry',          'wash_fold',         'Wash, dry and fold',         'Minimum 3 kg',                        'per_kg',   1500, 3, 50, 1, false, 10),
  ('laundry',          'iron_item',         'Ironing',                    'Per item',                            'per_item',  500, 1, 100, 1, false, 20),
  ('laundry',          'bedding_set',       'Bedding set',                'Sheets, duvet cover and pillowcases', 'per_item', 3500, 1, 20, 1, false, 30),
  ('laundry',          'addon_pickup',      'Pickup and delivery',        null,                                  'per_job',  3000, 1, 1, 1, true,  40)
) as v(category_code, code, name, description, unit, price, min_q, max_q, step, addon, sort)
join cat on cat.code = v.category_code;

insert into public.commission_rules (kind, rate_bps) values
  ('one_off_individual', 1750),
  ('one_off_agency',     1250),
  ('recurring',           900);
