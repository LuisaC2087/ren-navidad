import Logo from "./Logo";

export default function ConfigError() {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col items-center justify-center px-5 text-center">
      <Logo size="md" />
      <div className="glass mt-6 rounded-2xl p-5">
        <h1 className="text-xl font-bold text-red-300">Falta configurar Supabase</h1>
        <p className="mt-2 text-sm text-slate-300">
          Crea el archivo <code>.env.local</code> (copia de <code>.env.local.example</code>) con
          <code> NEXT_PUBLIC_SUPABASE_URL</code> y <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, y reinicia
          <code> npm run dev</code>. En Vercel, agrégalas en Environment Variables y vuelve a desplegar.
        </p>
      </div>
    </div>
  );
}
