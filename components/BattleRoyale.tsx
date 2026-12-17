"use client";

import { Skull, PartyPopper, Tv } from "lucide-react";
import Podium from "./Podium";
import type { GameState, Player } from "@/types/game";

interface Props {
  players: Player[];
  state: GameState;
  me?: Player;
  projector?: boolean;
}

export default function BattleRoyale({ players, state, me, projector }: Props) {
  const alive = players.filter((p) => p.is_alive);
  const finished = state.current_round > 0 && alive.length <= 2 && alive.length > 0;
  const lastRound = players.filter((p) => p.eliminated_round === state.current_round && state.current_round > 0);
  const sorted = [...alive, ...players.filter((p) => !p.is_alive)];

  return (
    <section className="w-full space-y-5">
      <div className="text-center">
        <p className="text-sm uppercase tracking-widest text-ren-blue">Juego 1</p>
        <h1 className={`font-black ${projector ? "text-5xl" : "text-2xl"}`}>🛠️ El Taller de Santa</h1>
        <p className={`mt-1 text-slate-300 ${projector ? "text-2xl" : ""}`}>
          {state.round_message ?? "Rifa dinámica en vivo: ¡sobrevive a cada ronda!"}
        </p>
        <p className={`mt-2 font-bold text-xmas-gold ${projector ? "text-3xl" : "text-lg"}`}>
          {alive.length} en pie · {players.length - alive.length} eliminados
        </p>
      </div>

      {players.length === 0 && (
        <p className={`glass rounded-2xl p-6 text-center text-slate-300 ${projector ? "text-2xl" : ""}`}>
          Aún no hay jugadores. ¡Escanea el código QR para unirte! 📱
        </p>
      )}

      {/* Estado personal del jugador */}
      {me && !finished && (
        me.is_alive ? (
          <div className="animate-pop rounded-2xl border border-emerald-400/60 bg-gradient-to-br from-emerald-600/40 to-xmas-gold/30 p-5 text-center">
            <PartyPopper className="mx-auto h-10 w-10 text-xmas-gold" />
            <p className="mt-2 text-2xl font-extrabold">¡Sigues en juego!</p>
            <p className="text-emerald-100">
              {state.current_round > 0 ? `Superaste la ronda ${state.current_round}. ` : ""}Cruza los dedos 🤞
            </p>
          </div>
        ) : (
          <div className="animate-shake rounded-2xl border border-red-400/50 bg-gradient-to-br from-slate-700/80 to-xmas-red/40 p-5 text-center">
            <Skull className="mx-auto h-10 w-10 text-red-300" />
            <p className="mt-2 text-2xl font-extrabold">Fuiste eliminado</p>
            <p className="mt-1 text-lg text-red-100">{me.elimination_reason}</p>
            <p className="mt-3 inline-flex items-center gap-1 text-sm text-slate-300">
              <Tv className="h-4 w-4" /> Sigue viendo la transmisión en vivo aquí abajo
            </p>
          </div>
        )
      )}

      {finished && (
        <Podium
          big={projector}
          winners={alive}
          title={alive.length === 1 ? "🏆 ¡Tenemos ganador!" : "🏆 ¡Nuestros 2 finalistas!"}
          subtitle="Sobrevivieron al Taller de Santa"
        />
      )}

      {/* Últimas eliminaciones */}
      {lastRound.length > 0 && !finished && (
        <div className="glass rounded-2xl p-3">
          <p className="mb-2 text-sm font-semibold text-red-300">Eliminados en la ronda {state.current_round}:</p>
          <ul className={`grid gap-1 ${projector ? "grid-cols-2 text-lg lg:grid-cols-3" : "text-sm"}`}>
            {lastRound.slice(0, projector ? 12 : 5).map((p) => (
              <li key={p.id} className="truncate">
                {p.avatar} <b>{p.name}</b> — <span className="text-slate-300">{p.elimination_reason}</span>
              </li>
            ))}
            {lastRound.length > (projector ? 12 : 5) && (
              <li className="text-slate-400">y {lastRound.length - (projector ? 12 : 5)} más…</li>
            )}
          </ul>
        </div>
      )}

      <ul className={`grid gap-2 ${projector ? "grid-cols-6 lg:grid-cols-10" : "grid-cols-4 sm:grid-cols-6"}`}>
        {sorted.map((p) => (
          <li
            key={p.id}
            title={p.elimination_reason ?? ""}
            className={`flex flex-col items-center rounded-xl border px-1 py-2 text-center transition-all duration-700 ${
              p.is_alive
                ? "border-xmas-gold/50 bg-emerald-700/30"
                : "scale-95 border-white/5 bg-slate-800/50 opacity-40 grayscale"
            } ${p.id === me?.id ? "ring-2 ring-ren-blue" : ""}`}
          >
            <span className={projector ? "text-3xl" : "text-2xl"}>{p.is_alive ? p.avatar : "💀"}</span>
            <span className="w-full truncate text-[11px] font-medium sm:text-xs">{p.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
