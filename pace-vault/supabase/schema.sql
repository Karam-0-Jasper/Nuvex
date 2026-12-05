-- Pace Vault database. Run once in Supabase → SQL editor.
-- Privacy rules are enforced HERE (Row Level Security), not just hidden in the app,
-- so nobody can read someone else's work by poking at the API.
--
-- Who sees what:
--   * every member sees only their own work
--   * the boss (is_boss = true) sees everyone's work
--   * the boss can give a member review access to one person, or to everyone

-- ---------- Team list (only people on this list can create an account) ----------
create table public.members (
  email      text primary key check (email = lower(email) and email like '%@%'),
  user_id    uuid unique references auth.users on delete set null,
  full_name  text not null check (length(full_name) between 1 and 80),
  title      text not null default '' check (length(title) <= 80),
  is_boss    boolean not null default false,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Review access the boss hands out ----------
-- owner_id = null means "can review everyone".
create table public.review_grants (
  id          uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references auth.users on delete cascade,
  owner_id    uuid references auth.users on delete cascade,
  created_at  timestamptz not null default now(),
  unique nulls not distinct (reviewer_id, owner_id),
  check (owner_id is null or owner_id <> reviewer_id)
);

-- ---------- Work reports ----------
create table public.submissions (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references auth.users on delete cascade,
  work_type  text not null check (work_type in ('photo','video','edit','design','billboard','branding','social','other')),
  title      text not null check (length(title) between 1 and 140),
  client     text not null default '' check (length(client) <= 120),
  note       text not null default '' check (length(note) <= 2000),
  link       text not null default '' check (length(link) <= 500 and (link = '' or link ~* '^https?://')),
  work_date  date not null default current_date,
  created_at timestamptz not null default now()
);
create index submissions_owner_date on public.submissions (owner_id, work_date desc);
create index submissions_date on public.submissions (work_date desc);

-- ---------- Files attached to a report (the bytes live in Cloudflare R2) ----------
create table public.submission_files (
  id            uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions on delete cascade,
  owner_id      uuid not null default auth.uid() references auth.users on delete cascade,
  object_key    text not null unique,
  file_name     text not null check (length(file_name) between 1 and 255),
  size_bytes    bigint not null check (size_bytes > 0),
  mime          text not null default '' check (length(mime) <= 120),
  status        text not null default 'uploading' check (status in ('uploading','ready')),
  upload_id     text,
  part_size     integer not null check (part_size >= 5242880),
  thumb         text check (thumb is null or (length(thumb) < 200000 and thumb like 'data:image/jpeg;base64,%')),
  created_at    timestamptz not null default now(),
  -- a file's storage key must sit in its owner's own folder: stops anyone pointing a row at another person's file
  check (object_key like owner_id::text || '/%')
);
create index submission_files_submission on public.submission_files (submission_id);

-- ---------- Helper checks (security definer so they can read members/grants under RLS) ----------
-- They live in a "private" schema that Supabase does not expose as web endpoints; the policies below can still use them.
create schema if not exists private;
grant usage on schema private to authenticated;

create function private.is_active_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active);
$$;

create function private.is_boss() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active and is_boss);
$$;

