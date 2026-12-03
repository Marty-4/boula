-- ===========================================================================
-- Casino Boula — durcissement wallet + reprise Aviator
-- À exécuter APRÈS 0001_init.sql.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Manches Aviator (reprise après redémarrage du serveur)
-- ---------------------------------------------------------------------------
create table if not exists public.aviator_rounds (
  id uuid primary key,
  round_number bigint not null unique,
  server_seed text not null,
  server_seed_hash text not null,
  crash_at numeric(14, 2) not null,
  phase text not null check (phase in ('betting', 'flying', 'crashed', 'cancelled')),
  betting_ends_at timestamptz not null,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists aviator_rounds_active_idx
  on public.aviator_rounds (ended_at) where ended_at is null;

alter table public.aviator_rounds enable row level security;

-- Le client secret d'un payment intent n'a aucune raison d'être conservé.
alter table public.payments drop column if exists client_secret;

-- ---------------------------------------------------------------------------
-- Dépôt : crédit + passage à "completed" dans la même transaction.
-- Idempotent : un webhook et la réponse HTTP ne peuvent pas créditer deux fois.
-- ---------------------------------------------------------------------------
create or replace function public.casino_complete_deposit(p_payment uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_user uuid;
  v_amount numeric(14, 2);
begin
  select status, user_id, amount
    into v_status, v_user, v_amount
    from payments
   where id = p_payment
   for update;

  if not found or v_status = 'completed' then
    return false;
  end if;

  update payments
     set status = 'completed',
         updated_at = now()
   where id = p_payment;

  perform casino_credit(
    v_user,
    v_amount,
    'deposit',
    p_payment::text,
    jsonb_build_object('provider', 'yabetoo', 'source', 'settlement')
  );

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Retrait échoué : remboursement + statut "failed" atomiques.
-- ---------------------------------------------------------------------------
create or replace function public.casino_fail_withdrawal(p_payment uuid, p_reason text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_kind text;
  v_user uuid;
  v_amount numeric(14, 2);
begin
  select status, kind, user_id, amount
    into v_status, v_kind, v_user, v_amount
    from payments
   where id = p_payment
   for update;

  if not found or v_kind <> 'withdrawal' then
    return false;
  end if;
  if v_status in ('completed', 'failed', 'cancelled') then
    return false;
  end if;

  update payments
     set status = 'failed',
         metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('failureReason', p_reason),
         updated_at = now()
   where id = p_payment;

  perform casino_credit(
    v_user,
    v_amount,
    'refund',
    p_payment::text,
    jsonb_build_object('reason', p_reason, 'kind', 'withdrawal')
  );

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mise Aviator interrompue par un redémarrage : remboursement unique.
-- ---------------------------------------------------------------------------
create or replace function public.casino_refund_bet(
  p_bet_id uuid,
  p_user uuid,
  p_amount numeric,
  p_reason text default 'refund'
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_updated integer;
begin
  update bets
     set status = 'cancelled',
         payout = p_amount,
         multiplier = 1,
         result = coalesce(result, '{}'::jsonb)
                  || jsonb_build_object('refunded', true, 'refundReason', p_reason)
   where id = p_bet_id
     and user_id = p_user
     and status = 'pending';

  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    return false;
  end if;

  perform casino_credit(
    p_user,
    p_amount,
    'refund',
    p_bet_id::text,
    jsonb_build_object('reason', p_reason, 'game', 'aviator')
  );

  return true;
end;
$$;

revoke all on function public.casino_complete_deposit(uuid) from public, anon, authenticated;
revoke all on function public.casino_fail_withdrawal(uuid, text) from public, anon, authenticated;
revoke all on function public.casino_refund_bet(uuid, uuid, numeric, text) from public, anon, authenticated;

grant execute on function public.casino_complete_deposit(uuid) to service_role;
grant execute on function public.casino_fail_withdrawal(uuid, text) to service_role;
grant execute on function public.casino_refund_bet(uuid, uuid, numeric, text) to service_role;
