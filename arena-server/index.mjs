// =====================================================================
// Servidor de la Batalla de Nieve ren® (WebSocket, autoritativo)
//   Local:  npm run arena        (lee .env.local)
//   Nube:   node arena-server/index.mjs  (Render, Railway, Fly…)
// Variables: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
//            NEXT_PUBLIC_ADMIN_PIN, PORT (por defecto 8787)
// =====================================================================
import { createServer } from "node:http";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT || 8787);
const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SB_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "2412";

// Mantener sincronizado con lib/arenaConfig.ts
const C = {
  W: 2000, H: 1250, R: 16, SPEED: 230,
  BALL_SPEED: 620, BALL_LIFE: 0.8, BALL_R: 6, COOLDOWN: 0.45,
  HP: 5, INVULN: 0.6, GRACE: 3, MIN_ZONE: 140, FINAL: 30,
  COUNTDOWN: 5, DISCONNECT: 15, TICK: 60, SNAP: 20,
  // Regalos con poderes
  GIFT_EVERY: 7, GIFT_MAX: 3, GIFT_R: 14, SHIELD: 5, NOVA_BALLS: 12,
};
const POWERS = { shield: "🛡️ Escudo", nova: "💥 Ataque circular" };
// --------------------------------------------------------------------
// Mapa dinámico: el tamaño depende de cuántos jugadores hay
// (mantener igual que mapFor() en lib/arenaConfig.ts)
// --------------------------------------------------------------------
const TREE_R = 38;
// Un diseño de obstáculos por nivel (mantener igual que LEVEL_SPOTS en lib/arenaConfig.ts)
const LEVEL_SPOTS = [
  [ // 1 · Bosque nevado
    [0.1625, 0.22], [0.8375, 0.23], [0.1625, 0.78], [0.8375, 0.77], [0.5, 0.17], [0.5, 0.83],
    [0.3375, 0.33], [0.6625, 0.33], [0.3375, 0.67], [0.6625, 0.67], [0.25, 0.5], [0.75, 0.5],
    [0.08, 0.5], [0.92, 0.5], [0.33, 0.1], [0.67, 0.1], [0.33, 0.9], [0.67, 0.9], [0.42, 0.5], [0.58, 0.5],
  ],
  [ // 2 · Lago congelado: anillo de cristales de hielo
    [0.5, 0.2], [0.71, 0.29], [0.8, 0.5], [0.71, 0.71], [0.5, 0.8], [0.29, 0.71], [0.2, 0.5], [0.29, 0.29],
    [0.12, 0.15], [0.88, 0.15], [0.12, 0.85], [0.88, 0.85], [0.5, 0.5], [0.38, 0.42], [0.62, 0.58],
    [0.06, 0.5], [0.94, 0.5], [0.5, 0.06], [0.5, 0.94], [0.62, 0.42],
  ],
  [ // 3 · Pueblo de jengibre: calles en cuadrícula
    [0.2, 0.25], [0.4, 0.25], [0.6, 0.25], [0.8, 0.25], [0.2, 0.75], [0.4, 0.75], [0.6, 0.75], [0.8, 0.75],
    [0.3, 0.5], [0.7, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.9], [0.1, 0.1], [0.9, 0.1],
    [0.1, 0.9], [0.9, 0.9], [0.5, 0.38], [0.5, 0.62],
  ],
];
const LEVEL_NAMES = ["Bosque Nevado", "Lago Congelado", "Pueblo de Jengibre"];
const LEVELS = 3;
// Enemigo (Yeti) por nivel: cuántos, velocidad y segundos entre lanzamientos
const ENEMY = { R: 28, STUN: 1.5, RANGE: 520, BY_LEVEL: [null, { n: 1, speed: 140, every: 1.6 }, { n: 2, speed: 165, every: 1.2 }] };
function mapFor(n, lv = 1) {
  const TREE_SPOTS = LEVEL_SPOTS[lv - 1];
  const area = Math.min(40_000_000, Math.max(3_200_000, n * 260_000));
  const W = Math.round(Math.sqrt(area * 1.6) / 10) * 10;
  const H = Math.round(W / 1.6 / 10) * 10;
  const count = Math.min(TREE_SPOTS.length, Math.max(8, Math.round(area / 1_000_000)));
  return { W, H, trees: TREE_SPOTS.slice(0, count).map(([fx, fy]) => [Math.round(fx * W), Math.round(fy * H)]) };
}
let TREES = [];
function applyMap(n, force = false) {
  const m = mapFor(n, g.level);
  if (!force && Math.abs(m.W - C.W) / C.W < 0.08) return;
  C.W = m.W; C.H = m.H; TREES = m.trees;
  for (const p of g.players.values()) {
    p.x = clamp(p.x, C.R, C.W - C.R); p.y = clamp(p.y, C.R, C.H - C.R);
    pushOutOfTrees(p);
  }
  g.gifts = g.gifts.filter((x) => x.x < C.W - 30 && x.y < C.H - 30);
  console.log(`Mapa ${C.W}×${C.H} para ${n} jugadores (${TREES.length} árboles)`);
}
const inTree = (x, y, pad) => TREES.some(([tx, ty]) => Math.hypot(x - tx, y - ty) < TREE_R + pad);
function pushOutOfTrees(p) {
  for (const [tx, ty] of TREES) {
    const dx = p.x - tx, dy = p.y - ty, d = Math.hypot(dx, dy), min = TREE_R + C.R;
    if (d < min) {
      const k = d > 0.01 ? min / d : 1;
      p.x = tx + (d > 0.01 ? dx * k : min);
      p.y = ty + (d > 0.01 ? dy * k : 0);
    }
  }
}

