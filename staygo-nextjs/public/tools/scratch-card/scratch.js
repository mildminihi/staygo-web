// Scratch surface: a foil layer on a <canvas> over the result. The finger (or mouse) wears the foil
// away with a ragged brush, flakes of foil fly off, a scratchy noise follows the speed of the stroke,
// and once enough is gone the rest falls away by itself.
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);

export const SKINS = {
  silver: { stops: ["#8b9199", "#d9dde3", "#a3a9b1", "#f1f3f6", "#959ba3", "#cfd3d9"], ink: "60,66,76", flakes: ["#c6cad0", "#9ca2aa", "#e9ebee", "#b4b9c0"] },
  gold: { stops: ["#95660f", "#f2cf73", "#bd8b26", "#ffeaa6", "#a2711a", "#e7bf5c"], ink: "100,62,0", flakes: ["#e9c463", "#c49330", "#fbe3a0", "#a87a1f"] },
  holo: { stops: ["#9aa0aa", "#e4e7ec", "#aeb3bb", "#f5f6f8", "#9ea4ad", "#d6d9de"], ink: "70,60,110", flakes: ["#d9c4f5", "#b9e6f7", "#f7d0e6", "#c9f2d6", "#e2e4e8"], holo: true },
  rose: { stops: ["#a87383", "#f2cad5", "#c38e9c", "#fde4eb", "#a46c7c", "#e7b4c2"], ink: "110,40,60", flakes: ["#efbfcc", "#c98b9b", "#fbe0e8", "#b67b8b"] },
};

