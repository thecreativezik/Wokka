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

-- ---------- lifecycle ----------
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000d3', '233200000005');
insert into public.taskers (id, user_id, status)
values ('00000000-0000-0000-0000-0000000000d4', '00000000-0000-0000-0000-0000000000d3', 'active');

do $$
declare
  v_job uuid := (select id from public.jobs where customer_notes = 'Gate code 1234');  -- paid above
  v_rule uuid := (select id from public.commission_rules where kind = 'one_off_individual' and valid_to is null);
  v_second uuid;
begin
  perform pg_temp.expect_error(format($q$select public.assign_job(%L, '00000000-0000-0000-0000-0000000000d2', %L, 1, 1, 'ops', null, 'x')$q$, v_job, v_rule),
    '%does not equal price%');
  perform public.assign_job(v_job, '00000000-0000-0000-0000-0000000000d2', v_rule, 2100, 9900, 'ops', null, 'dispatched');
  assert (select status from public.jobs where id = v_job) = 'assigned', 'assigned';

  perform public.replace_no_show(v_job, '00000000-0000-0000-0000-0000000000d4', v_rule, 2100, 9900, 'ops', null);
  assert (select assigned_tasker_id from public.jobs where id = v_job) = '00000000-0000-0000-0000-0000000000d4', 'standby assigned';
  assert (select kind::text || '/' || status::text from public.incidents where job_id = v_job) = 'no_show/resolved', 'no-show logged';
  assert (select array_agg(reason order by id) from public.job_events where job_id = v_job and id > 0)
         @> array['tasker no-show', 'standby replacement'], 'replacement history';

  perform pg_temp.expect_error(format($q$select public.complete_job(%L, now(), null)$q$, v_job), '%expected {in_progress}%');
  perform public.check_in_job(v_job, now(), 5.6, -0.18, null, array['https://example.com/b1.jpg', 'https://example.com/b2.jpg']);
  assert (select status from public.jobs where id = v_job) = 'in_progress', 'checked in';
  assert (select actor_kind from public.job_events where job_id = v_job and to_status = 'in_progress') = 'tasker', 'tasker actor';
  perform public.complete_job(v_job, now(), array['https://example.com/a1.jpg']);
  assert (select count(*) from public.job_photos where job_id = v_job) = 3, 'photos saved';

  perform public.confirm_job(v_job, 'business_member', '00000000-0000-0000-0000-0000000000b1', 5::smallint, 'Spotless', 'confirmed by customer');
  assert (select status from public.jobs where id = v_job) = 'confirmed', 'confirmed';
  assert (select score from public.ratings where job_id = v_job) = 5, 'rated';
  assert (select amount_pesewas from public.payouts where job_id = v_job and kind = 'balance') = 9900, 'payout queued';
  assert (select completed_jobs from public.taskers where id = '00000000-0000-0000-0000-0000000000d4') = 1, 'tasker credited';

  -- A second job: reported instead of confirmed.
  v_second := public.create_job(
    '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000b002',
    (select id from public.service_categories where code = 'cleaning_regular'), (select id from public.zones where code = 'osu'),
    now() + interval '3 days', (select id from public.rate_cards where status = 'active'), 6000, now() + interval '1 hour',
    'second', 'web', 'business_member',
    jsonb_build_array(jsonb_build_object('rate_item_id', (select id from public.rate_items where code = 'standard_room'),
      'description', 'Room', 'unit', 'per_room', 'quantity', 1, 'unit_price_pesewas', 6000, 'total_pesewas', 6000)));
  perform public.transition_job(v_second, 'paid', 'system');
  perform public.assign_job(v_second, '00000000-0000-0000-0000-0000000000d2', v_rule, 1050, 4950, 'ops', null, 'dispatched');
  perform public.check_in_job(v_second, now(), null, null, null, null);
  perform public.complete_job(v_second, now(), null);
  perform public.report_job_issue(v_second, 'quality', 'Kitchen floor was left sticky.', 'business_member', '00000000-0000-0000-0000-0000000000b1');
  assert (select status from public.jobs where id = v_second) = 'disputed', 'disputed';
  assert (select status from public.incidents where job_id = v_second) = 'open', 'incident open';
  assert not exists (select 1 from public.payouts where job_id = v_second), 'payout held';
