import Logo from "./Logo";

export default function Header({ right }: { right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-night/80 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <span className="hidden text-sm font-semibold text-slate-200 sm:inline">Fiesta de Navidad 🎄</span>
        </div>
        {right}
      </div>
      <div className="brand-bar h-0.5 w-full opacity-80" />
    </header>
  );
}
