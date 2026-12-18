"use client";

import { useEffect, useRef, useState } from "react";
import { Timer, Send, CheckCircle2 } from "lucide-react";
import { useServerNow } from "@/hooks/useGame";
import { rpc } from "@/lib/supabase";
import { serverNow } from "@/lib/time";
import Leaderboard, { rankGift } from "./Leaderboard";
import Podium from "./Podium";
import type { GameState, Player } from "@/types/game";

type Kind = "gift" | "star" | "coal" | "grinch";
const KINDS: Record<Kind, { emoji: string; pts: number }> = {
  gift: { emoji: "🎁", pts: 10 },
  star: { emoji: "🌟", pts: 25 },
  coal: { emoji: "🪨", pts: -15 },
  grinch: { emoji: "👺", pts: -15 },
};
const CELLS = 12; // cuadrícula 3 x 4

function pickKind(): Kind {
  const r = Math.random();
  return r < 0.55 ? "gift" : r < 0.7 ? "star" : r < 0.85 ? "coal" : "grinch";
}

interface Item { id: number; cell: number; kind: Kind }
interface Float { id: number; cell: number; text: string; good: boolean }
let seq = 0;

export function useGiftTiming(state: GameState) {
  const now = useServerNow(100);
  const start = state.gift_hunt_started_at ? new Date(state.gift_hunt_started_at).getTime() : null;
  const end = start ? start + state.gift_hunt_duration * 1000 : null;
  const phase: "waiting" | "countdown" | "playing" | "done" =
    !start || !end ? "waiting" : now < start ? "countdown" : now < end ? "playing" : "done";
  return { now, start, end, phase };
}

