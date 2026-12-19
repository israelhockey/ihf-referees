-- IHF Referee System — database
-- Run this once in the Supabase SQL editor (new project).


-- ---------- Settings & pay ----------
create table if not exists settings (
  key text primary key,
  value numeric not null,
  label text
);
insert into settings(key,value,label) values
  ('bonus_every',4,'Games per bonus'),
  ('bonus_amount',100,'Bonus amount (NIS)'),
  ('gas_amount',0,'Gas / travel per game (NIS)'),
  ('drop_cutoff_hours',48,'Refs can drop a game up to this many hours before')
on conflict (key) do nothing;

create table if not exists pay_tiers (
  code text primary key,
  label text not null,
  ref_rate numeric not null default 0,
  linesman_rate numeric not null default 0
);
insert into pay_tiers(code,label) values
  ('A','D1 + D2'),('B','Masters + U16'),('C','U13 + U10 + Girls')
on conflict (code) do nothing;

create table if not exists leagues (
  code text primary key,
  name text not null,
  tier text not null references pay_tiers(code),
  default_slots text[] not null,          -- e.g. {R,R,L,L}
  sort int not null default 0
);
insert into leagues(code,name,tier,default_slots,sort) values
  ('D1','INHL D1','A','{R,R,L,L}',1),
  ('D2','INHL D2','A','{R,R}',2),
  ('MASTERS','Masters','B','{R,R}',3),
  ('U16','Junior U16','B','{R,R}',4),
  ('U13','Youth U13','C','{R,R}',5),
  ('U10','Kids U10','C','{R}',6),
  ('GIRLS','Girls','C','{R}',7)
on conflict (code) do nothing;

