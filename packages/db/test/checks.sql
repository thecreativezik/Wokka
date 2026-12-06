-- Behavioural checks for the schema: state machine, ledger and RLS.
-- Runs as superuser; switches to anon/authenticated with Supabase-style JWT claims.
\set ON_ERROR_STOP 1
\set QUIET 1

create function pg_temp.expect_error(p_sql text, p_like text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected an error like "%" from: %', p_like, p_sql;
exception when others then
  if sqlerrm not like p_like then
    raise exception 'wrong error for %: got "%", wanted like "%"', p_sql, sqlerrm, p_like;
  end if;
end $$;
grant execute on function pg_temp.expect_error(text, text) to anon, authenticated;

-- ---------- seed ----------
do $$ begin
  assert (select count(*) from public.zones where enabled) = 5, 'five launch zones enabled';
  assert (select count(*) from public.service_categories where enabled) = 2, 'cleaning and laundry enabled';
  assert (select count(*) from public.rate_items) = 11, 'starter rate items';
  assert (select count(*) from public.commission_rules where valid_to is null) = 3, 'three open commission rules';
  assert (select count(*) from public.ledger_accounts) = 9, 'ledger accounts';
end $$;

-- ---------- fixtures ----------
insert into auth.users (id, phone) values
  ('00000000-0000-0000-0000-0000000000a1', '233200000001'),  -- ops
  ('00000000-0000-0000-0000-0000000000b1', '233200000002'),  -- business owner
  ('00000000-0000-0000-0000-0000000000c1', '233200000003'),  -- stranger
  ('00000000-0000-0000-0000-0000000000d1', '233200000004');  -- tasker
update public.profiles set is_ops = true where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set full_name = 'Ama Tasker' where id = '00000000-0000-0000-0000-0000000000d1';
insert into public.taskers (id, user_id, status)
values ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1', 'active');

do $$ begin
  assert (select phone from public.profiles where id = '00000000-0000-0000-0000-0000000000b1') = '+233200000002',
    'profile created with + phone';
end $$;

-- ---------- owner creates a business and a site through RLS ----------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into public.businesses (id, name, created_by)
values ('00000000-0000-0000-0000-00000000b001', 'Osu Short Lets', '00000000-0000-0000-0000-0000000000b1')
returning id \gset
insert into public.sites (id, business_id, name, zone_id)
select '00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000b001', 'Unit 3', id
from public.zones where code = 'osu';
do $$ begin
  assert (select role from public.business_members
          where business_id = '00000000-0000-0000-0000-00000000b001'
            and user_id = '00000000-0000-0000-0000-0000000000b1') = 'owner', 'creator became owner';
  perform pg_temp.expect_error($q$update public.profiles set is_ops = true$q$, 'permission denied%');
  perform pg_temp.expect_error($q$select public.transition_job('00000000-0000-0000-0000-00000000b003', 'paid', 'customer')$q$, 'permission denied%');
  assert (select count(*) from public.commission_rules) = 0, 'commission rules hidden from non-ops';
end $$;
commit;

-- ---------- stranger cannot touch the business ----------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.businesses) = 0, 'stranger sees no businesses';
  assert (select count(*) from public.sites) = 0, 'stranger sees no sites';
  perform pg_temp.expect_error(
    $q$insert into public.sites (business_id, name) values ('00000000-0000-0000-0000-00000000b001', 'Hijack')$q$,
    '%row-level security%');
  perform pg_temp.expect_error(
    $q$insert into public.businesses (name, created_by) values ('Fake', '00000000-0000-0000-0000-0000000000b1')$q$,
    '%row-level security%');
end $$;
commit;

-- ---------- API (service role) creates a quoted job ----------
insert into public.jobs (id, source, customer_user_id, business_id, site_id, category_id, zone_id,
  scheduled_start, status, price_pesewas, commission_pesewas, tasker_payout_pesewas, rate_card_id)
select '00000000-0000-0000-0000-00000000b003', 'web', '00000000-0000-0000-0000-0000000000b1',
  '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000b002',
  (select id from public.service_categories where code = 'cleaning_regular'),
  (select id from public.zones where code = 'osu'),
  now() + interval '1 day', 'quoted', 18000, 3150, 14850,
  (select id from public.rate_cards where status = 'active');

