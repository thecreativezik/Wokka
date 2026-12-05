-- Accounts: businesses (demand) and agencies/taskers (supply).

create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.businesses enable row level security;
create trigger businesses_updated_at before update on public.businesses
  for each row execute function app.set_updated_at();

create table public.business_members (
  business_id uuid not null references public.businesses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.business_role not null default 'member',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (business_id, user_id)
);
create index business_members_user_id_idx on public.business_members (user_id);
alter table public.business_members enable row level security;

-- The creator of a business becomes its owner.
create function app.add_business_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.created_by is not null then
    insert into public.business_members (business_id, user_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger businesses_add_owner after insert on public.businesses
  for each row execute function app.add_business_owner();

-- A site is a place work happens: a business premises or an individual's home.
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete cascade,
  owner_user_id uuid references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  address_text text,
  landmark text,
  latitude numeric(9, 6) check (latitude between -90 and 90),
  longitude numeric(9, 6) check (longitude between -180 and 180),
  zone_id uuid references public.zones (id),
  access_notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(business_id, owner_user_id) = 1)
);
create index sites_business_id_idx on public.sites (business_id);
create index sites_owner_user_id_idx on public.sites (owner_user_id);
alter table public.sites enable row level security;
create trigger sites_updated_at before update on public.sites
  for each row execute function app.set_updated_at();

create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  status text not null default 'pending' check (status in ('pending', 'active', 'paused')),
  founding_jobs_remaining integer not null default 10 check (founding_jobs_remaining >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.agencies.founding_jobs_remaining is 'Founding cohort: zero commission on the first jobs.';
alter table public.agencies enable row level security;
create trigger agencies_updated_at before update on public.agencies
  for each row execute function app.set_updated_at();

create table public.agency_members (
  agency_id uuid not null references public.agencies (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.agency_role not null default 'dispatcher',
  created_at timestamptz not null default now(),
  primary key (agency_id, user_id)
);
create index agency_members_user_id_idx on public.agency_members (user_id);
alter table public.agency_members enable row level security;

-- Name and photo live on profiles. access_level drives graduated access (1 = supervised daytime jobs).
create table public.taskers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete restrict,
  agency_id uuid references public.agencies (id) on delete set null,
  status public.tasker_status not null default 'applicant',
  access_level smallint not null default 1 check (access_level between 1 and 3),
  completed_jobs integer not null default 0 check (completed_jobs >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index taskers_agency_id_idx on public.taskers (agency_id);
alter table public.taskers enable row level security;
create trigger taskers_updated_at before update on public.taskers
  for each row execute function app.set_updated_at();

create table public.tasker_zones (
  tasker_id uuid not null references public.taskers (id) on delete cascade,
  zone_id uuid not null references public.zones (id) on delete cascade,
  primary key (tasker_id, zone_id)
);
alter table public.tasker_zones enable row level security;

create table public.tasker_skills (
  tasker_id uuid not null references public.taskers (id) on delete cascade,
  category_id uuid not null references public.service_categories (id) on delete cascade,
  primary key (tasker_id, category_id)
);
alter table public.tasker_skills enable row level security;
