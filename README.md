# 🎄 Fiesta de Navidad ren® — Juegos en vivo

Next.js (App Router) + TypeScript + Tailwind + Supabase Realtime. Pensado para ~100 celulares simultáneos y una pantalla de proyección (`/admin`).

## Estructura

```
├─ app/
│  ├─ layout.tsx          # Layout raíz + nieve
│  ├─ globals.css         # Tailwind + animaciones
│  ├─ page.tsx            # Jugador: registro → lobby → juegos
│  └─ admin/page.tsx      # Panel del anfitrión (proyección + controles)
├─ components/
│  ├─ Snow.tsx  Logo.tsx  Header.tsx  Countdown.tsx  Podium.tsx
│  ├─ JoinForm.tsx  Lobby.tsx  Leaderboard.tsx  FinalScreen.tsx
│  ├─ BattleRoyale.tsx    # Juego 1: El Taller de Santa
│  └─ GiftHunt.tsx        # Juego 2: Cazadores de Regalos (jugador + proyector)
├─ hooks/useGame.ts       # Realtime de game_state y players + reloj del servidor
├─ lib/  supabase.ts  time.ts  confetti.ts
├─ types/game.ts
├─ supabase/schema.sql    # SQL completo (tablas, RLS, RPC, Realtime)
└─ public/logo.png
```

## 1. Supabase

1. Crea un proyecto en https://supabase.com.
2. **SQL Editor → New query**, pega `supabase/schema.sql` completo y pulsa **Run**.
3. En **Project Settings → API** copia la *Project URL* y la *anon public key*.

La lógica sensible vive en funciones SQL (`security definer`):

| RPC | Uso |
|---|---|
| `br_countdown()` / `br_eliminate(p_keep)` | Conteo 3‑2‑1 y eliminación aleatoria con motivos graciosos |
| `br_reset()` | Revive a todos |
| `gh_start(p_duration)` | Inicia Cazadores de Regalos (4 s de conteo, hora del servidor) |
| `gh_submit(p_player, p_score)` | Envía puntaje validando ventana de tiempo, rango y envío único |
| `gh_reset()` / `reset_event()` | Reinicia puntajes / borra todo |

## 2. Local

```bash
npm install
cp .env.local.example .env.local   # completa los valores
npm run dev
```

- Jugadores: http://localhost:3000
- Anfitrión: http://localhost:3000/admin

## 2b. Servidor de la Batalla de Nieve (Juego 1)

La arena 2D necesita su propio servidor en tiempo real (`arena-server/index.mjs`, Node + WebSocket).
Supabase Realtime no sirve para esto: cobra cada mensaje entregado a cada celular (plan gratis: 100/s) y
con 100 jugadores moviéndose se superaría miles de veces.

```bash
npm run arena        # en otra terminal, junto a npm run dev (puerto 8787)
```

Para el evento, publícalo en un servicio que soporte WebSockets (Render, Railway o Fly.io):
- Comando de inicio: `node arena-server/index.mjs`
- Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_ADMIN_PIN`
- En Vercel agrega `NEXT_PUBLIC_ARENA_URL=wss://tu-servidor-arena.onrender.com`

Si ya tenías la base creada, ejecuta también `supabase/migration_arena.sql`.

## 3. Vercel

1. Sube el proyecto a GitHub.
2. En https://vercel.com → **Add New → Project** → importa el repo (framework: Next.js, sin cambios).
3. En **Environment Variables** agrega:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `NEXT_PUBLIC_ADMIN_PIN`
   - `NEXT_PUBLIC_SITE_URL` (opcional; la URL final, para el QR)
4. **Deploy**. Si cambias variables después, haz *Redeploy*.

## Guion del evento

1. Proyecta `/admin` → estado **LOBBY** muestra el QR grande.
2. **Juego 1:** pulsa *Eliminar 50%* las veces necesarias, luego *Sacar 2 Finalistas* o *Sacar 1 Ganador*.
3. **Juego 2:** *Iniciar Partida (45s)*; al terminar el ranking aparece solo. *Finalizar y Mostrar Podio* pasa a **FIN** con los ganadores de ambos juegos.
4. Para otro evento: *Limpiar Base de Datos / Nuevo Evento*.

## Seguridad (importante)

Es un juego de fiesta sin login: el PIN de admin es `NEXT_PUBLIC_*`, es decir, **visible en el código del navegador**, y las RPC de admin son públicas. Sirve para disuadir, no para proteger. No reutilices el proyecto de Supabase para datos sensibles; usa uno dedicado al evento.
