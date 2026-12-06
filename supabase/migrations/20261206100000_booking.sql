-- Booking: create a job and its priced line items in one transaction.
-- Called by apps/api with the service role after packages/core has priced the job.

create function public.create_job(
  p_customer_user_id uuid,
  p_business_id uuid,
  p_site_id uuid,
  p_category_id uuid,
  p_zone_id uuid,
  p_scheduled_start timestamptz,
  p_rate_card_id uuid,
  p_price_pesewas integer,
  p_quote_expires_at timestamptz,
  p_customer_notes text,
  p_source public.channel_kind,
  p_actor_kind public.actor_kind,
  p_lines jsonb
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_job_id uuid;
  v_site public.sites;
  v_lines_total bigint;
begin
  select * into v_site from public.sites where id = p_site_id and archived_at is null;
  if not found then
    raise exception 'site % not found', p_site_id using errcode = 'no_data_found';
  end if;
  if v_site.business_id is distinct from p_business_id then
    raise exception 'site % does not belong to business %', p_site_id, p_business_id
      using errcode = 'check_violation';
  end if;
  if v_site.business_id is null and v_site.owner_user_id <> p_customer_user_id then
    raise exception 'site % does not belong to this customer', p_site_id using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'a job needs at least one line item' using errcode = 'check_violation';
  end if;

  perform set_config('wokka.actor_kind', p_actor_kind::text, true);
  perform set_config('wokka.actor_user_id', p_customer_user_id::text, true);
  perform set_config('wokka.reason', 'booked', true);

  insert into public.jobs (
    status, source, customer_user_id, business_id, site_id, category_id, zone_id,
    scheduled_start, rate_card_id, price_pesewas, quote_expires_at, customer_notes, created_by
  ) values (
    'quoted', p_source, p_customer_user_id, p_business_id, p_site_id, p_category_id, p_zone_id,
    p_scheduled_start, p_rate_card_id, p_price_pesewas, p_quote_expires_at, p_customer_notes,
    p_customer_user_id
  ) returning id into v_job_id;

  insert into public.job_line_items
    (job_id, rate_item_id, description, unit, quantity, unit_price_pesewas, total_pesewas, sort_order)
  select v_job_id,
         (l ->> 'rate_item_id')::uuid,
         l ->> 'description',
         (l ->> 'unit')::public.pricing_unit,
         (l ->> 'quantity')::numeric,
         (l ->> 'unit_price_pesewas')::integer,
         (l ->> 'total_pesewas')::integer,
         (t.ord - 1)::integer
  from jsonb_array_elements(p_lines) with ordinality as t(l, ord);

  select coalesce(sum(total_pesewas), 0) into v_lines_total
  from public.job_line_items where job_id = v_job_id;
  if v_lines_total <> p_price_pesewas then
    raise exception 'line items total % but the price is %', v_lines_total, p_price_pesewas
      using errcode = 'check_violation';
  end if;

  perform set_config('wokka.actor_kind', '', true);
  perform set_config('wokka.actor_user_id', '', true);
  perform set_config('wokka.reason', '', true);
  return v_job_id;
end;
$$;
revoke execute on function public.create_job from public, anon, authenticated;
grant execute on function public.create_job to service_role;

-- Zones and categories are public information (disabled ones included, e.g. "coming soon").
-- Keeping them readable also keeps old jobs readable after a category is switched off.
drop policy zones_select on public.zones;
create policy zones_select on public.zones for select to anon, authenticated using (true);
drop policy service_categories_select on public.service_categories;
create policy service_categories_select on public.service_categories for select to anon, authenticated
  using (true);
