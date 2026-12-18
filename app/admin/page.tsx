"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Lock, Users, Swords, Gift, Flag, Home, RotateCcw, Trash2, Play, Trophy, Scissors,
  UserCheck, Crown, PanelRightClose, PanelRightOpen, Loader2,
} from "lucide-react";
import Logo from "@/components/Logo";
import Lobby from "@/components/Lobby";
import BattleRoyale from "@/components/BattleRoyale";
import { GiftHuntProjector } from "@/components/GiftHunt";
import FinalScreen from "@/components/FinalScreen";
import Countdown from "@/components/Countdown";
import { useGameState, usePlayers } from "@/hooks/useGame";
import { rpc, supabase, supabaseConfigured } from "@/lib/supabase";
import ConfigError from "@/components/ConfigError";
import { STATUS_LABEL, isArenaMode, type GameStatus } from "@/types/game";
import Arena from "@/components/Arena";
import { arenaConnect, arenaListen, arenaSend } from "@/lib/arena";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "2412";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function AdminPage() {
  const [ok, setOk] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("ren_admin") === "1") setOk(true);
  }, []);

  if (!supabaseConfigured) return <ConfigError />;
  if (ok) return <AdminPanel />;

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-5">
      <Logo size="lg" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (pin === ADMIN_PIN) {
            sessionStorage.setItem("ren_admin", "1");
            setOk(true);
          } else setErr(true);
        }}
        className="glass mt-8 w-full max-w-xs space-y-4 rounded-3xl p-6 text-center"
      >
        <Lock className="mx-auto h-8 w-8 text-xmas-gold" />
        <h1 className="text-xl font-bold">Panel del anfitrión</h1>
        <input
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setErr(false);
          }}
          placeholder="PIN"
          className="w-full rounded-xl border border-white/15 bg-night/70 px-4 py-3 text-center text-2xl tracking-[0.5em] outline-none focus:border-ren-blue"
        />
        {err && <p className="text-sm text-red-300">PIN incorrecto</p>}
        <button className="w-full rounded-xl bg-ren-blue py-3 font-bold">Entrar</button>
      </form>
    </div>
  );
}