const g = {
  phase: "warmup", // warmup | countdown | playing | ended
  startAt: 0,
  duration: 120,
  players: new Map(),
  balls: [],
  gifts: [],
  nextGift: 1,
  giftAt: 0,
  nextIdx: 1,
  nextBall: 1,
  lastFrozen: null,
  result: null,
  level: 1,
  target: 0, // al quedar esta cantidad (o menos) se pasa al siguiente nivel
  enemies: [],
  rosterDirty: true,
};

const now = () => Date.now() / 1000;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const spawn = (p) => {
  for (let i = 0; i < 50; i++) {
    p.x = rand(60, C.W - 60); p.y = rand(60, C.H - 60);
    if (!inTree(p.x, p.y, C.R + 10)) return;
  }
};

async function sb(path, body) {
  if (!SB_URL || !SB_KEY) return null;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${path}`, {
      method: body ? "POST" : "GET",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) { console.error("supabase", path, r.status, await r.text()); return null; }
    return r.status === 204 ? true : r.json();
  } catch (e) {
    console.error("supabase", path, e.message);
    return null;
  }
}

function zoneR(t) {
  const max = Math.hypot(C.W, C.H) / 2;
  if (g.phase !== "playing" && g.phase !== "ended") return max;
  const e = t - g.startAt;
  if (e <= 0) return max;
  if (e < g.duration) return max - (max - C.MIN_ZONE) * (e / g.duration);
  return Math.max(0, C.MIN_ZONE * (1 - (e - g.duration) / C.FINAL));
}

const connectedCount = () => [...g.players.values()].filter((p) => p.connected).length;
const aliveList = () => [...g.players.values()].filter((p) => p.alive);

function send(ws, m) { if (ws.readyState === 1) ws.send(typeof m === "string" ? m : JSON.stringify(m)); }
const stats = { bytes: 0, tickMs: 0, tickMax: 0, since: Date.now() };
function broadcast(m) {
  const s = JSON.stringify(m);
  for (const ws of wss.clients) { send(ws, s); stats.bytes += s.length; }
}

function freeze(p, reason) {
  if (!p.alive || aliveList().length <= 1) return;
  p.alive = false;
  p.hp = 0;
  g.lastFrozen = p.id;
  sb("rpc/arena_freeze", { p_player: p.id, p_reason: reason });
  broadcast({ t: "k", msg: `⛄ ${p.name.split(" ")[0]}: ${reason}` });
}

function fire(p, ox = p.x, oy = p.y, ivx = 0, ivy = 0) {
  const t = now();
  if (!p.alive || (g.phase !== "warmup" && g.phase !== "playing")) return;
  if (t - p.lastShot < C.COOLDOWN) return;
  p.lastShot = t;
  const off = C.R + C.BALL_R + 2;
  const shot = (dx, dy) =>
    g.balls.push({ id: g.nextBall++, o: p.id, sx: ox + dx * off, sy: oy + dy * off, x: ox, y: oy, dx, dy, vx: dx * C.BALL_SPEED + ivx, vy: dy * C.BALL_SPEED + ivy, t0: t });
  if (p.nova) {
    p.nova = false;
    for (let k = 0; k < C.NOVA_BALLS; k++) {
      const a = (k / C.NOVA_BALLS) * Math.PI * 2;
      shot(Math.cos(a), Math.sin(a));
    }
  } else shot(p.fx, p.fy);
}

/** Pasa a los sobrevivientes al siguiente nivel: mapa nuevo, vida completa y enemigo. */
function nextLevel() {
  g.level++;
  const alive = aliveList();
  applyMap(alive.length, true);
  for (const p of g.players.values()) if (!p.alive) { p.x = -5000; p.y = -5000; } // los congelados quedan fuera del mapa nuevo
  for (const p of alive) {
    Object.assign(p, { hp: C.HP, invuln: 0, outside: 0, mx: 0, my: 0, shieldUntil: 0, nova: false });
    spawn(p);
  }
  const cfg = ENEMY.BY_LEVEL[g.level - 1];
  g.enemies = [];
  for (let k = 0; cfg && k < cfg.n; k++) {
    const e = { x: 0, y: 0, stunUntil: 0, shotAt: now() + 3, speed: cfg.speed, every: cfg.every, R: C.R };
    spawn(e);
    g.enemies.push(e);
  }
  g.target = g.level < LEVELS ? Math.ceil(alive.length / 2) : 1;
  g.balls = [];
  g.gifts = [];
  g.phase = "countdown";
  g.startAt = now() + C.COUNTDOWN;
  g.rosterDirty = true;
  broadcast({ t: "k", msg: `🎉 ¡Nivel ${g.level}: ${LEVEL_NAMES[g.level - 1]}! Pasan ${alive.length}` });
  console.log(`Nivel ${g.level} con ${alive.length} jugadores`);
}

function enemyHit(p, t, why) {
  if (t < p.invuln || t < (p.shieldUntil || 0)) return;
  p.hp -= 1;
  p.invuln = t + C.INVULN;
  if (p.hp <= 0) freeze(p, why);
}

function tickEnemies(t, dt) {
  for (const e of g.enemies) {
    let best = null, bd = Infinity;
    for (const p of g.players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bd) { bd = d; best = p; }
    }
    if (!best || t < e.stunUntil) continue;
    const dx = (best.x - e.x) / (bd || 1), dy = (best.y - e.y) / (bd || 1);
    if (bd > C.R + ENEMY.R - 4) {
      e.x = clamp(e.x + dx * e.speed * dt, ENEMY.R, C.W - ENEMY.R);
      e.y = clamp(e.y + dy * e.speed * dt, ENEMY.R, C.H - ENEMY.R);
      for (const [tx, ty] of TREES) {
        const ox = e.x - tx, oy = e.y - ty, d = Math.hypot(ox, oy), min = TREE_R + ENEMY.R;
        if (d < min && d > 0.01) { e.x = tx + (ox * min) / d + -oy / d * 2; e.y = ty + (oy * min) / d + ox / d * 2; }
      }
    }
    if (bd < C.R + ENEMY.R) {
      enemyHit(best, t, g.level === 3 ? "El Jengibre Malvado lo atrapó 🍪" : "El Yeti lo atrapó 🦶");
      best.x = clamp(best.x + dx * 40, C.R, C.W - C.R); best.y = clamp(best.y + dy * 40, C.R, C.H - C.R); // empujón
      pushOutOfTrees(best);
    }
    if (bd < ENEMY.RANGE && t >= e.shotAt) {
      e.shotAt = t + e.every;
      const off = ENEMY.R + C.BALL_R + 2;
      g.balls.push({ id: g.nextBall++, o: "yeti", sx: e.x + dx * off, sy: e.y + dy * off, x: e.x, y: e.y, dx, dy, vx: dx * C.BALL_SPEED, vy: dy * C.BALL_SPEED, t0: t });
    }
  }
}

async function startGame(duration) {
  if (g.phase === "countdown" || g.phase === "playing") return "La batalla ya está en curso";
  const ready = [...g.players.values()].filter((p) => p.connected);
  if (ready.length < 2) return "Se necesitan al menos 2 jugadores conectados a la arena";
  for (const p of [...g.players.values()]) if (!p.connected) g.players.delete(p.id);
  g.level = 1;
  applyMap(g.players.size, true);
  for (const p of g.players.values()) {
    Object.assign(p, { alive: true, hp: C.HP, invuln: 0, outside: 0, mx: 0, my: 0, shieldUntil: 0, nova: false });
    spawn(p);
  }
  g.duration = clamp(Number(duration) || 120, 30, 300);
  g.balls = [];
  g.gifts = [];
  g.result = null;
  g.lastFrozen = null;
  g.enemies = [];
  g.target = Math.ceil(g.players.size / 2);
  g.phase = "countdown";
  g.startAt = now() + C.COUNTDOWN;
  g.rosterDirty = true;
  console.log(`Batalla iniciada con ${g.players.size} jugadores (${g.duration}s)`);

  await sb("rpc/arena_start", { p_duration: g.duration });
  const rows = await sb("players?select=id&is_alive=eq.true");
  if (Array.isArray(rows)) {
    for (const r of rows) {
      if (!g.players.has(r.id)) await sb("rpc/arena_freeze", { p_player: r.id, p_reason: "No llegó a la batalla 🛷" });
    }
  }
  return null;
}

function resetWarmup() {
  for (const p of [...g.players.values()]) {
    if (!p.connected) { g.players.delete(p.id); continue; }
    Object.assign(p, { alive: true, hp: C.HP, invuln: 0, outside: 0, shieldUntil: 0, nova: false });
  }
  g.phase = "warmup";
  g.balls = [];
  g.gifts = [];
  g.result = null;
  g.enemies = [];
  if (g.level !== 1) { g.level = 1; applyMap(connectedCount(), true); }
  g.rosterDirty = true;
}

// --------------------------------------------------------------------
// Bucle de simulación
// --------------------------------------------------------------------
function tick() {
  const t = now();
  const dt = 1 / C.TICK;
  if (g.phase === "countdown" && t >= g.startAt) g.phase = "playing";
  const canMove = g.phase === "warmup" || g.phase === "playing";
  const zr = zoneR(t);

  for (const p of g.players.values()) {
    if (!p.alive) continue;
    if (canMove) {
      p.x = clamp(p.x + p.mx * C.SPEED * dt, C.R, C.W - C.R);
      p.y = clamp(p.y + p.my * C.SPEED * dt, C.R, C.H - C.R);
      pushOutOfTrees(p);
    }
    if (g.phase === "playing") {
      if (!p.connected && t - p.lastSeen > C.DISCONNECT) { freeze(p, "Se desconectó 📵"); continue; }
      if (Math.hypot(p.x - C.W / 2, p.y - C.H / 2) > zr) {
        p.outside += dt;
        if (p.outside > C.GRACE) freeze(p, "Se congeló fuera de la zona ❄️");
      } else p.outside = Math.max(0, p.outside - dt);
    } else p.outside = 0;
  }

  // Regalos: aparecen al azar dentro de la zona y se recogen al tocarlos
  if (canMove && t >= g.giftAt && g.gifts.length < C.GIFT_MAX) {
    g.giftAt = t + C.GIFT_EVERY * (0.6 + Math.random() * 0.8);
    for (let tries = 0; tries < 20; tries++) {
      const x = rand(50, C.W - 50), y = rand(50, C.H - 50);
      if (Math.hypot(x - C.W / 2, y - C.H / 2) < zr - 40 && !inTree(x, y, C.GIFT_R + 10)) {
        g.gifts.push({ id: g.nextGift++, x, y, power: Math.random() < 0.5 ? "shield" : "nova" });
        break;
      }
    }
  }
  g.gifts = g.gifts.filter((gift) => {
    for (const p of g.players.values()) {
      if (!p.alive || Math.hypot(p.x - gift.x, p.y - gift.y) > C.R + C.GIFT_R) continue;
      if (gift.power === "shield") p.shieldUntil = t + C.SHIELD;
      else p.nova = true;
      broadcast({ t: "k", msg: `🎁 ${p.name.split(" ")[0]} consiguió ${POWERS[gift.power]}` });
      return false;
    }
    return true;
  });

  if (g.phase === "playing") tickEnemies(t, dt);

  g.balls = g.balls.filter((b) => {
    const age = t - b.t0;
    if (age > C.BALL_LIFE) return false;
    b.x = b.sx + b.vx * age; // la bola hereda el movimiento de quien la lanza
    b.y = b.sy + b.vy * age;
    if (b.x < 0 || b.y < 0 || b.x > C.W || b.y > C.H) return false;
    if (inTree(b.x, b.y, C.BALL_R)) return false; // el árbol protege
    if (b.o !== "yeti") {
      for (const e of g.enemies) {
        if (Math.hypot(e.x - b.x, e.y - b.y) < ENEMY.R + C.BALL_R) { e.stunUntil = t + ENEMY.STUN; return false; } // aturde al Yeti
      }
    }
    for (const p of g.players.values()) {
      if (!p.alive || p.id === b.o) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) > C.R + C.BALL_R) continue;
      if (t < (p.shieldUntil || 0)) return false; // el escudo detiene la bola
      if (g.phase === "playing" && t >= p.invuln) {
        p.hp -= 1;
        p.invuln = t + C.INVULN;
        if (p.hp <= 0) {
          const o = g.players.get(b.o);
          freeze(p, b.o === "yeti" ? (g.level === 3 ? "Una galleta del Jengibre Malvado lo congeló 🍪" : "Una bola del Yeti lo congeló 🧊") : `${o ? o.name.split(" ")[0] : "Alguien"} lo convirtió en muñeco de nieve`);
        }
      }
      return false;
    }
    return true;
  });

  if (g.phase === "playing") {
    const alive = aliveList();
    if (g.level < LEVELS && alive.length > 1 && alive.length <= g.target) nextLevel();
    else if (alive.length <= 1) {
      g.phase = "ended";
      g.result = { winner: alive[0]?.id ?? null, second: g.lastFrozen };
      console.log("Batalla terminada. Ganador:", alive[0]?.name);
      broadcast({ t: "k", msg: `🏆 ¡${alive[0]?.name ?? "Nadie"} es el último en pie!` });
    }
  }
}

function snapshot() {
  const t = now();
  if (g.phase === "warmup") applyMap(connectedCount());
  if (g.rosterDirty) {
    g.rosterDirty = false;
    broadcast({ t: "r", l: [...g.players.values()].map((p) => [p.i, p.id, p.name, p.avatar]) });
  }
  broadcast({
    t: "s",
    ts: Math.round(simMs), // hora de simulación (ms) para que el cliente interpole parejo
    ph: g.phase,
    mp: [C.W, C.H],
    lv: g.level,
    tg: g.target,
    e: g.enemies.map((e) => [Math.round(e.x), Math.round(e.y), t < e.stunUntil ? 1 : 0]),
    cd: g.phase === "countdown" ? Math.ceil(g.startAt - t) : 0,
    tl: g.phase === "playing" ? Math.max(0, Math.ceil(g.startAt + g.duration - t)) : 0,
    z: Math.round(zoneR(t)),
    p: [...g.players.values()].map((p) => [
      p.i, Math.round(p.x), Math.round(p.y), p.hp, p.alive ? 1 : 0, p.outside > 0 ? 1 : 0,
      p.alive && t < (p.shieldUntil || 0) ? Math.ceil(p.shieldUntil - t) : 0, p.nova ? 1 : 0,
      Math.min(Math.round(C.COOLDOWN * 100), Math.round((t - (p.lastShot || 0)) * 100)), // recarga (centésimas)
    ]),
    g: g.gifts.map((x) => [x.id, Math.round(x.x), Math.round(x.y)]),
    b: g.balls.map((b) => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.dx * 100), Math.round(b.dy * 100), g.players.get(b.o)?.i ?? -1, Math.round(b.vx), Math.round(b.vy)]),
    w: g.result,
  });
}

// --------------------------------------------------------------------
// Red
// --------------------------------------------------------------------
const http = createServer((req, res) => {
  const list = [...g.players.values()];
  const connected = list.filter((p) => p.connected);
  const secs = (Date.now() - stats.since) / 1000;
  const body = {
    fase: g.phase,
    jugadores: list.length,
    conectados: connected.length,
    conectadosReales: connected.filter((p) => !p.id.startsWith("bot-")).length,
    vivos: list.filter((p) => p.alive).length,
    sockets: wss.clients.size,
    tickMsProm: +stats.tickMs.toFixed(2),
    tickMsMax: +stats.tickMax.toFixed(2),
    salidaKBs: Math.round(stats.bytes / 1024 / secs),
    maxJugadores: MAX_PLAYERS, rechazados: stats.rechazados || 0,
    memMB: Math.round(process.memoryUsage().rss / 1048576),
  };
  if (req.url === "/stats/reset") { stats.bytes = 0; stats.tickMax = 0; stats.since = Date.now(); }
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify(body));
});
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 120;
const wss = new WebSocketServer({ server: http, maxPayload: 4096 });

wss.on("connection", (ws) => {
  g.rosterDirty = true;
  ws.on("message", async (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const p = ws.pid ? g.players.get(ws.pid) : null;

    if (m.t === "join" && typeof m.id === "string" && m.id.length < 64) {
      let q = g.players.get(m.id);
      if (!q) {
        // Límite de jugadores: los que llegan tarde quedan como espectadores
        let activos = 0;
        for (const x of g.players.values()) if (x.connected) activos++;
        if (activos >= MAX_PLAYERS) { stats.rechazados = (stats.rechazados || 0) + 1; return send(ws, { t: "full", max: MAX_PLAYERS }); }
        q = {
          id: m.id, i: g.nextIdx++, name: String(m.name || "Jugador").slice(0, 40), avatar: String(m.avatar || "🎅").slice(0, 8),
          hp: C.HP, alive: g.phase === "warmup" || g.phase === "countdown",
          mx: 0, my: 0, fx: 1, fy: 0, lastShot: 0, invuln: 0, outside: 0, x: 0, y: 0,
        };
        spawn(q);
        g.players.set(m.id, q);
        g.rosterDirty = true;
      }
      if (q.ws && q.ws !== ws) q.ws.close();
      q.ws = ws;
      q.connected = true;
      q.lastSeen = now();
      ws.pid = m.id;
      send(ws, { t: "you", i: q.i });
    } else if (m.t === "in" && p) {
      let x = clamp(Number(m.x) || 0, -1, 1), y = clamp(Number(m.y) || 0, -1, 1);
      const l = Math.hypot(x, y);
      if (l > 1) { x /= l; y /= l; }
      p.mx = x; p.my = y;
      // Posición que el jugador ve en su pantalla: se acepta si está cerca (evita rebotes al frenar)
      const px = Number(m.px), py = Number(m.py);
      if (p.alive && (g.phase === "warmup" || g.phase === "playing") && Number.isFinite(px) && Number.isFinite(py)
        && Math.hypot(px - p.x, py - p.y) < 100) {
        p.x = clamp(px, C.R, C.W - C.R); p.y = clamp(py, C.R, C.H - C.R);
        pushOutOfTrees(p);
      }
      if (l > 0.15) { p.fx = x / Math.max(l, 1e-6); p.fy = y / Math.max(l, 1e-6); const n = Math.hypot(p.fx, p.fy); p.fx /= n; p.fy /= n; }
      p.lastSeen = now();
    } else if (m.t === "f" && p) {
      // Apuntado opcional (mouse o toque): dirección normalizada
      const ax = Number(m.ax), ay = Number(m.ay), al = Math.hypot(ax, ay);
      if (Number.isFinite(al) && al > 0.01) { p.fx = ax / al; p.fy = ay / al; }
      // La bola sale de donde el jugador ve a su personaje (el servidor lo tiene un poco atrasado),
      // siempre que esté cerca de la posición real, para que no se pueda hacer trampa.
      const px = Number(m.px), py = Number(m.py);
      const ok = Number.isFinite(px) && Number.isFinite(py) && Math.hypot(px - p.x, py - p.y) < 160
        && px >= 0 && py >= 0 && px <= C.W && py <= C.H && !inTree(px, py, 0);
      // Velocidad del lanzador (la que el jugador tenía en su pantalla), para que la bola siga su línea de mira
      const mvx = clamp(Number(m.vx) || 0, -1, 1), mvy = clamp(Number(m.vy) || 0, -1, 1), ml = Math.max(1, Math.hypot(mvx, mvy));
      fire(p, ok ? px : p.x, ok ? py : p.y, (mvx / ml) * C.SPEED, (mvy / ml) * C.SPEED);
    } else if (m.t === "admin") {
      if (m.pin !== ADMIN_PIN) return send(ws, { t: "err", msg: "PIN incorrecto" });
      if (m.cmd === "start") {
        const err = await startGame(m.duration);
        if (err) send(ws, { t: "err", msg: err });
      } else if (m.cmd === "reset") resetWarmup();
    }
  });
  ws.on("close", () => {
    const p = ws.pid ? g.players.get(ws.pid) : null;
    if (!p || p.ws !== ws) return;
    p.connected = false;
    p.lastSeen = now();
    p.mx = p.my = 0;
    if (g.phase === "warmup") { g.players.delete(p.id); g.rosterDirty = true; }
  });
});

applyMap(0, true);
// Paso fijo de 60/s; las fotos salen del mismo bucle cada 3 pasos (20/s) o cada 6 con más de 90 jugadores,
// así cada foto avanza siempre lo mismo y el movimiento se ve parejo.
let simMs = 0, nTick = 0, lastReal = performance.now();
setInterval(() => {
  const nowMs = performance.now();
  let steps = Math.min(5, Math.round((nowMs - lastReal) / (1000 / C.TICK)));
  if (steps <= 0) return;
  lastReal += steps * (1000 / C.TICK);
  if (nowMs - lastReal > 200) lastReal = nowMs; // si el servidor se atrasó mucho, no intenta recuperar todo
  while (steps-- > 0) {
    const a = performance.now();
    tick();
    const ms = performance.now() - a;
    stats.tickMs = stats.tickMs * 0.95 + ms * 0.05;
    stats.tickMax = Math.max(stats.tickMax, ms);
    simMs += 1000 / C.TICK;
    nTick++;
    if (nTick % (connectedCount() <= 90 ? 3 : 6) === 0) snapshot();
  }
}, 1000 / C.TICK / 2);
http.listen(PORT, () => console.log(`❄️  Arena ren® escuchando en el puerto ${PORT}`));
