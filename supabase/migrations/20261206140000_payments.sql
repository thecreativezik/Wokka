-- Payment results: one function applies a provider's verdict to a payment, posts the ledger
-- entries and moves the job to paid, all in one transaction. Safe to call more than once for the
-- same reference (webhook retries, polling and the webhook racing each other).

alter table public.payments
  add column display_text text,
  add column next_action text check (next_action in ('approve_on_phone', 'enter_otp')),
  add column failure_reason text,
  add column needs_review boolean not null default false,
  add column review_reason text;
comment on column public.payments.needs_review is
  'Money arrived but could not be applied cleanly (amount mismatch, job cancelled or already paid). Ops must refund or reconcile.';
create index payments_needs_review_idx on public.payments (needs_review) where needs_review;
create index payments_job_pending_idx on public.payments (job_id, created_at) where status = 'pending';

create function public.apply_payment_result(
  p_reference text,
  p_status public.payment_status,
  p_amount_pesewas integer,
  p_fee_pesewas integer,
  p_paid_at timestamptz,
  p_message text,
  p_raw jsonb
) returns public.payments
language plpgsql set search_path = '' as $$
declare
  v_payment public.payments;
  v_job public.jobs;
  v_tx uuid;
  v_fee integer := coalesce(p_fee_pesewas, 0);
  v_review text;
begin
  select * into v_payment from public.payments where provider_reference = p_reference for update;
  if not found then
    raise exception 'payment % not found', p_reference using errcode = 'no_data_found';
  end if;

  -- Final states are final. Repeated success or failure notices change nothing.
  if v_payment.status <> 'pending' then
    return v_payment;
  end if;

  if p_status = 'pending' then
    return v_payment;
  end if;

  if p_status <> 'succeeded' then
    update public.payments
       set status = p_status, failure_reason = p_message, raw = p_raw, next_action = null
     where id = v_payment.id
    returning * into v_payment;
    return v_payment;
  end if;

  -- Money arrived: record it before anything else can go wrong.
  insert into public.ledger_transactions (description, job_id, payment_id, occurred_at)
  values ('Customer payment ' || p_reference, v_payment.job_id, v_payment.id, coalesce(p_paid_at, now()))
  returning id into v_tx;
  insert into public.ledger_entries (transaction_id, account_id, amount_pesewas, party_business_id, party_user_id)
  select v_tx, a.id, e.amount, e.business_id, e.user_id
  from (values
    ('processor_clearing',   (p_amount_pesewas - v_fee)::bigint, null::uuid, null::uuid),
    ('processor_fees',       v_fee::bigint,                     null::uuid, null::uuid),
    ('customer_prepayments', (-p_amount_pesewas)::bigint,       v_payment.business_id, v_payment.payer_user_id)
  ) as e(code, amount, business_id, user_id)
  join public.ledger_accounts a on a.code = e.code
  where e.amount <> 0;

  if v_payment.job_id is not null then
    select * into v_job from public.jobs where id = v_payment.job_id for update;
    if p_amount_pesewas <> v_payment.amount_pesewas or p_amount_pesewas <> v_job.price_pesewas then
      v_review := format('paid %s pesewas, expected %s', p_amount_pesewas, v_job.price_pesewas);
    elsif v_job.status <> 'quoted' then
      v_review := format('payment arrived while the job was %s', v_job.status);
    else
      perform set_config('wokka.actor_kind', 'system', true);
      perform set_config('wokka.actor_user_id', coalesce(v_payment.payer_user_id::text, ''), true);
      perform set_config('wokka.reason', 'payment received', true);
      update public.jobs set status = 'paid' where id = v_job.id;
      perform set_config('wokka.actor_kind', '', true);
      perform set_config('wokka.actor_user_id', '', true);
      perform set_config('wokka.reason', '', true);
    end if;
  end if;

  update public.payments
     set status = 'succeeded',
         paid_at = coalesce(p_paid_at, now()),
         fee_pesewas = v_fee,
         raw = p_raw,
         next_action = null,
         needs_review = v_review is not null,
         review_reason = v_review
   where id = v_payment.id
  returning * into v_payment;
  return v_payment;
end;
$$;
revoke execute on function public.apply_payment_result from public, anon, authenticated;
grant execute on function public.apply_payment_result to service_role;
