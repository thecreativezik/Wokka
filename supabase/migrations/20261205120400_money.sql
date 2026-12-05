-- Money: collections, payouts and a double-entry ledger.
-- The ledger is neutral between seller-of-record and escrow: that legal decision changes which
-- accounts are used and what they are called, not this schema.

create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded', 'partially_refunded');
create type public.payout_kind as enum ('advance', 'balance');
create type public.payout_status as enum ('pending', 'processing', 'paid', 'failed', 'reversed');
create type public.ledger_account_kind as enum ('asset', 'liability', 'revenue', 'expense');

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs (id),
  business_id uuid references public.businesses (id),
  payer_user_id uuid references public.profiles (id),
  provider text not null default 'paystack',
  provider_reference text not null unique,
  method text check (method in ('mobile_money', 'card', 'bank_transfer')),
  amount_pesewas integer not null check (amount_pesewas > 0),
  fee_pesewas integer check (fee_pesewas >= 0),
  status public.payment_status not null default 'pending',
  paid_at timestamptz,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_job_id_idx on public.payments (job_id);
create index payments_business_id_idx on public.payments (business_id);
create index payments_payer_user_id_idx on public.payments (payer_user_id);
alter table public.payments enable row level security;
create trigger payments_updated_at before update on public.payments
  for each row execute function app.set_updated_at();

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs (id),
  tasker_id uuid references public.taskers (id),
  agency_id uuid references public.agencies (id),
  kind public.payout_kind not null,
  amount_pesewas integer not null check (amount_pesewas > 0),
  fee_pesewas integer check (fee_pesewas >= 0),
  status public.payout_status not null default 'pending',
  provider text not null default 'paystack',
  provider_reference text unique,
  recipient_msisdn text,
  recipient_name text,
  failure_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(tasker_id, agency_id) = 1)
);
create index payouts_job_id_idx on public.payouts (job_id);
create index payouts_tasker_id_idx on public.payouts (tasker_id);
create index payouts_agency_id_idx on public.payouts (agency_id);
alter table public.payouts enable row level security;
create trigger payouts_updated_at before update on public.payouts
  for each row execute function app.set_updated_at();

create table public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name text not null,
  kind public.ledger_account_kind not null,
  created_at timestamptz not null default now()
);
alter table public.ledger_accounts enable row level security;

insert into public.ledger_accounts (code, name, kind) values
  ('processor_clearing',   'Collected, awaiting processor settlement', 'asset'),
  ('bank',                 'Settled cash and payout float',            'asset'),
  ('customer_prepayments', 'Paid for jobs not yet completed',          'liability'),
  ('supplier_payables',    'Owed to taskers and agencies',             'liability'),
  ('customer_credits',     'Credits owed to customers',                'liability'),
  ('protection_fund',      'Protection fund reserve',                  'liability'),
  ('commission_revenue',   'Commission earned',                        'revenue'),
  ('processor_fees',       'Collection fees',                          'expense'),
  ('payout_fees',          'Payout transfer fees',                     'expense');

create table public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  occurred_at timestamptz not null default now(),
  description text not null,
  job_id uuid references public.jobs (id),
  payment_id uuid references public.payments (id),
  payout_id uuid references public.payouts (id),
  created_at timestamptz not null default now()
);
create index ledger_transactions_job_id_idx on public.ledger_transactions (job_id);
alter table public.ledger_transactions enable row level security;

-- Positive amount = debit, negative = credit. Each transaction must sum to zero.
create table public.ledger_entries (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.ledger_transactions (id),
  account_id uuid not null references public.ledger_accounts (id),
  amount_pesewas bigint not null check (amount_pesewas <> 0),
  party_tasker_id uuid references public.taskers (id),
  party_agency_id uuid references public.agencies (id),
  party_business_id uuid references public.businesses (id),
  party_user_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index ledger_entries_transaction_id_idx on public.ledger_entries (transaction_id);
create index ledger_entries_account_id_idx on public.ledger_entries (account_id);
alter table public.ledger_entries enable row level security;

create function app.check_ledger_balanced() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_sum bigint;
begin
  select coalesce(sum(amount_pesewas), 0) into v_sum
  from public.ledger_entries where transaction_id = new.transaction_id;
  if v_sum <> 0 then
    raise exception 'ledger transaction % does not balance (off by % pesewas)', new.transaction_id, v_sum
      using errcode = 'check_violation';
  end if;
  return null;
end;
$$;
create constraint trigger ledger_entries_balanced after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function app.check_ledger_balanced();

-- The ledger is append-only: corrections are new reversing transactions.
create trigger ledger_entries_append_only before update or delete on public.ledger_entries
  for each row execute function app.forbid_change();
create trigger ledger_transactions_append_only before update or delete on public.ledger_transactions
  for each row execute function app.forbid_change();