create function private.can_view(target uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select private.is_active_member() and (
    target = auth.uid()
    or private.is_boss()
    or exists (
      select 1 from review_grants g
      where g.reviewer_id = auth.uid() and (g.owner_id is null or g.owner_id = target)
    )
  );
$$;

-- ---------- Only people on the team list can sign up ----------
create function private.link_member_on_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update members set user_id = new.id
   where email = lower(new.email) and active and user_id is null;
  if not found then
    raise exception 'PACE_NOT_ON_TEAM: % is not on the Pace Kreatyv team list', new.email;
  end if;
  return new;
end;
$$;

-- AFTER insert, so the new auth.users row exists for the foreign key; raising here still cancels the signup.
create trigger pace_link_member
  after insert on auth.users
  for each row execute function private.link_member_on_signup();

-- ---------- Row Level Security ----------
alter table public.members          enable row level security;
alter table public.review_grants    enable row level security;
alter table public.submissions      enable row level security;
alter table public.submission_files enable row level security;

-- members: team can see names/titles; only the boss edits the list
create policy members_read   on public.members for select to authenticated using (private.is_active_member());
create policy members_insert on public.members for insert to authenticated with check (private.is_boss());
create policy members_update on public.members for update to authenticated using (private.is_boss()) with check (private.is_boss());
create policy members_delete on public.members for delete to authenticated using (private.is_boss() and user_id is distinct from auth.uid());

-- review grants: the boss manages them; a reviewer can see their own
create policy grants_read   on public.review_grants for select to authenticated using (private.is_boss() or reviewer_id = auth.uid());
create policy grants_insert on public.review_grants for insert to authenticated with check (private.is_boss());
create policy grants_delete on public.review_grants for delete to authenticated using (private.is_boss());

-- submissions: write your own; read what can_view allows; delete your own within 24 hours (to fix mistakes,
-- not to erase the record)
create policy subs_read   on public.submissions for select to authenticated using (private.can_view(owner_id));
create policy subs_insert on public.submissions for insert to authenticated
  with check (owner_id = auth.uid() and private.is_active_member());
create policy subs_update on public.submissions for update to authenticated
  using (owner_id = auth.uid() and private.is_active_member())
  with check (owner_id = auth.uid());
create policy subs_delete on public.submissions for delete to authenticated
  using (owner_id = auth.uid() and private.is_active_member() and created_at > now() - interval '24 hours');

-- files: same reading rule; only the owner adds files to their own report
create policy files_read   on public.submission_files for select to authenticated using (private.can_view(owner_id));
create policy files_insert on public.submission_files for insert to authenticated
  with check (
    owner_id = auth.uid() and private.is_active_member()
    and exists (select 1 from public.submissions s where s.id = submission_id and s.owner_id = auth.uid())
  );
-- only while still uploading: a finished file can't be flipped back to "uploading" to dodge the 24-hour delete rule
create policy files_update on public.submission_files for update to authenticated
  using (owner_id = auth.uid() and status = 'uploading') with check (owner_id = auth.uid());
create policy files_delete on public.submission_files for delete to authenticated
  using (owner_id = auth.uid() and (status = 'uploading' or created_at > now() - interval '24 hours'));

-- Column-level locks: nobody can change a row's owner or point it at a different stored file after creation.
revoke update on public.submissions from authenticated, anon;
grant  update (work_type, title, client, note, link, work_date) on public.submissions to authenticated;
revoke update on public.submission_files from authenticated, anon;
grant  update (status, upload_id, thumb) on public.submission_files to authenticated;
revoke update on public.members from authenticated, anon;
grant  update (full_name, title, is_boss, active) on public.members to authenticated;
revoke all on public.members, public.review_grants, public.submissions, public.submission_files from anon;
revoke execute on all functions in schema private from public, anon, authenticated;
grant  execute on function private.is_active_member(), private.is_boss(), private.can_view(uuid) to authenticated;

-- ---------- Deadlines: work still in progress, with a due date ----------
alter table public.submissions
  add column status text not null default 'done' check (status in ('done','in_progress')),
  add column due_date date,
  add column delay_reason text not null default '' check (length(delay_reason) <= 1000),
  add column submitted_at timestamptz;
alter table public.submissions
  add constraint in_progress_needs_due_date check (status <> 'in_progress' or due_date is not null);
create index submissions_open on public.submissions (due_date) where status = 'in_progress';

-- A due date more than 3 days away needs a real reason, and finishing a project stamps the date.
-- Enforced here so the app can't be bypassed.
create function private.check_deadline() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'in_progress' and new.due_date > current_date + 3
     and (tg_op = 'INSERT' or new.due_date is distinct from old.due_date or old.status <> 'in_progress')
     and length(trim(new.delay_reason)) < 10 then
    raise exception 'PACE_REASON_REQUIRED: a due date more than 3 days away needs a reason (at least 10 characters)';
  end if;
  if tg_op = 'UPDATE' and old.status = 'done' and new.status = 'in_progress' then
    raise exception 'PACE_ALREADY_SUBMITTED: submitted work cannot be reopened';
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    new.submitted_at := now();
    if tg_op = 'UPDATE' then new.work_date := current_date; end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.check_deadline() from public, anon, authenticated;
create trigger pace_check_deadline before insert or update on public.submissions
  for each row execute function private.check_deadline();

grant update (status, due_date, delay_reason) on public.submissions to authenticated;

-- ---------- Phone notifications: one row per phone that turned on reminders ----------
create table public.push_subscriptions (
  endpoint   text primary key check (endpoint like 'https://%' and length(endpoint) < 1000),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh     text not null check (length(p256dh) < 200),
  auth       text not null check (length(auth) < 100),
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
create policy push_read   on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_insert on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid() and private.is_active_member());
create policy push_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon;

-- ---------- Contracts: client deals, their stage, who leads them, and the work delivered for them ----------
-- Finance access (prices and payments) is separate from review access: the boss grants it per member.
alter table public.members add column finance boolean not null default false;
grant update (finance) on public.members to authenticated;

create function private.is_finance() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where user_id = auth.uid() and active and (is_boss or finance));
$$;

