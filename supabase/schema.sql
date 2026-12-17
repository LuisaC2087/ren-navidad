-- =====================================================================
-- Fiesta de Navidad ren® — esquema completo para Supabase
-- Pegar entero en: Supabase → SQL Editor → New query → Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table if not exists public.game_state (
  id                    int primary key default 1 check (id = 1),
  status                text not null default 'LOBBY'
                        check (status in ('LOBBY','BATTLE_ROYALE','CAZADORES_REGALOS','FIN')),
  current_round         int  not null default 0,
  round_message         text,
  countdown_until       timestamptz,
  gift_hunt_started_at  timestamptz,
  gift_hunt_duration    int  not null default 45 check (gift_hunt_duration between 10 and 300),
  updated_at            timestamptz not null default now()
);

insert into public.game_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.players (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(trim(name)) between 2 and 40),
  avatar             text not null check (char_length(avatar) <= 16),
  is_alive           boolean not null default true,
  elimination_reason text,
  eliminated_round   int,
  gift_score         int not null default 0,
  gift_finished      boolean not null default false,
  created_at         timestamptz not null default now()
);

create index if not exists players_score_idx on public.players (gift_score desc);
create index if not exists players_alive_idx on public.players (is_alive);

-- updated_at automático
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists game_state_touch on public.game_state;
create trigger game_state_touch before update on public.game_state
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security (acceso público sin login)
-- ---------------------------------------------------------------------
alter table public.game_state enable row level security;
alter table public.players    enable row level security;

-- Los proyectos nuevos de Supabase no otorgan privilegios de tabla por defecto
grant usage on schema public to anon, authenticated;
grant select, update on public.game_state to anon, authenticated;
grant select, insert on public.players    to anon, authenticated;

drop policy if exists "game_state read"   on public.game_state;
drop policy if exists "game_state update" on public.game_state;
create policy "game_state read"   on public.game_state for select using (true);
create policy "game_state update" on public.game_state for update using (true) with check (true);

drop policy if exists "players read"   on public.players;
drop policy if exists "players insert" on public.players;
create policy "players read"   on public.players for select using (true);
create policy "players insert" on public.players for insert
  with check (is_alive = true and gift_score = 0 and gift_finished = false);
-- Las actualizaciones/borrados de jugadores solo ocurren vía funciones RPC (security definer).

-- ---------------------------------------------------------------------
-- Funciones RPC
-- ---------------------------------------------------------------------

-- Hora del servidor (para sincronizar relojes de los celulares)
create or replace function public.server_now() returns timestamptz
language sql stable as $$ select now() $$;

-- Juego 1: inicia el conteo dramático (3..2..1)
create or replace function public.br_countdown() returns void
language plpgsql security definer set search_path = public as $$
begin
  update game_state
     set status = 'BATTLE_ROYALE',
         countdown_until = now() + interval '3.5 seconds',
         round_message = '¡Preparados para la siguiente ronda!'
   where id = 1;
end $$;

-- Juego 1: elimina al azar dejando p_keep sobrevivientes
create or replace function public.br_eliminate(p_keep int) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_alive int; v_round int; v_count int;
  v_reasons text[] := array[
    'Un trineo se averió 🛷',
    'Se quedó comiendo buñuelos 🍩',
    'Lo atrapó el Grinch 💚',
    'Se quedó sin papel de regalo 🎁',
    'Se durmió esperando a Santa 😴',
    'Un reno le pisó el pie 🦌',
    'Se enredó con las luces del árbol 🎄',
    'Se fue a buscar natilla y no volvió 🥣',
    'Lo pusieron en la lista de traviesos 📜',
    'Se resbaló en la nieve ❄️',
    'Se quedó cantando villancicos 🎶',
    'Un elfo le escondió los zapatos 🧝'
  ];
begin
  if p_keep < 1 then p_keep := 1; end if;
  select count(*) into v_alive from players where is_alive;
  if v_alive <= p_keep then
    update game_state set countdown_until = null where id = 1;
    return 0;
  end if;

  update game_state set current_round = current_round + 1
   where id = 1 returning current_round into v_round;

  with victims as (
    select id from players where is_alive order by random() limit (v_alive - p_keep)
  )
  update players p
     set is_alive = false,
         eliminated_round = v_round,
         elimination_reason = v_reasons[1 + floor(random() * array_length(v_reasons, 1))::int]
    from victims v
   where p.id = v.id;
  get diagnostics v_count = row_count;

  update game_state
     set countdown_until = null,
         round_message = case
           when p_keep = 1 then '¡Tenemos un ganador!'
           when p_keep = 2 then '¡Tenemos 2 finalistas!'
           else format('Ronda %s: ¡quedan %s en pie!', v_round, p_keep) end
   where id = 1;
  return v_count;
end $$;

-- Juego 1: reiniciar
create or replace function public.br_reset() returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set is_alive = true, elimination_reason = null, eliminated_round = null where true;
  update game_state set current_round = 0, round_message = null, countdown_until = null where id = 1;
end $$;

-- Juego 2: iniciar partida (4 s de conteo antes de empezar)
create or replace function public.gh_start(p_duration int) returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set gift_score = 0, gift_finished = false where true;
  update game_state
     set status = 'CAZADORES_REGALOS',
         gift_hunt_started_at = now() + interval '4 seconds',
         gift_hunt_duration = greatest(10, least(300, p_duration))
   where id = 1;
