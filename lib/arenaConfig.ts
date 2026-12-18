// Debe coincidir con las constantes de arena-server/index.mjs
export const ARENA = {
  W: 2000, // tamaño por defecto; el real llega del servidor en cada foto (mp)
  H: 1250,
  R: 16,
  SPEED: 230,
  BALL_SPEED: 620,
  BALL_R: 6,
  HP: 5,
  COOLDOWN: 0.45, // segundos entre disparos
  TREE_R: 38,
};

// Un diseño de obstáculos por nivel (igual que LEVEL_SPOTS del servidor)
const LEVEL_SPOTS: [number, number][][] = [
  [ // 1 · Bosque nevado
    [0.1625, 0.22], [0.8375, 0.23], [0.1625, 0.78], [0.8375, 0.77], [0.5, 0.17], [0.5, 0.83],
    [0.3375, 0.33], [0.6625, 0.33], [0.3375, 0.67], [0.6625, 0.67], [0.25, 0.5], [0.75, 0.5],
    [0.08, 0.5], [0.92, 0.5], [0.33, 0.1], [0.67, 0.1], [0.33, 0.9], [0.67, 0.9], [0.42, 0.5], [0.58, 0.5],
  ],
  [ // 2 · Lago congelado
    [0.5, 0.2], [0.71, 0.29], [0.8, 0.5], [0.71, 0.71], [0.5, 0.8], [0.29, 0.71], [0.2, 0.5], [0.29, 0.29],
    [0.12, 0.15], [0.88, 0.15], [0.12, 0.85], [0.88, 0.85], [0.5, 0.5], [0.38, 0.42], [0.62, 0.58],
    [0.06, 0.5], [0.94, 0.5], [0.5, 0.06], [0.5, 0.94], [0.62, 0.42],
  ],
  [ // 3 · Pueblo de jengibre
    [0.2, 0.25], [0.4, 0.25], [0.6, 0.25], [0.8, 0.25], [0.2, 0.75], [0.4, 0.75], [0.6, 0.75], [0.8, 0.75],
    [0.3, 0.5], [0.7, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.1], [0.5, 0.9], [0.1, 0.1], [0.9, 0.1],
    [0.1, 0.9], [0.9, 0.9], [0.5, 0.38], [0.5, 0.62],
  ],
];
export const LEVEL_NAMES = ["Bosque Nevado", "Lago Congelado", "Pueblo de Jengibre"];
export const ENEMY_R = 28;

/** Obstáculos para un mapa de W×H en el nivel lv (misma regla que mapFor() del servidor). */
export function treesFor(W: number, H: number, lv = 1): [number, number][] {
  const spots = LEVEL_SPOTS[Math.min(3, Math.max(1, lv)) - 1];
  const count = Math.min(spots.length, Math.max(8, Math.round((W * H) / 1_000_000)));
  return spots.slice(0, count).map(([fx, fy]) => [Math.round(fx * W), Math.round(fy * H)]);
}
