-- Console job actions (docs/ops-console-plan.md §5): assign, reassign, standby, cancel, refund,
-- adjust price and notes. Each runs in one transaction that writes the change, its job_events row
-- (through the status trigger), any ledger lines and an audit_log row. Staff never edit rows.

-- ---------- staff notes ----------
create table public.job_notes (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id),
  body text not null check (length(btrim(body)) between 1 and 2000),
  author_user_id uuid not null references public.profiles (id),
  created_at timestamptz not null default app.now()
);
create index job_notes_job_id_idx on public.job_notes (job_id, created_at);
create index job_notes_author_user_id_idx on public.job_notes (author_user_id);
alter table public.job_notes enable row level security;
create policy job_notes_select on public.job_notes for select to authenticated using ((select app.is_ops()));
create trigger job_notes_append_only before update or delete on public.job_notes
  for each row execute function app.forbid_change();

-- ---------- refunds ----------
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs (id),
  payment_id uuid not null references public.payments (id),
  amount_pesewas integer not null check (amount_pesewas > 0),
  -- How the refund is borne: clawed back from the tasker's payout, the rest from commission.
  from_tasker_pesewas integer not null default 0 check (from_tasker_pesewas >= 0),
  from_commission_pesewas integer not null default 0 check (from_commission_pesewas >= 0),
  reason_code text not null,
  reason_note text,
  -- succeeded straight away when simulated (demo); pending until the processor confirms otherwise.
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  simulated boolean not null default false,
  idempotency_key text unique,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default app.now(),
  check (from_tasker_pesewas + from_commission_pesewas = amount_pesewas)
);
create index refunds_job_id_idx on public.refunds (job_id);
create index refunds_payment_id_idx on public.refunds (payment_id);
create index refunds_created_by_idx on public.refunds (created_by);
alter table public.refunds enable row level security;
create policy refunds_select on public.refunds for select to authenticated using ((select app.is_ops()));

-- ---------- helpers ----------
-- An audit row for a job, marked simulated when the job is demo data.
create function app.audit_job(
  p_job public.jobs, p_staff uuid, p_action text, p_changes jsonb, p_reason_code text, p_reason_note text
) returns bigint
language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  insert into public.audit_log (actor_user_id, actor_role, action, entity_type, entity_id, changes, reason_code, reason_note, simulated)
  values (p_staff, (select role from public.staff_members where user_id = p_staff and status = 'active'),
          p_action, 'job', p_job.id::text, coalesce(p_changes, '[]'::jsonb), p_reason_code, nullif(btrim(p_reason_note), ''),
          p_job.is_demo)
  returning id into v_id;
  return v_id;
end;
$$;

create function app.require_staff(p_staff uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.staff_members where user_id = p_staff and status = 'active') then
    raise exception 'not an active staff member' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

create function app.tasker_name(p_tasker uuid) returns text
language sql stable set search_path = '' as $$
  select p.full_name from public.taskers t join public.profiles p on p.id = t.user_id where t.id = p_tasker;
$$;

-- What the customer paid for a job and what has gone back already, in pesewas.
create function app.job_paid_refunded(p_job_id uuid, out paid bigint, out refunded bigint)
language sql stable set search_path = '' as $$
  select coalesce((select sum(amount_pesewas) from public.payments where job_id = p_job_id
                     and status in ('succeeded', 'partially_refunded', 'refunded')), 0),
         coalesce((select sum(amount_pesewas) from public.refunds where job_id = p_job_id
                     and status <> 'failed'), 0);
$$;

-- ---------- notes ----------
create function public.ops_add_job_note(p_job_id uuid, p_body text, p_staff uuid) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs;
begin
  perform app.require_staff(p_staff);
  select * into v_job from public.jobs where id = p_job_id;
  if not found then raise exception 'job % not found', p_job_id using errcode = 'no_data_found'; end if;
  insert into public.job_notes (job_id, body, author_user_id) values (p_job_id, btrim(p_body), p_staff);
  return app.audit_job(v_job, p_staff, 'job.note', '[]'::jsonb, null, null);
end;
$$;

-- ---------- assign and reassign ----------
-- paid -> assigned, or a new tasker on an assigned job. The API computes the split (packages/core).
create function public.ops_assign_job(
  p_job_id uuid, p_tasker_id uuid, p_commission_rule_id uuid,
  p_commission_pesewas integer, p_payout_pesewas integer,
  p_staff uuid, p_reason_code text, p_reason_note text
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['paid', 'assigned']::public.job_status[]);
  v_before text := app.tasker_name(v_job.assigned_tasker_id);
