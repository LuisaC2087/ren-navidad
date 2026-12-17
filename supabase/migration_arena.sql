-- =====================================================================
-- Migración: Batalla de Nieve (arena en tiempo real)
-- Ejecutar en Supabase → SQL Editor (es idempotente).
-- =====================================================================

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

-- players fuera de Realtime (la app la consulta periódicamente; evita superar el límite de mensajes)
do $$
begin
  alter publication supabase_realtime drop table public.players;
exception when undefined_object then null;
end $$;
