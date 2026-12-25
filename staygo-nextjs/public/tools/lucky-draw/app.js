// Lucky draw: a list of entries, drawn one at a time either on a spinning wheel or by names
// flickering past. The winner is picked (crypto random) before the animation starts; the
// animation only shows it.
if (window.SFX) window.SFX.confetti = false; // this page throws its own
const $ = (id) => document.getElementById(id);
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const KEY = "staygo.luckyDraw.v2";
const MAX = 200;
const COLORS = ["#ffc21a", "#1a9bf0", "#e8202a", "#22b573", "#7b4fd6", "#ff8a1f", "#e0559b", "#2f4fd8"];

const state = { mode: "wheel", removeAfter: true, history: [] };
let spinning = false;
let rotation = 0; // wheel angle, radians, clockwise
let pending = null; // winner waiting to be removed when the result card closes

// ---------------------------------------------------------------- entries
const items = () =>
  $("items")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, MAX);

function save() {
  // a winner still on the result card is already drawn: a reload must not bring them back
  const text = pending === null ? $("items").value : withoutEntry($("items").value, pending);
  try {
    localStorage.setItem(KEY, JSON.stringify({ text, mode: state.mode, removeAfter: state.removeAfter, history: state.history }));
  } catch {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (d) {
      $("items").value = d.text || "";
      state.mode = ["flicker", "capsule"].includes(d.mode) ? d.mode : "wheel";
      state.removeAfter = d.removeAfter !== false;
      state.history = Array.isArray(d.history) ? d.history.slice(-MAX) : [];
    }
  } catch {}
}

function refresh() {
  const list = items();
  $("itemCount").textContent = list.length;
  $("spinBtn").disabled = spinning || list.length < 2;
  $("emptyHint").hidden = list.length >= 2;
  // capsules only exist in 3D; until that has loaded (or if it can't) show the wheel instead
  const mode = shownMode();
  $("spinBtn").textContent = mode === "wheel" ? "🎡 หมุน!" : mode === "capsule" ? "🔮 หมุนกาชา!" : "🎰 จับสลาก!";
  for (const b of $("modes").children) b.classList.toggle("active", b.dataset.mode === mode);
  $("wheelBox").hidden = mode !== "wheel";
  $("flickerBox").hidden = mode !== "flicker";
  $("capsuleBox").hidden = mode !== "capsule";
  if (mode === "capsule" && !spinning) fillCapsules();
  $("removeAfter").checked = state.removeAfter;
  renderHistory();
  drawWheel();
}

function renderHistory() {
  const ol = $("history");
  ol.textContent = "";
  for (const name of state.history) {
    const li = document.createElement("li");
    li.textContent = name;
    ol.appendChild(li);
  }
  $("drawnCount").textContent = state.history.length;
  $("historyEmpty").hidden = state.history.length > 0;
  $("restoreBtn").hidden = !state.removeAfter || state.history.length === 0;
}

// text minus one line matching name (the first one), the rest kept as typed
function withoutEntry(text, name) {
  const lines = text.split("\n");
  const i = lines.findIndex((l) => l.trim() === name);
  if (i >= 0) lines.splice(i, 1);
  return lines.join("\n");
}

// ---------------------------------------------------------------- 3D (assets/js/fx3d)
let wheel3 = null;
let fxBalls = null; // module; the machine itself is built the first time that tab is opened
let machine = null;
let filled = -1;
const shownMode = () => (state.mode === "capsule" && !fxBalls ? "wheel" : state.mode);

async function init3D() {
  try {
    const fx = await import("/assets/js/fx3d/wheel.js");
    if (!fx.can3D()) return;
    const balls = await import("/assets/js/fx3d/balls.js");
    await fx.fontsReady();
    while (spinning) await new Promise((r) => setTimeout(r, 200));
    wheel3 = fx.createWheel($("wheelBox"), { logo: "/games/reveal-board/staygo-logo.png" });
    fxBalls = balls;
    $("wheelBox").classList.add("is-3d");
    $("capsuleTab").hidden = false;
    refresh();
  } catch (e) {
    console.warn("3D unavailable", e);
  }
}
function fillCapsules() {
  machine ||= fxBalls.createBallMachine($("capsuleBox"), { kind: "capsule" });
  machine.stage.resize();
  const n = Math.max(1, Math.min(30, items().length));
  if (n !== filled) machine.fill(n);
  filled = n;
}

// ---------------------------------------------------------------- wheel
const canvas = $("wheel");
const ctx = canvas.getContext("2d");
let size = 0;

