"use client";

import { useEffect, useRef, useState } from "react";
import { Heart, Users, Timer, WifiOff, Snowflake } from "lucide-react";
import Podium from "./Podium";
import { rankArena, TopList } from "./Leaderboard";
import { ARENA, ENEMY_R, LEVEL_NAMES, treesFor } from "@/lib/arenaConfig";
import { arenaConnect, arenaConnected, arenaListen, arenaSend } from "@/lib/arena";
import type { Player } from "@/types/game";

type Phase = "warmup" | "countdown" | "playing" | "ended";
interface Snap {
  ph: Phase;
  cd: number;
  tl: number;
  z: number;
  p: number[][]; // [idx, x, y, hp, alive, outside, shieldSecs, novaReady, csDesdeÚltimoDisparo]
  g?: number[][]; // regalos [id, x, y]
  b: number[][]; // [id, x, y, dx*100, dy*100]
  w: { winner: string | null; second: string | null } | null;
  mp?: [number, number]; // tamaño del mapa
  lv?: number; // nivel 1..3
  tg?: number; // al quedar estos, se pasa de nivel
  e?: number[][]; // Yetis [x, y, aturdido]
  ts?: number; // hora de simulación del servidor (ms)
}
interface Hist { ts: number; p: Map<number, [number, number]>; e: number[][] }
interface Hud { ph: Phase; cd: number; tl: number; alive: number; total: number; hp: number; meIn: boolean; meAlive: boolean; outside: boolean; shield: number; nova: boolean; lv: number; tg: number }

const COLORS = ["#7B2FBE", "#1E9BF0", "#F7A41D", "#C8102E", "#16a34a", "#E8B84A", "#db2777", "#0d9488", "#4f46e5", "#ea580c"];
const { R, SPEED, BALL_SPEED, BALL_R, HP, TREE_R, COOLDOWN } = ARENA;

const ORNAMENTS = ["#C8102E", "#F7A41D", "#1E9BF0", "#db2777", "#E8B84A", "#a855f7"];
const WRAPS = [
  ["#C8102E", "#E8B84A"], ["#1E9BF0", "#ffffff"], ["#7B2FBE", "#F7A41D"],
  ["#16a34a", "#C8102E"], ["#db2777", "#7dd3fc"], ["#F7A41D", "#7B2FBE"],
];

