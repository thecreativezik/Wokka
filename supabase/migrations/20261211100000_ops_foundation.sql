-- Operations console foundation: staff roles and verified console sessions, an append-only audit
-- log written in the same transaction as every staff action, versioned settings and kill
-- switches, and a pinnable clock (app.now()) so demo history can carry realistic timestamps.

-- ---------- clock ----------
-- now() unless the transaction pinned a time with set_config('wokka.at', ...). Only SQL running
-- with the service role (seed and story functions) pins it; nothing user-facing can.
create function app.now() returns timestamptz
language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('wokka.at', true), '')::timestamptz, pg_catalog.now());
$$;

create or replace function app.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = app.now();
  return new;
end;
$$;

do $$
declare r record;
begin
  for r in
    select c.table_name, c.column_name
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.column_default = 'now()'
      and c.data_type = 'timestamp with time zone'
  loop
    execute format('alter table public.%I alter column %I set default app.now()', r.table_name, r.column_name);
  end loop;
end $$;

-- replace_no_show stamped its incident with now(); use the pinnable clock.
create or replace function public.replace_no_show(
  p_job_id uuid, p_standby_tasker_id uuid, p_commission_rule_id uuid,
  p_commission_pesewas integer, p_payout_pesewas integer,
  p_actor_kind public.actor_kind, p_actor_user_id uuid
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['assigned']::public.job_status[]);
  v_incident uuid;
begin
  if v_job.assigned_tasker_id = p_standby_tasker_id then
    raise exception 'standby tasker is the one who did not show' using errcode = 'check_violation';
  end if;
  insert into public.incidents (job_id, kind, status, description, outcome, reporter_kind, reported_by, resolved_at)
  values (p_job_id, 'no_show', 'resolved', 'The assigned tasker did not confirm before the visit.',
          'Replaced by a standby tasker', p_actor_kind, p_actor_user_id, app.now())
  returning id into v_incident;
  perform app.set_actor(p_actor_kind, p_actor_user_id, 'tasker no-show');
  update public.jobs set status = 'paid', assigned_tasker_id = null where id = p_job_id;
  perform public.assign_job(p_job_id, p_standby_tasker_id, p_commission_rule_id, p_commission_pesewas,
                            p_payout_pesewas, p_actor_kind, p_actor_user_id, 'standby replacement');
  return v_incident;
end;
$$;

-- Demo data is labelled so the console can badge it "Simulated".
alter table public.jobs add column is_demo boolean not null default false;
alter table public.businesses add column is_demo boolean not null default false;
alter table public.taskers add column is_demo boolean not null default false;

-- ---------- staff ----------
create type public.staff_role as enum ('super_admin', 'ops', 'finance', 'support', 'read_only');
create type public.staff_status as enum ('invited', 'active', 'suspended');

create table public.staff_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role public.staff_role not null,
  status public.staff_status not null default 'active',
  invited_by uuid references public.profiles (id),
  last_seen_at timestamptz,
  created_at timestamptz not null default app.now(),
  updated_at timestamptz not null default app.now()
);
create index staff_members_invited_by_idx on public.staff_members (invited_by);
alter table public.staff_members enable row level security;
create trigger staff_members_updated_at before update on public.staff_members
  for each row execute function app.set_updated_at();

-- A console session that passed the second factor: TOTP (aal2) in production, the demo code in
-- demo mode. Keyed by the Supabase session id from the access token.
create table public.staff_sessions (
  session_id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  method text not null check (method in ('demo', 'totp')),
  verified_at timestamptz not null default app.now(),
  expires_at timestamptz not null
);
create index staff_sessions_user_id_idx on public.staff_sessions (user_id);
alter table public.staff_sessions enable row level security;

-- Existing ops profiles become super admins; is_ops stays as a fallback for older rows.
insert into public.staff_members (user_id, role)
select id, 'super_admin' from public.profiles where is_ops
on conflict do nothing;

create or replace function app.is_ops() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_members s
    where s.user_id = (select auth.uid()) and s.status = 'active'
  ) or coalesce((select p.is_ops from public.profiles p where p.id = (select auth.uid())), false);
$$;

create policy staff_members_select on public.staff_members for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_ops()));

