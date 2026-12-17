"use client";

import Podium from "./Podium";
import { rankGift } from "./Leaderboard";
import type { GameState, Player } from "@/types/game";

export default function FinalScreen({ state, players, projector }: { state: GameState; players: Player[]; projector?: boolean }) {
  const played = state.current_round > 0 || !!state.arena_started_at;
  const alive = players.filter((p) => p.is_alive);
  const brWinners = played && alive.length <= 2 ? [...alive] : [];
  if (played && alive.length === 1) {
    const last = players
      .filter((p) => !p.is_alive && p.eliminated_at)
      .sort((a, b) => (b.eliminated_at ?? "").localeCompare(a.eliminated_at ?? ""))[0];
    if (last) brWinners.push(last);
  }
  const ghWinners = rankGift(players).slice(0, 2);

  return (
    <section className="space-y-10 text-center">
      <h1 className={`brand-text font-black ${projector ? "text-6xl" : "text-3xl"}`}>🎄 ¡Feliz Navidad! 🎄</h1>
      {brWinners.length > 0 && (
        <Podium big={projector} winners={brWinners} title="❄️ Batalla de Nieve" subtitle="Los últimos en pie" />
      )}
      {ghWinners.length > 0 && (
        <Podium
          big={projector}
          winners={ghWinners}
          title="🎁 Cazadores de Regalos"
          detail={(p) => `${p.gift_score} pts`}
          confetti={brWinners.length === 0}
        />
      )}
      {brWinners.length === 0 && ghWinners.length === 0 && (
        <p className="text-xl text-slate-300">Gracias por jugar con ren® ✨</p>
      )}
    </section>
  );
}
