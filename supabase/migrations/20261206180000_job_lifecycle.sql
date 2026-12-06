-- Job lifecycle after payment: assignment (with the commission split), no-show replacement,
-- check-in, completion with photos, confirmation with a rating, and issue reports.
-- Each step is one service-role function so the state change, its records and its job_events
-- row commit together. The WhatsApp tasker flow and the ops console call the same functions.

create type public.incident_kind as enum ('no_show', 'quality', 'damage', 'theft', 'other');
create type public.incident_status as enum ('open', 'investigating', 'resolved');
create type public.photo_kind as enum ('before', 'after', 'issue');
create type public.rating_direction as enum ('customer_to_tasker', 'tasker_to_customer');

create table public.job_checkins (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  tasker_id uuid not null references public.taskers (id),
  kind text not null check (kind in ('arrival', 'departure')),
  at timestamptz not null default now(),
  latitude numeric(9, 6),
  longitude numeric(9, 6),
  selfie_path text
);
create index job_checkins_job_id_idx on public.job_checkins (job_id, at);
create index job_checkins_tasker_id_idx on public.job_checkins (tasker_id);
alter table public.job_checkins enable row level security;

-- storage_path for uploads (served through signed URLs); url for externally hosted images.
create table public.job_photos (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind public.photo_kind not null,
  storage_path text,
  url text,
  taken_at timestamptz not null default now(),
  uploaded_by uuid references public.profiles (id),
  check (num_nonnulls(storage_path, url) >= 1)
);
create index job_photos_job_id_idx on public.job_photos (job_id, taken_at);
create index job_photos_uploaded_by_idx on public.job_photos (uploaded_by);
alter table public.job_photos enable row level security;

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  direction public.rating_direction not null,
  rater_user_id uuid references public.profiles (id),
  score smallint not null check (score between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (job_id, direction)
);
create index ratings_rater_user_id_idx on public.ratings (rater_user_id);
alter table public.ratings enable row level security;

create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id) on delete cascade,
  kind public.incident_kind not null,
  status public.incident_status not null default 'open',
  description text not null check (char_length(description) <= 2000),
  outcome text,
  reporter_kind public.actor_kind not null,
  reported_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((status = 'resolved') = (resolved_at is not null))
);
create index incidents_job_id_idx on public.incidents (job_id, created_at);
create index incidents_reported_by_idx on public.incidents (reported_by);
create index incidents_open_idx on public.incidents (status) where status <> 'resolved';
alter table public.incidents enable row level security;
create trigger incidents_updated_at before update on public.incidents
  for each row execute function app.set_updated_at();

create policy job_checkins_select on public.job_checkins for select to authenticated using (app.can_see_job(job_id));
create policy job_photos_select on public.job_photos for select to authenticated using (app.can_see_job(job_id));
create policy ratings_select on public.ratings for select to authenticated using (app.can_see_job(job_id));
create policy incidents_select on public.incidents for select to authenticated using (app.can_see_job(job_id));

-- ---------- helpers ----------
create function app.set_actor(p_kind public.actor_kind, p_user uuid, p_reason text) returns void
language sql set search_path = '' as $$
  select set_config('wokka.actor_kind', coalesce(p_kind::text, ''), true),
         set_config('wokka.actor_user_id', coalesce(p_user::text, ''), true),
         set_config('wokka.reason', coalesce(p_reason, ''), true);
$$;

create function app.lock_job(p_job_id uuid, p_expected public.job_status[]) returns public.jobs
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs;
begin
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found then
    raise exception 'job % not found', p_job_id using errcode = 'no_data_found';
  end if;
  if not (v_job.status = any (p_expected)) then
    raise exception 'job % is %, expected %', v_job.ref, v_job.status, p_expected using errcode = 'check_violation';
  end if;
  return v_job;
end;
$$;

create function app.insert_photos(p_job_id uuid, p_kind public.photo_kind, p_urls text[], p_by uuid, p_at timestamptz)
returns void language sql set search_path = '' as $$
  insert into public.job_photos (job_id, kind, url, uploaded_by, taken_at)
  select p_job_id, p_kind, u, p_by, p_at from unnest(coalesce(p_urls, '{}')) as u;
$$;

-- ---------- steps ----------
-- paid -> assigned, recording the commission split decided by packages/core.
create function public.assign_job(
  p_job_id uuid, p_tasker_id uuid, p_commission_rule_id uuid,
  p_commission_pesewas integer, p_payout_pesewas integer,
  p_actor_kind public.actor_kind, p_actor_user_id uuid, p_reason text
) returns void
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['paid']::public.job_status[]);
begin
  if p_commission_pesewas + p_payout_pesewas <> v_job.price_pesewas then
    raise exception 'split % + % does not equal price %', p_commission_pesewas, p_payout_pesewas, v_job.price_pesewas
      using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.taskers where id = p_tasker_id and status = 'active') then
    raise exception 'tasker % is not active', p_tasker_id using errcode = 'check_violation';
  end if;
  perform app.set_actor(p_actor_kind, p_actor_user_id, p_reason);
  update public.jobs
     set assigned_tasker_id = p_tasker_id, commission_rule_id = p_commission_rule_id,
         commission_pesewas = p_commission_pesewas, tasker_payout_pesewas = p_payout_pesewas,
         status = 'assigned'
   where id = p_job_id;
  perform app.set_actor(null, null, null);
