-- ===========================================================================
-- Casino Boula — schéma Supabase
-- À exécuter dans le SQL Editor du projet Supabase.
-- ===========================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Profils
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  phone text,
  display_name text,
  country text default 'CG',
  currency text default 'XAF',
  kyc_status text default 'none',
  self_excluded boolean default false,
  is_admin boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Wallets (solde en unités entières de la devise)
-- ---------------------------------------------------------------------------
create table if not exists public.wallets (
  user_id uuid primary key references auth.users (id) on delete cascade,
  balance numeric(14, 2) not null default 0 check (balance >= 0),
  bonus_balance numeric(14, 2) not null default 0 check (bonus_balance >= 0),
  currency text not null default 'XAF',
  updated_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('deposit','withdrawal','bet','win','refund','bonus')),
  amount numeric(14, 2) not null,
  balance_after numeric(14, 2) not null,
  status text not null default 'completed',
  reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists transactions_user_created_idx
  on public.transactions (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Paris (tous les jeux)
-- ---------------------------------------------------------------------------
create table if not exists public.bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null,
  stake numeric(14, 2) not null check (stake > 0),
  payout numeric(14, 2) not null default 0,
  multiplier numeric(14, 4),
  status text not null default 'pending'
    check (status in ('pending','won','lost','cashed_out','cancelled')),
  result jsonb not null default '{}'::jsonb,
  fair jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists bets_user_created_idx on public.bets (user_id, created_at desc);
create index if not exists bets_game_idx on public.bets (game);

-- ---------------------------------------------------------------------------
-- Paiements Yabetoo Pay (dépôts / retraits)
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('deposit','withdrawal')),
  amount numeric(14, 2) not null check (amount > 0),
  status text not null default 'pending'
    check (status in ('pending','processing','completed','failed','cancelled')),
  provider text not null default 'yabetoo',
  provider_ref text,
  client_secret text,
  phone text,
  operator text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists payments_provider_ref_idx
  on public.payments (provider_ref) where provider_ref is not null;
create index if not exists payments_user_created_idx
  on public.payments (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Journal des webhooks (idempotence)
-- ---------------------------------------------------------------------------
create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique (provider, event_id)
);

-- ---------------------------------------------------------------------------
-- Mutation atomique du solde
-- ---------------------------------------------------------------------------
create or replace function public.casino_debit(
  p_user uuid,
  p_amount numeric,
  p_type text,
  p_reference text default null,
  p_metadata jsonb default '{}'::jsonb
) returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric(14, 2);
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid_amount';
  end if;

  update wallets
     set balance = balance - p_amount,
         updated_at = now()
   where user_id = p_user
     and balance >= p_amount
  returning balance into v_balance;

  if v_balance is null then
    raise exception 'insufficient_funds';
  end if;

  insert into transactions (user_id, type, amount, balance_after, status, reference, metadata)
  values (p_user, p_type, -p_amount, v_balance, 'completed', p_reference, p_metadata);

  return v_balance;
end;
$$;

create or replace function public.casino_credit(
  p_user uuid,
  p_amount numeric,
  p_type text,
  p_reference text default null,
  p_metadata jsonb default '{}'::jsonb
) returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric(14, 2);
begin
  if p_amount is null or p_amount < 0 then
    raise exception 'invalid_amount';
  end if;
  if p_amount = 0 then
    select balance into v_balance from wallets where user_id = p_user;
    return coalesce(v_balance, 0);
  end if;

  update wallets
     set balance = balance + p_amount,
         updated_at = now()
   where user_id = p_user
  returning balance into v_balance;

  if v_balance is null then
    insert into wallets (user_id, balance) values (p_user, p_amount)
    returning balance into v_balance;
  end if;

  insert into transactions (user_id, type, amount, balance_after, status, reference, metadata)
  values (p_user, p_type, p_amount, v_balance, 'completed', p_reference, p_metadata);

  return v_balance;
end;
$$;

revoke all on function public.casino_debit(uuid, numeric, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.casino_credit(uuid, numeric, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.casino_debit(uuid, numeric, text, text, jsonb) to service_role;
grant execute on function public.casino_credit(uuid, numeric, text, text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Création automatique du profil + wallet à l'inscription (OTP téléphone)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (user_id, phone, display_name)
  values (
    new.id,
    new.phone,
    coalesce(new.raw_user_meta_data ->> 'first_name', new.raw_user_meta_data ->> 'full_name')
  )
  on conflict (user_id) do nothing;

  insert into public.wallets (user_id, balance)
  values (new.id, 0)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security : lecture de ses propres données uniquement.
-- Les écritures passent exclusivement par le service role côté serveur.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;
alter table public.bets enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = user_id);

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own" on public.wallets
  for select using (auth.uid() = user_id);

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using (auth.uid() = user_id);

drop policy if exists "bets_select_own" on public.bets;
create policy "bets_select_own" on public.bets
  for select using (auth.uid() = user_id);

drop policy if exists "payments_select_own" on public.payments;
create policy "payments_select_own" on public.payments
  for select using (auth.uid() = user_id);
