-- Jobs are a state machine. Every status change is checked against the allowed transitions and
-- logged in job_events by trigger, whoever makes it. Every message and payment hangs off a job.

create sequence public.job_ref_seq;

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('WK-' || lpad(nextval('public.job_ref_seq')::text, 6, '0')),
  status public.job_status not null default 'requested',
  source public.channel_kind not null,
  customer_user_id uuid not null references public.profiles (id),
  business_id uuid references public.businesses (id),
  site_id uuid not null references public.sites (id),
  category_id uuid not null references public.service_categories (id),
  zone_id uuid not null references public.zones (id),
  scheduled_start timestamptz not null,
  scheduled_end timestamptz,
  assigned_tasker_id uuid references public.taskers (id),
  rate_card_id uuid references public.rate_cards (id),
  commission_rule_id uuid references public.commission_rules (id),
  price_pesewas integer check (price_pesewas >= 0),
  commission_pesewas integer check (commission_pesewas >= 0),
  tasker_payout_pesewas integer check (tasker_payout_pesewas >= 0),
  quote_expires_at timestamptz,
  customer_notes text check (char_length(customer_notes) <= 2000),
  cancel_reason text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (scheduled_end is null or scheduled_end > scheduled_start),
  check (
    price_pesewas is null or commission_pesewas is null or tasker_payout_pesewas is null
    or price_pesewas = commission_pesewas + tasker_payout_pesewas
  ),
  check (status in ('requested', 'cancelled') or price_pesewas is not null)
);
comment on column public.jobs.price_pesewas is 'All-in price the customer pays = commission + tasker payout.';
create index jobs_customer_user_id_idx on public.jobs (customer_user_id);
create index jobs_business_id_idx on public.jobs (business_id, scheduled_start desc);
create index jobs_assigned_tasker_id_idx on public.jobs (assigned_tasker_id);
create index jobs_status_scheduled_idx on public.jobs (status, scheduled_start);
alter table public.jobs enable row level security;
create trigger jobs_updated_at before update on public.jobs
  for each row execute function app.set_updated_at();

create table public.job_line_items (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  rate_item_id uuid references public.rate_items (id),
  description text not null,
  unit public.pricing_unit not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit_price_pesewas integer not null check (unit_price_pesewas >= 0),
  total_pesewas integer not null check (total_pesewas >= 0),
  sort_order integer not null default 0
);
create index job_line_items_job_id_idx on public.job_line_items (job_id);
alter table public.job_line_items enable row level security;

create table public.job_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.jobs (id) on delete cascade,
  from_status public.job_status,
  to_status public.job_status not null,
  actor_kind public.actor_kind not null,
  actor_user_id uuid references public.profiles (id),
  reason text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index job_events_job_id_idx on public.job_events (job_id, created_at);
alter table public.job_events enable row level security;

-- Allowed transitions. Keep in sync with the state machine in packages/core.
create function app.job_transition_allowed(from_status public.job_status, to_status public.job_status)
returns boolean language sql immutable set search_path = '' as $$
  select (from_status::text || '>' || to_status::text) = any (array[
    'requested>quoted',   'requested>cancelled',
    'quoted>quoted',      'quoted>paid',        'quoted>cancelled',
    'paid>assigned',      'paid>cancelled',
    'assigned>in_progress', 'assigned>paid',    'assigned>cancelled',
    'in_progress>completed', 'in_progress>disputed',
    'completed>confirmed', 'completed>disputed',
    'confirmed>paid_out',
    'disputed>confirmed', 'disputed>cancelled'
  ]);
$$;

-- Validates and logs every status change. Actor details come from transaction-local settings
-- set by public.transition_job; changes made any other way are logged as 'system'.
create function app.log_job_status() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_actor_kind public.actor_kind := coalesce(nullif(current_setting('wokka.actor_kind', true), ''), 'system')::public.actor_kind;
  v_actor_user uuid := nullif(current_setting('wokka.actor_user_id', true), '')::uuid;
  v_reason text := nullif(current_setting('wokka.reason', true), '');
begin
  if tg_op = 'INSERT' then
    if new.status not in ('requested', 'quoted') then
      raise exception 'a job must start as requested or quoted, not %', new.status
        using errcode = 'check_violation';
    end if;
    insert into public.job_events (job_id, from_status, to_status, actor_kind, actor_user_id, reason)
    values (new.id, null, new.status, v_actor_kind, v_actor_user, coalesce(v_reason, 'created'));
  elsif new.status is distinct from old.status then
    if not app.job_transition_allowed(old.status, new.status) then
      raise exception 'job % cannot go from % to %', old.ref, old.status, new.status
        using errcode = 'check_violation';
    end if;
    insert into public.job_events (job_id, from_status, to_status, actor_kind, actor_user_id, reason)
    values (new.id, old.status, new.status, v_actor_kind, v_actor_user, v_reason);
  end if;
  return new;
end;
$$;
create trigger jobs_log_status after insert or update of status on public.jobs
  for each row execute function app.log_job_status();

-- job_events is append-only.
create function app.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name using errcode = 'insufficient_privilege';
end;
$$;
create trigger job_events_append_only before update or delete on public.job_events
  for each row execute function app.forbid_change();

-- The way apps/api changes a job's status, recording who did it and why.
create function public.transition_job(
  p_job_id uuid,
  p_to_status public.job_status,
  p_actor_kind public.actor_kind,
  p_actor_user_id uuid default null,
  p_reason text default null
) returns public.jobs
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs;
begin
  perform set_config('wokka.actor_kind', p_actor_kind::text, true);
  perform set_config('wokka.actor_user_id', coalesce(p_actor_user_id::text, ''), true);
  perform set_config('wokka.reason', coalesce(p_reason, ''), true);
  update public.jobs set status = p_to_status where id = p_job_id returning * into v_job;
  if not found then
    raise exception 'job % not found', p_job_id using errcode = 'no_data_found';
  end if;
  perform set_config('wokka.actor_kind', '', true);
  perform set_config('wokka.actor_user_id', '', true);
  perform set_config('wokka.reason', '', true);
  return v_job;
end;
$$;
revoke execute on function public.transition_job from public, anon, authenticated;
grant execute on function public.transition_job to service_role;