begin
  perform app.require_staff(p_staff);
  if v_job.assigned_tasker_id = p_tasker_id then
    raise exception '% is already assigned to this job', v_before using errcode = 'check_violation';
  end if;
  if v_job.status = 'paid' then
    perform public.assign_job(p_job_id, p_tasker_id, p_commission_rule_id, p_commission_pesewas,
                              p_payout_pesewas, 'ops', p_staff, 'dispatched');
  else
    if p_commission_pesewas + p_payout_pesewas <> v_job.price_pesewas then
      raise exception 'split does not equal price' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.taskers where id = p_tasker_id and status = 'active') then
      raise exception 'tasker % is not active', p_tasker_id using errcode = 'check_violation';
    end if;
    update public.jobs
       set assigned_tasker_id = p_tasker_id, commission_rule_id = p_commission_rule_id,
           commission_pesewas = p_commission_pesewas, tasker_payout_pesewas = p_payout_pesewas
     where id = p_job_id;
  end if;
  return app.audit_job(v_job, p_staff, case when v_before is null then 'job.assign' else 'job.reassign' end,
    jsonb_build_array(jsonb_build_object('field', 'tasker', 'label', 'Tasker',
      'before', v_before, 'after', app.tasker_name(p_tasker_id))),
    p_reason_code, p_reason_note);
end;
$$;

-- The assigned tasker can't make it: log the no-show and hand the job to a standby tasker.
create function public.ops_standby_job(
  p_job_id uuid, p_standby_tasker_id uuid, p_commission_rule_id uuid,
  p_commission_pesewas integer, p_payout_pesewas integer,
  p_staff uuid, p_reason_code text, p_reason_note text
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['assigned']::public.job_status[]);
  v_before text := app.tasker_name(v_job.assigned_tasker_id);
begin
  perform app.require_staff(p_staff);
  perform public.replace_no_show(p_job_id, p_standby_tasker_id, p_commission_rule_id,
                                 p_commission_pesewas, p_payout_pesewas, 'ops', p_staff);
  return app.audit_job(v_job, p_staff, 'job.standby',
    jsonb_build_array(jsonb_build_object('field', 'tasker', 'label', 'Tasker',
      'before', v_before, 'after', app.tasker_name(p_standby_tasker_id))),
    p_reason_code, p_reason_note);
end;
$$;

