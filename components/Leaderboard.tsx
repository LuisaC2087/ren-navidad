import { Trophy } from "lucide-react";
import type { Player } from "@/types/game";

export function rankGift(players: Player[]) {
  return players
    .filter((p) => p.gift_finished)
    .sort((a, b) => b.gift_score - a.gift_score || a.created_at.localeCompare(b.created_at));
}

/** Ranking de la batalla: el último en pie primero, luego por orden inverso de eliminación. */
export function rankArena(players: Player[]) {
  const alive = players.filter((p) => p.is_alive);
  const out = players
    .filter((p) => !p.is_alive && p.eliminated_at)
    .sort((a, b) => (b.eliminated_at ?? "").localeCompare(a.eliminated_at ?? ""));
  return [...alive, ...out];
}

/** Lista compacta del top (el 1° ya se muestra en el podio). */
export function TopList({ ranked, detail, title = "Top", n = 10, meId, projector }: {
  ranked: Player[]; detail?: (p: Player, i: number) => string; title?: string; n?: number; meId?: string; projector?: boolean;
}) {
  const top = ranked.slice(0, n);
  if (top.length === 0) return null;
  return (
    <section className={`glass mx-auto w-full max-w-md rounded-2xl p-4 text-left ${projector ? "max-w-2xl" : ""}`}>
      <h3 className={`mb-3 flex items-center justify-center gap-2 font-extrabold ${projector ? "text-3xl" : "text-lg"}`}>
        <Trophy className="h-5 w-5 text-xmas-gold" /> {title}
      </h3>
      <ol className="space-y-1.5">
        {top.map((p, i) => (
          <li key={p.id} className={`flex items-center gap-3 rounded-xl px-3 py-1.5 ${i === 0 ? "border border-xmas-gold/70 bg-xmas-gold/15" : "bg-white/5"} ${p.id === meId ? "ring-2 ring-ren-blue" : ""} ${projector ? "text-2xl" : ""}`}>
            <span className={`w-8 text-center font-black ${i === 0 ? "text-xmas-gold" : "text-slate-400"}`}>{i === 0 ? "🏆" : i + 1}</span>
            <span className="text-2xl">{p.avatar}</span>
            <span className="flex-1 truncate font-semibold">{p.name}</span>
            {detail && <span className="font-mono text-sm font-bold text-slate-200">{detail(p, i)}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Leaderboard({ players, meId, projector }: { players: Player[]; meId?: string; projector?: boolean }) {
  const ranked = rankGift(players);
  const top = ranked.slice(0, 10);
  const myPos = meId ? ranked.findIndex((p) => p.id === meId) : -1;

  return (
    <section className="glass w-full rounded-2xl p-4">
      <h3 className={`mb-3 flex items-center justify-center gap-2 font-extrabold ${projector ? "text-3xl" : "text-xl"}`}>
        <Trophy className="h-6 w-6 text-xmas-gold" /> Ranking Top 10
      </h3>
      {top.length === 0 && <p className="text-center text-slate-400">Esperando puntajes…</p>}
      <ol className="space-y-1.5">
        {top.map((p, i) => (
          <li
            key={p.id}
            className={`animate-pop flex items-center gap-3 rounded-xl px-3 py-2 ${
              i === 0 ? "border border-xmas-gold/70 bg-xmas-gold/15" : "bg-white/5"
            } ${p.id === meId ? "ring-2 ring-ren-blue" : ""} ${projector ? "text-2xl" : ""}`}
          >
            <span className={`w-8 text-center font-black ${i === 0 ? "text-xmas-gold" : "text-slate-400"}`}>
              {i === 0 ? "🏆" : i + 1}
            </span>
            <span className="text-2xl">{p.avatar}</span>
            <span className="flex-1 truncate font-semibold">{p.name}</span>
            <span className="font-mono font-bold">{p.gift_score}</span>
          </li>
        ))}
      </ol>
      {myPos >= 10 && (
        <p className="mt-3 text-center text-sm text-slate-300">
          Tu posición: <b>#{myPos + 1}</b> con {ranked[myPos].gift_score} pts
        </p>
      )}
    </section>
  );
}
