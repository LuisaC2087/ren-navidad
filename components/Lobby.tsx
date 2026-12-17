import { Users } from "lucide-react";
import type { Player } from "@/types/game";

export default function Lobby({ players, meId, projector }: { players: Player[]; meId?: string; projector?: boolean }) {
  return (
    <section className="w-full">
      <div className="mb-4 flex items-center justify-center gap-2 text-center">
        <Users className="h-6 w-6 text-ren-blue" />
        <span className={`font-bold ${projector ? "text-4xl" : "text-xl"}`}>
          {players.length} {players.length === 1 ? "jugador conectado" : "jugadores conectados"}
        </span>
      </div>
      {!projector && (
        <p className="mb-5 text-center text-slate-300">
          Esperando a que el anfitrión inicie el juego… <span className="inline-block animate-bounce">🎅</span>
        </p>
      )}
      <ul className={`grid gap-2 ${projector ? "grid-cols-5 lg:grid-cols-8" : "grid-cols-3 sm:grid-cols-4"}`}>
        {players.map((p) => (
          <li
            key={p.id}
            className={`animate-pop glass flex flex-col items-center rounded-xl px-1 py-2 text-center ${
              p.id === meId ? "ring-2 ring-xmas-gold" : ""
            }`}
          >
            <span className={projector ? "text-4xl" : "text-2xl"}>{p.avatar}</span>
            <span className={`w-full truncate font-medium ${projector ? "text-base" : "text-xs"}`}>{p.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