-- ---------- refunds ----------
-- Money back to the customer from the job's latest successful payment. Ledger: the prepayment is
-- released back through the processor. Idempotent on p_idempotency_key.
create function app.refund_job(
  p_job public.jobs, p_amount integer, p_reason_code text, p_reason_note text,
  p_staff uuid, p_idempotency_key text, p_simulated boolean
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_paid bigint;
  v_refunded bigint;
  v_payment public.payments;
  v_tasker integer := 0;
  v_refund uuid;
  v_tx uuid;
begin
  select paid, refunded into v_paid, v_refunded from app.job_paid_refunded(p_job.id);
  if p_amount <= 0 or p_amount > v_paid - v_refunded then
    raise exception 'refund % is more than the % left to refund', p_amount, v_paid - v_refunded
      using errcode = 'check_violation';
  end if;
  select * into v_payment from public.payments
   where job_id = p_job.id and status in ('succeeded', 'partially_refunded')
   order by paid_at desc nulls last limit 1 for update;
  -- After the work is done the tasker's share is clawed back pro rata; before that, nothing.
  if p_job.status in ('completed', 'confirmed', 'disputed', 'paid_out') and coalesce(p_job.price_pesewas, 0) > 0 then
    v_tasker := round(p_amount::numeric * coalesce(p_job.tasker_payout_pesewas, 0) / p_job.price_pesewas);
  end if;
  insert into public.refunds (job_id, payment_id, amount_pesewas, from_tasker_pesewas, from_commission_pesewas,
                              reason_code, reason_note, status, simulated, idempotency_key, created_by)
  values (p_job.id, v_payment.id, p_amount, v_tasker, p_amount - v_tasker, p_reason_code,
          nullif(btrim(p_reason_note), ''), case when p_simulated then 'succeeded' else 'pending' end,
          p_simulated, p_idempotency_key, p_staff)
  returning id into v_refund;

  insert into public.ledger_transactions (description, job_id, payment_id)
  values ('Refund to customer for ' || p_job.ref, p_job.id, v_payment.id)
  returning id into v_tx;
  insert into public.ledger_entries (transaction_id, account_id, amount_pesewas, party_business_id, party_user_id)
  select v_tx, a.id, e.amount, v_payment.business_id, v_payment.payer_user_id
  from (values ('customer_prepayments', p_amount::bigint), ('processor_clearing', (-p_amount)::bigint)) as e(code, amount)
  join public.ledger_accounts a on a.code = e.code;

  update public.payments
     set status = case when v_refunded + p_amount >= v_paid then 'refunded' else 'partially_refunded' end::public.payment_status
   where id = v_payment.id;
  return v_refund;
end;
$$;

create function public.ops_refund_job(
  p_job_id uuid, p_amount_pesewas integer, p_reason_code text, p_reason_note text,
  p_staff uuid, p_idempotency_key text, p_simulated boolean
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs;
  v_refunded bigint;
  v_existing uuid;
begin
  perform app.require_staff(p_staff);
  -- A retried request returns the original result instead of refunding twice.
  select id into v_existing from public.refunds where idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return (select id from public.audit_log where entity_type = 'job' and entity_id = p_job_id::text
              and action = 'job.refund' and changes @> jsonb_build_array(jsonb_build_object('refundId', v_existing))
            order by id desc limit 1);
  end if;
  select * into v_job from public.jobs where id = p_job_id for update;
  if not found then raise exception 'job % not found', p_job_id using errcode = 'no_data_found'; end if;
  select refunded into v_refunded from app.job_paid_refunded(p_job_id);
  v_existing := app.refund_job(v_job, p_amount_pesewas, p_reason_code, p_reason_note, p_staff, p_idempotency_key, p_simulated);
  return app.audit_job(v_job, p_staff, 'job.refund',
    jsonb_build_array(jsonb_build_object('field', 'refunded', 'label', 'Refunded',
      'before', jsonb_build_object('amount', v_refunded, 'currency', 'GHS'),
      'after', jsonb_build_object('amount', v_refunded + p_amount_pesewas, 'currency', 'GHS'),
      'refundId', v_existing)),
    p_reason_code, p_reason_note);
end;
$$;

-- ---------- cancel ----------
-- An open job is cancelled; anything the customer paid goes back in full first.
create function public.ops_cancel_job(
  p_job_id uuid, p_reason_code text, p_reason_note text,
  p_staff uuid, p_idempotency_key text, p_simulated boolean
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['requested', 'quoted', 'paid', 'assigned']::public.job_status[]);
  v_paid bigint;
  v_refunded bigint;
begin
  perform app.require_staff(p_staff);
  select paid, refunded into v_paid, v_refunded from app.job_paid_refunded(p_job_id);
  if v_paid - v_refunded > 0 then
    perform app.refund_job(v_job, (v_paid - v_refunded)::integer, 'cancelled', p_reason_note, p_staff,
                           p_idempotency_key, p_simulated);
  end if;
  perform app.set_actor('ops', p_staff, replace(p_reason_code, '_', ' '));
  update public.jobs set status = 'cancelled', cancel_reason = p_reason_code where id = p_job_id;
  perform app.set_actor(null, null, null);
  return app.audit_job(v_job, p_staff, 'job.cancel',
    jsonb_build_array(jsonb_build_object('field', 'status', 'label', 'Status', 'before', v_job.status, 'after', 'cancelled'))
      || case when v_paid - v_refunded > 0 then jsonb_build_array(jsonb_build_object('field', 'refunded', 'label', 'Refunded',
           'before', jsonb_build_object('amount', v_refunded, 'currency', 'GHS'),
           'after', jsonb_build_object('amount', v_paid, 'currency', 'GHS'))) else '[]'::jsonb end,
    p_reason_code, p_reason_note);
end;
$$;

-- ---------- price ----------
-- Before payment only; after payment the tool is a refund.
create function public.ops_adjust_price(
  p_job_id uuid, p_price_pesewas integer, p_staff uuid, p_reason_code text, p_reason_note text
) returns bigint
language plpgsql set search_path = '' as $$
declare
  v_job public.jobs := app.lock_job(p_job_id, array['requested', 'quoted']::public.job_status[]);
begin
  perform app.require_staff(p_staff);
  if p_price_pesewas <= 0 then raise exception 'price must be above zero' using errcode = 'check_violation'; end if;
  update public.jobs set price_pesewas = p_price_pesewas, commission_pesewas = null, tasker_payout_pesewas = null
   where id = p_job_id;
  return app.audit_job(v_job, p_staff, 'job.adjust_price',
    jsonb_build_array(jsonb_build_object('field', 'price', 'label', 'Price',
      'before', jsonb_build_object('amount', v_job.price_pesewas, 'currency', 'GHS'),
      'after', jsonb_build_object('amount', p_price_pesewas, 'currency', 'GHS'))),
    p_reason_code, p_reason_note);
end;
$$;

-- ---------- grants ----------
do $$
declare f text;
begin
  foreach f in array array[
    'ops_add_job_note(uuid,text,uuid)',
    'ops_assign_job(uuid,uuid,uuid,integer,integer,uuid,text,text)',
    'ops_standby_job(uuid,uuid,uuid,integer,integer,uuid,text,text)',
    'ops_refund_job(uuid,integer,text,text,uuid,text,boolean)',
    'ops_cancel_job(uuid,text,text,uuid,text,boolean)',
    'ops_adjust_price(uuid,integer,uuid,text,text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end;
$$;
revoke execute on function app.audit_job(public.jobs,uuid,text,jsonb,text,text) from public, anon, authenticated;
revoke execute on function app.refund_job(public.jobs,integer,text,text,uuid,text,boolean) from public, anon, authenticated;
revoke execute on function app.require_staff(uuid) from public, anon, authenticated;
grant execute on function app.audit_job(public.jobs,uuid,text,jsonb,text,text) to service_role;
grant execute on function app.refund_job(public.jobs,integer,text,text,uuid,text,boolean) to service_role;
grant execute on function app.require_staff(uuid) to service_role;
