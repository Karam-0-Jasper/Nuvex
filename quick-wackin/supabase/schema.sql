-- Quick Wackin: database. Paste into Supabase > SQL Editor > Run, then do the same with seed.sql.
-- Safe to run again on a live database.
--
-- How access works:
--   * Anyone can read the menu. Nobody but staff can change it.
--   * Customers cannot read or write orders directly. They only call place_order() and track_order().
--   * Prices, totals, order numbers and times are set here, never taken from the phone.
--   * Staff are logins you add by hand (see README). There is no public sign-up for staff.

create table if not exists public.menu_items (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  section text not null,
  name text not null check (length(name) between 1 and 80),
  price numeric(8,2) not null check (price >= 0),
  note text not null default '' check (length(note) <= 160),
  days int[],                          -- 0 = Sunday .. 6 = Saturday; null = every day
  available boolean not null default true,
  sort int not null default 0
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  token uuid not null unique,          -- the customer's private key to follow this order
  created_at timestamptz not null default now(),
  shop_date date not null,
  number int not null,                 -- starts at 1 every morning
  name text not null,
  phone text not null,
  kind text not null check (kind in ('pickup', 'eat_in', 'delivery')),
  place text not null default '',
  note text not null default '',
  items jsonb not null,
  total numeric(8,2) not null,
  status text not null default 'new' check (status in ('new', 'cooking', 'ready', 'done', 'cancelled')),
  unique (shop_date, number)
);
create index if not exists orders_created on public.orders (created_at desc);
create index if not exists orders_phone on public.orders (phone, created_at desc);

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade
);

alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.staff enable row level security;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff where user_id = auth.uid());
$$;

revoke all on public.menu_items, public.orders, public.staff from public, anon, authenticated;
grant select on public.menu_items to anon, authenticated;
grant update (price, available) on public.menu_items to authenticated;
grant select on public.orders to authenticated;
grant update (status) on public.orders to authenticated;

drop policy if exists "anyone reads the menu" on public.menu_items;
create policy "anyone reads the menu" on public.menu_items for select using (true);
drop policy if exists "staff change the menu" on public.menu_items;
create policy "staff change the menu" on public.menu_items for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));
drop policy if exists "staff read orders" on public.orders;
create policy "staff read orders" on public.orders for select to authenticated using ((select public.is_staff()));
drop policy if exists "staff move orders" on public.orders;
create policy "staff move orders" on public.orders for update to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

-- Monrovia is on UTC all year. Keep the hours the same as src/config.js.
create or replace function public.shop_open(at timestamptz) returns boolean
language sql immutable set search_path = '' as $$
  select extract(hour from at at time zone 'UTC') >= 8 and extract(hour from at at time zone 'UTC') < 20;
$$;

create or replace function public.track_order(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', number, 'status', status, 'total', total, 'items', items,
                            'kind', kind, 'name', name, 'created_at', created_at)
  from public.orders where token = p_token;
$$;

create or replace function public.place_order(
  p_token uuid, p_name text, p_phone text, p_kind text, p_place text, p_note text, p_items jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := now();
  v_date date := (v_now at time zone 'UTC')::date;
  v_dow int := extract(dow from v_now at time zone 'UTC');
  v_name text := trim(coalesce(p_name, ''));
  v_phone text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_lines jsonb := '[]';
  v_total numeric := 0;
  v_number int;
  v_line jsonb;
  v_qty int;
  v_item public.menu_items;
begin
  if p_token is null then raise exception 'This order is missing its key. Reload the page.'; end if;

  -- One order at a time: keeps the numbers in line and the limits below honest.
  perform pg_advisory_xact_lock(hashtext('quick-wackin-orders'));

  -- Same order sent twice (bad connection): give back the first one.
  if exists (select 1 from public.orders where token = p_token) then return public.track_order(p_token); end if;

  if not public.shop_open(v_now) then raise exception 'The kitchen is closed right now.'; end if;
  if length(v_name) not between 2 and 60 then raise exception 'Please give your name.'; end if;
  v_phone := regexp_replace(v_phone, '^(00231|231)', '0');
  if length(v_phone) not between 9 and 15 then raise exception 'Please check your phone number.'; end if;
  if p_kind is null or p_kind not in ('pickup', 'eat_in') then  -- add 'delivery' here when they have a rider
    raise exception 'Choose pick up or eat here.';
  end if;
  if length(coalesce(p_place, '')) > 200 or length(coalesce(p_note, '')) > 300 then raise exception 'That note is too long.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'Your bag is empty.';
  end if;

  -- Slow down fake orders.
  if (select count(*) from public.orders where phone = v_phone and created_at > v_now - interval '1 hour') >= 5
     or (select count(*) from public.orders where created_at > v_now - interval '10 minutes') >= 60 then
    raise exception 'Too many orders right now. Please call the shop.';
  end if;

  for v_line in select value from jsonb_array_elements(p_items) loop
    if coalesce(v_line->>'qty', '') !~ '^[0-9]{1,2}$' or (v_line->>'qty')::int not between 1 and 50 then
      raise exception 'Please check the amounts in your bag.';
    end if;
    v_qty := (v_line->>'qty')::int;
    select * into v_item from public.menu_items where id = v_line->>'id';
    if not found then raise exception 'Something in your bag is no longer on the menu.'; end if;
    if not v_item.available then raise exception '% is sold out.', v_item.name; end if;
    if v_item.days is not null and not (v_dow = any (v_item.days)) then
      raise exception '% is not cooked today.', v_item.name;
    end if;
    v_lines := v_lines || jsonb_build_object('id', v_item.id, 'name', v_item.name, 'price', v_item.price, 'qty', v_qty);
    v_total := v_total + v_item.price * v_qty;
  end loop;

  select coalesce(max(number), 0) + 1 into v_number from public.orders where shop_date = v_date;
  insert into public.orders (token, shop_date, number, name, phone, kind, place, note, items, total)
  values (p_token, v_date, v_number, v_name, v_phone, p_kind, trim(coalesce(p_place, '')), trim(coalesce(p_note, '')), v_lines, v_total);
  return public.track_order(p_token);
end $$;

revoke all on function public.is_staff(), public.shop_open(timestamptz), public.track_order(uuid),
  public.place_order(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.track_order(uuid) to anon, authenticated;
grant execute on function public.place_order(uuid, text, text, text, text, text, jsonb) to anon, authenticated;
