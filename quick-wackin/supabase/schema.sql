-- Quick Wackin: database. Paste into Supabase > SQL Editor > Run, then do the same with seed.sql.
-- Safe to run again on a live database.
--
-- How access works:
--   * Customers have no login. They can only call: shop_info, check_promo, place_order,
--     track_order, cancel_my_order, rate_order. They can never read a table.
--   * Staff log in and have ONE role: owner, manager, kitchen or rider.
--       owner    everything, including staff logins
--       manager  everything except staff logins
--       kitchen  orders, counter orders, pots, sold-out, stock
--       rider    only deliveries that are ready, or their own
--   * Staff may read tables their role allows (row level security below). Every change goes
--     through a function that checks the role, except simple menu and settings edits.
--   * Prices, totals, order numbers and times are set here, never taken from a phone.
--   * Monrovia is on UTC all year, so UTC is the shop's clock.

-- ───────────── tables ─────────────

create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  role text not null check (role in ('owner', 'manager', 'kitchen', 'rider')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id boolean primary key default true check (id),
  opens int not null default 8 check (opens between 0 and 23),
  closes int not null default 20 check (closes between 1 and 24),
  closed_days int[] not null default '{}',        -- 0 = Sunday .. 6 = Saturday
  taking_orders boolean not null default true,    -- the "too busy, stop orders" switch
  delivery_on boolean not null default false,
  notice text not null default '' check (length(notice) <= 200),
  check (closes > opens)
);
insert into public.settings (id) values (true) on conflict do nothing;

create table if not exists public.menu_items (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  section text not null,
  name text not null check (length(name) between 1 and 80),
  price numeric(8,2) not null check (price >= 0),
  note text not null default '' check (length(note) <= 160),
  days int[],                                     -- null = every day
  available boolean not null default true,
  sort int not null default 0
);

create table if not exists public.delivery_zones (
  id bigint generated always as identity primary key,
  name text not null unique check (length(name) between 2 and 60),
  fee numeric(8,2) not null check (fee >= 0),
  active boolean not null default true
);

create table if not exists public.promos (
  code text primary key check (code ~ '^[A-Z0-9]{3,20}$'),
  percent int not null check (percent between 1 and 100),
  min_total numeric(8,2) not null default 0 check (min_total >= 0),
  max_uses int check (max_uses > 0),
  ends_on date,
  active boolean not null default true
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  token uuid not null unique,                     -- the customer's private key to follow this order
  created_at timestamptz not null default now(),
  shop_date date not null,
  number int not null,                            -- starts at 1 every morning
  channel text not null default 'web' check (channel in ('web', 'counter')),
  taken_by uuid references public.staff (user_id) on delete set null,
  name text not null,
  phone text not null default '',
  kind text not null check (kind in ('pickup', 'eat_in', 'delivery')),
  zone text not null default '',
  place text not null default '',
  note text not null default '',
  wanted_at timestamptz,                          -- null = as soon as possible
  subtotal numeric(8,2) not null,
  promo text references public.promos (code) on delete set null,
  discount numeric(8,2) not null default 0,
  delivery_fee numeric(8,2) not null default 0,
  total numeric(8,2) not null,
  status text not null default 'new' check (status in ('new', 'cooking', 'ready', 'out', 'done', 'cancelled')),
  rider_id uuid references public.staff (user_id) on delete set null,
  cooking_at timestamptz, ready_at timestamptz, out_at timestamptz, done_at timestamptz, cancelled_at timestamptz,
  cancel_reason text not null default '',
  paid_with text check (paid_with in ('cash', 'orange', 'momo', 'other')),
  paid_at timestamptz,
  unique (shop_date, number)
);
create index if not exists orders_phone on public.orders (phone, created_at desc);
create index if not exists orders_rider on public.orders (rider_id);
create index if not exists orders_taken_by on public.orders (taken_by);
create index if not exists orders_promo on public.orders (promo);

create table if not exists public.order_items (
  order_id bigint not null references public.orders (id) on delete cascade,
  item_id text not null references public.menu_items (id),
  name text not null,
  price numeric(8,2) not null,
  qty int not null check (qty between 1 and 50),
  primary key (order_id, item_id)
);
create index if not exists order_items_item on public.order_items (item_id);