end $$;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.job_photos) = 3, 'owner sees job photos';
  assert (select count(*) from public.incidents) = 2, 'owner sees incidents';
  assert (select count(*) from public.ratings) = 1, 'owner sees ratings';
  perform pg_temp.expect_error($q$select public.confirm_job(null, null, null, null, null, null)$q$, 'permission denied%');
end $$;
commit;

begin;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
do $$ begin
  assert (select count(*) from public.job_photos) = 0, 'stranger sees no photos';
  assert (select count(*) from public.incidents) = 0, 'stranger sees no incidents';
end $$;
commit;

-- ---------- ops foundation ----------
do $$
declare
  v_set public.settings;
  v_job uuid;
  v_rule uuid := (select id from public.commission_rules where kind = 'one_off_individual' and valid_to is null);
  v_t0 timestamptz := '2026-11-20 08:00:00+00';
begin
  perform public.ops_set_staff('00000000-0000-0000-0000-0000000000a1', 'super_admin', 'active', null, 'bootstrap', null);
  assert (select role from public.staff_members where user_id = '00000000-0000-0000-0000-0000000000a1') = 'super_admin', 'staff added';
  assert (select action from public.audit_log where entity_type = 'staff') = 'staff.add', 'staff change audited';
  v_set := public.ops_update_setting('quote.hold_minutes', '45', 1, '00000000-0000-0000-0000-0000000000a1', 'decided', 'pilot');
  assert v_set.version = 2 and not v_set.placeholder, 'setting versioned';
  assert (select changes -> 0 ->> 'after' from public.audit_log where entity_id = 'quote.hold_minutes') = '45', 'audited';
  assert (select audit_id from public.settings_versions where key = 'quote.hold_minutes' and version = 2) is not null, 'history linked to audit';
  perform pg_temp.expect_error($q$select public.ops_update_setting('quote.hold_minutes', '30', 1, null, null, null)$q$, '%changed since you loaded it%');
  perform pg_temp.expect_error($q$delete from public.audit_log$q$, '%append-only%');

  -- Demo story with a pinned clock.
  v_job := public.demo_create_job_story(
    jsonb_build_object('customer_user_id', '00000000-0000-0000-0000-0000000000b1', 'business_id', '00000000-0000-0000-0000-00000000b001',
      'site_id', '00000000-0000-0000-0000-00000000b002', 'category_id', (select id from public.service_categories where code = 'cleaning_regular'),
      'zone_id', (select id from public.zones where code = 'osu'), 'scheduled_start', '2026-11-21 09:00:00+00',
      'rate_card_id', (select id from public.rate_cards where status = 'active'), 'price', 6000, 'booked_at', v_t0, 'actor_kind', 'business_member'),
    jsonb_build_array(jsonb_build_object('rate_item_id', (select id from public.rate_items where code = 'standard_room'),
      'description', 'Room', 'unit', 'per_room', 'quantity', 1, 'unit_price_pesewas', 6000, 'total_pesewas', 6000)),
    jsonb_build_array(
      jsonb_build_object('do', 'pay', 'at', v_t0 + interval '10 minutes', 'fail_first', true),
      jsonb_build_object('do', 'assign', 'at', v_t0 + interval '30 minutes', 'tasker', '00000000-0000-0000-0000-0000000000d2', 'rule', v_rule, 'commission', 1050, 'payout', 4950),
      jsonb_build_object('do', 'check_in', 'at', '2026-11-21 08:58:00+00', 'photos', jsonb_build_array('https://example.com/b.jpg')),
      jsonb_build_object('do', 'complete', 'at', '2026-11-21 11:30:00+00'),
      jsonb_build_object('do', 'confirm', 'at', '2026-11-21 12:05:00+00', 'score', 4, 'actor_kind', 'business_member')));
  assert (select is_demo and status = 'confirmed' from public.jobs where id = v_job), 'demo job confirmed';
  assert (select min(created_at) from public.job_events where job_id = v_job) = v_t0, 'booking stamped with the story time';
  assert (select created_at from public.job_events where job_id = v_job and to_status = 'confirmed') = '2026-11-21 12:05:00+00', 'confirm stamped';
  assert (select array_agg(status::text order by created_at) from public.payments where job_id = v_job) = array['failed', 'succeeded'], 'failed then paid';
  assert (select occurred_at from public.ledger_transactions where job_id = v_job) = v_t0 + interval '10 minutes', 'ledger dated';
  assert (select created_at from public.payouts where job_id = v_job) = '2026-11-21 12:05:00+00', 'payout dated';
  assert app.now() > '2026-12-01', 'clock released after the story';
