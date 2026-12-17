"use client";

import { useServerNow } from "@/hooks/useGame";

/** Overlay a pantalla completa con conteo 3..2..1 sincronizado con el servidor. */
export default function Countdown({ until, label }: { until: string | null; label?: string }) {
  const now = useServerNow(100);
  if (!until) return null;
  const remaining = new Date(until).getTime() - now;
  if (remaining < -8000) return null; // seguridad si el estado quedó colgado
  const n = Math.ceil(remaining / 1000);
  const text = n >= 1 ? String(Math.min(n, 3)) : "🎲";

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-night/90 backdrop-blur-sm">
      <p className="mb-6 px-6 text-center text-xl font-semibold text-xmas-gold sm:text-3xl">
        {label ?? "¡Atentos!"}
      </p>
      <div key={text} className="animate-count text-[9rem] font-black leading-none text-white drop-shadow-[0_0_30px_rgba(30,155,240,.7)] sm:text-[14rem]">
        {text}
      </div>
      {n < 1 && <p className="mt-6 text-lg text-slate-300">Santa está decidiendo…</p>}
    </div>
  );
}