create table public.contracts (
  id          uuid primary key default gen_random_uuid(),
  client      text not null check (length(client) between 1 and 120),
  title       text not null check (length(title) between 1 and 140),
  work_type   text not null default 'other' check (work_type in ('photo','video','edit','design','billboard','branding','social','other')),
  stage       text not null default 'received' check (stage in ('received','in_progress','delivered','paid','cancelled')),
  received_on date not null default current_date,
  due_date    date,
  lead_id     uuid references auth.users on delete set null,
  notes       text not null default '' check (length(notes) <= 2000),
  created_by  uuid not null default auth.uid() references auth.users on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index contracts_stage on public.contracts (stage, due_date);

-- Money lives in its own table so only finance people can read it (row rules can't hide single columns).
create table public.contract_money (
  contract_id uuid primary key references public.contracts on delete cascade,
  amount      numeric(12,2) not null default 0 check (amount >= 0),
  currency    text not null default 'USD' check (currency in ('USD','LRD')),
  paid        numeric(12,2) not null default 0 check (paid >= 0),
  updated_at  timestamptz not null default now()
);

-- Who may see a contract: finance people see all; anyone else only contracts they lead.
create function private.can_see_contract(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select private.is_active_member() and (
    private.is_finance()
    or exists (select 1 from contracts k where k.id = c and k.lead_id = auth.uid())
  );
$$;

alter table public.contracts      enable row level security;
alter table public.contract_money enable row level security;
create policy contracts_read   on public.contracts for select to authenticated using (private.can_see_contract(id));
create policy contracts_insert on public.contracts for insert to authenticated with check (private.is_finance());
create policy contracts_update on public.contracts for update to authenticated using (private.is_finance()) with check (private.is_finance());
create policy contracts_delete on public.contracts for delete to authenticated using (private.is_boss());
create policy money_read   on public.contract_money for select to authenticated using (private.is_finance());
create policy money_insert on public.contract_money for insert to authenticated with check (private.is_finance());
create policy money_update on public.contract_money for update to authenticated using (private.is_finance()) with check (private.is_finance());
revoke update on public.contracts from authenticated, anon;
grant  update (client, title, work_type, stage, received_on, due_date, lead_id, notes) on public.contracts to authenticated;
revoke update on public.contract_money from authenticated, anon;
grant  update (amount, currency, paid) on public.contract_money to authenticated;
revoke all on public.contracts, public.contract_money from anon;

create function private.touch_updated() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end; $$;
revoke execute on function private.touch_updated() from public, anon, authenticated;
create trigger contracts_touch before update on public.contracts for each row execute function private.touch_updated();
create trigger money_touch before update on public.contract_money for each row execute function private.touch_updated();

-- ---------- Work reports can say which contract they're for ----------
alter table public.submissions add column contract_id uuid references public.contracts on delete set null;
create index submissions_contract on public.submissions (contract_id) where contract_id is not null;
grant update (contract_id) on public.submissions to authenticated;

-- You can only attach your work to a contract you can see (one you lead, or any if you're finance).
create function private.check_contract_link() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.contract_id is not null and (tg_op = 'INSERT' or new.contract_id is distinct from old.contract_id)
     and not private.can_see_contract(new.contract_id) then
    raise exception 'PACE_CONTRACT_NOT_YOURS: you can only link work to contracts you lead';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_contract_link() from public, anon, authenticated;
create trigger pace_check_contract_link before insert or update on public.submissions
  for each row execute function private.check_contract_link();

revoke execute on function private.is_finance(), private.can_see_contract(uuid) from public, anon;
grant  execute on function private.is_finance(), private.can_see_contract(uuid) to authenticated;

-- Finance people (Khaos) may see work and files delivered FOR a contract, not anyone's other private work.
create policy subs_read_contract_work on public.submissions for select to authenticated
  using (contract_id is not null and private.is_finance());
create policy files_read_contract_work on public.submission_files for select to authenticated
  using (private.is_finance() and exists (select 1 from public.submissions s where s.id = submission_id and s.contract_id is not null));

-- ---------- Daily phone reminders (08:00 Monrovia time) ----------
-- The edge function code is in supabase/functions/pace-reminders/index.ts (deploy with verify_jwt off;
-- it checks its own secret). Three secrets live in Supabase Vault, created once with
--   select vault.create_secret('<value>', '<name>');
-- for pace_vapid_public, pace_vapid_private (a web-push key pair) and pace_cron_secret (any long random string).
-- The public key also goes in src/config.js (VAPID_PUBLIC_KEY).
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
-- select cron.schedule('pace-daily-reminders', '0 8 * * *', $job$
--   select net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/pace-reminders',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'pace_cron_secret')),
--     body := '{}'::jsonb);
-- $job$);

-- ---------- First boss ----------
-- Replace with Jac's real email, then run this line once. Everyone else is added from the app's Team list screen.
-- insert into public.members (email, full_name, title, is_boss) values ('jac@example.com', 'Abubakar Jalloh (Jac)', 'CEO, Head of Every Department', true);
