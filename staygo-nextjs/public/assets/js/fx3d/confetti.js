// Confetti for winning moments: paper that tumbles in 3D, drawn on one 2D canvas over the page.
// sfx.js calls it whenever the "fanfare" or "win" sound is asked for, also while sound is muted.
const COLORS = ["#1a9bf0", "#ffc21a", "#e8202a", "#22b573", "#7b4fd6", "#ff8a1f"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let canvas = null, bits = [], last = 0, raf = 0;

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c})`;
};

export function confetti(amount = 1) {
  if (reduced.matches || document.hidden) return;
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483000";
  }
  // a fullscreen element hides everything outside itself
  (document.fullscreenElement || document.body).append(canvas);
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  if (bits.length > 160) return;
  const n = Math.round((innerWidth < 600 ? 70 : 120) * amount);
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const a = -Math.PI / 2 - side * (0.2 + Math.random() * 0.62);
    const v = (0.75 + Math.random() * 0.75) * Math.min(1050, innerHeight * 1.25);
    bits.push({
      x: innerWidth / 2 + side * innerWidth * 0.5, y: innerHeight * (0.72 + Math.random() * 0.12),
      vx: Math.cos(a) * v * (innerWidth < 600 ? 0.55 : 1), vy: Math.sin(a) * v,
      w: 7 + Math.random() * 6, h: 10 + Math.random() * 8, round: Math.random() < 0.25,
      color: COLORS[i % COLORS.length], p: Math.random() * 6, q: Math.random() * 6, r: Math.random() * 6,
      vp: 5 + Math.random() * 9, vq: 3 + Math.random() * 6, vr: (Math.random() - 0.5) * 5, life: 0, delay: Math.random() * 0.12,
    });
  }
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000), x = canvas.getContext("2d"), dpr = canvas.width / innerWidth;
  last = now;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, canvas.width, canvas.height);
  bits = bits.filter((b) => b.life < 4.5 && b.y < innerHeight + 30);
  for (const b of bits) {
    if ((b.delay -= dt) > 0) continue;
    b.life += dt;
    const flat = Math.abs(Math.cos(b.p)); // paper falls slower when it lies flat
    b.vx *= 1 - 1.5 * dt;
    b.vy += (1150 - b.vy * (2.2 + 3.4 * flat)) * dt;
    b.x += (b.vx + Math.sin(b.q) * 40) * dt;
    b.y += b.vy * dt;
    b.p += b.vp * dt;
    b.q += b.vq * dt;
    b.r += b.vr * dt;
    const c = Math.cos(b.p), s = Math.sin(b.r), k = Math.cos(b.r);
    x.globalAlpha = Math.min(1, (4.5 - b.life) * 1.5);
    x.setTransform(k * dpr, s * dpr, -s * c * dpr, k * c * dpr, b.x * dpr, b.y * dpr);
    // the back is darker, and the front flashes as it turns to the light
    x.fillStyle = c < 0 ? shade(b.color, -0.32) : shade(b.color, Math.pow(Math.max(0, Math.sin(b.p + 1)), 8) * 0.75);
    x.beginPath();
    b.round ? x.arc(0, 0, b.w * 0.55, 0, 6.2832) : x.rect(-b.w / 2, -b.h / 2, b.w, b.h);
    x.fill();
  }
  x.globalAlpha = 1;
  if (bits.length) raf = requestAnimationFrame(frame);
  else {
    raf = 0;
    canvas.remove();
  }
}
