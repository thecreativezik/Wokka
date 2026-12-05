-- Row-level security. apps/api checks permissions first; these policies are the second wall,
-- applied when the API reads with a user's JWT.
-- Writes that involve money or job status are API-only (service role), so most tables have
-- select policies only. Helpers are security definer so policies don't recurse through RLS.

-- ---------- helpers ----------
create function app.is_ops() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_ops from public.profiles p where p.id = (select auth.uid())), false);
$$;

create function app.is_business_member(p_business_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
  );
$$;

create function app.is_business_admin(p_business_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_members m
    where m.business_id = p_business_id and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  );
$$;

create function app.is_agency_member(p_agency_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.agency_members m
    where m.agency_id = p_agency_id and m.user_id = (select auth.uid())
  );
$$;

create function app.my_tasker_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.taskers t where t.user_id = (select auth.uid());
$$;

-- The tasker themself, a member of their agency, or ops.
create function app.can_see_tasker(p_tasker_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.taskers t
    where t.id = p_tasker_id
      and (
        t.user_id = (select auth.uid())
        or (t.agency_id is not null and app.is_agency_member(t.agency_id))
      )
  ) or app.is_ops();
$$;

create function app.can_see_job(p_job_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.jobs j
    where j.id = p_job_id
      and (
        j.customer_user_id = (select auth.uid())
        or (j.business_id is not null and app.is_business_member(j.business_id))
        or (j.assigned_tasker_id is not null and app.can_see_tasker(j.assigned_tasker_id))
      )
  ) or app.is_ops();
$$;

-- Profiles are visible to: the user, ops, people sharing a business or agency with them,
-- and the two sides of a job (customer sees the assigned tasker, tasker sees the customer).
create function app.can_see_profile(p_user_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user_id = (select auth.uid())
    or app.is_ops()
    or exists (
      select 1 from public.business_members a
      join public.business_members b on b.business_id = a.business_id
      where a.user_id = (select auth.uid()) and b.user_id = p_user_id
    )
    or exists (
      select 1 from public.agency_members a
      join public.taskers t on t.agency_id = a.agency_id
      where a.user_id = (select auth.uid()) and t.user_id = p_user_id
    )
    or exists (
      select 1 from public.jobs j
      join public.taskers t on t.id = j.assigned_tasker_id
      where (t.user_id = p_user_id and app.can_see_job(j.id))
         or (j.customer_user_id = p_user_id and t.user_id = (select auth.uid()))
    );
$$;

revoke execute on all functions in schema app from public;
-- anon needs these too: the public catalogue policies call app.is_ops() (false for anon).
grant execute on all functions in schema app to anon, authenticated, service_role;

-- ---------- identity ----------
create policy profiles_select on public.profiles for select to authenticated
  using (app.can_see_profile(id));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Users may only change their own name and photo; phone and is_ops are service-role only.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, photo_url) on public.profiles to authenticated;

create policy channel_identities_select on public.channel_identities for select to authenticated
  using (user_id = (select auth.uid()) or (select app.is_ops()));

-- ---------- catalogue: enabled items are public ----------
create policy zones_select on public.zones for select to anon, authenticated
  using (enabled or (select app.is_ops()));
create policy service_categories_select on public.service_categories for select to anon, authenticated
  using (enabled or (select app.is_ops()));
create policy rate_cards_select on public.rate_cards for select to anon, authenticated
  using (status = 'active' or (select app.is_ops()));
create policy rate_items_select on public.rate_items for select to anon, authenticated
  using (
    exists (select 1 from public.rate_cards c where c.id = rate_card_id and c.status = 'active')
    or (select app.is_ops())
  );
create policy commission_rules_select on public.commission_rules for select to authenticated
  using ((select app.is_ops()));

-- ---------- businesses ----------
-- created_by is included so INSERT ... RETURNING works before the owner row exists.
create policy businesses_select on public.businesses for select to authenticated
  using (created_by = (select auth.uid()) or app.is_business_member(id) or (select app.is_ops()));
create policy businesses_insert on public.businesses for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy businesses_update on public.businesses for update to authenticated
  using (app.is_business_admin(id)) with check (app.is_business_admin(id));

create policy business_members_select on public.business_members for select to authenticated
  using (app.is_business_member(business_id) or (select app.is_ops()));

create policy sites_select on public.sites for select to authenticated
  using (
    owner_user_id = (select auth.uid())
    or (business_id is not null and app.is_business_member(business_id))
    or (select app.is_ops())
  );
create policy sites_insert on public.sites for insert to authenticated
  with check (
    owner_user_id = (select auth.uid())
    or (business_id is not null and app.is_business_member(business_id))
  );
create policy sites_update on public.sites for update to authenticated
  using (
    owner_user_id = (select auth.uid())
    or (business_id is not null and app.is_business_member(business_id))
  )
  with check (
    owner_user_id = (select auth.uid())
    or (business_id is not null and app.is_business_member(business_id))
  );

-- ---------- supply ----------
create policy agencies_select on public.agencies for select to authenticated
  using (app.is_agency_member(id) or (select app.is_ops()));
create policy agency_members_select on public.agency_members for select to authenticated
  using (app.is_agency_member(agency_id) or (select app.is_ops()));
create policy taskers_select on public.taskers for select to authenticated
  using (app.can_see_tasker(id));
create policy tasker_zones_select on public.tasker_zones for select to authenticated
  using (app.can_see_tasker(tasker_id));
create policy tasker_skills_select on public.tasker_skills for select to authenticated
  using (app.can_see_tasker(tasker_id));

-- ---------- work ----------
create policy jobs_select on public.jobs for select to authenticated
  using (
    customer_user_id = (select auth.uid())
    or (business_id is not null and app.is_business_member(business_id))
    or (assigned_tasker_id is not null and app.can_see_tasker(assigned_tasker_id))
    or (select app.is_ops())
  );
create policy job_line_items_select on public.job_line_items for select to authenticated
  using (app.can_see_job(job_id));
create policy job_events_select on public.job_events for select to authenticated
  using (app.can_see_job(job_id));

-- ---------- money ----------
create policy payments_select on public.payments for select to authenticated
  using (
    payer_user_id = (select auth.uid())
    or (business_id is not null and app.is_business_member(business_id))
    or (select app.is_ops())
  );
create policy payouts_select on public.payouts for select to authenticated
  using (
    (tasker_id is not null and app.can_see_tasker(tasker_id))
    or (agency_id is not null and app.is_agency_member(agency_id))
    or (select app.is_ops())
  );
create policy ledger_accounts_select on public.ledger_accounts for select to authenticated
  using ((select app.is_ops()));
create policy ledger_transactions_select on public.ledger_transactions for select to authenticated
  using ((select app.is_ops()));
create policy ledger_entries_select on public.ledger_entries for select to authenticated
  using ((select app.is_ops()));
