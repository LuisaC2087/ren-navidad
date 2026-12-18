"use client";

import { useEffect } from "react";
import { Crown, Medal } from "lucide-react";
import { celebrate } from "@/lib/confetti";
import type { Player } from "@/types/game";

interface Props {
  winners: Player[];
  title: string;
  subtitle?: string;
  detail?: (p: Player) => string;
  big?: boolean;
  confetti?: boolean;
}

export default function Podium({ winners, title, subtitle, detail, big, confetti = true }: Props) {
  const key = winners.map((w) => w.id).join(",");

  useEffect(() => {
    if (confetti && key) celebrate();
  }, [key, confetti]);

  return (
    <section className="text-center">
      <h2 className={`brand-text font-black ${big ? "text-4xl sm:text-7xl" : "text-3xl sm:text-4xl"}`}>{title}</h2>
      {subtitle && <p className="mt-2 text-slate-300">{subtitle}</p>}
      <div className={`mt-6 flex flex-wrap items-end justify-center ${big ? "gap-10" : "gap-4"}`}>
        {winners.map((w, i) => (
          <div
            key={w.id}
            className={`animate-pop animate-glow flex flex-col items-center rounded-3xl border-2 px-6 py-5 ${
              i === 0 ? "border-xmas-gold bg-xmas-gold/15" : "border-slate-300/60 bg-white/10"
            } ${big ? (i === 0 ? "min-w-[200px] pb-8 sm:min-w-[300px] sm:pb-12" : "min-w-[180px] sm:min-w-[260px]") : i === 0 ? "min-w-[150px] pb-8" : "min-w-[140px]"}`}
            style={{ animationDelay: `${i * 0.2}s` }}
          >
            {i === 0 ? (
              <Crown className={`text-xmas-gold ${big ? "h-14 w-14" : "h-8 w-8"}`} />
            ) : (
              <Medal className={`text-slate-200 ${big ? "h-12 w-12" : "h-7 w-7"}`} />
            )}
            <span className={big ? "my-2 text-6xl sm:text-8xl" : "my-1 text-5xl"}>{w.avatar}</span>
            <span className={`font-extrabold ${big ? "text-2xl sm:text-4xl" : "text-xl"}`}>{w.name}</span>
            <span className={`mt-1 font-semibold ${i === 0 ? "text-xmas-gold" : "text-slate-300"} ${big ? "text-2xl" : "text-sm"}`}>
              {i === 0 ? "🏆 Ganador" : `${i + 1}° lugar`}
              {detail ? ` · ${detail(w)}` : ""}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
