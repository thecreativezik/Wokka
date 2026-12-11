-- Console read helpers that must aggregate in the database (the API's row cap is 1000).

-- Every ledger account's balance in signed pesewas (debits positive). Always sums to zero.
create function public.ops_ledger_balances()
returns table (code text, name text, kind public.ledger_account_kind, balance_pesewas bigint)
language sql stable set search_path = '' as $$
  select a.code, a.name, a.kind, coalesce(sum(e.amount_pesewas), 0)::bigint
  from public.ledger_accounts a
  left join public.ledger_entries e on e.account_id = a.id
  group by a.id
  order by a.code;
$$;
revoke execute on function public.ops_ledger_balances() from public, anon, authenticated;
grant execute on function public.ops_ledger_balances() to service_role;
