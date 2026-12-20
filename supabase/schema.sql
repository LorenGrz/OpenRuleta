-- OpenRuleta — database schema.
--
-- Paste into the Supabase SQL editor (Dashboard → SQL Editor) and run, or apply
-- it with the Supabase CLI. It is idempotent: safe to run again.
--
-- Both apps share `participants`:
--   - apps/form   inserts rows with the anon key (INSERT-only under RLS).
--   - apps/ruleta reads/updates/deletes with the service_role key (bypasses RLS,
--     local use only).
-- `prizes` (the prize catalog) is only used by apps/ruleta; anon has no access.

create extension if not exists "pgcrypto";

create table if not exists public.participants (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  -- Legacy: last 3 digits of the ID. No longer written (the form stores the
  -- full `document`); kept so existing rows and their check keep working.
  doc_last3  text check (doc_last3 is null or doc_last3 ~ '^\d{3}$'),
  -- Full document (normalized: no dots/spaces/dashes, uppercase). Optional: the
  -- form can drop the field (packages/config → form.docField.enabled = false),
  -- in which case it is null. Personal data: delete rows after the event.
  document   text,
  created_at timestamptz not null default now(),
  -- Set by the wheel app when this person wins. null = still in the pool.
  -- Persistent: a winner stays excluded across draws and machines.
  won_at     timestamptz,
  -- Prize assigned when the winner is confirmed (written by the wheel app).
  prize      text,
  -- Last time the wheel app (re)sent the winner email. null = never notified.
  -- Only ever set on winners; cleared together with won_at.
  notified_at timestamptz
);

