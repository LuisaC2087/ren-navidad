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

const TREE_SPOTS: [number, number][] = [
  [0.1625, 0.22], [0.8375, 0.23], [0.1625, 0.78], [0.8375, 0.77], [0.5, 0.17], [0.5, 0.83],
  [0.3375, 0.33], [0.6625, 0.33], [0.3375, 0.67], [0.6625, 0.67], [0.25, 0.5], [0.75, 0.5],
  [0.08, 0.5], [0.92, 0.5], [0.33, 0.1], [0.67, 0.1], [0.33, 0.9], [0.67, 0.9], [0.42, 0.5], [0.58, 0.5],
];

/** Árboles para un mapa de W×H (misma regla que mapFor() del servidor). */
export function treesFor(W: number, H: number): [number, number][] {
  const area = W * H;
  const count = Math.min(TREE_SPOTS.length, Math.max(8, Math.round(area / 1_000_000)));
  return TREE_SPOTS.slice(0, count).map(([fx, fy]) => [Math.round(fx * W), Math.round(fy * H)]);
}