end $$;

-- ---------- ops functions as the API calls them (service role, not superuser) ----------
begin;
set local role service_role;
do $$
declare v_set public.settings;
begin
  perform public.ops_set_staff('00000000-0000-0000-0000-0000000000c1', 'support', 'active', '00000000-0000-0000-0000-0000000000a1', 'test', null);
  v_set := public.ops_update_setting('strikes.suspend_at', '4', null, '00000000-0000-0000-0000-0000000000a1', 'decided', null);
  assert v_set.value = '4'::jsonb, 'service role can change settings';
end $$;
rollback;

-- ---------- console job actions (service role, as the API calls them) ----------
begin;
-- A second active tasker for reassign and standby.
insert into auth.users (id, phone) values ('00000000-0000-0000-0000-0000000000e1', '233200000009');
insert into public.taskers (id, user_id, status)
values ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e1', 'active');
update public.profiles set full_name = 'Kojo Standby' where id = '00000000-0000-0000-0000-0000000000e1';
set local role service_role;
do $$
declare
  v_staff uuid := '00000000-0000-0000-0000-0000000000a1';
  v_rule uuid := (select id from public.commission_rules where kind = 'one_off_individual' and valid_to is null);
  v_paid uuid; v_done uuid; v_audit bigint; v_again bigint;
  v_story jsonb := jsonb_build_object('customer_user_id', '00000000-0000-0000-0000-0000000000b1',
    'business_id', '00000000-0000-0000-0000-00000000b001', 'site_id', '00000000-0000-0000-0000-00000000b002',
    'category_id', (select id from public.service_categories where code = 'cleaning_regular'),
    'zone_id', (select id from public.zones where code = 'osu'), 'scheduled_start', '2026-12-21 09:00:00+00',
    'rate_card_id', (select id from public.rate_cards where status = 'active'), 'price', 6000,
    'booked_at', '2026-12-10 08:00:00+00', 'actor_kind', 'business_member');
  v_lines jsonb := jsonb_build_array(jsonb_build_object('rate_item_id', (select id from public.rate_items where code = 'standard_room'),
    'description', 'Room', 'unit', 'per_room', 'quantity', 1, 'unit_price_pesewas', 6000, 'total_pesewas', 6000));