function fitCanvas() {
  const box = $("wheelBox").getBoundingClientRect();
  const css = Math.max(200, Math.floor(box.width));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (css === size && canvas.width === css * dpr) return;
  size = css;
  canvas.style.width = canvas.style.height = css + "px";
  canvas.width = canvas.height = css * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function fitText(text, max) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

function drawWheel() {
  if (shownMode() !== "wheel") return;
  const list = items();
  if (wheel3) {
    wheel3.setSlices(list, COLORS);
    wheel3.update(rotation);
    return;
  }
  fitCanvas();
  const r = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(r, r);
  // rim
  ctx.beginPath();
  ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
  ctx.fillStyle = "#231f20";
  ctx.fill();
  const R = r - 10;
  if (list.length === 0) {
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fillStyle = "#fff9ed";
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.rotate(rotation);
  const n = list.length;
  const s = (Math.PI * 2) / n;
  // never put the same colour next to itself, including last→first
  const palette = n % COLORS.length === 1 ? COLORS.slice(0, -1) : COLORS;
  const fontPx = Math.max(10, Math.min(r * 0.11, (R * s) * 0.55, 30));
  ctx.font = `600 ${fontPx}px Kanit, Mitr, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + i * s;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, R, a0, a0 + s);
    ctx.closePath();
    const c = palette[i % palette.length];
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = "#231f20";
    ctx.lineWidth = n > 60 ? 1 : 2;
    ctx.stroke();
    if (fontPx >= 10 && R * s > 9) {
      ctx.save();
      ctx.rotate(a0 + s / 2);
      ctx.fillStyle = c === "#ffc21a" || c === "#ff8a1f" ? "#231f20" : "#fff";
      ctx.fillText(fitText(list[i], R * 0.68), R - 12, 1);
      ctx.restore();
    }
  }
  ctx.restore();
}

// index under the pointer (top) for a given rotation
function indexAt(rot, n) {
  const s = (Math.PI * 2) / n;
  const off = (((-rot) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return Math.floor(off / s) % n;
}

function spinWheel(list, winner) {
  const n = list.length;
  const s = (Math.PI * 2) / n;
  const jitter = (rnd(1000) / 1000 - 0.5) * 0.7; // land somewhere inside the slice, not dead centre
  const turns = 5 + rnd(3);
  let target = -(winner + 0.5 + jitter) * s;
  while (target < rotation + turns * Math.PI * 2) target += Math.PI * 2;
  const start = rotation;
  const dur = reduced ? 300 : (wheel3 ? 5200 : 4200) + rnd(1400);
  const t0 = performance.now();
  let last = indexAt(rotation, n);
  let lastTick = 0;
  wheel3?.start();
  return new Promise((done) => {
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 4);
      rotation = start + (target - start) * e;
      if (wheel3) wheel3.update(rotation, { focus: t > 0.45 && t < 1 ? 1 : 0 });
      else drawWheel();
      const idx = indexAt(rotation, n);
      if (idx !== last) {
        last = idx;
        if (now - lastTick > 45) {
          lastTick = now;
          window.SFX?.play("click");
          wheel3?.tick();
          const p = $("pointer");
          p.classList.remove("flap");
          void p.offsetWidth;
          p.classList.add("flap");
        }
      }
      if (t < 1) requestAnimationFrame(step);
      else {
        rotation = target % (Math.PI * 2);
        if (!wheel3) return done();
        // hold on the pointer for a beat, then pull back
        wheel3.update(rotation, { focus: 1 });
        setTimeout(() => (wheel3.stop(), done()), 650);
      }
    };
    requestAnimationFrame(step);
  });
}

// ---------------------------------------------------------------- flicker
function flicker(list, winner) {
  const el = $("flickerText");
  const steps = reduced ? 0 : list.length === 2 ? 12 : 24;
  let step = 0;
  let last = -1;
  el.classList.add("spinning");
  return new Promise((done) => {
    const tick = () => {
      if (step >= steps) {
        el.classList.remove("spinning");
        el.textContent = list[winner];
        return done();
      }
      let i = rnd(list.length);
      if (list.length > 1 && i === last) i = (i + 1) % list.length;
      last = i;
      el.textContent = list[i];
      el.classList.remove("flick");
      void el.offsetWidth;
      el.classList.add("flick");
      window.SFX?.play("spin");
      step++;
      const t = step / steps;
      setTimeout(tick, 45 + 280 * t * t);
    };
    tick();
  });
}

async function capsule(name) {
  fillCapsules();
  await machine.draw({ color: COLORS[rnd(COLORS.length)] });
  await machine.open({ label: name });
  await new Promise((r) => setTimeout(r, 900));
}

// ---------------------------------------------------------------- draw
async function draw() {
  if (spinning) return;
  closeResult(); // takes the previous winner off the list, so read the list only after this
  const list = items();
  if (list.length < 2) return;
  spinning = true;
  $("items").disabled = true;
  refresh();
  const winner = rnd(list.length);
  const mode = shownMode();
  if (mode === "wheel") await spinWheel(list, winner);
  else if (mode === "capsule") await capsule(list[winner]);
  else await flicker(list, winner);
  spinning = false;
  $("items").disabled = false;
  const name = list[winner];
  state.history.push(name);
  if (state.removeAfter) pending = name;
  save();
  showResult(name);
  refresh();
}

function showResult(name) {
  $("resultName").textContent = name;
  $("result").hidden = false;
  $("resultCta").innerHTML = '<div data-staygo-cta="lucky-draw" data-staygo-cta-style="mini"></div>';
  window.SFX?.play("reveal");
  setTimeout(() => window.SFX?.play("fanfare"), 120);
  confetti($("result"));
  $("again").focus({ preventScroll: true });
}

function closeResult() {
  if ($("result").hidden) return;
  $("result").hidden = true;
  $("resultCta").textContent = "";
  machine?.reset();
  if (pending !== null) {
    $("items").value = withoutEntry($("items").value, pending);
    pending = null;
    save();
  }
  refresh();
}

function confetti(host) {
  if (reduced) return;
  const layer = document.createElement("div");
  layer.className = "ld-confetti";
  for (let i = 0; i < 46; i++) {
    const p = document.createElement("i");
    const a = Math.random() * Math.PI * 2;
    const d = 90 + Math.random() * 190;
    p.style.setProperty("--x", `${Math.cos(a) * d}px`);
    p.style.setProperty("--y", `${Math.sin(a) * d * 0.7 - 40}px`);
    p.style.setProperty("--r", `${Math.random() * 720 - 360}deg`);
    p.style.background = COLORS[i % COLORS.length];
    p.style.animationDelay = `${Math.random() * 0.08}s`;
    layer.appendChild(p);
  }
  host.appendChild(layer);
  setTimeout(() => layer.remove(), 1500);
}

// ---------------------------------------------------------------- events
$("items").addEventListener("input", () => {
  save();
  refresh();
});
$("modes").onclick = (e) => {
  const b = e.target.closest("[data-mode]");
  if (!b || spinning) return;
  state.mode = b.dataset.mode;
  window.SFX?.play("select");
  save();
  refresh();
};
$("removeAfter").onchange = (e) => {
  state.removeAfter = e.target.checked;
  save();
  refresh();
};
$("shuffleBtn").onclick = () => {
  if (spinning) return;
  const list = items();
  for (let i = list.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  $("items").value = list.join("\n");
  window.SFX?.play("shuffle");
  save();
  refresh();
};
$("clearBtn").onclick = () => {
  if (spinning || (!$("items").value.trim() && !state.history.length)) return;
  if (!confirm("ล้างรายการและประวัติทั้งหมด?")) return;
  $("items").value = "";
  state.history = [];
  closeResult();
  save();
  refresh();
};
$("restoreBtn").onclick = () => {
  if (spinning) return;
  closeResult();
  const text = $("items").value.replace(/\s+$/, "");
  $("items").value = (text ? text + "\n" : "") + state.history.join("\n");
  state.history = [];
  window.SFX?.play("back");
  save();
  refresh();
};
$("spinBtn").onclick = draw;
$("hub").onclick = draw;
canvas.onclick = draw;
$("wheelBox").addEventListener("click", (e) => wheel3 && e.target === $("wheelBox") && draw());
$("capsuleBox").onclick = draw;
$("again").onclick = draw;
$("closeResult").onclick = closeResult;
$("result").onclick = (e) => {
  if (e.target === $("result")) closeResult();
};
$("fsBtn").onclick = () => {
  const stage = $("stage");
  if (document.fullscreenElement) document.exitFullscreen?.();
  else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => stage.classList.toggle("ld-big"));
  else stage.classList.toggle("ld-big");
};
document.addEventListener("fullscreenchange", () => requestAnimationFrame(() => (size = 0, drawWheel())));
document.addEventListener("keydown", (e) => {
  if (e.target.closest("textarea, input")) return;
  if (e.key === " " || e.key === "Enter") {
    if (e.target.closest("button") && e.key === "Enter") return;
    e.preventDefault();
    draw();
  } else if (e.key === "Escape") closeResult();
});
new ResizeObserver(() => drawWheel()).observe($("wheelBox"));
document.fonts?.ready.then(drawWheel);

load();
refresh();
init3D();
