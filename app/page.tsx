"use client";

import { useEffect, useState } from "react";
import { Loader2, LogOut } from "lucide-react";
import Header from "@/components/Header";
import JoinForm from "@/components/JoinForm";
import Lobby from "@/components/Lobby";
import BattleRoyale from "@/components/BattleRoyale";
import GiftHunt from "@/components/GiftHunt";
import FinalScreen from "@/components/FinalScreen";
import Countdown from "@/components/Countdown";
import { useGameState, usePlayers } from "@/hooks/useGame";
import ConfigError from "@/components/ConfigError";
import { supabaseConfigured } from "@/lib/supabase";
import Arena from "@/components/Arena";
import { isArenaMode, type Player } from "@/types/game";

const KEY = "ren_player_id";

export default function Home() {
  const state = useGameState();
  // En la arena la lista casi no se usa (los datos en vivo vienen del servidor de la arena)
  const { players, loaded, reload } = usePlayers(state && isArenaMode(state) ? 15000 : 4000, state?.updated_at);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState<Player | null>(null);

  useEffect(() => {
    setPlayerId(localStorage.getItem(KEY));
    setReady(true);
  }, []);

  const found = players.find((p) => p.id === playerId);
  const me = found ?? (pending?.id === playerId ? pending : undefined);

  useEffect(() => {
    if (found && pending) setPending(null);
    // Si la sesión guardada ya no existe (p. ej. nuevo evento), se limpia.
    if (loaded && playerId && !found && !pending) {
      localStorage.removeItem(KEY);
      setPlayerId(null);
    }
  }, [loaded, playerId, found, pending]);

  const join = (p: Player) => {
    localStorage.setItem(KEY, p.id);
    setPending(p);
    setPlayerId(p.id);
    reload();
  };

  const leave = () => {
    if (!confirm("¿Salir de la sesión en este celular?")) return;
    localStorage.removeItem(KEY);
    setPlayerId(null);
  };

  if (!supabaseConfigured) return <ConfigError />;

  if (!ready || !state || (playerId && !loaded)) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-ren-blue" />
      </div>
    );
  }

  if (!me) return <JoinForm onJoined={join} />;

  return (
    <>
      <Header
        right={
          <div className="flex items-center gap-2">
            <span className="text-2xl">{me.avatar}</span>
            <span className="max-w-[120px] truncate text-sm font-semibold">{me.name}</span>
            <button onClick={leave} aria-label="Salir" className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        }
      />
      {isArenaMode(state) ? (
        <div className="h-[calc(100dvh-58px)] p-1.5">
          <Arena players={players} me={me} onChange={reload} />
        </div>
      ) : (
      <main className="mx-auto max-w-3xl px-4 py-6">
        {state.status === "LOBBY" && <Lobby players={players} meId={me.id} />}
        {state.status === "BATTLE_ROYALE" && <BattleRoyale players={players} state={state} me={me} />}
        {state.status === "CAZADORES_REGALOS" && <GiftHunt state={state} me={me} players={players} />}
        {state.status === "FIN" && <FinalScreen state={state} players={players} />}
      </main>
      )}
      <Countdown until={state.countdown_until} label={state.round_message ?? undefined} />
    </>
  );
}
