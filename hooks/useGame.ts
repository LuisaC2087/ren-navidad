"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { serverNow, syncServerTime } from "@/lib/time";
import type { GameState, Player } from "@/types/game";

const uid = () => Math.random().toString(36).slice(2);

function onVisible(cb: () => void) {
  const h = () => document.visibilityState === "visible" && cb();
  document.addEventListener("visibilitychange", h);
  return () => document.removeEventListener("visibilitychange", h);
}

export function useGameState() {
  const [state, setState] = useState<GameState | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data } = await supabase.from("game_state").select("*").eq("id", 1).single();
      if (active && data) {
        const n = data as GameState;
        setState((cur) => (cur && Date.parse(cur.updated_at) > Date.parse(n.updated_at) ? cur : n));
      }
    };
    const ch = supabase
      .channel(`game-state-${uid()}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "game_state" }, (p) => {
        const n = p.new as GameState;
        // Los eventos pueden llegar en desorden: nunca retroceder a un estado más viejo
        if (n && n.id) setState((cur) => (cur && Date.parse(cur.updated_at) > Date.parse(n.updated_at) ? cur : n));
      })
      .subscribe((s) => s === "SUBSCRIBED" && load());
    load();
    const off = onVisible(load);
    return () => {
      active = false;
      off();
      supabase.removeChannel(ch);
    };
  }, []);

  return state;
}

/**
 * Lista de jugadores por consultas periódicas (REST), NO por Supabase Realtime.
 * Realtime cobra cada cambio de fila × cada celular conectado: con 100 jugadores,
 * una eliminación masiva supera el límite del plan gratis y desconecta a todos.
 * @param intervalMs cada cuánto se recarga la lista
 * @param trigger    al cambiar (p. ej. updated_at del juego) se recarga al instante
 */
export function usePlayers(intervalMs = 4000, trigger?: unknown) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const { data } = await supabase.from("players").select("*").order("created_at");
    if (data) {
      setPlayers((prev) => (JSON.stringify(prev) === JSON.stringify(data) ? prev : (data as Player[])));
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    reload();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, intervalMs);
    const off = onVisible(reload);
    return () => {
      clearInterval(t);
      off();
    };
  }, [reload, intervalMs]);

  useEffect(() => {
    if (trigger !== undefined) reload();
  }, [trigger, reload]);

  return { players, loaded, reload };
}

/** Reloj sincronizado con el servidor que se refresca cada `ms`. */
export function useServerNow(ms = 200) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    syncServerTime().then(() => setNow(serverNow()));
    const t = setInterval(() => setNow(serverNow()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
