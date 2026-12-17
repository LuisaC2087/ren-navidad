"use client";

import { useState } from "react";
import { LogIn, Loader2 } from "lucide-react";
import Logo from "./Logo";
import { supabase } from "@/lib/supabase";
import { AVATARS, type Player } from "@/types/game";

export default function JoinForm({ onJoined }: { onJoined: (p: Player) => void }) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 2) return setError("Escribe tu nombre y apellido");
    setLoading(true);
    setError("");
    const { data, error } = await supabase.from("players").insert({ name: clean.slice(0, 40), avatar }).select().single();
    setLoading(false);
    if (error || !data) return setError("No pudimos registrarte. Intenta de nuevo.");
    onJoined(data as Player);
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-5 py-10">
      <Logo size="lg" />
      <h1 className="mt-6 text-center text-4xl font-black leading-tight">
        Fiesta de Navidad <span className="brand-text">ren®</span>
      </h1>
      <p className="mt-2 text-center text-slate-300">🎄 Únete al juego en vivo y compite por los premios 🎁</p>

      <form onSubmit={submit} className="glass mt-8 w-full space-y-5 rounded-3xl p-5">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-200">Nombre y apellido</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoComplete="name"
            placeholder="Ej. Laura Gómez"
            className="w-full rounded-xl border border-white/15 bg-night/70 px-4 py-3 text-base text-white outline-none placeholder:text-slate-500 focus:border-ren-blue focus:ring-2 focus:ring-ren-blue/40"
          />
        </label>

        <div>
          <span className="mb-2 block text-sm font-semibold text-slate-200">Elige tu avatar</span>
          <div className="grid max-h-64 grid-cols-6 gap-2 overflow-y-auto pr-1">
            {AVATARS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAvatar(a)}
                className={`touch-manip aspect-square rounded-xl text-3xl transition ${
                  avatar === a ? "scale-110 bg-xmas-gold/30 ring-2 ring-xmas-gold" : "bg-white/5 hover:bg-white/10"
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-sm text-red-300">{error}</p>}

        <button
          disabled={loading}
          className="touch-manip flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-xmas-red to-ren-orange py-3.5 text-lg font-bold shadow-lg shadow-xmas-red/30 transition active:scale-95 disabled:opacity-60"
        >
          {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogIn className="h-5 w-5" />}
          Entrar a la fiesta
        </button>
      </form>
    </div>
  );
}