function Btn({
  children, onClick, disabled, tone = "default", icon: Icon, confirmText,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Si se indica, pide un segundo toque en lugar de usar confirm() del navegador */
  confirmText?: string;
  tone?: "default" | "primary" | "danger" | "gold";
  icon: React.ComponentType<{ className?: string }>;
}) {
  const tones = {
    default: "bg-white/10 hover:bg-white/20",
    primary: "bg-ren-blue hover:bg-ren-blue/80",
    danger: "bg-xmas-red/80 hover:bg-xmas-red",
    gold: "bg-xmas-gold text-night hover:bg-xmas-gold/80",
  };
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const click = () => {
    if (confirmText && !armed) return setArmed(true);
    setArmed(false);
    onClick();
  };
  return (
    <button
      onClick={click}
      disabled={disabled}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition disabled:opacity-40 ${
        armed ? "bg-xmas-gold text-night ring-2 ring-white" : tones[tone]
      }`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      {armed ? `${confirmText} · toca otra vez` : children}
    </button>
  );
}

function AdminPanel() {
  const state = useGameState();
  const { players } = usePlayers(2500, state?.updated_at);
  const [busy, setBusy] = useState(false);
  const [duration, setDuration] = useState(45);
  const [url, setUrl] = useState("");
  const [controls, setControls] = useState(true);

  useEffect(() => {
    setUrl(localStorage.getItem("ren_qr_url") || process.env.NEXT_PUBLIC_SITE_URL || window.location.origin);
  }, []);

  const isLocal = /\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url);
  const editUrl = () => {
    const v = prompt("URL a la que apunta el código QR:", url)?.trim();
    if (!v) return;
    const full = /^https?:\/\//.test(v) ? v : `https://${v}`;
    localStorage.setItem("ren_qr_url", full);
    setUrl(full);
  };

  const alive = players.filter((p) => p.is_alive).length;
  const [arenaDur, setArenaDur] = useState(120);
  const [arenaOnline, setArenaOnline] = useState(false);

  // El admin mantiene siempre una conexión con el servidor de la arena
  useEffect(() => {
    const off = arenaConnect();
    const unl = arenaListen((m) => {
      if (m.t === "open") setArenaOnline(true);
      else if (m.t === "close") setArenaOnline(false);
      else if (m.t === "err") alert(`Arena: ${m.msg}`);
    });
    return () => { unl(); off(); };
  }, []);

  const openArena = () =>
    run(async () => {
      await rpc("br_reset");
      const { error } = await supabase.from("game_state").update({ status: "BATTLE_ROYALE" }).eq("id", 1);
      if (error) throw new Error(error.message);
      arenaSend({ t: "admin", pin: ADMIN_PIN, cmd: "reset" });
    });
  const startArena = () => arenaSend({ t: "admin", pin: ADMIN_PIN, cmd: "start", duration: arenaDur });

  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true);
    try {
      await fn();
      if (okMsg) setToast(okMsg);
    } catch (e) {
      alert(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const setStatus = (status: GameStatus) =>
    run(async () => {
      const { error } = await supabase.from("game_state").update({ status }).eq("id", 1);
      if (error) throw new Error(error.message);
    });

  const eliminate = (keep: number) =>
    run(async () => {
      if (keep >= alive) {
        alert(`Ya quedan ${alive} jugadores en pie.`);
        return;
      }
      await rpc("br_countdown");
      await sleep(3700);
      await rpc("br_eliminate", { p_keep: keep });
    });

  if (!state)
    return (
      <div className="flex min-h-[100dvh] items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-ren-blue" />
      </div>
    );

  return (
    <div className="flex min-h-[100dvh] flex-col">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-xmas-pine px-4 py-3 text-sm font-bold shadow-xl">
          {toast}
        </div>
      )}
      {/* Barra superior de proyección */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-night/80 px-3 py-2 backdrop-blur sm:px-6 sm:py-3">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Logo size="md" />
          <div>
            <h1 className="text-lg font-black leading-tight sm:text-2xl">Fiesta de Navidad <span className="brand-text">ren®</span></h1>
            <p className="text-sm text-slate-400">{STATUS_LABEL[state.status]}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <div className="glass flex items-center gap-2 rounded-2xl px-3 py-1.5 sm:px-4 sm:py-2">
            <Users className="h-6 w-6 text-ren-blue" />
            <span className="text-2xl font-black tabular-nums sm:text-3xl">{players.length}</span>
            <span className="hidden text-sm text-slate-400 sm:inline">conectados</span>
          </div>
          {state.status !== "LOBBY" && url && (
            <div className="hidden rounded-xl bg-white p-1.5 sm:block">
              <QRCodeSVG value={url} size={64} />
            </div>
          )}
          <button
            onClick={() => setControls((c) => !c)}
            className="rounded-xl bg-white/10 p-2 hover:bg-white/20"
            aria-label="Mostrar u ocultar controles"
          >
            {controls ? <PanelRightClose className="h-5 w-5" /> : <PanelRightOpen className="h-5 w-5" />}
          </button>
        </div>
      </header>
      <div className="brand-bar h-1" />

      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Área de proyección */}
        <main className="min-w-0 flex-1 overflow-y-auto p-3 sm:p-6 lg:p-10">
          {state.status === "LOBBY" && (
            <div className="grid gap-8 lg:grid-cols-[auto_1fr]">
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="rounded-3xl bg-white p-5 shadow-2xl">
                  {url && <QRCodeSVG value={url} size={280} level="M" style={{ width: "min(280px, 60vw)", height: "auto" }} />}
                </div>
                <p className="text-xl text-slate-300">Escanea para unirte</p>
                <p className="break-all font-mono text-lg font-bold text-xmas-gold sm:text-2xl">{url.replace(/^https?:\/\//, "")}</p>
                {isLocal && (
                  <p className="max-w-xs rounded-lg bg-xmas-red/30 px-3 py-2 text-sm text-red-100">
                    ⚠️ «localhost» solo funciona en este computador. Los celulares no podrán entrar.
                  </p>
                )}
                {controls && (
                  <button onClick={editUrl} className="text-xs text-slate-400 underline hover:text-white">
                    Cambiar URL del QR
                  </button>
                )}
              </div>
              <Lobby players={players} projector />
            </div>
          )}
          {state.status === "BATTLE_ROYALE" &&
            (isArenaMode(state) ? (
              <div className="h-[70dvh] lg:h-[calc(100dvh-150px)]">
                <Arena players={players} projector />
              </div>
            ) : (
              <BattleRoyale players={players} state={state} projector />
            ))}
          {state.status === "CAZADORES_REGALOS" && <GiftHuntProjector state={state} players={players} />}
          {state.status === "FIN" && <FinalScreen state={state} players={players} projector />}
        </main>

        {/* Controles */}
        {controls && (
          <aside className="order-first w-full shrink-0 space-y-5 overflow-y-auto border-b border-white/10 bg-night/70 p-4 backdrop-blur lg:order-none lg:w-72 lg:border-b-0 lg:border-l">
            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">Estado del evento</h2>
              <div className="grid grid-cols-2 gap-2">
                {(["LOBBY", "BATTLE_ROYALE", "CAZADORES_REGALOS", "FIN"] as GameStatus[]).map((s) => (
                  <button
                    key={s}
                    disabled={busy}
                    onClick={() => setStatus(s)}
                    className={`rounded-xl px-2 py-2 text-xs font-bold transition ${
                      state.status === s ? "bg-xmas-gold text-night" : "bg-white/10 hover:bg-white/20"
                    }`}
                  >
                    {s === "LOBBY" && <Home className="mx-auto mb-1 h-4 w-4" />}
                    {s === "BATTLE_ROYALE" && <Swords className="mx-auto mb-1 h-4 w-4" />}
                    {s === "CAZADORES_REGALOS" && <Gift className="mx-auto mb-1 h-4 w-4" />}
                    {s === "FIN" && <Trophy className="mx-auto mb-1 h-4 w-4" />}
                    {s}
                  </button>
                ))}
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="flex items-center justify-between text-xs font-bold uppercase tracking-widest text-slate-400">
                Juego 1 · Batalla de Nieve
                <span className={`h-2.5 w-2.5 rounded-full ${arenaOnline ? "bg-emerald-400" : "bg-red-500"}`} title={arenaOnline ? "Servidor de arena conectado" : "Sin servidor de arena"} />
              </h2>
              {!arenaOnline && (
                <p className="rounded-lg bg-xmas-red/20 px-3 py-2 text-xs text-red-200">
                  Sin conexión con el servidor de la arena. Ejecuta <code>npm run arena</code>.
                </p>
              )}
              <label className="flex items-center justify-between gap-2 text-sm">
                Duración de la zona (s)
                <input
                  type="number"
                  min={30}
                  max={300}
                  value={arenaDur}
                  onChange={(e) => setArenaDur(Number(e.target.value))}
                  className="w-20 rounded-lg border border-white/15 bg-night px-2 py-1 text-right"
                />
              </label>
              <Btn icon={Swords} tone="primary" disabled={busy} onClick={openArena}>
                Abrir arena (calentamiento)
              </Btn>
              <Btn icon={Play} tone="gold" disabled={busy || !arenaOnline || !isArenaMode(state)} onClick={startArena}>
                ¡Iniciar batalla!
              </Btn>
              <Btn icon={RotateCcw} disabled={busy} confirmText="¿Revivir a todos?" onClick={openArena}>
                Reiniciar batalla
              </Btn>
            </section>

            <details className="space-y-2 rounded-xl bg-white/5 p-2">
              <summary className="cursor-pointer text-xs font-bold uppercase tracking-widest text-slate-400">
                Respaldo · Rifa automática ({alive} en pie)
              </summary>
              <div className="mt-2 space-y-2">
              {alive < 2 && (
                <p className="rounded-lg bg-xmas-red/20 px-3 py-2 text-xs text-red-200">
                  {players.length === 0
                    ? "No hay jugadores registrados. Pide que escaneen el QR para unirse."
                    : alive === 1
                    ? "Ya hay un único ganador. Usa «Reiniciar Juego» para jugar de nuevo."
                    : "Se necesitan al menos 2 jugadores para eliminar."}
                </p>
              )}
              <Btn icon={Scissors} tone="primary" disabled={busy || alive < 2} onClick={() => eliminate(Math.max(1, Math.ceil(alive / 2)))}>
                Eliminar 50%
              </Btn>
              <Btn icon={Users} disabled={busy || alive <= 10} onClick={() => eliminate(10)}>
                Eliminar a todos menos 10
              </Btn>
              <Btn icon={UserCheck} tone="gold" disabled={busy || alive <= 2} onClick={() => eliminate(2)}>
                Sacar 2 Finalistas
              </Btn>
              <Btn icon={Crown} tone="gold" disabled={busy || alive <= 1} onClick={() => eliminate(1)}>
                Sacar 1 Ganador
              </Btn>
              <Btn icon={RotateCcw} disabled={busy} confirmText="¿Revivir a todos?" onClick={() => run(() => rpc("br_reset"), "Juego 1 reiniciado")}>
                Reiniciar Juego
              </Btn>
              </div>
            </details>

            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-widest text-slate-400">Juego 2 · Cazadores de Regalos</h2>
              <label className="flex items-center justify-between gap-2 text-sm">
                Duración (s)
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                  className="w-20 rounded-lg border border-white/15 bg-night px-2 py-1 text-right"
                />
              </label>
              <Btn icon={Play} tone="primary" disabled={busy} onClick={() => run(() => rpc("gh_start", { p_duration: duration }))}>
                Iniciar Partida ({duration}s)
              </Btn>
              <Btn icon={RotateCcw} disabled={busy} confirmText="¿Borrar puntajes?" onClick={() => run(() => rpc("gh_reset"), "Puntajes reiniciados ✓")}>
                Reiniciar Puntajes
              </Btn>
            </section>

            <section className="space-y-2 border-t border-white/10 pt-4">
              <Btn
                icon={Trash2}
                tone="danger"
                disabled={busy}
                confirmText="¿Borrar TODO? No se deshace"
                onClick={() => run(() => rpc("reset_event"), "Base de datos limpia ✓")}
              >
                Limpiar Base de Datos / Nuevo Evento
              </Btn>
              <button
                onClick={() => {
                  sessionStorage.removeItem("ren_admin");
                  location.reload();
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-300"
              >
                Cerrar sesión de admin
              </button>
            </section>
          </aside>
        )}
      </div>

      <Countdown until={state.countdown_until} label={state.round_message ?? undefined} />
    </div>
  );
}