-- ---------- audit ----------
create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default app.now(),
  actor_user_id uuid references public.profiles (id),
  actor_role public.staff_role,
  action text not null check (action ~ '^[a-z0-9_.]+$'),
  entity_type text not null,
  entity_id text,
  -- [{ "field": "...", "label": "...", "before": ..., "after": ... }]
  changes jsonb not null default '[]'::jsonb check (jsonb_typeof(changes) = 'array'),
  reason_code text,
  reason_note text,
  request_id text,
  simulated boolean not null default false
);
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, at desc);
create index audit_log_actor_idx on public.audit_log (actor_user_id, at desc);
create index audit_log_at_idx on public.audit_log (at desc);
alter table public.audit_log enable row level security;
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function app.forbid_change();
create policy audit_log_select on public.audit_log for select to authenticated using ((select app.is_ops()));

create function app.audit(
  p_actor uuid, p_action text, p_entity_type text, p_entity_id text,
  p_changes jsonb, p_reason_code text, p_reason_note text
) returns bigint
language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  insert into public.audit_log (actor_user_id, actor_role, action, entity_type, entity_id, changes, reason_code, reason_note)
  values (p_actor, (select role from public.staff_members where user_id = p_actor), p_action, p_entity_type,
          p_entity_id, coalesce(p_changes, '[]'::jsonb), p_reason_code, p_reason_note)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------- settings and kill switches ----------
create table public.settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  kind text not null check (kind in ('setting', 'switch')),
  value jsonb not null,
  version integer not null default 1,
  label text not null,
  description text,
  unit text,
  -- true until someone decides the real number in the console
  placeholder boolean not null default true,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default app.now()
);
create index settings_updated_by_idx on public.settings (updated_by);
alter table public.settings enable row level security;
create policy settings_select on public.settings for select to authenticated using ((select app.is_ops()));

create table public.settings_versions (
  id bigint generated always as identity primary key,
  key text not null references public.settings (key),
  version integer not null,
  value jsonb not null,
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default app.now(),
  audit_id bigint references public.audit_log (id),
  unique (key, version)
);
create index settings_versions_changed_by_idx on public.settings_versions (changed_by);
create index settings_versions_audit_id_idx on public.settings_versions (audit_id);
alter table public.settings_versions enable row level security;
create policy settings_versions_select on public.settings_versions for select to authenticated using ((select app.is_ops()));

insert into public.settings (key, kind, value, label, description, unit, placeholder) values
  ('booking.min_lead_minutes',      'setting', '120',  'Minimum notice',            'How long before the start a job can be booked.', 'minutes', true),
  ('booking.max_days_ahead',        'setting', '60',   'Furthest booking',          'How far ahead a job can be booked.', 'days', true),
  ('booking.earliest_start_hour',   'setting', '7',    'Earliest start',            'Earliest start time (Accra).', 'hour', true),
  ('booking.latest_start_hour',     'setting', '18',   'Latest start',              'Latest start time (Accra).', 'hour', true),
  ('quote.hold_minutes',            'setting', '60',   'Quote hold',                'How long a quoted price holds before it is repriced.', 'minutes', true),
  ('jobs.auto_confirm_hours',       'setting', '24',   'Auto-confirm after',        'A completed job confirms itself after this long unless an issue is reported.', 'hours', true),
  ('dispatch.no_show_cutoff_minutes','setting','60',   'No-show cut-off',           'If the tasker has not confirmed this long before the start, the job goes to standby.', 'minutes', true),
  ('vetting.clean_jobs_for_unattended','setting','5',  'Clean jobs before unattended work', 'Jobs without incidents a tasker needs, with a clear police check, before empty homes and key-holding.', 'jobs', false),
  ('vetting.police_check_valid_months','setting','6',  'Police check valid for',    'A clear check expires after this long and needs renewing.', 'months', true),
  ('vetting.retention_months',      'setting', '24',   'Keep check records for',    'Months after offboarding before check outcomes and references are deleted.', 'months', false),
  ('strikes.expiry_days',           'setting', '90',   'Strikes expire after',      'An unvoided strike stops counting after this long.', 'days', true),
  ('strikes.suspend_at',            'setting', '3',    'Strikes before suspension', 'Active strikes that suspend a tasker.', 'strikes', true),
  ('credits.no_show_pesewas',       'setting', '5000', 'No-show credit',            'Credit given to the customer when a tasker does not show.', 'pesewas', true),
  ('fund.share_of_commission_bps',  'setting', '1000', 'Protection fund share',     'Share of each commission set aside for the protection fund.', 'basis points', true),
  ('switch.dispatch_paused',        'switch',  'false','Pause dispatch',            'Stop assigning taskers to jobs everywhere.', null, false),
  ('switch.dispatch_paused_zones',  'switch',  '[]',   'Pause dispatch in zones',   'Zones where no taskers are assigned.', 'zone ids', false),
  ('switch.payouts_paused',         'switch',  'false','Pause payouts',             'Queue payouts but send none.', null, false),
  ('switch.signups_paused',         'switch',  'false','Pause new sign-ups',        'Stop new businesses and taskers from signing up.', null, false),
  ('switch.agent_off',              'switch',  'false','Turn the agent off',        'People handle every chat; the agent stays silent.', null, false);