create table if not exists public.ratings (
  order_id bigint primary key references public.orders (id) on delete cascade,
  stars int not null check (stars between 1 and 5),
  comment text not null default '' check (length(comment) <= 400),
  created_at timestamptz not null default now()
);

-- What was cooked today. A dish with a pot counts down and sells out by itself; one without never runs out.
create table if not exists public.pots (
  shop_date date not null,
  item_id text not null references public.menu_items (id) on delete cascade,
  plates int not null check (plates between 0 and 2000),
  primary key (shop_date, item_id)
);
create index if not exists pots_item on public.pots (item_id);

-- Stock room. on_hand is only ever changed by stock_moves (see the trigger), so the history always adds up.
create table if not exists public.ingredients (
  id bigint generated always as identity primary key,
  name text not null unique check (length(name) between 2 and 60),
  unit text not null check (length(unit) between 1 and 20),
  on_hand numeric(12,3) not null default 0,
  low_at numeric(12,3) not null default 0 check (low_at >= 0),
  unit_cost numeric(10,2) not null default 0 check (unit_cost >= 0),
  active boolean not null default true
);
create table if not exists public.stock_moves (
  id bigint generated always as identity primary key,
  ingredient_id bigint not null references public.ingredients (id) on delete cascade,
  change numeric(12,3) not null check (change <> 0),
  reason text not null check (reason in ('bought', 'cooked', 'wasted', 'counted', 'order')),
  cost numeric(10,2) check (cost >= 0),           -- money paid, for 'bought'
  order_id bigint references public.orders (id) on delete set null,
  by_user uuid references public.staff (user_id) on delete set null,
  at timestamptz not null default now()
);
create index if not exists stock_moves_ingredient on public.stock_moves (ingredient_id, at desc);
create index if not exists stock_moves_at on public.stock_moves (at);
create index if not exists stock_moves_order on public.stock_moves (order_id);
create index if not exists stock_moves_by on public.stock_moves (by_user);
-- What one plate uses. Optional: fill it in and stock goes down by itself when an order starts cooking.
create table if not exists public.recipes (
  item_id text not null references public.menu_items (id) on delete cascade,
  ingredient_id bigint not null references public.ingredients (id) on delete cascade,
  qty numeric(12,3) not null check (qty > 0),
  primary key (item_id, ingredient_id)
);
create index if not exists recipes_ingredient on public.recipes (ingredient_id);

-- Who changed what: prices, settings, promo codes, cancelled orders, staff.
create table if not exists public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_user uuid references public.staff (user_id) on delete set null,
  what text not null
);
create index if not exists activity_at on public.activity (at desc);
create index if not exists activity_by on public.activity (by_user);

-- One-time code that makes the first owner. Only the staff edge function can read it.
create table if not exists public.setup_codes (code_hash text primary key);

-- ───────────── who is asking ─────────────

create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.staff where user_id = auth.uid() and active;
$$;
create or replace function public.has_role(variadic p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.my_role() = any (p_roles), false);
$$;

-- ───────────── locks ─────────────