/* ------------------------------------------------------------------ */
/* Tablero de juego táctil                                             */
/* ------------------------------------------------------------------ */
function GameBoard({ endAt, storageKey }: { endAt: number; storageKey: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [floats, setFloats] = useState<Float[]>([]);
  const [score, setScore] = useState(0);
  const itemsRef = useRef<Item[]>([]);
  const scoreRef = useRef(0);

  const commit = (next: Item[]) => {
    itemsRef.current = next;
    setItems(next);
  };

  useEffect(() => {
    const saved = Number(localStorage.getItem(storageKey) || 0);
    scoreRef.current = saved;
    setScore(saved);
  }, [storageKey]);

  useEffect(() => {
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const spawn = () => {
      if (!alive || serverNow() >= endAt) return;
      const used = new Set(itemsRef.current.map((i) => i.cell));
      const free = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !used.has(c));
      const count = Math.random() < 0.3 ? 2 : 1;
      const next = [...itemsRef.current];
      for (let k = 0; k < count && free.length; k++) {
        const cell = free.splice(Math.floor(Math.random() * free.length), 1)[0];
        const id = ++seq;
        next.push({ id, cell, kind: pickKind() });
        timers.push(setTimeout(() => commit(itemsRef.current.filter((i) => i.id !== id)), 750 + Math.random() * 650));
      }
      commit(next);
      timers.push(setTimeout(spawn, 600 + Math.random() * 600));
    };
    spawn();
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [endAt]);

  const hit = (item: Item) => {
    if (!itemsRef.current.some((i) => i.id === item.id)) return;
    commit(itemsRef.current.filter((i) => i.id !== item.id));
    const pts = KINDS[item.kind].pts;
    scoreRef.current += pts;
    setScore(scoreRef.current);
    localStorage.setItem(storageKey, String(scoreRef.current));
    navigator.vibrate?.(pts < 0 ? 90 : 15);
    const f: Float = { id: ++seq, cell: item.cell, text: pts > 0 ? `+${pts}` : `${pts}`, good: pts > 0 };
    setFloats((p) => [...p, f]);
    setTimeout(() => setFloats((p) => p.filter((x) => x.id !== f.id)), 700);
  };

  return (
    <div className="touch-manip select-none">
      <div className="mb-3 text-center">
        <span className="text-sm text-slate-300">Puntaje</span>
        <div className={`text-5xl font-black ${score < 0 ? "text-red-400" : "text-xmas-gold"}`}>{score}</div>
      </div>
      <div className="grid grid-cols-3 gap-2.5 rounded-3xl border border-white/10 bg-gradient-to-b from-xmas-pine/40 to-night/60 p-3">
        {Array.from({ length: CELLS }, (_, cell) => {
          const item = items.find((i) => i.cell === cell);
          const fl = floats.filter((f) => f.cell === cell);
          return (
            <div key={cell} className="relative aspect-square rounded-2xl bg-white/5 shadow-inner">
              {item && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    hit(item);
                  }}
                  className="animate-pop touch-manip absolute inset-0 flex items-center justify-center text-5xl active:scale-90 sm:text-6xl"
                  aria-label={item.kind}
                >
                  {item.kind === "grinch" ? <Grumpy className="h-[70%] w-[70%]" /> : KINDS[item.kind].emoji}
                </button>
              )}
              {fl.map((f) => (
                <span
                  key={f.id}
                  className={`animate-float-up pointer-events-none absolute inset-x-0 top-2 text-center text-2xl font-black ${
                    f.good ? "text-emerald-300" : "text-red-400"
                  }`}
                >
                  {f.text}
                </span>
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-xs text-slate-400">
        🎁 +10 · 🌟 +25 · 🪨/<Grumpy className="inline h-5 w-5 align-[-3px]" /> −15
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Vista del jugador                                                   */
/* ------------------------------------------------------------------ */
export default function GiftHunt({ state, me, players }: { state: GameState; me: Player; players: Player[] }) {
  const { now, start, end, phase } = useGiftTiming(state);
  const storageKey = `ren_gh_${state.gift_hunt_started_at}`;
  const [submit, setSubmit] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [err, setErr] = useState("");
  const tried = useRef<string | null>(null);

  useEffect(() => {
    if (phase !== "done" || me.gift_finished || tried.current === storageKey) return;
    tried.current = storageKey;
    const score = Number(localStorage.getItem(storageKey) || 0);
    setSubmit("sending");
    rpc("gh_submit", { p_player: me.id, p_score: score })
      .then(() => setSubmit("ok"))
      .catch((e: Error) => {
        setSubmit("error");
        setErr(e.message);
      });
  }, [phase, me.gift_finished, me.id, storageKey]);

  if (phase === "waiting")
    return (
      <Intro />
    );

  if (phase === "countdown" && start)
    return (
      <div className="flex flex-col items-center py-10 text-center">
        <Intro />
        <div key={Math.ceil((start - now) / 1000)} className="animate-count mt-6 text-7xl sm:text-9xl font-black">
          {Math.max(1, Math.ceil((start - now) / 1000))}
        </div>
      </div>
    );

  if (phase === "playing" && end)
    return (
      <div className="mx-auto max-w-md">
        <div className="mb-2 flex items-center justify-center gap-2 text-xl font-bold">
          <Timer className="h-5 w-5 text-ren-blue" />
          <span className={end - now < 10000 ? "text-red-400" : ""}>{Math.ceil((end - now) / 1000)} s</span>
        </div>
        <GameBoard endAt={end} storageKey={storageKey} />
      </div>
    );

  // done
  const ranked = rankGift(players);
  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="glass rounded-2xl p-4 text-center">
        <p className="text-lg font-bold">⏰ ¡Tiempo!</p>
        {me.gift_finished || submit === "ok" ? (
          <p className="mt-1 inline-flex items-center gap-1 text-emerald-300">
            <CheckCircle2 className="h-5 w-5" /> Puntaje enviado: <b>{me.gift_finished ? me.gift_score : localStorage.getItem(storageKey) ?? 0}</b>
          </p>
        ) : submit === "error" ? (
          <p className="mt-1 text-red-300">No se pudo enviar: {err}</p>
        ) : (
          <p className="mt-1 inline-flex items-center gap-1 text-slate-300">
            <Send className="h-4 w-4" /> Enviando puntaje…
          </p>
        )}
      </div>
      {ranked.length >= 2 && (
        <Podium winners={ranked.slice(0, 1)} title="🏆 ¡Ganador de Cazadores de Regalos!" detail={(p) => `${p.gift_score} pts`} />
      )}
      <Leaderboard players={players} meId={me.id} />
    </div>
  );
}

function Intro() {
  return (
    <div className="text-center">
      <p className="text-sm uppercase tracking-widest text-ren-blue">Juego 2</p>
      <h1 className="text-3xl font-black">🎁 Cazadores de Regalos</h1>
      <p className="mt-2 text-slate-300">Toca los regalos lo más rápido que puedas. ¡Evita el carbón y al Grinch!</p>
      <p className="mt-2 text-sm text-slate-400">🎁 +10 · 🌟 +25 · 🪨/<Grumpy className="inline h-5 w-5 align-[-3px]" /> −15</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Vista de proyección                                                 */
/* ------------------------------------------------------------------ */
export function GiftHuntProjector({ state, players }: { state: GameState; players: Player[] }) {
  const { now, start, end, phase } = useGiftTiming(state);
  const ranked = rankGift(players);
  const finished = players.filter((p) => p.gift_finished).length;

  return (
    <section className="space-y-6 text-center">
      <div>
        <p className="text-lg uppercase tracking-widest text-ren-blue">Juego 2</p>
        <h1 className="text-5xl font-black">🎁 Cazadores de Regalos</h1>
      </div>
      {phase === "waiting" && <p className="text-3xl text-slate-300">Prepárense… el anfitrión iniciará la partida.</p>}
      {phase === "countdown" && start && (
        <div key={Math.ceil((start - now) / 1000)} className="animate-count text-8xl font-black sm:text-[12rem] leading-none">
          {Math.max(1, Math.ceil((start - now) / 1000))}
        </div>
      )}
      {phase === "playing" && end && (
        <div>
          <div className={`text-7xl font-black sm:text-[10rem] leading-none ${end - now < 10000 ? "text-red-400" : "text-xmas-gold"}`}>
            {Math.ceil((end - now) / 1000)}
          </div>
          <p className="text-3xl text-slate-300">¡A cazar regalos! 🎁🌟</p>
        </div>
      )}
      {phase === "done" && (
        <>
          <p className="text-xl text-slate-300">
            Puntajes recibidos: {finished} / {players.length}
          </p>
          {ranked.length >= 2 && (
            <Podium big winners={ranked.slice(0, 1)} title="🏆 ¡Ganador!" detail={(p) => `${p.gift_score} pts`} />
          )}
          <div className="mx-auto max-w-3xl">
            <Leaderboard players={players} projector />
          </div>
        </>
      )}
    </section>
  );
}

/** Duende gruñón verde que roba la Navidad (dibujo propio). */
function Grumpy({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M50 4 L78 30 L22 30 Z" fill="#d62828" />
      <circle cx="80" cy="30" r="7" fill="#fff" />
      <path d="M50 4 Q72 10 80 30" fill="none" stroke="#a51c1c" strokeWidth="2" />
      <path d="M12 52 Q2 36 16 40 Q8 26 26 32 Q30 20 42 28 Q50 18 58 28 Q70 20 74 32 Q92 26 84 40 Q98 36 88 52 Q98 66 84 66 Q86 90 50 94 Q14 90 16 66 Q2 66 12 52Z" fill="#6fae2c" stroke="#3f6e14" strokeWidth="3" />
      <rect x="18" y="26" width="64" height="9" rx="4.5" fill="#fff" />
      <path d="M28 50 Q38 42 46 50" fill="none" stroke="#2c4d0c" strokeWidth="4" strokeLinecap="round" />
      <path d="M54 50 Q62 42 72 50" fill="none" stroke="#2c4d0c" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="37" cy="55" rx="7" ry="4" fill="#ffd60a" /><circle cx="39" cy="55" r="2.4" fill="#7a1d00" />
      <ellipse cx="63" cy="55" rx="7" ry="4" fill="#ffd60a" /><circle cx="61" cy="55" r="2.4" fill="#7a1d00" />
      <path d="M30 70 Q50 86 74 66" fill="#2c4d0c" stroke="#2c4d0c" strokeWidth="3" strokeLinejoin="round" />
      <path d="M40 74 L43 79 L46 75 L50 80 L53 76" fill="none" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}