// ---------------------------------------------------------------- foil
function paintFoil(c, skin, dpr) {
  const g = c.getContext("2d");
  const w = c.width, h = c.height;
  const S = SKINS[skin] || SKINS.silver;
  // metal: a diagonal gradient with several highlights
  const lg = g.createLinearGradient(0, 0, w, h);
  S.stops.forEach((col, i) => lg.addColorStop(i / (S.stops.length - 1), col));
  g.fillStyle = lg;
  g.fillRect(0, 0, w, h);
  if (S.holo) {
    g.globalCompositeOperation = "soft-light";
    const hg = g.createLinearGradient(0, h, w, 0);
    for (let i = 0; i <= 8; i++) hg.addColorStop(i / 8, `hsl(${(i * 47) % 360} 90% 60%)`);
    g.fillStyle = hg;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  }
  // brushed lines
  for (let i = 0; i < h / dpr; i++) {
    g.fillStyle = Math.random() < 0.5 ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.05)";
    g.fillRect(0, rand(0, h), w, rand(0.5, 1.2) * dpr);
  }
  // embossed pattern: rows of "ขูดตรงนี้" and stars
  g.save();
  g.translate(w / 2, h / 2);
  g.rotate(-0.2);
  const fs = 13 * dpr;
  g.font = `600 ${fs}px Mitr, Kanit, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const row = fs * 2.3;
  const word = "ขูดตรงนี้  ✦  ";
  const ww = g.measureText(word).width;
  for (let y = -h; y < h; y += row) {
    const off = (Math.round(y / row) % 2) * (ww / 2);
    for (let x = -w - ww; x < w + ww; x += ww) {
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillText(word, x + off, y + dpr);
      g.fillStyle = `rgba(${S.ink},0.22)`;
      g.fillText(word, x + off, y);
    }
  }
  g.restore();
  // grain
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 22;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  // bevel: light top-left edge, dark bottom-right edge
  const e = 3 * dpr;
  g.fillStyle = "rgba(255,255,255,0.45)";
  g.fillRect(0, 0, w, e);
  g.fillRect(0, 0, e, h);
  g.fillStyle = "rgba(0,0,0,0.22)";
  g.fillRect(0, h - e, w, e);
  g.fillRect(w - e, 0, e, h);
}

// a ragged round brush (a solid core with bitten edges), a few variants so stamps don't repeat
function makeBrushes(r) {
  const out = [];
  for (let v = 0; v < 4; v++) {
    const s = Math.ceil(r * 2.6);
    const c = document.createElement("canvas");
    c.width = c.height = s;
    const g = c.getContext("2d");
    const m = s / 2;
    g.fillStyle = "#000";
    g.beginPath();
    g.arc(m, m, r * 0.72, 0, TAU);
    g.fill();
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * TAU;
      const d = r * rand(0.55, 1.05);
      g.globalAlpha = rand(0.35, 1);
      g.beginPath();
      g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, r * rand(0.04, 0.17), 0, TAU);
      g.fill();
    }
    out.push(c);
  }
  return out;
}

// ---------------------------------------------------------------- flakes + confetti (one canvas over the page)
let fx = null;
function fxLayer() {
  if (fx) return fx;
  const c = document.createElement("canvas");
  c.className = "sc-fx";
  document.body.appendChild(c);
  const g = c.getContext("2d");
  const parts = [];
  let raf = 0;
  const size = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = innerWidth * dpr;
    c.height = innerHeight * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  addEventListener("resize", size);
  let last = 0;
  const tick = (t) => {
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0 || p.y > innerHeight + 40) {
        parts.splice(i, 1);
        continue;
      }
      p.vy += p.g * dt;
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      g.save();
      g.globalAlpha = Math.min(1, p.life / p.fade);
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.scale(1, p.flip ? Math.cos(p.rot * 3) : 1);
      g.fillStyle = p.color;
      if (p.kind === "flake") {
        g.beginPath();
        g.moveTo(-p.s, -p.s * 0.6);
        g.lineTo(p.s * 0.8, -p.s * 0.8);
        g.lineTo(p.s, p.s * 0.5);
        g.lineTo(-p.s * 0.6, p.s * 0.9);
        g.closePath();
        g.fill();
      } else if (p.kind === "spark") {
        g.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * TAU;
          g.lineTo(Math.cos(a) * p.s, Math.sin(a) * p.s);
          g.lineTo(Math.cos(a + TAU / 8) * p.s * 0.3, Math.sin(a + TAU / 8) * p.s * 0.3);
        }
        g.closePath();
        g.fill();
      } else {
        g.fillRect(-p.s, -p.s * 0.45, p.s * 2, p.s * 0.9);
      }
      g.restore();
    }
    raf = parts.length ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };
  fx = {
    add(p) {
      parts.push(Object.assign({ vx: 0, vy: 0, g: 900, drag: 1.5, rot: Math.random() * TAU, vr: rand(-12, 12), life: 1.2, fade: 0.4, s: 3, kind: "flake" }, p));
      if (!raf) raf = requestAnimationFrame(tick);
    },
  };
  return fx;
}

export function confetti(x, y, n = 120) {
  const L = fxLayer();
  const cols = ["#ffc21a", "#e8202a", "#1a9bf0", "#22b573", "#ff7ac0", "#ffffff"];
  for (let i = 0; i < n; i++) {
    const a = rand(-Math.PI * 0.95, -Math.PI * 0.05);
    const v = rand(350, 900);
    L.add({ kind: "confetti", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 700, drag: 2.2, s: rand(4, 7), color: cols[i % cols.length], life: rand(1.6, 2.6), fade: 0.6, vr: rand(-10, 10), flip: true });
  }
}
export function sparkles(rect, n = 26, color = "#fff6c8") {
  const L = fxLayer();
  for (let i = 0; i < n; i++) {
    const x = rand(rect.left, rect.right), y = rand(rect.top, rect.bottom);
    L.add({ kind: "spark", x, y, vx: rand(-60, 60), vy: rand(-120, -20), g: 60, drag: 1, s: rand(4, 9), color, life: rand(0.5, 1), fade: 0.5, vr: rand(-3, 3) });
  }
}

// ---------------------------------------------------------------- sound: looping noise shaped by stroke speed
let audio = null;
function scratchSound() {
  if (audio) return audio;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return (audio = { level() {}, stop() {} });
  const ctx = new C();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // crackly noise: white noise with random clicks, like grit under a coin
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.02 ? 1 : 0.45);
  let src = null;
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1200;
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 3800;
  bp.Q.value = 0.7;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  hp.connect(bp).connect(gain).connect(ctx.destination);
  const ensure = () => {
    if (ctx.state === "suspended") ctx.resume();
    if (src) return;
    src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(hp);
    src.start();
  };
  audio = {
    level(v) {
      if (window.SFX?.muted) v = 0;
      if (v > 0) ensure();
      if (!src) return;
      const t = ctx.currentTime;
      gain.gain.setTargetAtTime(v * rand(0.7, 1.3) * 0.5, t, 0.015);
      bp.frequency.setTargetAtTime(2600 + v * 4200 + rand(-300, 300), t, 0.03);
    },
    stop() {
      if (src) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    },
  };
  return audio;
}

// ---------------------------------------------------------------- the scratch card
/**
 * Puts foil over `win` (a positioned element holding the result) and returns { reveal(), destroy() }.
 * opts: skin, threshold (share of foil gone before the rest falls away), onStart, onProgress(p), onReveal()
 */
export function createScratch(win, opts = {}) {
  const { skin = "silver", threshold = 0.58, onStart, onProgress, onReveal, tiltEl } = opts;
  const S = SKINS[skin] || SKINS.silver;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  // layout size (not getBoundingClientRect), so the foil is right even while the ticket pops in scaled
  const box = { width: win.clientWidth, height: win.clientHeight };
  const canvas = document.createElement("canvas");
  canvas.className = "sc-foil";
  canvas.width = Math.max(1, Math.round(box.width * dpr));
  canvas.height = Math.max(1, Math.round(box.height * dpr));
  win.appendChild(canvas);
  paintFoil(canvas, skin, dpr);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  // a copy of the foil, used to leave little flecks behind the brush
  const foilCopy = document.createElement("canvas");
  foilCopy.width = canvas.width;
  foilCopy.height = canvas.height;
  foilCopy.getContext("2d").drawImage(canvas, 0, 0);
  const foilPattern = g.createPattern(foilCopy, "no-repeat");

  const R = Math.max(14, Math.min(26, box.width / 14)) * dpr;
  const brushes = makeBrushes(R);
  const coin = document.createElement("div");
  coin.className = "sc-coin";
  coin.hidden = true;
  win.appendChild(coin);

  const L = fxLayer();
  const snd = scratchSound();
  let started = false, revealed = false, dead = false;
  let rect = win.getBoundingClientRect();
  const pointers = new Map();
  let lastCheck = 0, lastBuzz = 0, cleared = 0;

  function stamp(x, y) {
    const b = brushes[(Math.random() * brushes.length) | 0];
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.translate(x, y);
    g.rotate(Math.random() * TAU);
    g.drawImage(b, -b.width / 2, -b.height / 2);
    g.restore();
    // grit: sometimes a small piece of foil survives at the edge of the stroke
    if (Math.random() < 0.18) {
      const a = Math.random() * TAU, d = R * rand(0.45, 0.8);
      g.save();
      g.fillStyle = foilPattern;
      g.beginPath();
      g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rand(0.6, 1.8) * dpr, 0, TAU);
      g.fill();
      g.restore();
    }
  }

  function flakes(cx, cy, vx, vy, speed) {
    const n = Math.min(4, 1 + Math.floor(speed / 500) + (Math.random() < 0.5 ? 1 : 0));
    for (let i = 0; i < n; i++) {
      L.add({
        x: cx + rand(-R, R) / dpr * 0.6,
        y: cy + rand(-R, R) / dpr * 0.6,
        vx: vx * rand(0.15, 0.45) + rand(-90, 90),
        vy: vy * rand(0.15, 0.45) + rand(-160, 10),
        s: rand(1.2, 3.4),
        color: S.flakes[(Math.random() * S.flakes.length) | 0],
        life: rand(0.6, 1.3),
        fade: 0.35,
      });
    }
  }

  function tilt(x, y) {
    if (!tiltEl) return;
    const nx = x / rect.width - 0.5, ny = y / rect.height - 0.5;
    tiltEl.style.transform = `perspective(900px) rotateX(${(-ny * 5).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
  }

  function measure(force) {
    const now = performance.now();
    if (!force && now - lastCheck < 140) return;
    lastCheck = now;
    const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
    let gone = 0, total = 0;
    const step = 4 * 6; // every 6th pixel
    for (let i = 3; i < data.length; i += step) {
      total++;
      if (data[i] < 100) gone++;
    }
    cleared = gone / total;
    onProgress?.(cleared);
    if (cleared >= threshold) reveal();
  }

  function onDown(e) {
    if (revealed || dead) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    pointers.set(e.pointerId, { x, y, t: performance.now() });
    if (!started) {
      started = true;
      win.classList.add("scratching");
      onStart?.();
    }
    stamp(x * dpr, y * dpr);
    tilt(x, y);
    if (e.pointerType === "mouse") moveCoin(x, y);
  }
  function onMove(e) {
    if (e.pointerType === "mouse") {
      const r = canvas.getBoundingClientRect();
      moveCoin(e.clientX - r.left, e.clientY - r.top);
    }
    const p = pointers.get(e.pointerId);
    if (!p || revealed || dead) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents?.() || [e];
    for (const ev of evs) {
      const x = ev.clientX - rect.left, y = ev.clientY - rect.top;
      const dx = x - p.x, dy = y - p.y;
      const dist = Math.hypot(dx, dy);
      const now = performance.now();
      const dt = Math.max(1, now - p.t) / 1000;
      const step = (R / dpr) * 0.3;
      const n = Math.max(1, Math.ceil(dist / step));
      for (let i = 1; i <= n; i++) stamp((p.x + (dx * i) / n) * dpr, (p.y + (dy * i) / n) * dpr);
      const speed = dist / dt;
      if (dist > 1.5) {
        flakes(rect.left + x, rect.top + y, dx / dt, dy / dt, speed);
        snd.level(Math.min(1, speed / 1400));
        if (now - lastBuzz > 80) {
          lastBuzz = now;
          if (!window.SFX?.muted) navigator.vibrate?.(4);
        }
      }
      p.x = x;
      p.y = y;
      p.t = now;
      tilt(x, y);
    }
    measure(false);
  }
  function onUp(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (!pointers.size) {
      snd.stop();
      if (tiltEl) tiltEl.style.transform = "";
      measure(true);
    }
  }
  function moveCoin(x, y) {
    coin.hidden = revealed;
    coin.style.transform = `translate(${x}px, ${y}px) rotate(${(x + y) * 0.6}deg)`;
  }

  win.classList.add("armed");
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && (coin.hidden = true));

  function reveal() {
    if (revealed || dead) return;
    revealed = true;
    pointers.clear();
    snd.stop();
    coin.hidden = true;
    if (tiltEl) tiltEl.style.transform = "";
    win.classList.add("revealed");
    // the foil that is left peels off: a burst of flakes from where it still is, then it fades away
    const r = canvas.getBoundingClientRect();
    const { data } = g.getImageData(0, 0, canvas.width, canvas.height);
    let made = 0;
    for (let k = 0; k < 400 && made < 70; k++) {
      const px = (Math.random() * canvas.width) | 0, py = (Math.random() * canvas.height) | 0;
      if (data[(py * canvas.width + px) * 4 + 3] < 120) continue;
      made++;
      L.add({
        x: r.left + px / dpr,
        y: r.top + py / dpr,
        vx: rand(-220, 220),
        vy: rand(-320, -40),
        s: rand(1.5, 4),
        color: S.flakes[(Math.random() * S.flakes.length) | 0],
        life: rand(0.7, 1.4),
        fade: 0.4,
      });
    }
    canvas.classList.add("gone");
    setTimeout(() => canvas.remove(), 700);
    onReveal?.();
  }

  return {
    reveal,
    get progress() {
      return cleared;
    },
    destroy() {
      dead = true;
      snd.stop();
      canvas.remove();
      coin.remove();
    },
  };
}
