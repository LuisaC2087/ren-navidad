"use client";

import Podium from "./Podium";
import { rankArena, rankGift, TopList } from "./Leaderboard";
import type { GameState, Player } from "@/types/game";

/** Gran final: un único ganador por juego y su top. */
export default function FinalScreen({ state, players, projector }: { state: GameState; players: Player[]; projector?: boolean }) {
  const played = state.current_round > 0 || !!state.arena_started_at;
  const arena = played ? rankArena(players) : [];
  const brWinner = arena.filter((p) => p.is_alive).length === 1 ? arena.slice(0, 1) : [];
  const gift = rankGift(players);
  const ghWinner = gift.slice(0, 1);

  return (
    <section className="space-y-10 text-center">
      <h1 className={`brand-text font-black ${projector ? "text-4xl sm:text-6xl" : "text-3xl"}`}>🎄 ¡Feliz Navidad! 🎄</h1>
      <div className={`grid gap-10 ${projector ? "lg:grid-cols-2" : ""}`}>
        {brWinner.length > 0 && (
          <div className="space-y-5">
            <Podium big={projector} winners={brWinner} title="❄️ Batalla de Nieve" subtitle="Ganador: el último en pie" />
            <TopList ranked={arena} n={5} title="Top 5 de la batalla" projector={projector} />
          </div>
        )}
        {ghWinner.length > 0 && (
          <div className="space-y-5">
            <Podium big={projector} winners={ghWinner} title="🎁 Cazadores de Regalos" subtitle="Ganador: el puntaje más alto"
              detail={(p) => `${p.gift_score} pts`} confetti={brWinner.length === 0} />
            <TopList ranked={gift} n={5} title="Top 5 de regalos" projector={projector} detail={(p) => `${p.gift_score} pts`} />
          </div>
        )}
      </div>
      {brWinner.length === 0 && ghWinner.length === 0 && (
        <p className="text-xl text-slate-300">Gracias por jugar con ren® ✨</p>
      )}
    </section>
  );
}
