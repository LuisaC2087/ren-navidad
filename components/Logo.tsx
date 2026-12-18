import Image from "next/image";

const SIZES = {
  sm: { w: 84, h: 34, vw: 30, pad: "px-3 py-1.5" },
  md: { w: 130, h: 52, vw: 26, pad: "px-4 py-2" },
  lg: { w: 220, h: 88, vw: 60, pad: "px-6 py-3" },
};

export default function Logo({ size = "md" }: { size?: keyof typeof SIZES }) {
  const s = SIZES[size];
  return (
    <div className={`inline-flex items-center rounded-2xl bg-white shadow-lg shadow-black/30 ${s.pad}`}>
      <Image
        src="/logo.png"
        alt="ren®"
        width={s.w}
        height={s.h}
        priority
        style={{ width: `min(${s.w}px, ${s.vw}vw)`, height: "auto", objectFit: "contain" }}
      />
    </div>
  );
}