end $$;

-- Juego 2: enviar puntaje (validación de tiempo y de rango)
create or replace function public.gh_submit(p_player uuid, p_score int) returns void
language plpgsql security definer set search_path = public as $$
declare v_start timestamptz; v_dur int;
begin
  select gift_hunt_started_at, gift_hunt_duration into v_start, v_dur from game_state where id = 1;
  if v_start is null then raise exception 'La partida no ha iniciado'; end if;
  if now() < v_start + make_interval(secs => v_dur - 3) then raise exception 'Envío anticipado'; end if;
  if now() > v_start + make_interval(secs => v_dur + 60) then raise exception 'Tiempo de envío agotado'; end if;
  if p_score > v_dur * 60 or p_score < -2000 then raise exception 'Puntaje inválido'; end if;
  update players set gift_score = p_score, gift_finished = true
   where id = p_player and not gift_finished;
end $$;

-- Juego 2: reiniciar puntajes
create or replace function public.gh_reset() returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set gift_score = 0, gift_finished = false where true;
  update game_state set gift_hunt_started_at = null where id = 1;
end $$;

-- Nuevo evento: borra todo
create or replace function public.reset_event() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from players where true;
  update game_state
     set status = 'LOBBY', current_round = 0, round_message = null,
         countdown_until = null, gift_hunt_started_at = null, gift_hunt_duration = 45
   where id = 1;
end $$;

grant execute on function public.server_now(), public.br_countdown(), public.br_eliminate(int),
  public.br_reset(), public.gh_start(int), public.gh_submit(uuid, int), public.gh_reset(),
  public.reset_event() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------
alter table public.players replica identity full;
alter table public.game_state replica identity full;

do $$
begin
  begin alter publication supabase_realtime add table public.game_state; exception when duplicate_object then null; end;
  -- players NO va en Realtime: cada cambio se cobra × cada celular y con 100 jugadores
  -- supera el límite del plan gratis. La app la consulta periódicamente.
end $$;

-- ---------------------------------------------------------------------
-- Batalla de Nieve (también disponible por separado en migration_arena.sql)
-- ---------------------------------------------------------------------

alter table public.game_state add column if not exists arena_started_at timestamptz;
alter table public.players    add column if not exists eliminated_at   timestamptz;

-- Inicia la arena: todos vuelven a estar vivos
create or replace function public.arena_start(p_duration int) returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set is_alive = true, elimination_reason = null,
                     eliminated_round = null, eliminated_at = null where true;
  update game_state
     set status = 'BATTLE_ROYALE', current_round = 0, countdown_until = null,
         round_message = '¡Batalla de bolas de nieve!', arena_started_at = now()
   where id = 1;
end $$;

-- Congela a un jugador (nunca deja la partida sin sobrevivientes)
create or replace function public.arena_freeze(p_player uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from players where is_alive) <= 1 then return false; end if;
  update players
     set is_alive = false, elimination_reason = left(p_reason, 120), eliminated_at = now()
   where id = p_player and is_alive;
  return found;
end $$;

-- La rifa también registra la hora de eliminación
create or replace function public.br_eliminate(p_keep int) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_alive int; v_round int; v_count int;
  v_reasons text[] := array[
    'Un trineo se averió 🛷','Se quedó comiendo buñuelos 🍩','Lo atrapó el Grinch 💚',
    'Se quedó sin papel de regalo 🎁','Se durmió esperando a Santa 😴','Un reno le pisó el pie 🦌',
    'Se enredó con las luces del árbol 🎄','Se fue a buscar natilla y no volvió 🥣',
    'Lo pusieron en la lista de traviesos 📜','Se resbaló en la nieve ❄️',
    'Se quedó cantando villancicos 🎶','Un elfo le escondió los zapatos 🧝'
  ];
begin
  if p_keep < 1 then p_keep := 1; end if;
  select count(*) into v_alive from players where is_alive;
  if v_alive <= p_keep then
    update game_state set countdown_until = null where id = 1;
    return 0;
  end if;
  update game_state set current_round = current_round + 1
   where id = 1 returning current_round into v_round;
  with victims as (
    select id from players where is_alive order by random() limit (v_alive - p_keep)
  )
  update players p
     set is_alive = false, eliminated_round = v_round, eliminated_at = now(),
         elimination_reason = v_reasons[1 + floor(random() * array_length(v_reasons, 1))::int]
    from victims v
   where p.id = v.id;
  get diagnostics v_count = row_count;
  update game_state
     set countdown_until = null,
         round_message = case
           when p_keep = 1 then '¡Tenemos un ganador!'
           when p_keep = 2 then '¡Tenemos 2 finalistas!'
           else format('Ronda %s: ¡quedan %s en pie!', v_round, p_keep) end
   where id = 1;
  return v_count;
end $$;

create or replace function public.br_reset() returns void
language plpgsql security definer set search_path = public as $$
begin
  update players set is_alive = true, elimination_reason = null,
                     eliminated_round = null, eliminated_at = null where true;
  update game_state set current_round = 0, round_message = null,
                        countdown_until = null, arena_started_at = null where id = 1;
end $$;

grant execute on function public.arena_start(int), public.arena_freeze(uuid, text) to anon, authenticated;
