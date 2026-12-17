export type GameStatus = "LOBBY" | "BATTLE_ROYALE" | "CAZADORES_REGALOS" | "FIN";

export interface GameState {
  id: number;
  status: GameStatus;
  current_round: number;
  round_message: string | null;
  countdown_until: string | null;
  gift_hunt_started_at: string | null;
  gift_hunt_duration: number;
  arena_started_at: string | null;
  updated_at: string;
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  is_alive: boolean;
  elimination_reason: string | null;
  eliminated_round: number | null;
  eliminated_at: string | null;
  gift_score: number;
  gift_finished: boolean;
  created_at: string;
}

export const AVATARS = [
  "🎅", "🤶", "🦌", "⛄", "🎄", "🎁", "🧝", "🍪", "⭐", "🔔",
  "🐧", "🦊", "🐻", "🐼", "🐰", "🦄", "🐱", "🐶", "🐸", "🦉",
  "🤖", "👽", "🦖", "👼", "🍭", "🧁", "🕯️", "❄️", "🎿", "🛷",
] as const;

/** Juego 1 en modo arena (no se han usado rondas de rifa). */
export const isArenaMode = (s: GameState) => s.status === "BATTLE_ROYALE" && s.current_round === 0;

export const STATUS_LABEL: Record<GameStatus, string> = {
  LOBBY: "Sala de espera",
  BATTLE_ROYALE: "El Taller de Santa",
  CAZADORES_REGALOS: "Cazadores de Regalos",
  FIN: "Gran final",
};