/** Árbol navideño grande con esferas de colores y estrella. */
function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number) {
  const r = TREE_R;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.85, r * 0.95, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill();
  ctx.fillStyle = "#7c4a1e";
  ctx.fillRect(x - 6, y + r * 0.45, 12, r * 0.4);
  const layers: [number, number, string][] = [
    [r * 0.55, r * 1.1, "#166534"],
    [r * 0.05, r * 0.9, "#15803d"],
    [-r * 0.4, r * 0.68, "#22c55e"],
  ];
  for (const [ly, lw, col] of layers) {
    ctx.beginPath();
    ctx.moveTo(x, ly + y - r * 0.85);
    ctx.lineTo(x - lw, y + ly);
    ctx.lineTo(x + lw, y + ly);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const spots: [number, number][] = [[-0.55, 0.35], [0.5, 0.4], [-0.15, 0.1], [0.3, -0.05], [-0.35, -0.25], [0.1, -0.45], [0.05, 0.42]];
  spots.forEach(([dx, dy], k) => {
    const blink = 0.6 + 0.4 * Math.sin(t / 300 + k + seed);
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = ORNAMENTS[(k + seed) % ORNAMENTS.length];
    ctx.globalAlpha = blink;
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  ctx.font = "22px serif";
  ctx.fillText("⭐", x, y - r * 1.25);
}

/** Regalo de colores con cinta y moño. */
function drawGift(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, id: number) {
  const [box, ribbon] = WRAPS[id % WRAPS.length];
  const s = 30;
  const glow = 30 + Math.sin(t / 200) * 5;
  ctx.fillStyle = "rgba(255,236,160,0.35)";
  ctx.beginPath();
  ctx.arc(x, y, glow, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = box;
  ctx.fillRect(x - s / 2, y - s / 2 + 4, s, s - 4);
  ctx.fillRect(x - s / 2 - 3, y - s / 2, s + 6, 8);
  ctx.fillStyle = ribbon;
  ctx.fillRect(x - 3, y - s / 2, 6, s);
  ctx.fillRect(x - s / 2, y - 1, s, 5);
  ctx.beginPath();
  ctx.ellipse(x - 7, y - s / 2 - 4, 7, 4, -0.5, 0, Math.PI * 2);
  ctx.ellipse(x + 7, y - s / 2 - 4, 7, 4, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = 2;
  ctx.strokeRect(x - s / 2, y - s / 2 + 4, s, s - 4);
}
/** Cristal de hielo (nivel 2). */
function drawIce(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number) {
  const r = TREE_R;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.8, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(20,60,110,0.25)";
  ctx.fill();
  const spikes: [number, number, number][] = [[-0.45, 0.75, 0.32], [0.45, 0.7, 0.3], [0, 1.05, 0.4], [-0.2, 0.55, 0.22], [0.25, 0.5, 0.2]];
  for (const [dx, h, wd] of spikes) {
    const bx = x + dx * r, by = y + r * 0.7;
    ctx.beginPath();
    ctx.moveTo(bx - wd * r, by);
    ctx.lineTo(bx, by - h * r * 1.6);
    ctx.lineTo(bx + wd * r, by);
    ctx.closePath();
    ctx.fillStyle = "rgba(186,230,253,0.9)";
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t / 300 + seed);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 2, y - r * 0.9, 4, 4);
  ctx.globalAlpha = 1;
}

/** Casita de jengibre (nivel 3). */
function drawHouse(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, seed: number) {
  const r = TREE_R;
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.8, r, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(80,40,10,0.3)";
  ctx.fill();
  ctx.fillStyle = "#b45309";
  ctx.fillRect(x - r * 0.8, y - r * 0.2, r * 1.6, r);
  ctx.beginPath();
  ctx.moveTo(x - r, y - r * 0.15);
  ctx.lineTo(x, y - r * 1.05);
  ctx.lineTo(x + r, y - r * 0.15);
  ctx.closePath();
  ctx.fillStyle = "#fef3c7";
  ctx.fill();
  ctx.strokeStyle = "#C8102E";
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#7c2d12";
  ctx.fillRect(x - 7, y + r * 0.3, 14, r * 0.5);
  ctx.fillStyle = Math.sin(t / 500 + seed) > 0 ? "#fde047" : "#facc15";
  ctx.fillRect(x - r * 0.6, y, 10, 10);
  ctx.fillRect(x + r * 0.6 - 10, y, 10, 10);
  ORNAMENTS.slice(0, 4).forEach((col, k) => {
    ctx.beginPath();
    ctx.arc(x - r * 0.6 + k * r * 0.4, y - r * 0.2, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
  });
}

/** Hombre de jengibre malvado (enemigo del nivel 3). */
function drawGinger(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, stunned: boolean) {
  const r = ENEMY_R, bob = Math.sin(t / 130) * 2, sw = Math.sin(t / 110) * 0.35;
  ctx.beginPath();
  ctx.ellipse(x, y + r, r * 0.9, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(80,40,10,0.3)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y + bob, r + 8, 0, Math.PI * 2);
  ctx.fillStyle = stunned ? "rgba(125,211,252,0.35)" : "rgba(200,16,46,0.25)";
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = "#b45309";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2.5;
  // brazos y piernas
  const limb = (ax: number, ay: number, ang: number, len: number) => {
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
    ctx.beginPath(); ctx.roundRect(-5, 0, 10, len, 5); ctx.fill(); ctx.stroke();
    ctx.restore();
  };
  limb(-10, 2, 1.9 + sw, 18); limb(10, 2, -1.9 - sw, 18);
  limb(-6, 12, 0.35 - sw, 17); limb(6, 12, -0.35 + sw, 17);
  ctx.beginPath(); ctx.ellipse(0, 6, 13, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -14, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // botones de caramelo
  ["#C8102E", "#16a34a", "#C8102E"].forEach((c, k) => { ctx.beginPath(); ctx.arc(0, 0 + k * 6, 2.6, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); });
  // cara malvada
  if (stunned) {
    ctx.fillStyle = "#1e293b"; ctx.font = "bold 10px sans-serif"; ctx.fillText("✕ ✕", 0, -15);
    ctx.font = "14px serif"; ctx.fillText("💫", 0, -34);
  } else {
    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -20); ctx.lineTo(-2, -17); ctx.moveTo(8, -20); ctx.lineTo(2, -17); ctx.stroke();
    ctx.fillStyle = "#dc2626";
    ctx.beginPath(); ctx.arc(-4.5, -14.5, 2.2, 0, Math.PI * 2); ctx.arc(4.5, -14.5, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-5, -8); ctx.quadraticCurveTo(0, -11, 5, -8); ctx.stroke();
  }
  ctx.restore();
  ctx.font = "bold 12px sans-serif";
  label(ctx, "JENGIBRE MALVADO", x, y + bob - r - (stunned ? 26 : 14), "#fca5a5");
}

/** Yeti enemigo: persigue al jugador más cercano y lanza bolas. */
function drawYeti(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, stunned: boolean) {
  const r = ENEMY_R, bob = Math.sin(t / 150) * 2;
  ctx.beginPath();
  ctx.ellipse(x, y + r - 2, r, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(40,70,110,0.3)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y + bob, r + 8, 0, Math.PI * 2);
  ctx.fillStyle = stunned ? "rgba(125,211,252,0.35)" : "rgba(200,16,46,0.25)";
  ctx.fill();
  // pelaje
  ctx.beginPath();
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, rr = k % 2 ? r : r + 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + bob + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = "#f1f5f9";
  ctx.fill();
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // cara
  ctx.beginPath();
  ctx.ellipse(x, y + bob + 4, r * 0.62, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#93c5fd";
  ctx.fill();
  ctx.fillStyle = stunned ? "#1e293b" : "#dc2626";
  if (stunned) {
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("✕ ✕", x, y + bob);
    ctx.fillText("💫", x, y + bob - r - 10);
  } else {
    ctx.beginPath();
    ctx.arc(x - 7, y + bob, 3.5, 0, Math.PI * 2);
    ctx.arc(x + 7, y + bob, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(x - 8, y + bob + 10, 16, 3);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x - 6, y + bob + 10, 3, 4);
  ctx.fillRect(x + 3, y + bob + 10, 3, 4);
  ctx.font = "bold 12px sans-serif";
  label(ctx, "YETI", x, y + bob - r - (stunned ? 26 : 12), "#fca5a5");
}

/** Gorro de Papá Noel sobre un jugador. */
function drawHat(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const top = y - R - 14, sway = Math.sin(t / 400) * 3;
  ctx.beginPath();
  ctx.moveTo(x - R * 0.8, y - R * 0.55);
  ctx.quadraticCurveTo(x - 2, top - 4, x + 10 + sway, top + 2);
  ctx.lineTo(x + R * 0.8, y - R * 0.55);
  ctx.closePath();
  ctx.fillStyle = "#C8102E";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y - R * 0.55, R * 0.9, 4.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 10 + sway, top + 2, 4, 0, Math.PI * 2);
  ctx.fill();
}
/** Texto con contorno para leerse sobre la nieve. */
function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(15,23,42,0.85)";
  ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}
// Copos que caen sobre la pantalla del juego
const FLAKES = Array.from({ length: 70 }, (_, k) => ({ x: (k * 137.5) % 1, y: (k * 59.3) % 1, r: 1 + (k % 3), v: 0.03 + (k % 5) * 0.012 }));
const JOY = 50;

interface Props { players: Player[]; me?: Player; projector?: boolean; onChange?: () => void }

export default function Arena({ players, me, projector, onChange }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const net = useRef({
    roster: new Map<number, { id: string; name: string; avatar: string }>(),
    snap: null as Snap | null,
    snapAt: 0,
    myIdx: -1,
    myShotAt: 0,
    disp: new Map<number, { x: number; y: number }>(),
    self: { x: 0, y: 0, init: false },
    cam: { sc: 1, ox: 0, oy: 0 },
    enemyDisp: [] as { x: number; y: number }[],
    myBalls: [] as { x0: number; y0: number; dx: number; dy: number; vx: number; vy: number; at: number; sid: number; seen: boolean }[], // tus bolas, dibujadas al instante
    face: { x: 1, y: 0 },
    stopAt: 0, // cuándo soltaste las teclas // última dirección de movimiento
    hist: [] as Hist[], // últimas fotos para interpolar entre dos
    offs: [] as number[], // diferencia reloj local - reloj del servidor
  });
  const input = useRef({
    keys: new Set<string>(),
    jx: 0,
    jy: 0,
    joy: null as null | { id: number; ox: number; oy: number; cx: number; cy: number },
    mouse: null as null | { x: number; y: number }, // posición del mouse en pantalla (computador)
    held: false, // botón del mouse o espacio mantenido → disparo continuo
  });
  const [connected, setConnected] = useState(false);
  const [slow, setSlow] = useState(false);
  const [full, setFull] = useState(0);
  const [hud, setHud] = useState<Hud>({ ph: "warmup", cd: 0, tl: 0, alive: 0, total: 0, hp: HP, meIn: false, meAlive: false, outside: false, shield: 0, nova: false, lv: 1, tg: 0 });
  const [result, setResult] = useState<Snap["w"]>(null);
  const [feed, setFeed] = useState<{ id: number; text: string }[]>([]);
  const meId = me?.id;
  // Recargar la lista de la base cuando termina la batalla o alguien se congela
  const changeRef = useRef(onChange);
  changeRef.current = onChange;
  const hudAlive = hud.alive;
  useEffect(() => { changeRef.current?.(); }, [result, hud.meAlive]);
  useEffect(() => {
    if (hud.ph !== "playing") return;
    const t = setTimeout(() => changeRef.current?.(), 1500);
    return () => clearTimeout(t);
  }, [hudAlive, hud.ph]);

  const moveVec = () => {
    const i = input.current;
    let x: number, y: number;
    if (i.joy) { x = i.jx; y = i.jy; }
    else {
      const k = i.keys;
      x = (k.has("d") || k.has("arrowright") ? 1 : 0) - (k.has("a") || k.has("arrowleft") ? 1 : 0);
      y = (k.has("s") || k.has("arrowdown") ? 1 : 0) - (k.has("w") || k.has("arrowup") ? 1 : 0);
    }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  };
  /** Lanza una bola. Si hay un punto de pantalla (mouse/toque), apunta hacia él. */
  const shoot = (aim?: { x: number; y: number } | null) => {
    const n = net.current, now = performance.now();
    if (now - n.myShotAt < COOLDOWN * 1000 + 40) return; // aún recargando (con margen por la red)
    const mv = moveVec();
    const msg: { t: string; ax?: number; ay?: number; px?: number; py?: number; vx?: number; vy?: number } = { t: "f", vx: +mv.x.toFixed(2), vy: +mv.y.toFixed(2) };
    if (n.self.init) { msg.px = Math.round(n.self.x); msg.py = Math.round(n.self.y); } // la bola sale de tu personaje
    const target = aim ?? input.current.mouse;
    let dx = n.face.x, dy = n.face.y;
    if (target && n.self.init) {
      const wx = (target.x - n.cam.ox) / n.cam.sc, wy = (target.y - n.cam.oy) / n.cam.sc;
      const l = Math.hypot(wx - n.self.x, wy - n.self.y);
      if (l > 0.01) { dx = (wx - n.self.x) / l; dy = (wy - n.self.y) / l; }
    }
    msg.ax = +(dx * 100).toFixed(1);
    msg.ay = +(dy * 100).toFixed(1);
    arenaSend(msg);
    // Se dibuja ya mismo desde tu personaje; luego se empareja con la bola del servidor
    const mineSnap = n.snap?.p.find((q) => q[0] === n.myIdx);
    if (n.self.init && mineSnap && mineSnap[4] === 1 && (n.snap?.ph === "warmup" || n.snap?.ph === "playing")) {
      const dirs: [number, number][] = mineSnap[7] === 1
        ? Array.from({ length: 12 }, (_, q) => [Math.cos((q / 12) * Math.PI * 2), Math.sin((q / 12) * Math.PI * 2)])
        : [[dx, dy]];
      for (const [ddx, ddy] of dirs) n.myBalls.push({ x0: n.self.x, y0: n.self.y, dx: ddx, dy: ddy, vx: ddx * BALL_SPEED + mv.x * SPEED, vy: ddy * BALL_SPEED + mv.y * SPEED, at: now, sid: -1, seen: false });
    }
    n.myShotAt = now;
    navigator.vibrate?.(10);
  };

  /* Conexión */
  useEffect(() => {
    const off = arenaConnect(me ? { t: "join", id: me.id, name: me.name, avatar: me.avatar } : { t: "watch" });
    const t = setTimeout(() => setSlow(true), 4000);
    setConnected(arenaConnected());
    const unl = arenaListen((m) => {
      const n = net.current;
      if (m.t === "close") { setConnected(false); return; }
      setConnected(true);
      if (m.t === "open") return;
      else if (m.t === "full") setFull(m.max as number);
      else if (m.t === "you") { n.myIdx = m.i; n.self.init = false; }
      else if (m.t === "r") n.roster = new Map(m.l.map((x: [number, string, string, string]) => [x[0], { id: x[1], name: x[2], avatar: x[3] }]));
      else if (m.t === "s") {
        n.snap = m; n.snapAt = performance.now();
        if (typeof m.ts === "number") {
          if (n.hist.length && m.ts < n.hist[n.hist.length - 1].ts) { n.hist = []; n.offs = []; } // el servidor se reinició
          n.hist.push({ ts: m.ts, p: new Map(m.p.map((q: number[]) => [q[0], [q[1], q[2]]])), e: m.e ?? [] });
          if (n.hist.length > 30) n.hist.shift();
          n.offs.push(n.snapAt - m.ts);
          if (n.offs.length > 60) n.offs.shift();
        }
      }
      else if (m.t === "k") {
        const id = Math.random();
        setFeed((f) => [{ id, text: m.msg as string }, ...f].slice(0, 4));
        setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 6000);
      }
    });
    return () => { clearTimeout(t); unl(); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  /* Teclado (computador) */
  useEffect(() => {
    if (!meId) return;
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === " " || k === "enter") { e.preventDefault(); input.current.held = true; shoot(); return; }
      if (k.startsWith("arrow")) e.preventDefault();
      input.current.keys.add(k);
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === " " || k === "enter") input.current.held = false;
      input.current.keys.delete(k);
    };
    const blur = () => { input.current.keys.clear(); input.current.held = false; };
    window.addEventListener("blur", blur);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [meId]);

  /* Envío de controles */
  useEffect(() => {
    if (!meId) return;
    let last = "", lastAt = 0;
    const t = setInterval(() => {
      const v = moveVec();
      if (v.x !== 0 || v.y !== 0) { const l = Math.hypot(v.x, v.y); net.current.face = { x: v.x / l, y: v.y / l }; }
      const s = `${v.x.toFixed(2)},${v.y.toFixed(2)}`;
      const now = performance.now();
      const moving = v.x !== 0 || v.y !== 0;
      // En movimiento se envía cada 50 ms con la posición; quieto, solo al cambiar o cada segundo
      if (s !== last || moving || now - lastAt > 1000) {
        const me2 = net.current.self;
        arenaSend({ t: "in", x: +v.x.toFixed(2), y: +v.y.toFixed(2), ...(me2.init ? { px: Math.round(me2.x), py: Math.round(me2.y) } : {}) });
        last = s;
        lastAt = now;
      }
    }, 50);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meId]);

  /* Render */
  useEffect(() => {
    let raf = 0, last = performance.now(), hudAt = 0;
    const treeCache: { key: string; trees: [number, number][] } = { key: "", trees: [] };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const cv = canvasRef.current, wrap = wrapRef.current;
      if (!cv || !wrap) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#0b1f3a");
      sky.addColorStop(1, "#06281c");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      const n = net.current, s = n.snap;
      if (!s) return;
      const W = s.mp?.[0] ?? ARENA.W, H = s.mp?.[1] ?? ARENA.H;
      const LV = s.lv ?? 1;
      const mapKey = `${W}x${H}x${LV}`;
      if (treeCache.key !== mapKey) { treeCache.key = mapKey; treeCache.trees = treesFor(W, H, LV); }
      const TREES = treeCache.trees;

      // Interpolación de posiciones
      let mine: number[] | undefined;
      // Se dibuja ~2 fotos en el pasado, interpolando en línea recta entre las dos que lo rodean
      const hs = n.hist;
      let ha: Hist | undefined, hb: Hist | undefined, hf = 0;
      if (hs.length >= 2) {
        // Margen estable: 2,6 veces el intervalo normal entre fotos (130 ms a 20/s), aguanta fotos que llegan agrupadas
        const gaps = hs.slice(1).map((h, q) => h.ts - hs[q].ts).sort((u, v) => u - v);
        const gap = gaps[gaps.length >> 1] || 50;
        const rt = t - Math.min(...n.offs) - Math.max(130, gap * 2.6);
        for (let q = hs.length - 1; q > 0; q--) {
          if (hs[q - 1].ts <= rt) { ha = hs[q - 1]; hb = hs[q]; hf = Math.min(1, (rt - ha.ts) / Math.max(1, hb.ts - ha.ts)); break; }
        }
        if (!ha) { ha = hb = hs[0]; hf = 0; }
      }
      const k = Math.min(1, dt * 18);
      for (const p of s.p) {
        const [i, x, y] = p;
        let d = n.disp.get(i);
        if (!d) { d = { x, y }; n.disp.set(i, d); }
        const pa = ha?.p.get(i), pb = hb?.p.get(i);
        if (pa && pb) { d.x = pa[0] + (pb[0] - pa[0]) * hf; d.y = pa[1] + (pb[1] - pa[1]) * hf; }
        else { d.x += (x - d.x) * k; d.y += (y - d.y) * k; }
        if (i === n.myIdx) mine = p;
      }

      // Predicción del propio movimiento
      const self = n.self;
      if (mine) {
        const [, x, y, , alive] = mine;
        if (!self.init) { self.x = x; self.y = y; self.init = true; }
        if (alive && (s.ph === "warmup" || s.ph === "playing")) {
          const v = moveVec();
          self.x = Math.max(R, Math.min(W - R, self.x + v.x * SPEED * dt));
          self.y = Math.max(R, Math.min(H - R, self.y + v.y * SPEED * dt));
          for (const [tx, ty] of TREES) {
            const dx = self.x - tx, dy = self.y - ty, dd = Math.hypot(dx, dy), min = TREE_R + R;
            if (dd < min && dd > 0.01) { self.x = tx + (dx * min) / dd; self.y = ty + (dy * min) / dd; }
          }
        }
        // La foto del servidor llega con retraso: mientras te mueves se confía en la predicción
        // (misma física que el servidor) y solo se corrige suave al quedarte quieto.
        const ex = x - self.x, ey = y - self.y, err = Math.hypot(ex, ey);
        const moving = alive && (s.ph === "warmup" || s.ph === "playing") && (moveVec().x !== 0 || moveVec().y !== 0);
        if (moving) n.stopAt = t; // se mide desde el último cuadro en que te moviste
        if (err > 260 || !alive) { self.x = x; self.y = y; }
        // Al frenar, las fotos que llegan aún traen posiciones viejas: se espera a que el servidor se ponga al día
        else if (!moving && t - n.stopAt > 450 && err > 4) { const c = Math.min(1, dt * 4); self.x += ex * c; self.y += ey * c; }
        else if (err > 120) { const c = Math.min(1, dt * 1.5); self.x += ex * c; self.y += ey * c; }
      }

      // Cámara
      const follow = !projector && mine && mine[4] === 1;
      let sc: number, ox: number, oy: number;
      if (follow) {
        sc = Math.min(w, h) / 480;
        ox = w / 2 - self.x * sc;
        oy = h / 2 - self.y * sc;
      } else {
        sc = Math.min(w / W, h / H) * 0.97;
        ox = (w - W * sc) / 2;
        oy = (h - H * sc) / 2;
      }
      n.cam = { sc, ox, oy };
      // Solo se dibuja lo que está en pantalla (en mapas grandes ahorra mucho trabajo)
      const vx0 = -ox / sc - 90, vy0 = -oy / sc - 90, vx1 = (w - ox) / sc + 90, vy1 = (h - oy) / sc + 90;
      const vis = (x: number, y: number) => x > vx0 && x < vx1 && y > vy0 && y < vy1;
      // Disparo continuo mientras se mantiene el botón/espacio
      if (input.current.held && mine && mine[4] === 1) shoot();
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(sc, sc);

      // Suelo de nieve con montículos y destellos
      const grad = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, Math.hypot(W, H) / 2);
      const GROUND = [["#f4f9ff", "#cfe0f1"], ["#e0f4ff", "#7fbbe6"], ["#f6dfbb", "#d6a26a"]][LV - 1] ?? ["#f4f9ff", "#cfe0f1"];
      grad.addColorStop(0, GROUND[0]);
      grad.addColorStop(1, GROUND[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      for (let k = 0; k < (W * H) / 60000; k++) {
        const sx = (k * 373.7) % W, sy = (k * 211.3 + (k % 7) * 97) % H;
        if (!vis(sx, sy)) continue;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 60 + (k % 5) * 18, 18 + (k % 3) * 6, 0, 0, Math.PI * 2);
        ctx.fillStyle = LV === 2 ? "rgba(255,255,255,0.35)" : LV === 3 ? "rgba(255,255,255,0.22)" : "rgba(160,190,220,0.18)";
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      // Destellos: con el mapa completo en pantalla son invisibles, así que se omiten
      if (sc > 0.35) for (let k = 0; k < (W * H) / 9000; k++) {
        const sx = (k * 97.13) % W, sy = (k * 53.71 + k * k * 0.37) % H;
        if (!vis(sx, sy)) continue;
        const tw = 0.5 + 0.5 * Math.sin(t / 500 + k);
        ctx.globalAlpha = tw;
        ctx.fillRect(sx, sy, 2.5, 2.5);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Zona segura
      const zr = Math.max(0, s.z);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.clip();
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.arc(W / 2, H / 2, zr, 0, Math.PI * 2, true);
      ctx.fillStyle = "rgba(30,64,120,0.35)";
      ctx.fill("evenodd");
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, zr, 0, Math.PI * 2);
      ctx.strokeStyle = "#C8102E";
      ctx.lineWidth = 6;
      ctx.setLineDash([22, 14]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Borde del mapa
      // Borde de bastón de caramelo
      ctx.lineWidth = 16;
      ctx.strokeStyle = "#ffffff";
      ctx.strokeRect(0, 0, W, H);
      ctx.strokeStyle = "#C8102E";
      ctx.setLineDash([26, 26]);
      ctx.strokeRect(0, 0, W, H);
      ctx.setLineDash([]);

      // Árboles (bloquean bolas y jugadores)
      const drawObstacle = LV === 2 ? drawIce : LV === 3 ? drawHouse : drawTree;
      TREES.forEach(([tx, ty], k) => { if (vis(tx, ty)) drawObstacle(ctx, tx, ty, t, k); });

      // Regalos con poderes
      for (const gf of s.g ?? []) if (vis(gf[1], gf[2])) drawGift(ctx, gf[1], gf[2] + Math.sin(t / 250 + gf[0]) * 4, t, gf[0]);

      const pos = (i: number) => (i === n.myIdx && self.init ? self : n.disp.get(i)!);

      // Muñecos de nieve
      for (const p of s.p) {
        if (p[4]) continue;
        const d = pos(p[0]);
        if (!vis(d.x, d.y)) continue;
        const info = n.roster.get(p[0]);
        ctx.font = "36px serif";
        ctx.fillText("⛄", d.x, d.y);
        if (info) {
          ctx.font = "bold 12px sans-serif";
          label(ctx, info.name.split(" ")[0], d.x, d.y + 28, "rgba(255,255,255,0.75)");
        }
      }

      // Jugadores vivos
      for (const p of s.p) {
        const [i, , , hp, alive, out, shield, nova, since] = p;
        if (!alive) continue;
        const d = pos(i);
        if (!vis(d.x, d.y)) continue;
        const info = n.roster.get(i);
        const isMe = i === n.myIdx;
        if (shield) {
          ctx.beginPath();
          ctx.arc(d.x, d.y, R + 9 + Math.sin(t / 120) * 1.5, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(125,211,252,0.22)";
          ctx.fill();
          ctx.strokeStyle = "#7dd3fc";
          ctx.lineWidth = 3;
          ctx.stroke();
        }
        if (nova) {
          ctx.beginPath();
          ctx.arc(d.x, d.y, R + 5, 0, Math.PI * 2);
          ctx.strokeStyle = "#F7A41D";
          ctx.lineWidth = 3;
          ctx.setLineDash([5, 5]);
          ctx.lineDashOffset = -t / 40;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // sombra en la nieve
        ctx.beginPath();
        ctx.ellipse(d.x, d.y + R - 2, R * 0.95, R * 0.35, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(40,70,110,0.25)";
        ctx.fill();
        if (isMe) {
          ctx.beginPath();
          ctx.arc(d.x, d.y, R + 6, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(232,184,74,0.35)";
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(d.x, d.y, R, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.fill();
        ctx.lineWidth = isMe ? 4 : 3;
        ctx.strokeStyle = out ? "#60a5fa" : isMe ? "#E8B84A" : "#ffffff";
        ctx.stroke();
        ctx.font = "17px serif";
        ctx.fillText(info?.avatar ?? "❄", d.x, d.y + 2);
        drawHat(ctx, d.x, d.y, t + i * 300);
        ctx.font = "bold 13px sans-serif";
        label(ctx, isMe ? "Tú" : info?.name.split(" ")[0] ?? "", d.x, d.y - R - 22, isMe ? "#E8B84A" : "#ffffff");
        for (let hIdx = 0; hIdx < HP; hIdx++) {
          ctx.beginPath();
          ctx.arc(d.x - (HP - 1) * 4.5 + hIdx * 9, d.y + R + 8, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = hIdx < hp ? "#f87171" : "rgba(255,255,255,0.25)";
          ctx.fill();
        }
        // Barra de recarga del disparo
        const cdMs = COOLDOWN * 1000;
        // Tu barra usa solo tu propio disparo (la confirmación del servidor llega tarde y la hacía recargar dos veces)
        const elapsed = isMe
          ? (n.myShotAt ? t - n.myShotAt : cdMs)
          : (since ?? cdMs / 10) * 10 + (t - n.snapAt);
        const prog = Math.max(0, Math.min(1, elapsed / cdMs));
        const bw = 30, bx0 = d.x - bw / 2, by0 = d.y + R + 14;
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(bx0 - 1, by0 - 1, bw + 2, 6);
        ctx.fillStyle = prog >= 1 ? "#4ade80" : "#7dd3fc";
        ctx.fillRect(bx0, by0, bw * prog, 4);
      }

      // Yetis enemigos (interpolados)
      (s.e ?? []).forEach((e, k) => {
        let d = n.enemyDisp[k];
        if (!d) d = n.enemyDisp[k] = { x: e[0], y: e[1] };
        const ea = ha?.e[k], eb = hb?.e[k];
        if (ea && eb) { d.x = ea[0] + (eb[0] - ea[0]) * hf; d.y = ea[1] + (eb[1] - ea[1]) * hf; }
        else { d.x += (e[0] - d.x) * Math.min(1, dt * 10); d.y += (e[1] - d.y) * Math.min(1, dt * 10); }
        if (vis(d.x, d.y)) (LV === 3 ? drawGinger : drawYeti)(ctx, d.x, d.y, t, e[2] === 1);
      });
      if (!s.e?.length) n.enemyDisp = [];

      // Bolas de nieve (extrapoladas desde la última foto del servidor)
      const age = (t - n.snapAt) / 1000;
      const ballAt: [number, number][] = [];
      // Tus bolas: se emparejan con las del servidor (en orden) y se dibujan desde donde las lanzaste
      const serverIds = new Set(s.b.map((b) => b[0]));
      for (const b of s.b) {
        if (b[5] !== n.myIdx || n.myBalls.some((m) => m.sid === b[0])) continue;
        const free = n.myBalls.find((m) => m.sid === -1 && Math.abs(m.dx * 100 - b[3]) < 8 && Math.abs(m.dy * 100 - b[4]) < 8);
        if (free) free.sid = b[0];
      }
      const OFF = R + BALL_R + 2;
      n.myBalls = n.myBalls.filter((m) => {
        const el = (t - m.at) / 1000;
        if (el > 0.8) return false;
        if (m.sid !== -1) { if (serverIds.has(m.sid)) m.seen = true; else if (m.seen) return false; } // el servidor dice que pegó
        else if (el > 0.5) return false; // el servidor no la aceptó
        const bx = m.x0 + m.dx * OFF + m.vx * el, by = m.y0 + m.dy * OFF + m.vy * el;
        if (bx < 0 || by < 0 || bx > W || by > H) return false;
        if (TREES.some(([tx, ty]) => Math.hypot(bx - tx, by - ty) < TREE_R + BALL_R)) return false;
        ballAt.push([bx, by]);
        return true;
      });
      for (const b of s.b) {
        if (b[5] === n.myIdx && n.myBalls.some((m) => m.sid === b[0] || m.sid === -1)) continue;
        ballAt.push([b[1] + (b[6] ?? (b[3] / 100) * BALL_SPEED) * age, b[2] + (b[7] ?? (b[4] / 100) * BALL_SPEED) * age]);
      }
      for (const [bx, by] of ballAt) {
        if (!vis(bx, by)) continue;
        ctx.beginPath();
        ctx.ellipse(bx, by + 8, BALL_R, BALL_R * 0.4, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(40,70,110,0.25)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx, by, BALL_R + 1.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#94b4d4";
        ctx.stroke();
      }
      // Línea de puntería hacia el mouse
      const mouse = input.current.mouse;
      if (mouse && mine && mine[4] === 1 && self.init) {
        const wx = (mouse.x - ox) / sc, wy = (mouse.y - oy) / sc;
        const dx = wx - self.x, dy = wy - self.y, l = Math.hypot(dx, dy) || 1;
        ctx.beginPath();
        ctx.moveTo(self.x + (dx / l) * (R + 6), self.y + (dy / l) * (R + 6));
        ctx.lineTo(self.x + (dx / l) * Math.min(l, 260), self.y + (dy / l) * Math.min(l, 260));
        ctx.strokeStyle = "rgba(200,16,46,0.55)";
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      // Nieve cayendo
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      for (const f of FLAKES) {
        const fy = ((f.y + (t / 1000) * f.v) % 1) * h;
        const fx = ((f.x + Math.sin(t / 2000 + f.y * 10) * 0.02 + 1) % 1) * w;
        ctx.beginPath();
        ctx.arc(fx, fy, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mira del mouse
      if (mouse && mine && mine[4] === 1) {
        const ready = performance.now() - n.myShotAt >= COOLDOWN * 1000;
        ctx.strokeStyle = ready ? "#C8102E" : "rgba(100,116,139,0.9)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 11, 0, Math.PI * 2);
        ctx.moveTo(mouse.x - 17, mouse.y); ctx.lineTo(mouse.x - 6, mouse.y);
        ctx.moveTo(mouse.x + 6, mouse.y); ctx.lineTo(mouse.x + 17, mouse.y);
        ctx.moveTo(mouse.x, mouse.y - 17); ctx.lineTo(mouse.x, mouse.y - 6);
        ctx.moveTo(mouse.x, mouse.y + 6); ctx.lineTo(mouse.x, mouse.y + 17);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Joystick virtual
      const j = input.current.joy;
      if (j) {
        ctx.beginPath();
        ctx.arc(j.ox, j.oy, JOY, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(j.cx, j.cy, 22, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fill();
      }

      if (t - hudAt > 200) {
        hudAt = t;
        const nh: Hud = {
          ph: s.ph, cd: s.cd, tl: s.tl,
          alive: s.p.filter((p) => p[4] === 1).length,
          total: s.p.length,
          hp: mine ? mine[3] : 0,
          meIn: !!mine,
          meAlive: mine ? mine[4] === 1 : false,
          outside: mine ? mine[5] === 1 : false,
          shield: mine ? mine[6] ?? 0 : 0,
          nova: mine ? mine[7] === 1 : false,
          lv: s.lv ?? 1, tg: s.tg ?? 0,
        };
        // Solo vuelve a pintar la interfaz si algo cambió
        setHud((o) => ((Object.keys(nh) as (keyof Hud)[]).every((key) => o[key] === nh[key]) ? o : nh));
        setResult((r) => (JSON.stringify(r) === JSON.stringify(s.w) ? r : s.w));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projector]);

  /* Joystick táctil: mitad izquierda mueve, mitad derecha lanza */
  const local = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width };
  };
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!meId) return;
    const p = local(e);
    if (e.pointerType === "mouse") {
      // Computador: el mouse apunta y dispara; nunca crea joystick
      input.current.mouse = { x: p.x, y: p.y };
      if (e.button === 0) { input.current.held = true; shoot(); }
      return;
    }
    if (p.x < p.w * 0.55) {
      input.current.joy = { id: e.pointerId, ox: p.x, oy: p.y, cx: p.x, cy: p.y };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    } else shoot({ x: p.x, y: p.y }); // toque a la derecha: lanza hacia ese punto
  };
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse") { const p = local(e); input.current.mouse = { x: p.x, y: p.y }; return; }
    const j = input.current.joy;
    if (!j || j.id !== e.pointerId) return;
    const p = local(e);
    let dx = p.x - j.ox, dy = p.y - j.oy;
    const l = Math.hypot(dx, dy);
    if (l > JOY) { dx = (dx / l) * JOY; dy = (dy / l) * JOY; }
    j.cx = j.ox + dx;
    j.cy = j.oy + dy;
    input.current.jx = dx / JOY;
    input.current.jy = dy / JOY;
  };
  const onUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse") { input.current.held = false; return; }
    const j = input.current.joy;
    if (j && j.id === e.pointerId) { input.current.joy = null; input.current.jx = 0; input.current.jy = 0; }
  };

  const winnerP = result?.winner ? players.find((p) => p.id === result.winner) : undefined;
  const podium = winnerP ? [winnerP] : [];
  const arenaTop = winnerP ? [winnerP, ...rankArena(players).filter((p) => p.id !== winnerP.id)] : [];
  const meDb = me ? players.find((p) => p.id === me.id) : undefined;

  return (
    <div ref={wrapRef} className="relative h-full w-full touch-none select-none overflow-hidden rounded-2xl bg-night">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") input.current.held = false; }}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: me ? "none" : "default" }}
      />

      {/* HUD superior */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-2 ${projector ? "text-2xl" : "text-sm"}`}>
        <div className="flex items-center gap-1 rounded-full border-2 border-white/80 bg-xmas-red/90 px-3 py-1 shadow-lg">
          {me && hud.meIn ? (
            Array.from({ length: HP }, (_, i) => (
              <Heart key={i} className={`h-4 w-4 ${i < hud.hp ? "fill-white text-white" : "text-white/35"}`} />
            ))
          ) : (
            <span className="font-bold">❄️ Batalla de Nieve</span>
          )}
        </div>
        <div className="rounded-full border-2 border-white/80 bg-xmas-red/90 px-3 py-1 shadow-lg font-bold">
          {hud.ph !== "warmup" && <span className="mr-1 text-xmas-gold">Nivel {hud.lv}/3 ·</span>}
          {hud.ph === "warmup" && "Calentamiento"}
          {hud.ph === "countdown" && "¡Prepárate!"}
          {hud.ph === "playing" && (
            <span className="inline-flex items-center gap-1">
              <Timer className="h-4 w-4" /> {hud.tl > 0 ? `${hud.tl}s` : "¡Zona final!"}
            </span>
          )}
          {hud.ph === "ended" && "¡Fin!"}
        </div>
        <div className="flex items-center gap-1 rounded-full border-2 border-white/80 bg-xmas-red/90 px-3 py-1 shadow-lg font-bold">
          <Users className="h-4 w-4" /> {hud.alive}/{hud.total}
        </div>
        {hud.ph === "playing" && hud.lv < 3 && hud.tg > 0 && (
          <div className="rounded-full border-2 border-white/80 bg-xmas-pine/90 px-3 py-1 font-bold shadow-lg">
            ⬆️ Pasan {hud.tg}
          </div>
        )}
      </div>

      {/* Poder activo */}
      {me && hud.meAlive && (hud.shield > 0 || hud.nova) && (
        <div className="pointer-events-none absolute inset-x-0 top-11 flex justify-center gap-2 text-sm font-bold">
          {hud.shield > 0 && <span className="rounded-full bg-sky-500/80 px-3 py-1">🛡️ Escudo {hud.shield}s</span>}
          {hud.nova && <span className="rounded-full bg-ren-orange/90 px-3 py-1 text-night">💥 Ataque circular listo: ¡lanza!</span>}
        </div>
      )}

      {/* Muertes recientes */}
      <div className={`pointer-events-none absolute left-2 top-12 space-y-1 ${projector ? "text-lg" : "text-xs"}`}>
        {feed.map((f) => (
          <div key={f.id} className="animate-pop max-w-[85vw] truncate rounded-lg bg-black/55 px-2 py-1">{f.text}</div>
        ))}
      </div>

      {/* Avisos centrales */}
      {full > 0 && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-xl border-2 border-white/80 bg-xmas-red/90 px-4 py-2 text-center text-sm font-bold shadow-lg">
          La arena está llena ({full} jugadores). Estás mirando como espectador.
        </div>
      )}
      {!connected && slow && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-night/90 p-6 text-center">
          <WifiOff className="h-10 w-10 text-red-300" />
          <p className="font-bold">No hay conexión con el servidor de la arena</p>
          <p className="text-sm text-slate-400">Reintentando… (¿está corriendo <code>npm run arena</code>?)</p>
        </div>
      )}
      {hud.ph === "countdown" && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-night/50">
          <p className="text-sm font-bold uppercase tracking-widest text-white/80">Nivel {hud.lv} de 3</p>
          <p className="font-festive text-4xl font-bold text-xmas-gold sm:text-5xl">{LEVEL_NAMES[hud.lv - 1]}</p>
          {hud.lv > 1 && <p className="mt-1 text-center text-base font-bold sm:text-lg">{hud.lv === 3 ? "¡Cuidado con los 2 Jengibres Malvados! 🍪" : "¡Cuidado con el Yeti! 🦶"} Golpéalo con bolas para aturdirlo</p>}
          {hud.lv < 3 && <p className="mt-1 text-sm text-slate-200">La mitad pasa al siguiente nivel</p>}
          <div key={hud.cd} className="animate-count text-7xl sm:text-9xl font-black">{Math.max(1, hud.cd)}</div>
        </div>
      )}
      {hud.ph === "warmup" && connected && (
        <div className={`pointer-events-none absolute inset-x-0 ${projector ? "bottom-6 text-2xl" : "bottom-28 text-sm"} flex justify-center px-4`}>
          <p className="rounded-xl bg-black/60 px-4 py-2 text-center">
            🧤 Calentamiento: muévete y practica, aún no hay daño. Esperando al anfitrión…
          </p>
        </div>
      )}
      {me && hud.outside && hud.ph === "playing" && (
        <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center">
          <p className="animate-shake rounded-xl bg-xmas-red/90 px-4 py-2 font-bold">🥶 ¡Fuera de la zona! Vuelve al círculo</p>
        </div>
      )}
      {me && hud.meIn && !hud.meAlive && hud.ph !== "ended" && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
          <div className="rounded-2xl border border-white/20 bg-slate-800/90 px-5 py-3 text-center">
            <p className="text-lg font-extrabold">⛄ ¡Te convirtieron en muñeco de nieve!</p>
            {meDb?.elimination_reason && <p className="text-sm text-slate-300">{meDb.elimination_reason}</p>}
            <p className="text-xs text-slate-400">Sigue la batalla en vivo 👀</p>
          </div>
        </div>
      )}
      {me && !hud.meIn && hud.ph !== "warmup" && connected && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
          <p className="rounded-xl bg-black/60 px-4 py-2 text-center text-sm">Llegaste con la batalla empezada: ¡mírala en vivo! 👀</p>
        </div>
      )}
      {hud.ph === "ended" && podium.length > 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-start gap-6 overflow-y-auto bg-night/85 p-4 pt-8">
          <Podium big={projector} winners={podium} title="🏆 ¡Último en pie!" subtitle="Ganador de la Batalla de Nieve" />
          <TopList ranked={arenaTop} title="Top 10 de la batalla" meId={me?.id} projector={projector} detail={(_, i) => (i === 0 ? "Ganador" : `${i + 1}° lugar`)} />
        </div>
      )}

      {/* Botón de lanzar */}
      {me && hud.meAlive && (hud.ph === "warmup" || hud.ph === "playing") && (
        <button
          type="button"
          aria-label="Lanzar bola de nieve"
          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); shoot(null); }}
          className={`touch-manip absolute bottom-6 right-6 flex h-20 w-20 items-center justify-center rounded-full border-4 shadow-xl active:scale-90 ${hud.nova ? "border-xmas-gold bg-ren-orange/90 shadow-ren-orange/50" : "border-white/70 bg-ren-blue/80 shadow-ren-blue/40"}`}
        >
          <Snowflake className="h-10 w-10" />
        </button>
      )}
      {me && hud.meAlive && hud.ph === "warmup" && (
        <p className="pointer-events-none absolute bottom-2 left-3 right-28 rounded-lg bg-night/70 px-2 py-1 text-[11px] text-slate-200">
          📱 Arrastra a la izquierda para moverte · toca a la derecha para lanzar hacia ahí · 💻 WASD para moverte, apunta con el mouse y mantén clic (o espacio) para lanzar · 🎁 = poderes
        </p>
      )}
    </div>
  );
}
