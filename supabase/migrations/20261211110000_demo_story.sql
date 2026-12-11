-- Demo history: create a job and play its life step by step with the clock pinned to each
-- step's time, through the same lifecycle functions real jobs use. Jobs it creates are flagged
-- is_demo. Service role only; the API only calls it in demo mode.

create function public.demo_create_job_story(p_job jsonb, p_lines jsonb, p_steps jsonb)
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_job uuid;
  v_step jsonb;
  v_at timestamptz;
  v_price integer := (p_job ->> 'price')::integer;
  v_business uuid := nullif(p_job ->> 'business_id', '')::uuid;
  v_payer uuid := (p_job ->> 'customer_user_id')::uuid;
  v_ref text;
  v_photos text[];
begin
  perform set_config('wokka.at', p_job ->> 'booked_at', true);
  v_job := public.create_job(
    v_payer, v_business, (p_job ->> 'site_id')::uuid, (p_job ->> 'category_id')::uuid,
    (p_job ->> 'zone_id')::uuid, (p_job ->> 'scheduled_start')::timestamptz,
    (p_job ->> 'rate_card_id')::uuid, v_price,
    (p_job ->> 'booked_at')::timestamptz + interval '1 hour',
    p_job ->> 'customer_notes', coalesce(p_job ->> 'source', 'whatsapp')::public.channel_kind,
    coalesce(p_job ->> 'actor_kind', 'customer')::public.actor_kind, p_lines);
  update public.jobs set is_demo = true where id = v_job;

  for v_step in select value from jsonb_array_elements(coalesce(p_steps, '[]'::jsonb)) loop
    v_at := (v_step ->> 'at')::timestamptz;
    perform set_config('wokka.at', v_at::text, true);
    v_photos := array(select jsonb_array_elements_text(coalesce(v_step -> 'photos', '[]'::jsonb)));

    case v_step ->> 'do'
      when 'pay' then
        if coalesce((v_step ->> 'fail_first')::boolean, false) then
          perform set_config('wokka.at', (v_at - interval '6 minutes')::text, true);
          v_ref := 'DEMO-' || replace(gen_random_uuid()::text, '-', '');
          insert into public.payments (job_id, business_id, payer_user_id, provider_reference, method, amount_pesewas, raw)
          values (v_job, v_business, v_payer, v_ref, 'mobile_money', v_price, '{"demo": true}');
          perform set_config('wokka.at', (v_at - interval '3 minutes')::text, true);
          perform public.apply_payment_result(v_ref, 'failed', v_price, null, null,
            'Demo: prompt not approved in time', '{"demo": true}');
          perform set_config('wokka.at', v_at::text, true);
        end if;
        v_ref := 'DEMO-' || replace(gen_random_uuid()::text, '-', '');
        insert into public.payments (job_id, business_id, payer_user_id, provider_reference, method, amount_pesewas, raw)
        values (v_job, v_business, v_payer, v_ref, 'mobile_money', v_price, '{"demo": true}');
        perform public.apply_payment_result(v_ref, 'succeeded', v_price, round(v_price * 0.0195)::integer, v_at,
          'Demo: approved', '{"demo": true}');
      when 'assign' then
        perform public.assign_job(v_job, (v_step ->> 'tasker')::uuid, (v_step ->> 'rule')::uuid,
          (v_step ->> 'commission')::integer, (v_step ->> 'payout')::integer, 'ops', null, 'dispatched');
      when 'no_show' then
        perform public.replace_no_show(v_job, (v_step ->> 'standby')::uuid, (v_step ->> 'rule')::uuid,
          (v_step ->> 'commission')::integer, (v_step ->> 'payout')::integer, 'ops', null);
      when 'check_in' then
        perform public.check_in_job(v_job, v_at, null, null, null, v_photos);
      when 'complete' then
        perform public.complete_job(v_job, v_at, v_photos);
      when 'confirm' then
        perform public.confirm_job(v_job, coalesce(v_step ->> 'actor_kind', 'customer')::public.actor_kind,
          v_payer, (v_step ->> 'score')::smallint, v_step ->> 'comment', 'confirmed by customer');
      when 'auto_confirm' then
        perform public.confirm_job(v_job, 'system', null, null, null, 'auto-confirmed after 24 hours');
      when 'report' then
        perform public.report_job_issue(v_job, (v_step ->> 'kind')::public.incident_kind, v_step ->> 'description',
          coalesce(v_step ->> 'actor_kind', 'customer')::public.actor_kind, v_payer);
      when 'cancel' then
        perform app.set_actor(coalesce(v_step ->> 'actor_kind', 'customer')::public.actor_kind, v_payer, v_step ->> 'reason');
        update public.jobs set status = 'cancelled', cancel_reason = v_step ->> 'reason' where id = v_job;
        perform app.set_actor(null, null, null);
      else
        raise exception 'unknown demo step %', v_step ->> 'do' using errcode = 'invalid_parameter_value';
    end case;
  end loop;

  perform set_config('wokka.at', '', true);
  return v_job;
end;
$$;
revoke execute on function public.demo_create_job_story(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.demo_create_job_story(jsonb, jsonb, jsonb) to service_role;