-- ── Prize catalog ──────────────────────────────────────────────────────────
-- Prizes with quantities, edited from the wheel app. Units left are not stored:
-- remaining = quantity - count(participants where prize_id = id).
-- See docs/decisions/0004-prize-catalog-batch-draw.md.
create table if not exists public.prizes (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  sponsor    text,
  quantity   integer not null,
  -- Path under apps/ruleta/public, e.g. "/logos/acme.svg". Optional.
  logo_url   text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Named constraints so re-running the script keeps them in sync (idempotent).
-- Limits match apps/ruleta/src/lib/prizeCatalog.ts and the mock store.
alter table public.prizes drop constraint if exists prizes_quantity_positive;
alter table public.prizes
  add constraint prizes_quantity_positive check (quantity > 0);
alter table public.prizes drop constraint if exists prizes_name_len;
alter table public.prizes
  add constraint prizes_name_len
  check (char_length(btrim(name)) between 1 and 80);
alter table public.prizes drop constraint if exists prizes_sponsor_len;
alter table public.prizes
  add constraint prizes_sponsor_len
  check (sponsor is null or char_length(sponsor) <= 80);
alter table public.prizes drop constraint if exists prizes_logo_url_len;
alter table public.prizes
  add constraint prizes_logo_url_len
  check (logo_url is null or char_length(logo_url) <= 300);

create index if not exists prizes_sort_order_idx
  on public.prizes (sort_order, created_at);

-- Older databases: make sure the added columns exist.
alter table public.participants add column if not exists won_at timestamptz;
alter table public.participants add column if not exists prize  text;
alter table public.participants add column if not exists notified_at timestamptz;
alter table public.participants add column if not exists document text;
-- Catalog prize assigned by a batch confirm. `prize` keeps the name as a
-- snapshot (email, CSV); a renamed prize does not rewrite past winners.
alter table public.participants
  add column if not exists prize_id uuid
  references public.prizes (id) on delete set null;

-- `add column if not exists` skips the inline check on existing databases, so
-- declare it as a named constraint (idempotent).
alter table public.participants drop constraint if exists participants_document_len;
alter table public.participants
  add constraint participants_document_len
  check (document is null or char_length(document) <= 32);

-- One entry per email address (case-insensitive). This unique index is what
-- raises SQLSTATE 23505 -> the form route answers 409.
create unique index if not exists participants_email_key
  on public.participants (lower(email));

create index if not exists participants_won_at_idx
  on public.participants (won_at);

create index if not exists participants_prize_id_idx
  on public.participants (prize_id);

-- ── Prize catalog rules ────────────────────────────────────────────────────
-- Errors use custom SQLSTATEs so the app can tell them apart (mirrored by
-- packages/core/src/prize-errors.ts and the mock store):
--   ORP01 prize_not_found         ORP04 participant_not_found
--   ORP02 prize_out_of_stock      ORP05 prize_has_winners
--   ORP03 already_won             ORP06 prize_quantity_below_delivered
--   22023 invalid_participant_ids (empty or repeated ids)

-- A prize with winners cannot be deleted, and its quantity cannot drop below
-- the units already given out. A row trigger runs under the prize row lock,
-- the same lock assign_prize_batch takes, so neither can race a batch.
create or replace function public.prizes_guard_delivered()
  returns trigger
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_delivered integer;
begin
  select count(*) into v_delivered
    from public.participants
   where prize_id = old.id;

  if tg_op = 'DELETE' then
    if v_delivered > 0 then
      raise exception using errcode = 'ORP05', message = 'prize_has_winners';
    end if;
    return old;
  end if;

  if new.quantity < v_delivered then
    raise exception using
      errcode = 'ORP06', message = 'prize_quantity_below_delivered';
  end if;
  return new;
end;
$$;

revoke all on function public.prizes_guard_delivered() from public, anon, authenticated;

drop trigger if exists prizes_guard_delivered on public.prizes;
create trigger prizes_guard_delivered
  before update of quantity or delete on public.prizes
  for each row execute function public.prizes_guard_delivered();

-- Atomic batch confirm: every participant becomes a winner of the prize, or
-- nobody does. Locks the prize row (`for update`) so two confirms of the same
-- prize (double click, two tabs) run one after the other, then checks, in
-- order: ids valid, prize exists, every participant exists, nobody already
-- won, enough units left. On success sets won_at, prize_id and the prize name
-- snapshot, and returns the updated rows.
create or replace function public.assign_prize_batch(
  p_prize_id uuid,
  p_participant_ids uuid[]
)
  returns setof public.participants
  language plpgsql
  security invoker
  set search_path = ''
as $$
declare
  v_requested integer := coalesce(cardinality(p_participant_ids), 0);
  v_prize     public.prizes%rowtype;
  v_found     integer;
  v_delivered integer;
begin
  if v_requested = 0
     or (select count(distinct x) from unnest(p_participant_ids) as x)
        <> v_requested then
    raise exception using
      errcode = '22023', message = 'invalid_participant_ids';
  end if;

  select * into v_prize
    from public.prizes
   where id = p_prize_id
     for update;
  if not found then
    raise exception using errcode = 'ORP01', message = 'prize_not_found';
  end if;

  -- Lock the participants too (in id order, to avoid deadlocks), so a
  -- concurrent single-winner confirm or undo cannot slip in between.
  perform 1
     from public.participants
    where id = any (p_participant_ids)
    order by id
      for update;

  select count(*) into v_found
    from public.participants
   where id = any (p_participant_ids);
  if v_found <> v_requested then
    raise exception using errcode = 'ORP04', message = 'participant_not_found';
  end if;

  if exists (
    select 1
      from public.participants
     where id = any (p_participant_ids)
       and won_at is not null
  ) then
    raise exception using errcode = 'ORP03', message = 'already_won';
  end if;

  select count(*) into v_delivered
    from public.participants
   where prize_id = p_prize_id;
  if v_prize.quantity - v_delivered < v_requested then
    raise exception using errcode = 'ORP02', message = 'prize_out_of_stock';
  end if;

  return query
    update public.participants
       set won_at   = now(),
           prize_id = p_prize_id,
           prize    = v_prize.name
     where id = any (p_participant_ids)
    returning *;
end;
$$;

-- Only the wheel app (service_role) may run it.
revoke all on function public.assign_prize_batch(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.assign_prize_batch(uuid, uuid[]) to service_role;

-- Cheap round-trip for the keep-alive route (apps/form /api/ping). Touches no
-- table and returns no data: just now(). Keeps Supabase's free tier from
-- pausing the project. SECURITY INVOKER: `select now()` needs no privileges.
create or replace function public.app_ping()
  returns timestamptz
  language sql
  security invoker
  set search_path = ''
as $$ select now() $$;

revoke all on function public.app_ping() from public;
grant execute on function public.app_ping() to anon, authenticated;

-- ── Row Level Security ─────────────────────────────────────────────────────
-- The deployed form uses the anon key and only needs INSERT.
-- The wheel app uses the service_role key, which ignores RLS entirely.
alter table public.participants enable row level security;

-- The form's INSERT (won_at is always null on sign-up).
drop policy if exists "public insert participants" on public.participants;
create policy "public insert participants"
  on public.participants for insert
  to anon, authenticated
  with check (won_at is null);

-- The anon key must not read, update or delete anything.
drop policy if exists "anon select participants" on public.participants;
drop policy if exists "anon update won_at"       on public.participants;
drop policy if exists "anon delete participants" on public.participants;

revoke select, update, delete, truncate, references, trigger
  on public.participants from anon, authenticated;

revoke insert on public.participants from anon, authenticated;
grant  insert (name, email, document) on public.participants to anon, authenticated;

-- The catalog is wheel-only: RLS on with no policies, and no grants for anon.
alter table public.prizes enable row level security;

revoke all on public.prizes from anon, authenticated;
