-- Foundation: private helper schema, shared enums, profiles and channel identities.
-- Conventions:
--   * Money is integer pesewas (1 GHS = 100 pesewas). Never numeric/float.
--   * Every table has RLS enabled in the migration that creates it; policies live in the
--     *_rls.sql migration. A table with RLS on and no policy is closed to anon/authenticated.
--   * apps/api writes with the service role; dashboards read with the user's JWT so RLS applies.

create schema if not exists app;
comment on schema app is 'Private helpers (triggers, RLS helpers). Not exposed through the Data API.';
grant usage on schema app to anon, authenticated, service_role;

-- ---------- enums (keep in sync with packages/contracts/src/enums.ts) ----------
create type public.job_status as enum (
  'requested', 'quoted', 'paid', 'assigned', 'in_progress',
  'completed', 'confirmed', 'paid_out', 'disputed', 'cancelled'
);
create type public.channel_kind as enum ('whatsapp', 'telegram', 'web');
create type public.actor_kind as enum ('customer', 'business_member', 'tasker', 'agency', 'ops', 'agent', 'system');
create type public.business_role as enum ('owner', 'admin', 'member');
create type public.agency_role as enum ('owner', 'dispatcher');
create type public.tasker_status as enum ('applicant', 'vetting', 'active', 'suspended', 'offboarded');
create type public.pricing_model as enum ('rate_card', 'quote');
create type public.pricing_unit as enum ('per_job', 'per_room', 'per_sqm', 'per_kg', 'per_load', 'per_item', 'per_hour');
create type public.commission_kind as enum ('one_off_individual', 'one_off_agency', 'recurring');

-- ---------- shared trigger ----------
create function app.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- profiles: one row per auth user ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  full_name text check (char_length(full_name) <= 120),
  photo_url text,
  is_ops boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.profiles.phone is 'E.164 with leading +. Mirrors auth.users.phone, which Supabase stores without the +.';
comment on column public.profiles.is_ops is 'Founders / operations staff. Only settable with the service role.';
alter table public.profiles enable row level security;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function app.set_updated_at();

-- Every new auth user (phone OTP login) gets a profile.
create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, phone)
  values (new.id, case when coalesce(new.phone, '') = '' then null else '+' || ltrim(new.phone, '+') end)
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- ---------- channel identities: a WhatsApp/Telegram sender, linked to a user once known ----------
create table public.channel_identities (
  id uuid primary key default gen_random_uuid(),
  channel public.channel_kind not null check (channel <> 'web'),
  external_id text not null,
  user_id uuid references public.profiles (id) on delete set null,
  display_name text,
  opted_in_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (channel, external_id)
);
comment on column public.channel_identities.external_id is 'WhatsApp wa_id (digits, no +) or Telegram chat id.';
comment on column public.channel_identities.opted_in_at is 'Consent to receive business-initiated template messages.';
create index channel_identities_user_id_idx on public.channel_identities (user_id);
alter table public.channel_identities enable row level security;
create trigger channel_identities_updated_at before update on public.channel_identities
  for each row execute function app.set_updated_at();
