-- Catalogue: zones, service categories, the rate card and commission rules.
-- Prices come from here and from packages/core, never from the language model.

create table public.zones (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  enabled boolean not null default false,
  transport_advance_pesewas integer not null default 0 check (transport_advance_pesewas >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.zones.enabled is 'Zones are switched on one at a time as each reaches tasker density.';
comment on column public.zones.transport_advance_pesewas is 'Fixed advance paid to a tasker on the way to a job in this zone.';
alter table public.zones enable row level security;
create trigger zones_updated_at before update on public.zones
  for each row execute function app.set_updated_at();

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  description text,
  enabled boolean not null default false,
  pricing_model public.pricing_model not null default 'rate_card',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.service_categories enable row level security;
create trigger service_categories_updated_at before update on public.service_categories
  for each row execute function app.set_updated_at();

-- Rate cards are versioned: a job records the card that priced it. One active card at a time.
create table public.rate_cards (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'draft' check (status in ('draft', 'active', 'retired')),
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index rate_cards_one_active_idx on public.rate_cards ((true)) where status = 'active';
alter table public.rate_cards enable row level security;
create trigger rate_cards_updated_at before update on public.rate_cards
  for each row execute function app.set_updated_at();

-- unit_price_pesewas is the all-in customer price; commission is taken out of it.
-- zone_id null = applies in every zone; a row with a zone_id overrides that code in that zone.
create table public.rate_items (
  id uuid primary key default gen_random_uuid(),
  rate_card_id uuid not null references public.rate_cards (id) on delete cascade,
  category_id uuid not null references public.service_categories (id),
  code text not null check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  description text,
  unit public.pricing_unit not null,
  unit_price_pesewas integer not null check (unit_price_pesewas >= 0),
  min_quantity numeric(10, 2) not null default 1 check (min_quantity > 0),
  max_quantity numeric(10, 2) check (max_quantity is null or max_quantity >= min_quantity),
  quantity_step numeric(10, 2) not null default 1 check (quantity_step > 0),
  is_addon boolean not null default false,
  zone_id uuid references public.zones (id),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (rate_card_id, code, zone_id)
);
create index rate_items_card_category_idx on public.rate_items (rate_card_id, category_id);
alter table public.rate_items enable row level security;
create trigger rate_items_updated_at before update on public.rate_items
  for each row execute function app.set_updated_at();

-- Commission in basis points (1750 = 17.5%). One open-ended rule per kind; close it (valid_to)
-- before adding the next.
create table public.commission_rules (
  id uuid primary key default gen_random_uuid(),
  kind public.commission_kind not null,
  rate_bps integer not null check (rate_bps between 0 and 10000),
  valid_from timestamptz not null default now(),
  valid_to timestamptz,
  created_at timestamptz not null default now(),
  check (valid_to is null or valid_to > valid_from)
);
create unique index commission_rules_one_open_per_kind_idx on public.commission_rules (kind) where valid_to is null;
alter table public.commission_rules enable row level security;
