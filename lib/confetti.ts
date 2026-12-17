import confetti from "canvas-confetti";

const COLORS = ["#7B2FBE", "#1E9BF0", "#F7A41D", "#C8102E", "#E8B84A", "#ffffff"];

export function celebrate(durationMs = 3000) {
  const end = Date.now() + durationMs;
  confetti({ particleCount: 140, spread: 100, origin: { y: 0.6 }, colors: COLORS });
  (function frame() {
    confetti({ particleCount: 4, angle: 60, spread: 60, origin: { x: 0 }, colors: COLORS });
    confetti({ particleCount: 4, angle: 120, spread: 60, origin: { x: 1 }, colors: COLORS });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
}
