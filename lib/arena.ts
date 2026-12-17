"use client";

/* Conexión única (compartida) con el servidor de la arena. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Msg = any;
type Listener = (m: Msg) => void;

let ws: WebSocket | null = null;
let users = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let joinMsg: Msg = null;
const listeners = new Set<Listener>();

export function arenaUrl() {
  if (process.env.NEXT_PUBLIC_ARENA_URL) return process.env.NEXT_PUBLIC_ARENA_URL;
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.hostname}:8787`;
}

const emit = (m: Msg) => listeners.forEach((l) => l(m));

function open() {
  const sock = new WebSocket(arenaUrl());
  ws = sock;
  sock.onopen = () => {
    if (joinMsg) sock.send(JSON.stringify(joinMsg));
    emit({ t: "open" });
  };
  sock.onmessage = (e) => {
    try { emit(JSON.parse(e.data)); } catch { /* ignorar */ }
  };
  sock.onclose = () => {
    if (ws === sock) ws = null;
    emit({ t: "close" });
    if (users > 0) retry = setTimeout(() => { if (!ws && users > 0) open(); }, 1500);
  };
}

export function arenaConnect(join?: Msg) {
  users++;
  if (join) joinMsg = join;
  if (!ws) open();
  else if (join && ws.readyState === 1) ws.send(JSON.stringify(join));
  return () => {
    users--;
    if (users <= 0) {
      users = 0;
      clearTimeout(retry);
      ws?.close();
      ws = null;
    }
  };
}

export function arenaSend(m: Msg) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
}

export function arenaListen(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export const arenaConnected = () => ws?.readyState === 1;