do $$ begin
  perform pg_temp.expect_error(
    $q$insert into public.jobs (source, customer_user_id, site_id, category_id, zone_id, scheduled_start, status, price_pesewas)
       select 'web', customer_user_id, site_id, category_id, zone_id, scheduled_start, 'paid', 100 from public.jobs limit 1$q$,
    'a job must start as%');
  perform pg_temp.expect_error(
    $q$update public.jobs set price_pesewas = 1 where id = '00000000-0000-0000-0000-00000000b003'$q$,
    '%violates check constraint%');
  perform public.transition_job('00000000-0000-0000-0000-00000000b003', 'paid', 'system', null, 'payment webhook');
  perform pg_temp.expect_error(
    $q$select public.transition_job('00000000-0000-0000-0000-00000000b003', 'paid_out', 'ops')$q$,
    '%cannot go from paid to paid_out%');
  update public.jobs set assigned_tasker_id = '00000000-0000-0000-0000-0000000000d2'
    where id = '00000000-0000-0000-0000-00000000b003';
  perform public.transition_job('00000000-0000-0000-0000-00000000b003', 'assigned', 'tasker',
    '00000000-0000-0000-0000-0000000000d1', 'accepted offer');
  assert (select array_agg(to_status::text order by id) from public.job_events
          where job_id = '00000000-0000-0000-0000-00000000b003') = array['quoted', 'paid', 'assigned'],
    'every transition logged';
  assert (select actor_kind::text || '/' || reason from public.job_events
          where job_id = '00000000-0000-0000-0000-00000000b003' and to_status = 'paid') = 'system/payment webhook',
    'actor and reason recorded';
  perform pg_temp.expect_error($q$delete from public.job_events$q$, '%append-only%');
end $$;

-- ---------- who sees the job ----------
begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.jobs) = 1, 'owner sees the job';
  assert (select count(*) from public.job_events) = 3, 'owner sees its events';
  assert (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000d1') = 'Ama Tasker',
    'owner sees the assigned tasker';
  update public.jobs set status = 'paid_out';
  assert (select status from public.jobs) = 'assigned', 'users cannot change job status directly';
end $$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.jobs) = 1, 'assigned tasker sees the job';
  assert (select count(*) from public.profiles where id = '00000000-0000-0000-0000-0000000000b1') = 1,
    'tasker sees the customer';
  assert (select count(*) from public.businesses) = 0, 'tasker does not see the business record';
end $$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.jobs) = 0, 'stranger sees no jobs';
  assert (select count(*) from public.job_events) = 0, 'stranger sees no job events';
  assert (select count(*) from public.profiles) = 1, 'stranger sees only their own profile';
end $$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.jobs) = 1, 'ops sees every job';
  assert (select count(*) from public.commission_rules) = 3, 'ops sees commission rules';
  assert (select count(*) from public.zones) = 8, 'ops sees disabled zones';
end $$;
commit;

begin;
set local role anon;
do $$ begin
  assert (select count(*) from public.zones) = 8, 'zones are public, enabled or not';
  assert (select count(*) from public.rate_items) = 11, 'anon sees the active rate card';
  assert (select count(*) from public.jobs) = 0, 'anon sees no jobs';
  assert (select count(*) from public.profiles) = 0, 'anon sees no profiles';
end $$;
commit;

-- ---------- ledger ----------
insert into public.ledger_transactions (id, description, job_id)
values ('00000000-0000-0000-0000-00000000e001', 'Customer paid for WK job', '00000000-0000-0000-0000-00000000b003');
insert into public.ledger_entries (transaction_id, account_id, amount_pesewas)
select '00000000-0000-0000-0000-00000000e001', id, case code when 'processor_clearing' then 18000 else -18000 end
from public.ledger_accounts where code in ('processor_clearing', 'customer_prepayments');

do $$ begin
  perform pg_temp.expect_error($q$update public.ledger_entries set amount_pesewas = 1$q$, '%append-only%');
end $$;

begin;
insert into public.ledger_transactions (id, description) values ('00000000-0000-0000-0000-00000000e002', 'Broken');
insert into public.ledger_entries (transaction_id, account_id, amount_pesewas)
select '00000000-0000-0000-0000-00000000e002', id, 500 from public.ledger_accounts where code = 'bank';
\set ON_ERROR_STOP 0
\echo 'expecting a "does not balance" error next:'
commit;
\set ON_ERROR_STOP 1
do $$ begin
  assert not exists (select 1 from public.ledger_transactions where id = '00000000-0000-0000-0000-00000000e002'),
    'unbalanced transaction rolled back';
end $$;

-- ---------- booking ----------
do $$
declare
  v_site uuid := '00000000-0000-0000-0000-00000000b002';
  v_cat uuid := (select id from public.service_categories where code = 'cleaning_regular');
  v_zone uuid := (select id from public.zones where code = 'osu');
  v_card uuid := (select id from public.rate_cards where status = 'active');
  v_item uuid := (select id from public.rate_items where code = 'standard_room');
  v_job uuid;
