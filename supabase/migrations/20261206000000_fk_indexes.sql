-- Cover every foreign key with an index (Supabase advisor 0001_unindexed_foreign_keys).
-- Keeps joins and ON DELETE checks fast as tables grow.
create index business_members_invited_by_idx on public.business_members (invited_by);
create index businesses_created_by_idx on public.businesses (created_by);
create index job_events_actor_user_id_idx on public.job_events (actor_user_id);
create index job_line_items_rate_item_id_idx on public.job_line_items (rate_item_id);
create index jobs_category_id_idx on public.jobs (category_id);
create index jobs_commission_rule_id_idx on public.jobs (commission_rule_id);
create index jobs_created_by_idx on public.jobs (created_by);
create index jobs_rate_card_id_idx on public.jobs (rate_card_id);
create index jobs_site_id_idx on public.jobs (site_id);
create index jobs_zone_id_idx on public.jobs (zone_id);
create index ledger_entries_party_agency_id_idx on public.ledger_entries (party_agency_id);
create index ledger_entries_party_business_id_idx on public.ledger_entries (party_business_id);
create index ledger_entries_party_tasker_id_idx on public.ledger_entries (party_tasker_id);
create index ledger_entries_party_user_id_idx on public.ledger_entries (party_user_id);
create index ledger_transactions_payment_id_idx on public.ledger_transactions (payment_id);
create index ledger_transactions_payout_id_idx on public.ledger_transactions (payout_id);
create index rate_items_category_id_idx on public.rate_items (category_id);
create index rate_items_zone_id_idx on public.rate_items (zone_id);
create index sites_zone_id_idx on public.sites (zone_id);
create index tasker_skills_category_id_idx on public.tasker_skills (category_id);
create index tasker_zones_zone_id_idx on public.tasker_zones (zone_id);