end;
$$;

-- The assigned tasker didn't show: log a resolved no_show incident, send the job back to
-- dispatch and give it to the standby tasker, all at once.
create function public.replace_no_show(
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
          'Replaced by a standby tasker', p_actor_kind, p_actor_user_id, now())
  returning id into v_incident;
  perform app.set_actor(p_actor_kind, p_actor_user_id, 'tasker no-show');
  update public.jobs set status = 'paid', assigned_tasker_id = null where id = p_job_id;
  perform public.assign_job(p_job_id, p_standby_tasker_id, p_commission_rule_id, p_commission_pesewas,
                            p_payout_pesewas, p_actor_kind, p_actor_user_id, 'standby replacement');
  return v_incident;
end;
$$;

-- assigned -> in_progress: the tasker arrived (selfie + location) and took before photos.
create function public.check_in_job(
  p_job_id uuid, p_at timestamptz, p_latitude numeric, p_longitude numeric, p_selfie_path text,
  p_before_photo_urls text[]
) returns void
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['assigned']::public.job_status[]);
  v_tasker_user uuid := (select user_id from public.taskers where id = v_job.assigned_tasker_id);
begin
  insert into public.job_checkins (job_id, tasker_id, kind, at, latitude, longitude, selfie_path)
  values (p_job_id, v_job.assigned_tasker_id, 'arrival', coalesce(p_at, now()), p_latitude, p_longitude, p_selfie_path);
  perform app.insert_photos(p_job_id, 'before', p_before_photo_urls, v_tasker_user, coalesce(p_at, now()));
  perform app.set_actor('tasker', v_tasker_user, 'checked in');
  update public.jobs set status = 'in_progress' where id = p_job_id;
  perform app.set_actor(null, null, null);
end;
$$;

-- in_progress -> completed with after photos. The auto-confirm clock starts here.
create function public.complete_job(p_job_id uuid, p_at timestamptz, p_after_photo_urls text[])
returns void
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['in_progress']::public.job_status[]);
  v_tasker_user uuid := (select user_id from public.taskers where id = v_job.assigned_tasker_id);
begin
  perform app.insert_photos(p_job_id, 'after', p_after_photo_urls, v_tasker_user, coalesce(p_at, now()));
  perform app.set_actor('tasker', v_tasker_user, 'work finished');
  update public.jobs set status = 'completed' where id = p_job_id;
  perform app.set_actor(null, null, null);
end;
$$;

-- completed -> confirmed (by the booker with a rating, or automatically without one).
-- Queues the balance payout to the tasker, or to their agency.
create function public.confirm_job(
  p_job_id uuid, p_actor_kind public.actor_kind, p_actor_user_id uuid,
  p_score smallint, p_comment text, p_reason text
) returns void
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['completed']::public.job_status[]);
  v_agency uuid := (select agency_id from public.taskers where id = v_job.assigned_tasker_id);
begin
  if p_score is not null then
    insert into public.ratings (job_id, direction, rater_user_id, score, comment)
    values (p_job_id, 'customer_to_tasker', p_actor_user_id, p_score, p_comment);
  end if;
  perform app.set_actor(p_actor_kind, p_actor_user_id, p_reason);
  update public.jobs set status = 'confirmed' where id = p_job_id;
  perform app.set_actor(null, null, null);
  if coalesce(v_job.tasker_payout_pesewas, 0) > 0 then
    insert into public.payouts (job_id, tasker_id, agency_id, kind, amount_pesewas)
    values (p_job_id,
            case when v_agency is null then v_job.assigned_tasker_id end,
            v_agency, 'balance', v_job.tasker_payout_pesewas);
  end if;
  update public.taskers set completed_jobs = completed_jobs + 1 where id = v_job.assigned_tasker_id;
end;
$$;

-- in_progress/completed -> disputed: payout stays held until ops resolve the incident.
create function public.report_job_issue(
  p_job_id uuid, p_kind public.incident_kind, p_description text,
  p_actor_kind public.actor_kind, p_actor_user_id uuid
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['in_progress', 'completed']::public.job_status[]);
  v_incident uuid;
begin
  insert into public.incidents (job_id, kind, description, reporter_kind, reported_by)
  values (p_job_id, p_kind, p_description, p_actor_kind, p_actor_user_id)
  returning id into v_incident;
  perform app.set_actor(p_actor_kind, p_actor_user_id, 'issue reported');
  update public.jobs set status = 'disputed' where id = p_job_id;
  perform app.set_actor(null, null, null);
  return v_incident;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'assign_job(uuid,uuid,uuid,integer,integer,public.actor_kind,uuid,text)',
    'replace_no_show(uuid,uuid,uuid,integer,integer,public.actor_kind,uuid)',
    'check_in_job(uuid,timestamptz,numeric,numeric,text,text[])',
    'complete_job(uuid,timestamptz,text[])',
    'confirm_job(uuid,public.actor_kind,uuid,smallint,text,text)',
    'report_job_issue(uuid,public.incident_kind,text,public.actor_kind,uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
grant execute on all functions in schema app to anon, authenticated, service_role;