begin
  v_job := public.create_job(
    '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000b001', v_site, v_cat, v_zone,
    now() + interval '2 days', v_card, 12000, now() + interval '1 hour', 'Gate code 1234', 'web', 'business_member',
    jsonb_build_array(jsonb_build_object('rate_item_id', v_item, 'description', 'Room', 'unit', 'per_room',
      'quantity', 2, 'unit_price_pesewas', 6000, 'total_pesewas', 12000)));
  assert (select status from public.jobs where id = v_job) = 'quoted', 'booked job is quoted';
  assert (select count(*) from public.job_line_items where job_id = v_job) = 1, 'line items saved';
  assert (select actor_kind::text || '/' || reason from public.job_events where job_id = v_job) = 'business_member/booked',
    'booking logged with actor';

  perform pg_temp.expect_error(format($q$select public.create_job(
    '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000b001', %L, %L, %L,
    now() + interval '2 days', %L, 99999, now(), null, 'web', 'customer',
    jsonb_build_array(jsonb_build_object('rate_item_id', %L, 'description', 'Room', 'unit', 'per_room',
      'quantity', 2, 'unit_price_pesewas', 6000, 'total_pesewas', 12000)))$q$, v_site, v_cat, v_zone, v_card, v_item),
    '%line items total%');
  perform pg_temp.expect_error(format($q$select public.create_job(
    '00000000-0000-0000-0000-0000000000c1', null, %L, %L, %L, now() + interval '2 days', %L, 12000, now(), null,
    'web', 'customer', '[{}]'::jsonb)$q$, v_site, v_cat, v_zone, v_card),
    '%does not belong to business%');
end $$;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  perform pg_temp.expect_error($q$select public.create_job(null, null, null, null, null, null, null, null, null, null, null, null, null)$q$,
    'permission denied%');
end $$;
commit;

-- ---------- payments ----------
do $$
declare
  v_job uuid := (select id from public.jobs where customer_notes = 'Gate code 1234');
  v_pay public.payments;
begin
  insert into public.payments (job_id, business_id, payer_user_id, provider_reference, method, amount_pesewas)
  values (v_job, '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-0000000000b1', 'ref-ok', 'mobile_money', 12000),
         (v_job, '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-0000000000b1', 'ref-late', 'mobile_money', 12000),
         (v_job, '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-0000000000b1', 'ref-fail', 'mobile_money', 12000);

  v_pay := public.apply_payment_result('ref-fail', 'failed', 12000, null, null, 'Declined', '{}');
  assert v_pay.status = 'failed' and v_pay.failure_reason = 'Declined', 'failure recorded';
  assert (select status from public.jobs where id = v_job) = 'quoted', 'failure leaves the job quoted';

  v_pay := public.apply_payment_result('ref-ok', 'succeeded', 12000, 234, now(), null, '{"id":1}');
  assert v_pay.status = 'succeeded' and not v_pay.needs_review, 'success recorded';
  assert (select status from public.jobs where id = v_job) = 'paid', 'job moved to paid';
  assert (select reason from public.job_events where job_id = v_job and to_status = 'paid') = 'payment received', 'logged';
  assert (select sum(e.amount_pesewas) from public.ledger_entries e
          join public.ledger_accounts a on a.id = e.account_id
          join public.ledger_transactions t on t.id = e.transaction_id
          where a.code = 'customer_prepayments' and t.payment_id = v_pay.id) = -12000, 'prepayment credited';
  assert (select sum(e.amount_pesewas) from public.ledger_entries e
          join public.ledger_accounts a on a.id = e.account_id
          join public.ledger_transactions t on t.id = e.transaction_id
          where a.code = 'processor_fees' and t.payment_id = v_pay.id) = 234, 'fee expensed';

  -- Retried webhook: no second ledger posting.
  v_pay := public.apply_payment_result('ref-ok', 'succeeded', 12000, 234, now(), null, '{}');
  assert (select count(*) from public.ledger_transactions where payment_id = v_pay.id) = 1, 'idempotent';

  -- A second payment for an already-paid job is kept but flagged for a refund.
  v_pay := public.apply_payment_result('ref-late', 'succeeded', 12000, 234, now(), null, '{}');
  assert v_pay.needs_review and v_pay.review_reason like '%while the job was paid%', 'double payment flagged';
end $$;

\echo 'ALL CHECKS PASSED'