-- ---------- People ----------
create table if not exists refs (
  id uuid primary key default gen_random_uuid(),
  full_name text not null unique,
  grade text,                    -- A / B / C (Ofer's grade)
  employer text,
  phone text,
  email text,
  lang text not null default 'he',   -- he / en / ru
  blocked_teams text[] not null default '{}',  -- teams they play/coach for
  token uuid not null unique default gen_random_uuid(),  -- their personal link
  claimed_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- every spelling we have seen for a ref (game sheets, spreadsheet, chat)
create table if not exists ref_aliases (
  alias_norm text primary key,
  ref_id uuid not null references refs(id) on delete cascade
);

create or replace function norm_name(t text) returns text
language sql immutable as $$
  select lower(regexp_replace(trim(coalesce(t,'')), '\s+', ' ', 'g'))
$$;

create or replace function find_ref(t text) returns uuid
language sql stable as $$
  select coalesce(
    (select ref_id from ref_aliases where alias_norm = norm_name(t)),
    (select id from refs where norm_name(full_name) = norm_name(t)))
$$;

create table if not exists admins (
  email text primary key,         -- admin logs in with this email (magic link)
  name text
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from admins where lower(email) = lower(auth.jwt() ->> 'email'))
$$;

-- ---------- Games & slots ----------
create table if not exists games (
  id uuid primary key default gen_random_uuid(),
  site_game_id text unique,           -- id on ihfi.co.il
  code text,                          -- e.g. D2-RND1-GM23
  starts_at timestamptz not null,
  venue text,
  league text not null references leagues(code),
  home text not null,
  away text not null,
  status text not null default 'scheduled'
    check (status in ('scheduled','final','cancelled','postponed')),
  home_score int,
  away_score int,
  site_officials text[] not null default '{}',   -- names on the federation game sheet
  note text,
  updated_at timestamptz not null default now()
);
create index if not exists games_starts_idx on games(starts_at);

create table if not exists slots (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references games(id) on delete cascade,
  role text not null check (role in ('R','L')),   -- Referee / Linesman
  position int not null,
  ref_id uuid references refs(id),
  gas boolean not null default false,
  taken_at timestamptz,
  unique (game_id, role, position)
);
create index if not exists slots_ref_idx on slots(ref_id);

create table if not exists slot_log (
  id bigserial primary key,
  slot_id uuid,
  ref_id uuid,
  action text,           -- take / drop / assign / unassign
  at timestamptz not null default now()
);

-- create the empty slots for a game from its league defaults
create or replace function make_slots(g uuid) returns void
language plpgsql as $$
declare r text; n_r int := 0; n_l int := 0;
begin
  for r in select unnest(l.default_slots) from games ga join leagues l on l.code = ga.league where ga.id = g loop
    if r = 'R' then n_r := n_r + 1;
      insert into slots(game_id, role, position) values (g,'R',n_r) on conflict do nothing;
    else n_l := n_l + 1;
      insert into slots(game_id, role, position) values (g,'L',n_l) on conflict do nothing;
    end if;
  end loop;
end $$;

create or replace function games_after_insert() returns trigger
language plpgsql as $$ begin perform make_slots(new.id); return new; end $$;
drop trigger if exists trg_games_slots on games;
create trigger trg_games_slots after insert on games
  for each row execute function games_after_insert();

-- ---------- Pay ----------
-- one row per slot a ref actually worked (game final)
create or replace view worked_slots as
select s.id slot_id, s.ref_id, g.id game_id, g.starts_at, g.league, s.role, s.gas,
       case when s.role = 'R' then t.ref_rate else t.linesman_rate end
         + case when s.gas then (select value from settings where key='gas_amount') else 0 end as amount
from slots s
join games g on g.id = s.game_id
join leagues l on l.code = g.league
join pay_tiers t on t.code = l.tier
where s.ref_id is not null and g.status = 'final';

-- Bonus: every N worked games in the season = X NIS
create or replace view ref_pay_summary as
select r.id ref_id, r.full_name,
  count(w.slot_id)::int games_worked,
  coalesce(sum(w.amount),0) game_pay,
  (floor(count(w.slot_id) / (select value from settings where key='bonus_every'))
     * (select value from settings where key='bonus_amount')) bonus_pay,
  (count(w.slot_id)::int % (select value from settings where key='bonus_every')::int) toward_next_bonus
from refs r left join worked_slots w on w.ref_id = r.id
group by r.id, r.full_name;

-- monthly breakdown for paying people (by tier, like the old spreadsheet)
create or replace view ref_pay_monthly as
select w.ref_id, r.full_name,
  to_char(w.starts_at at time zone 'Asia/Jerusalem','YYYY-MM') as month,
  count(*) filter (where l.tier='A')::int tier_a,
  count(*) filter (where l.tier='B')::int tier_b,
  count(*) filter (where l.tier='C')::int tier_c,
  count(*) filter (where w.gas)::int gas,
  sum(w.amount) amount
from worked_slots w join refs r on r.id = w.ref_id join leagues l on l.code = w.league
group by 1,2,3;

-- games where the federation game sheet disagrees with our assignments
create or replace view game_mismatches as
select g.id game_id, g.starts_at, g.league, g.home, g.away,
  g.site_officials,
  array(select r.full_name from slots s join refs r on r.id=s.ref_id where s.game_id=g.id order by s.role desc, s.position) assigned
from games g
where g.status = 'final' and cardinality(g.site_officials) > 0
  and (
    exists (select 1 from unnest(g.site_officials) o
            where find_ref(o) is null
               or find_ref(o) not in (select ref_id from slots where game_id=g.id and ref_id is not null))
    or exists (select 1 from slots s where s.game_id=g.id and s.ref_id is not null
               and s.ref_id not in (select find_ref(o) from unnest(g.site_officials) o where find_ref(o) is not null))
  );

-- ---------- What a ref can do (via their personal link) ----------
create or replace function ref_by_token(p_token uuid) returns refs
language sql stable security definer set search_path = public as $$
  select * from refs where token = p_token and active
$$;

create or replace function ref_home(p_token uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare me refs; result json;
begin
  me := ref_by_token(p_token);
  if me.id is null then raise exception 'bad_link'; end if;

  select json_build_object(
    'me', json_build_object('id',me.id,'name',me.full_name,'email',me.email,'phone',me.phone,
                            'lang',me.lang,'claimed',me.claimed_at is not null,'blocked_teams',me.blocked_teams),
    'settings', (select json_object_agg(key,value) from settings),
    'pay', (select row_to_json(p) from ref_pay_summary p where p.ref_id = me.id),
    'month_pay', (select coalesce(sum(amount),0) from worked_slots w
                  where w.ref_id = me.id
                    and date_trunc('month', w.starts_at at time zone 'Asia/Jerusalem')
                      = date_trunc('month', now() at time zone 'Asia/Jerusalem')),
    'my_games', coalesce((select json_agg(x order by x.starts_at) from (
        select s.id slot_id, s.role, g.starts_at, g.venue, g.league, g.home, g.away, g.status,
               (g.starts_at - now()) > make_interval(hours => (select value from settings where key='drop_cutoff_hours')::int) can_drop
        from slots s join games g on g.id = s.game_id
        where s.ref_id = me.id and g.starts_at > now() - interval '3 hours' and g.status in ('scheduled','postponed')) x), '[]'),
    'history', coalesce((select json_agg(x order by x.starts_at desc) from (
        select g.starts_at, g.league, g.home, g.away, s.role, w.amount
        from worked_slots w join slots s on s.id = w.slot_id join games g on g.id = w.game_id
        where w.ref_id = me.id) x), '[]'),
    'open_games', coalesce((select json_agg(x order by x.starts_at) from (
        select g.id game_id, g.starts_at, g.venue, g.league, g.home, g.away,
          (select json_agg(json_build_object('slot_id',s.id,'role',s.role) order by s.role desc, s.position)
             from slots s where s.game_id = g.id and s.ref_id is null) open_slots,
          (select json_agg(r.full_name) from slots s join refs r on r.id=s.ref_id where s.game_id=g.id) crew
        from games g
        where g.status = 'scheduled'
          and g.starts_at > now()
          and g.starts_at < now() + interval '21 days'
          and exists (select 1 from slots s where s.game_id = g.id and s.ref_id is null)
          and not exists (select 1 from slots s where s.game_id = g.id and s.ref_id = me.id)
          and not (g.home = any(me.blocked_teams) or g.away = any(me.blocked_teams))) x), '[]')
  ) into result;
  return result;
end $$;

create or replace function ref_take(p_token uuid, p_slot uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me refs; g games; s slots;
begin
  me := ref_by_token(p_token);
  if me.id is null then return 'bad_link'; end if;
  select * into s from slots where id = p_slot for update;
  if s.id is null then return 'not_found'; end if;
  if s.ref_id is not null then return 'already_taken'; end if;
  select * into g from games where id = s.game_id;
  if g.status <> 'scheduled' or g.starts_at < now() then return 'closed'; end if;
  if exists (select 1 from slots where game_id = g.id and ref_id = me.id) then return 'already_on_game'; end if;
  if g.home = any(me.blocked_teams) or g.away = any(me.blocked_teams) then return 'your_team'; end if;
  -- overlapping game (another game starting within 90 minutes)
  if exists (select 1 from slots s2 join games g2 on g2.id = s2.game_id
             where s2.ref_id = me.id and g2.status = 'scheduled'
               and abs(extract(epoch from g2.starts_at - g.starts_at)) < 90*60) then return 'overlap'; end if;
  update slots set ref_id = me.id, taken_at = now() where id = p_slot;
  insert into slot_log(slot_id, ref_id, action) values (p_slot, me.id, 'take');
  return 'ok';
end $$;

create or replace function ref_drop(p_token uuid, p_slot uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me refs; g games; s slots;
begin
  me := ref_by_token(p_token);
  if me.id is null then return 'bad_link'; end if;
  select * into s from slots where id = p_slot for update;
  if s.ref_id is distinct from me.id then return 'not_yours'; end if;
  select * into g from games where id = s.game_id;
  if g.starts_at - now() < make_interval(hours => (select value from settings where key='drop_cutoff_hours')::int)
    then return 'too_late'; end if;
  update slots set ref_id = null, taken_at = null where id = p_slot;
  insert into slot_log(slot_id, ref_id, action) values (p_slot, me.id, 'drop');
  return 'ok';
end $$;

create or replace function ref_save_profile(p_token uuid, p_email text, p_phone text, p_lang text, p_blocked text[])
returns text language plpgsql security definer set search_path = public as $$
declare me refs;
begin
  me := ref_by_token(p_token);
  if me.id is null then return 'bad_link'; end if;
  update refs set
    email = nullif(trim(p_email),''),
    phone = nullif(trim(p_phone),''),
    lang = case when p_lang in ('he','en','ru') then p_lang else lang end,
    blocked_teams = coalesce(p_blocked, '{}'),
    claimed_at = coalesce(claimed_at, case when nullif(trim(p_email),'') is not null or nullif(trim(p_phone),'') is not null then now() end)
  where id = me.id;
  return 'ok';
end $$;

-- list of team names (for the "teams I play/coach for" picker)
create or replace function team_names() returns text[]
language sql stable security definer set search_path = public as $$
  select array(select distinct t from (select home t from games union select away from games) x order by 1)
$$;

-- ---------- Security ----------
alter table settings enable row level security;
alter table pay_tiers enable row level security;
alter table leagues enable row level security;
alter table refs enable row level security;
alter table ref_aliases enable row level security;
alter table admins enable row level security;
alter table games enable row level security;
alter table slots enable row level security;
alter table slot_log enable row level security;

-- admins can do everything; nobody else touches tables directly
do $$ declare t text; begin
  foreach t in array array['settings','pay_tiers','leagues','refs','ref_aliases','games','slots','slot_log'] loop
    execute format('drop policy if exists admin_all on %I', t);
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
drop policy if exists admin_self on admins;
create policy admin_self on admins for select to authenticated using (lower(email) = lower(auth.jwt() ->> 'email'));

-- views run with the caller's rights, so table policies apply
alter view worked_slots set (security_invoker = true);
alter view ref_pay_summary set (security_invoker = true);
alter view ref_pay_monthly set (security_invoker = true);
alter view game_mismatches set (security_invoker = true);

revoke all on function ref_home(uuid), ref_take(uuid,uuid), ref_drop(uuid,uuid),
  ref_save_profile(uuid,text,text,text,text[]), team_names() from public;
grant execute on function ref_home(uuid), ref_take(uuid,uuid), ref_drop(uuid,uuid),
  ref_save_profile(uuid,text,text,text,text[]), team_names() to anon, authenticated;
revoke all on function ref_by_token(uuid) from public, anon, authenticated;

-- ---------- Admin actions (Josh / Ofer / Tal) ----------
create or replace function must_be_admin() returns void
language plpgsql stable security definer set search_path = public as $$
begin if not is_admin() then raise exception 'not_admin'; end if; end $$;

create or replace function admin_board(p_from date, p_days int) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform must_be_admin();
  return coalesce((select json_agg(x order by x.starts_at) from (
    select g.id, g.starts_at, g.venue, g.league, g.home, g.away, g.status, g.note, g.code,
      g.home_score, g.away_score, g.site_officials,
      (select json_agg(json_build_object('id',s.id,'role',s.role,'position',s.position,'ref_id',s.ref_id,
                                         'ref_name',r.full_name,'gas',s.gas) order by s.role desc, s.position)
         from slots s left join refs r on r.id=s.ref_id where s.game_id=g.id) slots
    from games g
    where (g.starts_at at time zone 'Asia/Jerusalem')::date >= p_from
      and (g.starts_at at time zone 'Asia/Jerusalem')::date < p_from + p_days) x), '[]');
end $$;

create or replace function admin_assign(p_slot uuid, p_ref uuid) returns text
language plpgsql security definer set search_path = public as $$
declare s slots;
begin
  perform must_be_admin();
  select * into s from slots where id = p_slot;
  if p_ref is not null and exists (select 1 from slots where game_id = s.game_id and ref_id = p_ref and id <> p_slot)
    then return 'already_on_game'; end if;
  update slots set ref_id = p_ref, taken_at = case when p_ref is null then null else now() end where id = p_slot;
  insert into slot_log(slot_id, ref_id, action) values (p_slot, coalesce(p_ref, s.ref_id), case when p_ref is null then 'unassign' else 'assign' end);
  return 'ok';
end $$;

create or replace function admin_toggle_gas(p_slot uuid) returns text
language plpgsql security definer set search_path = public as $$
begin perform must_be_admin(); update slots set gas = not gas where id = p_slot; return 'ok'; end $$;

create or replace function admin_add_slot(p_game uuid, p_role text) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform must_be_admin();
  insert into slots(game_id, role, position)
  values (p_game, p_role, coalesce((select max(position) from slots where game_id=p_game and role=p_role),0)+1);
  return 'ok';
end $$;

create or replace function admin_remove_slot(p_slot uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform must_be_admin();
  delete from slots where id = p_slot and ref_id is null;
  return case when found then 'ok' else 'not_empty' end;
end $$;

create or replace function admin_set_game(p_game uuid, p_status text, p_note text) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform must_be_admin();
  update games set status = coalesce(p_status, status), note = p_note, updated_at = now() where id = p_game;
  return 'ok';
end $$;

-- website wins: copy the officials from the federation game sheet onto our slots
create or replace function admin_use_website(p_game uuid) returns text
language plpgsql security definer set search_path = public as $$
declare g games; o text; rid uuid; n int := 0;
begin
  perform must_be_admin();
  select * into g from games where id = p_game;
  if cardinality(g.site_officials) = 0 then return 'no_site_officials'; end if;
  foreach o in array g.site_officials loop
    if find_ref(o) is null then return 'unknown_name:' || o; end if;
  end loop;
  update slots set ref_id = null where game_id = p_game;
  foreach o in array g.site_officials loop
    n := n + 1; rid := find_ref(o);
    insert into slots(game_id, role, position) values (p_game, 'R', n) on conflict do nothing;
    update slots set ref_id = rid, taken_at = now() where game_id = p_game and role = 'R' and position = n;
  end loop;
  return 'ok';
end $$;

-- link a new spelling to an existing ref
create or replace function admin_add_alias(p_alias text, p_ref uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform must_be_admin();
  insert into ref_aliases(alias_norm, ref_id) values (norm_name(p_alias), p_ref)
  on conflict (alias_norm) do update set ref_id = excluded.ref_id;
  return 'ok';
end $$;

create or replace function admin_refs() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform must_be_admin();
  return coalesce((select json_agg(x order by x.active desc, x.games_worked desc, x.name) from (
    select r.id, r.full_name name, r.grade, r.employer, r.phone, r.email, r.lang, r.token, r.active,
      r.claimed_at is not null claimed,
      coalesce(p.games_worked,0) games_worked, coalesce(p.game_pay,0) game_pay, coalesce(p.bonus_pay,0) bonus_pay,
      (select count(*) from slots s join games g on g.id=s.game_id
        where s.ref_id=r.id and g.status='scheduled' and g.starts_at > now()) upcoming,
      (select count(*) from slot_log l where l.ref_id=r.id and l.action='drop') drops
    from refs r left join ref_pay_summary p on p.ref_id = r.id) x), '[]');
end $$;

create or replace function admin_save_ref(p_id uuid, p_name text, p_grade text, p_phone text, p_email text, p_active boolean)
returns text language plpgsql security definer set search_path = public as $$
begin
  perform must_be_admin();
  if p_id is null then
    insert into refs(full_name, grade, phone, email) values (trim(p_name), nullif(p_grade,''), nullif(p_phone,''), nullif(p_email,''));
  else
    update refs set full_name = trim(p_name), grade = nullif(p_grade,''), phone = nullif(p_phone,''),
      email = nullif(p_email,''), active = coalesce(p_active, active) where id = p_id;
  end if;
  return 'ok';
end $$;

create or replace function admin_new_link(p_id uuid) returns text
language plpgsql security definer set search_path = public as $$
begin perform must_be_admin(); update refs set token = gen_random_uuid() where id = p_id; return 'ok'; end $$;

-- pay for one month: games by tier, gas, game pay, and bonuses reached that month
create or replace function admin_pay(p_month text) returns json
language plpgsql stable security definer set search_path = public as $$
declare every numeric := (select value from settings where key='bonus_every');
        amt numeric := (select value from settings where key='bonus_amount');
begin
  perform must_be_admin();
  return coalesce((select json_agg(x order by x.total desc) from (
    select m.full_name name, m.tier_a, m.tier_b, m.tier_c, m.gas, m.amount game_pay,
      (floor(c.cum_end / every) - floor(c.cum_start / every)) * amt bonus,
      m.amount + (floor(c.cum_end / every) - floor(c.cum_start / every)) * amt total,
      (m.tier_a + m.tier_b + m.tier_c) games
    from ref_pay_monthly m
    cross join lateral (
      select (select count(*) from worked_slots w where w.ref_id = m.ref_id
                and to_char(w.starts_at at time zone 'Asia/Jerusalem','YYYY-MM') < p_month) cum_start,
             (select count(*) from worked_slots w where w.ref_id = m.ref_id
                and to_char(w.starts_at at time zone 'Asia/Jerusalem','YYYY-MM') <= p_month) cum_end) c
    where m.month = p_month) x), '[]');
end $$;

create or replace function admin_checks() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform must_be_admin();
  return json_build_object(
    'mismatches', coalesce((select json_agg(m order by m.starts_at) from game_mismatches m), '[]'),
    'unknown_names', coalesce((select json_agg(distinct o) from games g, unnest(g.site_officials) o where find_ref(o) is null), '[]'),
    'unconfirmed', coalesce((select json_agg(x order by x.starts_at) from (
        select g.id, g.starts_at, g.league, g.home, g.away, g.note,
          (select json_agg(r.full_name) from slots s join refs r on r.id=s.ref_id where s.game_id=g.id) crew
        from games g where g.status='scheduled' and g.starts_at < now() - interval '1 day') x), '[]'),
    'open_soon', coalesce((select json_agg(x order by x.starts_at) from (
        select g.id, g.starts_at, g.league, g.home, g.away,
          (select count(*) from slots s where s.game_id=g.id and s.ref_id is null) open_spots
        from games g where g.status='scheduled' and g.starts_at between now() and now() + interval '72 hours'
          and exists (select 1 from slots s where s.game_id=g.id and s.ref_id is null)) x), '[]')
  );
end $$;

create or replace function admin_settings() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  perform must_be_admin();
  return json_build_object(
    'settings', (select json_agg(s order by s.key) from settings s),
    'tiers', (select json_agg(t order by t.code) from pay_tiers t),
    'leagues', (select json_agg(l order by l.sort) from leagues l));
end $$;

create or replace function admin_save_settings(p json) returns text
language plpgsql security definer set search_path = public as $$
declare e json;
begin
  perform must_be_admin();
  for e in select * from json_array_elements(p->'settings') loop
    update settings set value = (e->>'value')::numeric where key = e->>'key';
  end loop;
  for e in select * from json_array_elements(p->'tiers') loop
    update pay_tiers set ref_rate = (e->>'ref_rate')::numeric, linesman_rate = (e->>'linesman_rate')::numeric where code = e->>'code';
  end loop;
  for e in select * from json_array_elements(p->'leagues') loop
    update leagues set tier = e->>'tier' where code = e->>'code';
  end loop;
  return 'ok';
end $$;

create or replace function admin_whoami() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('admin', is_admin(), 'name', (select name from admins where lower(email) = lower(auth.jwt() ->> 'email')))
$$;

do $$ declare f text; begin
  foreach f in array array['admin_board(date,int)','admin_assign(uuid,uuid)','admin_toggle_gas(uuid)','admin_add_slot(uuid,text)',
    'admin_remove_slot(uuid)','admin_set_game(uuid,text,text)','admin_use_website(uuid)','admin_add_alias(text,uuid)','admin_refs()',
    'admin_save_ref(uuid,text,text,text,text,boolean)','admin_new_link(uuid)','admin_pay(text)','admin_checks()',
    'admin_settings()','admin_save_settings(json)','admin_whoami()'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------- Daily sync from ihfi.co.il (called by the GitHub job with the service key) ----------
create or replace function sync_upsert_game(p_site_id text, p_league text, p_home text, p_away text, p_starts timestamptz,
  p_venue text, p_status text, p_hs int, p_as int, p_officials text[]) returns text
language plpgsql security definer set search_path = public as $$
declare g games; o text; n int := 0; result text := 'updated';
begin
  if p_site_id is not null then select * into g from games where site_game_id = p_site_id; end if;
  if g.id is null then
    select * into g from games
    where league = p_league
      and (starts_at at time zone 'Asia/Jerusalem')::date = (p_starts at time zone 'Asia/Jerusalem')::date
      and ((home = p_home and away = p_away) or (home = p_away and away = p_home))
      and (site_game_id is null or p_site_id is null or site_game_id = p_site_id)
    order by abs(extract(epoch from starts_at - p_starts)) limit 1;
  end if;
  if g.id is null then
    insert into games(site_game_id, starts_at, venue, league, home, away, status, home_score, away_score, site_officials)
    values (p_site_id, p_starts, p_venue, p_league, p_home, p_away, coalesce(p_status,'scheduled'), p_hs, p_as, coalesce(p_officials,'{}'))
    returning * into g;
    result := 'inserted';
  else
    update games set
      site_game_id = coalesce(p_site_id, site_game_id),
      starts_at = case when p_status = 'final' then starts_at else coalesce(p_starts, starts_at) end,
      venue = coalesce(p_venue, venue), home = p_home, away = p_away,
      status = case when p_status in ('final','postponed') then p_status
                    when p_status = 'scheduled' and status = 'postponed' then 'scheduled' else status end,
      home_score = coalesce(p_hs, home_score), away_score = coalesce(p_as, away_score),
      site_officials = case when cardinality(coalesce(p_officials,'{}')) > 0 then p_officials else site_officials end,
      note = case when p_status = 'final' then null else note end,
      updated_at = now()
    where id = g.id returning * into g;
  end if;
  -- a finished game with nobody assigned: take the refs straight from the website
  if g.status = 'final' and cardinality(g.site_officials) > 0
     and not exists (select 1 from slots where game_id = g.id and ref_id is not null)
     and not exists (select 1 from unnest(g.site_officials) x where find_ref(x) is null) then
    foreach o in array g.site_officials loop
      n := n + 1;
      insert into slots(game_id, role, position) values (g.id, 'R', n) on conflict do nothing;
      update slots set ref_id = find_ref(o), taken_at = now() where game_id = g.id and role = 'R' and position = n;
    end loop;
  end if;
  return result;
end $$;
revoke all on function sync_upsert_game(text,text,text,text,timestamptz,text,text,int,int,text[]) from public, anon, authenticated;
grant execute on function sync_upsert_game(text,text,text,text,timestamptz,text,text,int,int,text[]) to service_role;