insert into public.settings_versions (key, version, value)
select key, version, value from public.settings;

-- Change a setting or switch: optimistic version check, history row and audit row together.
create function public.ops_update_setting(
  p_key text, p_value jsonb, p_expected_version integer,
  p_staff_user_id uuid, p_reason_code text, p_reason_note text
) returns public.settings
language plpgsql set search_path = '' as $$
declare
  v_old public.settings;
  v_new public.settings;
  v_audit bigint;
begin
  select * into v_old from public.settings where key = p_key for update;
  if not found then
    raise exception 'unknown setting %', p_key using errcode = 'no_data_found';
  end if;
  if p_expected_version is not null and v_old.version <> p_expected_version then
    raise exception 'setting % changed since you loaded it (version % is now %)', p_key, p_expected_version, v_old.version
      using errcode = 'serialization_failure';
  end if;
  v_audit := app.audit(p_staff_user_id, case when v_old.kind = 'switch' then 'control.set' else 'setting.update' end,
    'setting', p_key,
    jsonb_build_array(jsonb_build_object('field', p_key, 'label', v_old.label, 'before', v_old.value, 'after', p_value)),
    p_reason_code, p_reason_note);
  update public.settings
     set value = p_value, version = version + 1, placeholder = false, updated_by = p_staff_user_id
   where key = p_key
  returning * into v_new;
  insert into public.settings_versions (key, version, value, changed_by, audit_id)
  values (p_key, v_new.version, p_value, p_staff_user_id, v_audit);
  return v_new;
end;
$$;

-- Staff membership changes are audited too.
create function public.ops_set_staff(
  p_user_id uuid, p_role public.staff_role, p_status public.staff_status,
  p_by uuid, p_reason_code text, p_reason_note text
) returns public.staff_members
language plpgsql set search_path = '' as $$
declare
  v_old public.staff_members;
  v_new public.staff_members;
begin
  select * into v_old from public.staff_members where user_id = p_user_id for update;
  insert into public.staff_members (user_id, role, status, invited_by)
  values (p_user_id, p_role, p_status, p_by)
  on conflict (user_id) do update set role = excluded.role, status = excluded.status
  returning * into v_new;
  perform app.audit(coalesce(p_by, p_user_id), case when v_old.user_id is null then 'staff.add' else 'staff.update' end,
    'staff', p_user_id::text,
    jsonb_build_array(
      jsonb_build_object('field', 'role', 'label', 'Role', 'before', to_jsonb(v_old.role), 'after', to_jsonb(v_new.role)),
      jsonb_build_object('field', 'status', 'label', 'Status', 'before', to_jsonb(v_old.status), 'after', to_jsonb(v_new.status))),
    p_reason_code, p_reason_note);
  return v_new;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'ops_update_setting(text,jsonb,integer,uuid,text,text)',
    'ops_set_staff(uuid,public.staff_role,public.staff_status,uuid,text,text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
revoke execute on function app.audit(uuid,text,text,text,jsonb,text,text) from public, anon, authenticated;