begin
  v_paid := public.demo_create_job_story(v_story, v_lines,
    jsonb_build_array(jsonb_build_object('do', 'pay', 'at', '2026-12-10 08:10:00+00')));
  -- assign, then reassign, then standby: each audited with the tasker change.
  perform public.ops_assign_job(v_paid, '00000000-0000-0000-0000-0000000000d2', v_rule, 1050, 4950, v_staff, 'dispatch', null);
  assert (select status from public.jobs where id = v_paid) = 'assigned', 'assigned';
  perform public.ops_assign_job(v_paid, '00000000-0000-0000-0000-0000000000e2', v_rule, 1050, 4950, v_staff, 'better_fit', 'closer');
  assert (select assigned_tasker_id from public.jobs where id = v_paid) = '00000000-0000-0000-0000-0000000000e2', 'reassigned';
  assert (select changes -> 0 ->> 'before' from public.audit_log where entity_id = v_paid::text and action = 'job.reassign') = 'Ama Tasker', 'reassign diff';
  assert (select simulated from public.audit_log where entity_id = v_paid::text and action = 'job.reassign'), 'demo job audit is simulated';
  perform pg_temp.expect_error(format($q$select public.ops_assign_job(%L, '00000000-0000-0000-0000-0000000000e2', %L, 1050, 4950, %L, 'x', null)$q$, v_paid, v_rule, v_staff), '%already assigned%');
  perform public.ops_standby_job(v_paid, '00000000-0000-0000-0000-0000000000d2', v_rule, 1050, 4950, v_staff, 'no_show', null);
  assert (select count(*) from public.incidents where job_id = v_paid and kind = 'no_show') = 1, 'no-show logged';

  -- Cancelling a paid job refunds it in full, balanced in the ledger.
  perform public.ops_cancel_job(v_paid, 'customer_request', 'guest left early', v_staff, 'cancel-1', true);
  assert (select status from public.jobs where id = v_paid) = 'cancelled', 'cancelled';
  assert (select sum(amount_pesewas) from public.refunds where job_id = v_paid) = 6000, 'refunded in full';
  assert (select status from public.payments where job_id = v_paid and status <> 'failed') = 'refunded', 'payment marked refunded';
  assert (select sum(e.amount_pesewas) from public.ledger_entries e join public.ledger_transactions t on t.id = e.transaction_id
          join public.ledger_accounts a on a.id = e.account_id where t.job_id = v_paid and a.code = 'customer_prepayments') = 0,
         'prepayment fully released';

  -- A partial refund after the work: tasker share clawed back pro rata; a retry is a no-op.
  v_done := public.demo_create_job_story(v_story, v_lines, jsonb_build_array(
    jsonb_build_object('do', 'pay', 'at', '2026-12-10 08:10:00+00'),
    jsonb_build_object('do', 'assign', 'at', '2026-12-10 08:30:00+00', 'tasker', '00000000-0000-0000-0000-0000000000d2', 'rule', v_rule, 'commission', 1050, 'payout', 4950),
    jsonb_build_object('do', 'check_in', 'at', '2026-12-21 08:58:00+00'),
    jsonb_build_object('do', 'complete', 'at', '2026-12-21 11:00:00+00')));
  v_audit := public.ops_refund_job(v_done, 2000, 'quality', 'missed the balcony', v_staff, 'refund-1', true);
  v_again := public.ops_refund_job(v_done, 2000, 'quality', 'missed the balcony', v_staff, 'refund-1', true);
  assert v_audit = v_again, 'idempotent refund returns the same audit entry';
  assert (select count(*) from public.refunds where job_id = v_done) = 1, 'refunded once';
  assert (select from_tasker_pesewas from public.refunds where job_id = v_done) = 1650, 'tasker share 4950/6000 of 2000';
  assert (select status from public.payments where job_id = v_done and status <> 'failed') = 'partially_refunded', 'partial';
  perform pg_temp.expect_error(format($q$select public.ops_refund_job(%L, 5000, 'quality', null, %L, 'refund-2', true)$q$, v_done, v_staff), '%more than the%');
  perform pg_temp.expect_error(format($q$select public.ops_cancel_job(%L, 'other', null, %L, 'c2', true)$q$, v_done, v_staff), '%expected%');
  perform pg_temp.expect_error(format($q$select public.ops_adjust_price(%L, 7000, %L, 'x', null)$q$, v_done, v_staff), '%expected%');

  -- Notes are append-only and staff-only.
  perform public.ops_add_job_note(v_done, 'Called Ama at 06:55, no answer', v_staff);
  assert (select body from public.job_notes where job_id = v_done) = 'Called Ama at 06:55, no answer', 'note saved';
  perform pg_temp.expect_error(format($q$select public.ops_add_job_note(%L, 'hi', '00000000-0000-0000-0000-0000000000b1')$q$, v_done), '%not an active staff member%');
  perform pg_temp.expect_error($q$delete from public.job_notes$q$, '%append-only%');
end $$;
rollback;

-- ---------- console reads ----------
do $$ begin
  assert (select sum(balance_pesewas) from public.ops_ledger_balances()) = 0, 'ledger balances sum to zero';
  assert (select count(*) from public.ops_ledger_balances()) = (select count(*) from public.ledger_accounts), 'every account listed';
end $$;

\echo 'ALL CHECKS PASSED'