do $$ declare t text; begin
  foreach t in array array['staff','settings','menu_items','delivery_zones','promos','orders','order_items','ratings',
                           'pots','ingredients','stock_moves','recipes','activity','setup_codes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    if t <> 'setup_codes' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
end $$;

grant update (price, available, note) on public.menu_items to authenticated;
grant update (opens, closes, closed_days, taking_orders, delivery_on, notice) on public.settings to authenticated;
grant insert (name, fee, active), update (name, fee, active) on public.delivery_zones to authenticated;
grant insert, update (percent, min_total, max_uses, ends_on, active) on public.promos to authenticated;
grant insert (name, unit, low_at, unit_cost), update (name, unit, low_at, unit_cost, active) on public.ingredients to authenticated;
grant insert, update (qty), delete on public.recipes to authenticated;

do $$ declare r record; begin
  for r in select * from (values
    ('staff',          'read',   'select', $q$user_id = (select auth.uid()) or (select public.has_role('owner','manager','kitchen'))$q$),
    ('settings',       'read',   'select', $q$(select public.my_role()) is not null$q$),
    ('settings',       'change', 'update', $q$(select public.has_role('owner','manager'))$q$),
    ('menu_items',     'read',   'select', $q$(select public.my_role()) is not null$q$),
    ('menu_items',     'change', 'update', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('delivery_zones', 'read',   'select', $q$(select public.my_role()) is not null$q$),
    ('delivery_zones', 'add',    'insert', $q$(select public.has_role('owner','manager'))$q$),
    ('delivery_zones', 'change', 'update', $q$(select public.has_role('owner','manager'))$q$),
    ('promos',         'read',   'select', $q$(select public.has_role('owner','manager'))$q$),
    ('promos',         'add',    'insert', $q$(select public.has_role('owner','manager'))$q$),
    ('promos',         'change', 'update', $q$(select public.has_role('owner','manager'))$q$),
    ('orders',         'read',   'select', $q$(select public.has_role('owner','manager','kitchen')) or ((select public.has_role('rider')) and kind = 'delivery' and (rider_id = (select auth.uid()) or (rider_id is null and status = 'ready')))$q$),
    ('order_items',    'read',   'select', $q$exists (select 1 from public.orders o where o.id = order_id)$q$),
    ('ratings',        'read',   'select', $q$(select public.has_role('owner','manager'))$q$),
    ('pots',           'read',   'select', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('ingredients',    'read',   'select', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('ingredients',    'add',    'insert', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('ingredients',    'change', 'update', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('stock_moves',    'read',   'select', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('recipes',        'read',   'select', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('recipes',        'add',    'insert', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('recipes',        'change', 'update', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('recipes',        'remove', 'delete', $q$(select public.has_role('owner','manager','kitchen'))$q$),
    ('activity',       'read',   'select', $q$(select public.has_role('owner','manager'))$q$)
  ) v(tab, name, cmd, rule) loop
    execute format('drop policy if exists %I on public.%I', r.name, r.tab);
    execute format('create policy %I on public.%I for %s to authenticated %s (%s)', r.name, r.tab, r.cmd,
                   case r.cmd when 'insert' then 'with check' else 'using' end, r.rule);
  end loop;
end $$;

-- ───────────── things that happen by themselves ─────────────

create or replace function public.guard_menu() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Cooks can mark food sold out, but only the owner or manager can change a price.
  if new.price <> old.price then
    if auth.uid() is not null and not public.has_role('owner', 'manager') then raise exception 'Only the owner or manager can change prices.'; end if;
    insert into public.activity (by_user, what) values (auth.uid(), format('%s: price $%s to $%s', new.name, old.price, new.price));
  end if;
  return new;
end $$;
drop trigger if exists guard_menu on public.menu_items;
create trigger guard_menu before update on public.menu_items for each row execute function public.guard_menu();

create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare n jsonb := to_jsonb(new);   -- one function, three tables, so read columns by name
begin
  if tg_op = 'UPDATE' and new is not distinct from old then return null; end if;
  if tg_op = 'INSERT' and auth.uid() is null then return null; end if;
  insert into public.activity (by_user, what) values (auth.uid(), case tg_table_name
    when 'settings' then format('Settings: open %s to %s, taking orders %s, delivery %s', n->>'opens', n->>'closes', n->>'taking_orders', n->>'delivery_on')
    when 'promos' then format('Promo %s: %s%% off, working %s', n->>'code', n->>'percent', n->>'active')
    else format('Delivery area %s: $%s, working %s', n->>'name', n->>'fee', n->>'active') end);
  return null;
end $$;

create or replace function public.apply_stock_move() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.ingredients set on_hand = on_hand + new.change where id = new.ingredient_id;
  return null;
end $$;
drop trigger if exists apply_stock_move on public.stock_moves;
create trigger apply_stock_move after insert on public.stock_moves for each row execute function public.apply_stock_move();

-- ───────────── what customers can call ─────────────

create or replace function public.shop_open(at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select extract(hour from at at time zone 'UTC') >= opens and extract(hour from at at time zone 'UTC') < closes
     and not (extract(dow from at at time zone 'UTC')::int = any (closed_days))
  from public.settings;
$$;

create or replace function public.plates_left(p_item text, p_date date) returns int
language sql stable security definer set search_path = '' as $$
  select greatest(0, p.plates - coalesce((select sum(i.qty) from public.order_items i join public.orders o on o.id = i.order_id
           where i.item_id = p_item and o.shop_date = p_date and o.status <> 'cancelled'), 0))::int
  from public.pots p where p.item_id = p_item and p.shop_date = p_date;
$$;

-- Everything the website needs, in one trip.
create or replace function public.shop_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'UTC')::date d)
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' from public.settings s),
    'zones', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'fee', fee) order by fee, name), '[]') from public.delivery_zones where active),
    'menu', (select jsonb_agg(to_jsonb(m) || jsonb_build_object('left', public.plates_left(m.id, today.d)) order by m.sort) from public.menu_items m, today),
    'popular', (select coalesce(jsonb_agg(item_id), '[]') from (
        select i.item_id from public.order_items i join public.orders o on o.id = i.order_id
        join public.menu_items m on m.id = i.item_id
        where o.status = 'done' and o.created_at > now() - interval '30 days' and m.section not in ('drinks', 'addons')
        group by 1 having sum(i.qty) >= 10 order by sum(i.qty) desc limit 5) p),
    'rating', (select jsonb_build_object('average', round(avg(stars), 1), 'count', count(*)) from public.ratings having count(*) >= 5));
$$;

create or replace function public.check_promo(p_code text, p_subtotal numeric) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v public.promos;
begin
  select * into v from public.promos where code = upper(trim(coalesce(p_code, '')));
  if not found or not v.active or v.ends_on < (now() at time zone 'UTC')::date
     or v.max_uses <= (select count(*) from public.orders where promo = v.code and status <> 'cancelled') then
    raise exception 'That promo code is not working.';
  end if;
  if coalesce(p_subtotal, 0) < v.min_total then raise exception 'That code needs an order of $% or more.', v.min_total; end if;
  return jsonb_build_object('code', v.code, 'percent', v.percent, 'discount', round(p_subtotal * v.percent / 100, 2));
end $$;

create or replace function public.track_order(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(x) from (
    select o.number, o.status, o.kind, o.name, o.zone, o.place, o.note, o.created_at, o.wanted_at, o.subtotal, o.discount,
           o.delivery_fee, o.total, o.cancel_reason, o.paid_at is not null as paid,
           (select name from public.staff where user_id = o.rider_id) as rider,
           (select stars from public.ratings where order_id = o.id) as stars,
           (select jsonb_agg(jsonb_build_object('id', item_id, 'name', name, 'price', price, 'qty', qty) order by name)
              from public.order_items where order_id = o.id) as items
    from public.orders o where o.token = p_token) x;
$$;

drop function if exists public.place_order(uuid, text, text, text, text, text, jsonb);
-- p_order: {token, name, phone, kind, zone_id, place, note, wanted_at, promo, items: [{id, qty}]}
create or replace function public.place_order(p_order jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := now();
  v_date date := (v_now at time zone 'UTC')::date;
  v_dow int := extract(dow from v_now at time zone 'UTC');
  v_counter boolean := public.has_role('owner', 'manager', 'kitchen') and p_order->>'channel' = 'counter';
  v_set public.settings;
  v_token uuid;
  v_name text := trim(coalesce(p_order->>'name', ''));
  v_phone text := regexp_replace(regexp_replace(coalesce(p_order->>'phone', ''), '[^0-9]', '', 'g'), '^(00231|231)', '0');
  v_kind text := coalesce(p_order->>'kind', '');
  v_place text := trim(coalesce(p_order->>'place', ''));
  v_note text := trim(coalesce(p_order->>'note', ''));
  v_wanted timestamptz;
  v_zone public.delivery_zones;
  v_promo jsonb;
  v_sub numeric := 0;
  v_total numeric;
  v_id bigint;
  v_line record;
  v_item public.menu_items;
  v_left int;
begin
  begin
    v_token := (p_order->>'token')::uuid;
    v_wanted := nullif(p_order->>'wanted_at', '')::timestamptz;
  exception when others then raise exception 'Something is wrong with this order. Reload the page.'; end;
  if v_token is null then raise exception 'This order is missing its key. Reload the page.'; end if;

  -- One order at a time: keeps the numbers in line, and two people can't buy the last plate.
  perform pg_advisory_xact_lock(hashtext('quick-wackin-orders'));

  -- Same order sent twice (bad connection): give back the first one.
  if exists (select 1 from public.orders where token = v_token) then return public.track_order(v_token); end if;

  select * into v_set from public.settings;
  if v_counter then
    if v_name = '' then v_name := 'Walk-in'; end if;
  else
    if not public.shop_open(v_now) then raise exception 'The kitchen is closed right now.'; end if;
    if not v_set.taking_orders then raise exception 'The kitchen is too busy for online orders right now. Please call.'; end if;
    if length(v_name) < 2 then raise exception 'Please give your name.'; end if;
    if length(v_phone) not between 9 and 15 then raise exception 'Please check your phone number.'; end if;
    -- Slow down fake orders.
    if (select count(*) from public.orders where phone = v_phone and channel = 'web' and created_at > v_now - interval '1 hour') >= 5
       or (select count(*) from public.orders where channel = 'web' and created_at > v_now - interval '10 minutes') >= 60 then
      raise exception 'Too many orders right now. Please call the shop.';
    end if;
  end if;
  if length(v_name) > 60 or length(v_phone) > 15 or length(v_place) > 200 or length(v_note) > 300 then raise exception 'Some of that is too long. Please shorten it.'; end if;

  if v_kind = 'delivery' then
    if not v_set.delivery_on then raise exception 'We are not delivering right now. Choose pick up or eat here.'; end if;
    if coalesce(p_order->>'zone_id', '') ~ '^[0-9]{1,15}$' then
      select * into v_zone from public.delivery_zones where id = (p_order->>'zone_id')::bigint and active;
    end if;
    if v_zone.id is null then raise exception 'Choose your area.'; end if;
    if length(v_place) < 4 then raise exception 'Tell us where to bring it.'; end if;
    if length(v_phone) < 9 then raise exception 'A delivery needs a phone number.'; end if;
  elsif v_kind not in ('pickup', 'eat_in') then
    raise exception 'Choose pick up or eat here.';
  end if;
  if v_wanted is not null and ((v_wanted at time zone 'UTC')::date <> v_date or v_wanted < v_now or not public.shop_open(v_wanted)) then
    raise exception 'Choose a later time today, before we close.';
  end if;

  if jsonb_typeof(p_order->'items') is distinct from 'array' or jsonb_array_length(p_order->'items') not between 1 and 40 then
    raise exception 'Your bag is empty.';
  end if;
  if exists (select 1 from jsonb_array_elements(p_order->'items') e where coalesce(e->>'qty', '') !~ '^[0-9]{1,2}$') then
    raise exception 'Please check the amounts in your bag.';
  end if;

  insert into public.orders (token, shop_date, number, channel, taken_by, name, phone, kind, zone, place, note, wanted_at, subtotal, total)
  values (v_token, v_date, (select coalesce(max(number), 0) + 1 from public.orders where shop_date = v_date),
          case when v_counter then 'counter' else 'web' end, case when v_counter then auth.uid() end,
          v_name, v_phone, v_kind, coalesce(v_zone.name, ''), v_place, v_note, v_wanted, 0, 0)
  returning id into v_id;

  for v_line in select e->>'id' as id, sum((e->>'qty')::int)::int as qty from jsonb_array_elements(p_order->'items') e group by 1 loop
    if v_line.qty not between 1 and 50 then raise exception 'Please check the amounts in your bag.'; end if;
    select * into v_item from public.menu_items where id = v_line.id;
    if not found then raise exception 'Something in your bag is no longer on the menu.'; end if;
    if not v_item.available then raise exception '% is sold out.', v_item.name; end if;
    if v_item.days is not null and not (v_dow = any (v_item.days)) then raise exception '% is not cooked today.', v_item.name; end if;
    v_left := public.plates_left(v_item.id, v_date);
    if v_left = 0 then raise exception '% is sold out.', v_item.name; end if;
    if v_left < v_line.qty then raise exception 'Only % left of %.', v_left, v_item.name; end if;
    insert into public.order_items (order_id, item_id, name, price, qty) values (v_id, v_item.id, v_item.name, v_item.price, v_line.qty);
    v_sub := v_sub + v_item.price * v_line.qty;
  end loop;

  if coalesce(trim(p_order->>'promo'), '') <> '' then v_promo := public.check_promo(p_order->>'promo', v_sub); end if;
  v_total := v_sub - coalesce((v_promo->>'discount')::numeric, 0) + coalesce(v_zone.fee, 0);
  update public.orders set subtotal = v_sub, promo = v_promo->>'code', discount = coalesce((v_promo->>'discount')::numeric, 0),
    delivery_fee = coalesce(v_zone.fee, 0), total = v_total where id = v_id;
  return public.track_order(v_token);
end $$;

create or replace function public.cancel_my_order(p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'cancelled', cancelled_at = now(), cancel_reason = 'Customer cancelled'
  where token = p_token and status = 'new';
  if not found then raise exception 'The kitchen has started, so it is too late to cancel here. Please call.'; end if;
  return public.track_order(p_token);
end $$;

create or replace function public.rate_order(p_token uuid, p_stars int, p_comment text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  select id into v_id from public.orders where token = p_token and status = 'done';
  if v_id is null then raise exception 'You can rate this order after you get it.'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choose 1 to 5 stars.'; end if;
  insert into public.ratings (order_id, stars, comment) values (v_id, p_stars, left(trim(coalesce(p_comment, '')), 400))
  on conflict (order_id) do update set stars = excluded.stars, comment = excluded.comment;
  return public.track_order(p_token);
end $$;

-- ───────────── what staff can call ─────────────

create or replace function public.move_order(p_id bigint, p_status text, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v public.orders; v_role text := public.my_role();
begin
  if v_role is null then raise exception 'Staff only.'; end if;
  select * into v from public.orders where id = p_id for update;
  if not found then raise exception 'That order does not exist.'; end if;
  if v_role = 'rider' and not (v.kind = 'delivery' and ((p_status = 'out' and v.status = 'ready' and v.rider_id is null)
       or (v.rider_id = auth.uid() and p_status in ('out', 'done')))) then
    raise exception 'That is not your delivery.';
  end if;
  if not (case p_status
      when 'cooking' then v.status = 'new'
      when 'ready' then v.status = 'cooking'
      when 'out' then v.status = 'ready' and v.kind = 'delivery'
      when 'done' then v.status = 'out' or (v.status = 'ready' and v.kind <> 'delivery')
      when 'cancelled' then v.status not in ('done', 'cancelled')
      else false end) then
    raise exception 'This order is already marked %. Refresh the page.', v.status;
  end if;
  if p_status = 'cancelled' and length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Say why it is cancelled.'; end if;

  update public.orders set status = p_status,
    cooking_at = case when p_status = 'cooking' then now() else cooking_at end,
    ready_at = case when p_status = 'ready' then now() else ready_at end,
    out_at = case when p_status = 'out' then now() else out_at end,
    done_at = case when p_status = 'done' then now() else done_at end,
    cancelled_at = case when p_status = 'cancelled' then now() else cancelled_at end,
    cancel_reason = case when p_status = 'cancelled' then left(trim(p_reason), 200) else cancel_reason end,
    rider_id = case when p_status = 'out' and v_role = 'rider' then auth.uid() else rider_id end
  where id = p_id;

  if p_status = 'cooking' then
    insert into public.stock_moves (ingredient_id, change, reason, order_id, by_user)
    select r.ingredient_id, -sum(r.qty * i.qty), 'order', p_id, auth.uid()
    from public.order_items i join public.recipes r on r.item_id = i.item_id where i.order_id = p_id group by 1;
  elsif p_status = 'cancelled' then
    insert into public.activity (by_user, what) values (auth.uid(), format('Cancelled order %s of %s ($%s): %s', v.number, v.shop_date, v.total, left(trim(p_reason), 200)));
  end if;
end $$;

create or replace function public.set_paid(p_id bigint, p_with text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.has_role('owner', 'manager', 'kitchen') or exists (select 1 from public.orders where id = p_id and rider_id = auth.uid() and public.has_role('rider'))) then
    raise exception 'Staff only.';
  end if;
  if p_with is null or p_with not in ('cash', 'orange', 'momo', 'other') then raise exception 'Choose how they paid.'; end if;
  update public.orders set paid_with = p_with, paid_at = now() where id = p_id and paid_at is null and status <> 'cancelled';
  if not found then raise exception 'This order is already paid or cancelled.'; end if;
end $$;

create or replace function public.give_rider(p_id bigint, p_rider uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('owner', 'manager', 'kitchen') then raise exception 'Staff only.'; end if;
  if p_rider is not null and not exists (select 1 from public.staff where user_id = p_rider and active) then raise exception 'That person is not working here.'; end if;
  update public.orders set rider_id = p_rider where id = p_id and kind = 'delivery' and status not in ('done', 'cancelled');
  if not found then raise exception 'That delivery is finished.'; end if;
end $$;

create or replace function public.set_pot(p_item text, p_plates int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_date date := (now() at time zone 'UTC')::date;
begin
  if not public.has_role('owner', 'manager', 'kitchen') then raise exception 'Staff only.'; end if;
  if p_plates is null then delete from public.pots where shop_date = v_date and item_id = p_item; return; end if;
  if p_plates not between 0 and 2000 then raise exception 'Write a number of plates from 0 to 2000.'; end if;
  insert into public.pots values (v_date, p_item, p_plates) on conflict (shop_date, item_id) do update set plates = excluded.plates;
end $$;

-- p_amount is always a plain positive number; for 'counted' it is what is really on the shelf.
create or replace function public.move_stock(p_ingredient bigint, p_reason text, p_amount numeric, p_cost numeric default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_have numeric; v_change numeric;
begin
  if not public.has_role('owner', 'manager', 'kitchen') then raise exception 'Staff only.'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 1000000 or (p_amount = 0 and p_reason <> 'counted') then raise exception 'Write how much.'; end if;
  select on_hand into v_have from public.ingredients where id = p_ingredient for update;
  if not found then raise exception 'That is not in the stock room.'; end if;
  v_change := case p_reason when 'bought' then p_amount when 'cooked' then -p_amount when 'wasted' then -p_amount when 'counted' then p_amount - v_have end;
  if v_change is null then raise exception 'Choose bought, cooked, wasted or counted.'; end if;
  if v_change = 0 then return; end if;
  insert into public.stock_moves (ingredient_id, change, reason, cost, by_user)
  values (p_ingredient, v_change, p_reason, case when p_reason = 'bought' then p_cost end, auth.uid());
  if p_reason = 'bought' and p_cost > 0 then update public.ingredients set unit_cost = round(p_cost / p_amount, 2) where id = p_ingredient; end if;
end $$;

-- Every number on the owner's page, for any range of days. Sales count orders that were handed over.
create or replace function public.report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.has_role('owner', 'manager') then raise exception 'Only the owner or manager can see this.'; end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 400 then raise exception 'Choose a shorter range of days.'; end if;
  with o as (select * from public.orders where shop_date between p_from and p_to),
  d as (select * from o where status = 'done'),
  l as (select i.*, m.section, d.shop_date from public.order_items i join d on d.id = i.order_id join public.menu_items m on m.id = i.item_id),
  mv as (select s.*, g.name, g.unit from public.stock_moves s join public.ingredients g on g.id = s.ingredient_id
         where (s.at at time zone 'UTC')::date between p_from and p_to)
  select jsonb_build_object(
    'sales', (select coalesce(sum(total), 0) from d),
    'orders', (select count(*) from d),
    'plates', (select coalesce(sum(qty), 0) from l where section not in ('drinks', 'addons')),
    'open', (select count(*) from o where status not in ('done', 'cancelled')),
    'unpaid', (select coalesce(sum(total), 0) from d where paid_at is null),
    'discounts', (select coalesce(sum(discount), 0) from d),
    'before', (select coalesce(sum(total), 0) from public.orders where status = 'done' and shop_date between p_from - (p_to - p_from + 1) and p_from - 1),
    'dishes', (select coalesce(jsonb_agg(x order by x.qty desc, x.name), '[]') from (select item_id as id, max(name) as name, max(section) as section, sum(qty) as qty, sum(qty * price) as money from l group by 1) x),
    'days', (select jsonb_agg(jsonb_build_object('day', g::date, 'money', coalesce((select sum(total) from d where shop_date = g::date), 0), 'orders', (select count(*) from d where shop_date = g::date)) order by g) from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g),
    'hours', (select coalesce(jsonb_agg(x order by x.hour), '[]') from (select extract(hour from created_at at time zone 'UTC')::int as hour, count(*) as orders from o where status <> 'cancelled' group by 1) x),
    'kinds', (select coalesce(jsonb_agg(x order by x.orders desc), '[]') from (select kind, count(*) as orders, sum(total) as money from d group by 1) x),
    'channels', (select coalesce(jsonb_agg(x order by x.orders desc), '[]') from (select channel, count(*) as orders, sum(total) as money from d group by 1) x),
    'payments', (select coalesce(jsonb_agg(x order by x.money desc), '[]') from (select coalesce(paid_with, 'unpaid') as paid_with, count(*) as orders, sum(total) as money from d group by 1) x),
    'cancelled', (select coalesce(jsonb_agg(x order by x.orders desc), '[]') from (select cancel_reason as reason, count(*) as orders, sum(total) as money from o where status = 'cancelled' group by 1) x),
    'cook_minutes', (select round(avg(extract(epoch from ready_at - cooking_at) / 60)::numeric, 1) from o where ready_at is not null and cooking_at is not null),
    'deliveries', jsonb_build_object(
      'made', (select count(*) from d where kind = 'delivery'),
      'fees', (select coalesce(sum(delivery_fee), 0) from d where kind = 'delivery'),
      'minutes', (select round(avg(extract(epoch from done_at - out_at) / 60)::numeric, 1) from d where kind = 'delivery' and out_at is not null),
      'riders', (select coalesce(jsonb_agg(x order by x.orders desc), '[]') from (select coalesce(s.name, 'No rider set') as name, count(*) as orders, sum(d.delivery_fee) as fees, round(avg(extract(epoch from done_at - out_at) / 60)::numeric, 1) as minutes from d left join public.staff s on s.user_id = d.rider_id where kind = 'delivery' group by 1) x),
      'zones', (select coalesce(jsonb_agg(x order by x.orders desc), '[]') from (select zone as name, count(*) as orders, sum(total) as money from d where kind = 'delivery' group by 1) x)),
    'stock', jsonb_build_object(
      'spent', (select coalesce(sum(cost), 0) from mv where reason = 'bought'),
      'used', (select coalesce(jsonb_agg(x order by x.used desc), '[]') from (select name, max(unit) as unit, -sum(change) filter (where reason in ('cooked', 'order')) as used, coalesce(-sum(change) filter (where reason = 'wasted'), 0) as wasted from mv group by name having coalesce(sum(change) filter (where reason in ('cooked', 'order', 'wasted')), 0) <> 0) x)),
    'ratings', jsonb_build_object(
      'average', (select round(avg(t.stars), 1) from public.ratings t join o on o.id = t.order_id),
      'count', (select count(*) from public.ratings t join o on o.id = t.order_id),
      'latest', (select coalesce(jsonb_agg(x), '[]') from (select t.stars, t.comment, o.name, o.shop_date as day from public.ratings t join o on o.id = t.order_id order by t.created_at desc limit 20) x))
  ) into r;
  return r;
end $$;

create or replace function public.customers() returns table (phone text, name text, orders bigint, spent numeric, last_order timestamptz, favourite text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_role('owner', 'manager') then raise exception 'Only the owner or manager can see this.'; end if;
  return query
    select o.phone, (array_agg(o.name order by o.id desc))[1], count(*), sum(o.total), max(o.created_at),
      (select i.name from public.order_items i join public.orders p on p.id = i.order_id
        where p.phone = o.phone and p.status = 'done' group by i.name order by sum(i.qty) desc, i.name limit 1)
    from public.orders o where o.status = 'done' and o.phone <> '' group by o.phone order by count(*) desc, sum(o.total) desc limit 500;
end $$;

do $$ declare t text; begin
  foreach t in array array['settings', 'promos', 'delivery_zones'] loop
    execute format('drop trigger if exists log_change on public.%I', t);
    execute format('create trigger log_change after insert or update on public.%I for each row execute function public.log_change()', t);
  end loop;
end $$;

-- Close every function, then open only the ones meant to be called from outside.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant execute on function public.shop_info(), public.check_promo(text, numeric), public.track_order(uuid), public.place_order(jsonb),
  public.cancel_my_order(uuid), public.rate_order(uuid, int, text) to anon, authenticated;
grant execute on function public.my_role(), public.has_role(text[]), public.move_order(bigint, text, text), public.set_paid(bigint, text),
  public.give_rider(bigint, uuid), public.set_pot(text, int), public.plates_left(text, date), public.move_stock(bigint, text, numeric, numeric),
  public.report(date, date), public.customers() to authenticated;
-- The staff edge function works as service_role.
grant select, insert, update, delete on public.staff, public.setup_codes, public.activity to service_role;
