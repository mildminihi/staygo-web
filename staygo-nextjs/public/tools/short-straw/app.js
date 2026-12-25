// Short straw: sticks poke out of a fist, all the same visible length. Each player picks one,
// then everyone pulls at the same moment and the short one(s) lose.
//  - "hold" mode: everyone keeps a finger on their own stick (multi-touch). When every stick is
//    held it counts 3-2-1 and pulls them all out together.
//  - "turn" mode: players click a stick one after another (works with a mouse), then the host
//    presses "pull" and they all come out together.
// Lengths are shuffled when the round starts, before anyone picks.
const $ = (id) => document.getElementById(id);
const COLORS = ["#1a9bf0", "#e8202a", "#ffc21a", "#22b573", "#7b4fd6", "#e0559b", "#ff8a1f", "#2f4fd8", "#a0522d", "#8a8f98"];
const COLOR_NAMES = ["ฟ้า", "แดง", "เหลือง", "เขียว", "ม่วง", "ชมพู", "ส้ม", "น้ำเงิน", "น้ำตาล", "เทา"];
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Geometry, in "k units" (scaled to the screen by k). C is the point inside the fist the sticks fan from.
// TIP - LMIN must stay small enough that the shortest stick's bottom is still inside the fist.
const TIP = 380; // every tip sits this far from C while in the hand
const LMIN = 240; // shortest stick
const LLONG = 360; // long stick in classic mode
const LMAX = 370; // longest stick in ranked mode
const OUT = 190; // after pulling, each stick's bottom sits this far from C (clear of the fist)
const LIFT = 10; // a picked stick rises a little
const STICK_W = 20;

// ---------------------------------------------------------------- settings
let mode = matchMedia("(pointer: coarse)").matches ? "hold" : "turn";
let players = 4;
let shorts = 1;
let style = "classic";

const nameList = () =>
  $("names")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
const useNames = () => mode === "turn" && nameList().length >= 2;
const playerCount = () => (useNames() ? nameList().length : players);

function renderSettings() {
  for (const b of $("modes").children) b.classList.toggle("active", b.dataset.mode === mode);
  for (const b of $("styles").children) b.classList.toggle("active", b.dataset.style === style);
  $("namesRow").hidden = mode !== "turn";
  const n = playerCount();
  $("pCount").textContent = n;
  $("pMinus").parentElement.classList.toggle("locked", useNames());
  shorts = Math.min(Math.max(shorts, 1), n - 1);
  $("sCount").textContent = shorts;
}
$("modes").onclick = (e) => {
  const b = e.target.closest("[data-mode]");
  if (!b) return;
  mode = b.dataset.mode;
  renderSettings();
};
$("styles").onclick = (e) => {
  const b = e.target.closest("[data-style]");
  if (!b) return;
  style = b.dataset.style;
  renderSettings();
};
$("pMinus").onclick = () => ((players = Math.max(2, players - 1)), renderSettings());
$("pPlus").onclick = () => ((players = Math.min(10, players + 1)), renderSettings());
$("sMinus").onclick = () => ((shorts = Math.max(1, shorts - 1)), renderSettings());
$("sPlus").onclick = () => ((shorts = Math.min(playerCount() - 1, shorts + 1)), renderSettings());
$("names").oninput = renderSettings;
renderSettings();

$("go").onclick = async () => {
  $("stage").hidden = false;
  newRound();
  start3D();
  try {
    await document.documentElement.requestFullscreen?.();
  } catch {}
};
function closeStage() {
  clearTimers();
  view3?.stop();
  $("stage").hidden = true;
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}
$("close").onclick = closeStage;
$("settings").onclick = closeStage;
$("again").onclick = () => newRound();

// ---------------------------------------------------------------- round state
const stage = $("stage");
let sticks = []; // { len, angle, short, rank, color, owner, el }
let phase = "pick"; // pick | countdown | pulling | lineup | done
let names = [];
let turn = 0; // turn mode: whose pick it is
let picks = []; // turn mode: stick indexes in pick order (for undo)
const holds = new Map(); // hold mode: pointerId -> stick index
let timers = [];
let countTimer = 0;
let geo = null;

// 3D hand and sticks (assets/js/fx3d/straws.js). They follow the elements below, which turn invisible;
// where 3D isn't available those are simply shown as before.
let view3 = null;
const fx3 = import("/assets/js/fx3d/straws.js").catch((e) => console.warn("3D sticks unavailable", e));
async function start3D() {
  const fx = await fx3;
  if (!fx || stage.hidden || !fx.can3D()) return;
  try {
    if (!view3) {
      view3 = fx.createStraws(stage, { rig: $("rig"), hand: $("hand") });
      view3.setSticks(sticks);
    }
    view3.setGeo(geo);
    view3.start();
    stage.classList.add("is-3d");
  } catch (e) {
    console.warn("3D sticks unavailable", e);
    view3 = null;
  }
}

const later = (ms, fn) => timers.push(setTimeout(fn, reduced ? Math.min(ms, 150) : ms));
function clearTimers() {
  timers.forEach(clearTimeout);
  timers = [];
  clearInterval(countTimer);
}

function newRound() {
  clearTimers();
  const n = playerCount();
  const k = Math.min(shorts, n - 1);
  names = useNames() ? nameList() : Array.from({ length: n }, (_, i) => `ผู้เล่น ${i + 1}`);
  let lens =
    style === "rank"
      ? Array.from({ length: n }, (_, i) => LMIN + ((LMAX - LMIN) * i) / (n - 1))
      : Array.from({ length: n }, (_, i) => (i < k ? LMIN : LLONG));
  lens = shuffle(lens);
  const order = lens.map((len, i) => [len, i]).sort((a, b) => a[0] - b[0]);
  const colorStart = rnd(COLORS.length);
  sticks = lens.map((len, i) => ({
    len,
    slot: -1 + (2 * i) / (n - 1), // -1 (left) .. 1 (right); layout turns it into an angle
    angle: 0,
    rank: order.findIndex(([, j]) => j === i),
    short: order.findIndex(([, j]) => j === i) < k,
    color: mode === "hold" ? (colorStart + i) % COLORS.length : -1,
    owner: -1,
    el: null,
  }));
  phase = "pick";
  turn = 0;
  picks = [];
  holds.clear();

  $("sticks").innerHTML = "";
  for (const s of sticks) {
    const el = document.createElement("div");
    el.className = "ss-stick";
    el.innerHTML = '<div class="ss-band"></div><div class="ss-dot"></div><div class="ss-tag"></div><div class="ss-flag"></div>';
    if (s.color >= 0) {
      el.style.setProperty("--c", COLORS[s.color]);
      el.classList.add("colored");
    }
    s.el = el;
    $("sticks").appendChild(el);
  }
  view3?.setSticks(sticks);
  stage.classList.remove("done", "tense");
  // Bring the hand back with no transition and slide the whole rig (hand + sticks) in together,
  // so no stick's bottom is ever visible outside the fist.
  const hand = $("hand");
  hand.style.transition = "none";
  hand.classList.remove("release", "gone");
  hand.getBoundingClientRect(); // flush the jump (SVG has no offsetWidth, so that trick did nothing)
  hand.style.transition = "";
  const rig = $("rig");
  rig.classList.remove("enter");
  rig.offsetWidth;
  rig.classList.add("enter");
  $("result").hidden = true;
  $("resultCta").textContent = "";
  $("pull").hidden = true;
  $("count").hidden = true;
  window.SFX?.play("shuffle");
  layout(true);
  updatePickUI();
}

// ---------------------------------------------------------------- layout
function computeGeo() {
  const W = innerWidth;
  const H = innerHeight;
  const k = Math.min(1.5, Math.max(0.55, Math.min(W / 380, H / 840)));
  const cx = W / 2;
  const cy = Math.min(H * 0.72, H - 150 * k);
  const n = sticks.length;
  const gap = Math.min(64 * k, (W - 32) / n);
  // after the reveal the sticks stand in a row above the result card (flag labels sit under them)
  const card = $("result").hidden ? 220 : $("result").offsetHeight + 64;
  const baseline = Math.max(H - card - 48 * k, 110 + LMAX * k);
  // fan as wide as the screen allows, so tips stay on screen and far apart
  const fit = (Math.asin(Math.min(1, Math.max(0, W / 2 - 34) / (TIP * k))) * 180) / Math.PI;
  const half = Math.min(40, 6 + 3.8 * (n - 1), fit);
  return { W, H, k, cx, cy, gap, baseline, half };
}

function layout(instant) {
  geo = computeGeo();
  view3?.setGeo(geo);
  const { k, cx, cy, gap, baseline, half } = geo;
  for (const s of sticks) s.angle = s.slot * half;
  stage.style.setProperty("--k", k);
  const inHand = phase === "pick" || phase === "countdown" || phase === "pulling";
  stage.style.setProperty("--tagw", (inHand ? 110 * k : Math.max(36, gap - 4)) + "px");
  $("rig").style.setProperty("--cx", cx + "px");
  $("rig").style.setProperty("--cy", cy + "px");
  const hand = $("hand");
  Object.assign(hand.style, { left: cx - 130 * k + "px", top: cy - 190 * k + "px", width: 260 * k + "px", height: 340 * k + "px" });
  const n = sticks.length;
  sticks.forEach((s, i) => {
    const el = s.el;
    el.style.setProperty("--w", STICK_W * k + "px");
    el.style.setProperty("--h", s.len * k + "px");
    if (instant) el.style.transition = "none";
    let x = cx, y = cy, a = s.angle, t;
    if (phase === "pick" || phase === "countdown") {
      const picked = s.owner >= 0 || el.classList.contains("held");
      t = (s.len - TIP + (picked ? -LIFT : 0)) * k;
    } else if (phase === "pulling") {
      a = s.angle * 0.6; // hands pull up and in a little, so tips stay on screen
      t = -OUT * k;
    } else {
      x = cx + (i - (n - 1) / 2) * gap;
      y = baseline;
      a = 0;
      t = 0;
    }
    el.style.transform = `translate(${x}px, ${y}px) rotate(${a}deg) translateY(${t}px)`;
    if (instant) {
      el.offsetWidth; // flush so the next change animates
      el.style.transition = "";
    }
  });
}
addEventListener("resize", () => !stage.hidden && layout(true));
// drop the class once the slide-in ends, or the shake animation ending would replay it
$("rig").addEventListener("animationend", (e) => e.animationName === "ss-enter" && $("rig").classList.remove("enter"));

// Which stick is under this point? Uses the angle from C, so fanned sticks never steal each other's taps.
function stickAt(px, py) {
  const { k, cx, cy } = geo;
  const dx = (px - cx) / k;
  const dy = (cy - py) / k;
  const dist = Math.hypot(dx, dy);
  if (dist < 100 || dist > TIP + 70) return -1;
  const ang = (Math.atan2(dx, dy) * 180) / Math.PI;
  const step = sticks.length > 1 ? Math.abs(sticks[1].angle - sticks[0].angle) : 20;
  let best = -1, bestD = Infinity;
  sticks.forEach((s, i) => {
    const d = Math.abs(s.angle - ang);
    if (d < bestD) (best = i), (bestD = d);
  });
  return bestD <= Math.max(step / 2 + 2, 9) ? best : -1;
}

// ---------------------------------------------------------------- picking
const isMouse = (e) => e.pointerType === "mouse";

stage.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, .ss-result")) return;
  e.preventDefault();
  if (phase !== "pick" && !(phase === "countdown" && mode === "hold")) return;
  const i = stickAt(e.clientX, e.clientY);
  if (i < 0) return;
  if (mode === "turn") return claim(i);
  // hold mode: a mouse click toggles a pretend finger; a real finger holds until lifted
  const s = sticks[i];
  if (isMouse(e)) {
    const key = `m${i}`;
    if (holds.has(key)) release(key);
    else if (!s.el.classList.contains("held")) hold(key, i);
    return;
  }
  if (s.el.classList.contains("held")) return;
  hold(e.pointerId, i);
});
const lift = (e) => {
  if (isMouse(e) || !holds.has(e.pointerId)) return;
  if (phase === "pick" || phase === "countdown") release(e.pointerId);
  else holds.delete(e.pointerId);
};
stage.addEventListener("pointerup", lift);
stage.addEventListener("pointercancel", lift);
stage.addEventListener("contextmenu", (e) => e.preventDefault());

function hold(id, i) {
  holds.set(id, i);
  sticks[i].el.classList.add("held");
  navigator.vibrate?.(15);
  window.SFX?.play("pop");
  layout();
  updatePickUI();
}
function release(id) {
  const i = holds.get(id);
  holds.delete(id);
  sticks[i]?.el.classList.remove("held");
  window.SFX?.play("leave");
  if (phase === "countdown") cancelCountdown();
  layout();
  updatePickUI();
}

function claim(i) {
  const s = sticks[i];
  if (s.owner >= 0 || turn >= names.length) return;
  s.owner = turn;
  s.color = turn % COLORS.length;
  s.el.style.setProperty("--c", COLORS[s.color]);
  s.el.classList.add("claimed");
  s.el.querySelector(".ss-tag").textContent = useNames() ? names[turn] : turn + 1;
  picks.push(i);
  turn++;
  navigator.vibrate?.(15);
  window.SFX?.play("pop");
  layout();
  updatePickUI();
}
function undo() {
  if (phase !== "pick" || !picks.length) return;
  const s = sticks[picks.pop()];
  turn--;
  s.owner = -1;
  s.el.classList.remove("claimed");
  s.el.querySelector(".ss-tag").textContent = "";
  window.SFX?.play("back");
  layout();
  updatePickUI();
}
$("undo").onclick = undo;
$("pull").onclick = () => {
  if (phase === "pick" && mode === "turn" && turn === sticks.length) startCountdown();
};
addEventListener("keydown", (e) => {
  if (stage.hidden) return;
  if (e.key === "Escape") return closeStage();
  if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    if (phase === "done") newRound();
    else $("pull").click();
  }
  if (e.key === "Backspace") undo();
});

function updatePickUI() {
  const n = sticks.length;
  const msg = $("msg");
  msg.style.removeProperty("--c");
  $("undo").hidden = !(mode === "turn" && phase === "pick" && picks.length);
  if (phase !== "pick") return;
  if (mode === "turn") {
    if (turn < n) {
      msg.style.setProperty("--c", COLORS[turn % COLORS.length]);
      msg.innerHTML = `ตาของ <b>${esc(names[turn])}</b><br>แตะเลือกไม้ 1 อัน`;
      $("pull").hidden = true;
    } else {
      msg.textContent = "ทุกคนเลือกแล้ว! ดึงพร้อมกันเลย";
      $("pull").hidden = false;
    }
    return;
  }
  const held = holds.size;
  if (held === n) return startCountdown();
  msg.textContent = held === 0 ? `แต่ละคนแตะไม้ของตัวเองค้างไว้ (${n} คน)` : `จับไว้แล้ว ${held}/${n} · ห้ามปล่อยนะ!`;
}

// ---------------------------------------------------------------- countdown & pull
function showCount(text) {
  const c = $("count");
  c.hidden = false;
  c.textContent = text;
  c.classList.remove("pop");
  c.offsetWidth;
  c.classList.add("pop");
}
function startCountdown() {
  phase = "countdown";
  $("pull").hidden = true;
  $("undo").hidden = true;
  $("msg").textContent = mode === "hold" ? "ทุกคนจับครบแล้ว ห้ามปล่อย!" : "เตรียมดึง…";
  stage.classList.add("tense");
  let n = 3;
  showCount(n);
  window.SFX?.tone(600, 120);
  countTimer = setInterval(() => {
    n--;
    if (n > 0) {
      showCount(n);
      window.SFX?.tone(600 + (3 - n) * 150, 120);
      navigator.vibrate?.(20);
    } else {
      clearInterval(countTimer);
      pull();
    }
  }, reduced ? 400 : 700);
}
function cancelCountdown() {
  clearInterval(countTimer);
  phase = "pick";
  stage.classList.remove("tense");
  $("count").hidden = true;
  window.SFX?.play("wrong");
}

function pull() {
  phase = "pulling";
  stage.classList.remove("tense");
  showCount("ดึง!");
  $("msg").textContent = "";
  navigator.vibrate?.([30, 40, 30]);
  window.SFX?.play("deal");
  // everyone yanks at once: a few ms of human jitter, with a little overshoot
  for (const s of sticks) {
    s.el.style.transition = `transform 0.42s cubic-bezier(0.2, 0.9, 0.3, 1.25) ${rnd(70)}ms`;
  }
  $("hand").classList.add("release");
  layout();
  later(850, () => {
    phase = "lineup";
    $("count").hidden = true;
    for (const s of sticks) s.el.classList.remove("held"); // fingers off, keep the color band
    $("hand").classList.remove("release");
    $("hand").classList.add("gone");
    for (const s of sticks) s.el.style.transition = "transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)";
    layout();
    later(750, finish);
  });
}

function label(s) {
  if (mode === "turn") return `<span class="ss-chip" style="--c:${COLORS[s.color]}"><i></i>${esc(names[s.owner])}</span>`;
  return `<span class="ss-chip" style="--c:${COLORS[s.color]}"><i></i>ไม้สี${COLOR_NAMES[s.color]}</span>`;
}

function finish() {
  phase = "done";
  for (const s of sticks) {
    s.el.style.transition = "";
    s.el.classList.add(s.short ? "short" : "long");
    s.el.querySelector(".ss-flag").textContent = style === "rank" ? (s.short ? `${s.rank + 1} สั้น!` : s.rank + 1) : s.short ? "สั้น!" : "";
  }
  stage.classList.add("done");
  navigator.vibrate?.([40, 60, 120]);
  window.SFX?.play("fanfare");
  const losers = sticks.filter((s) => s.short).sort((a, b) => a.rank - b.rank);
  let html = `<div class="big">${losers.length > 1 ? "ได้ไม้สั้น" : "ไม้สั้นคือ"} ${losers.map(label).join(" ")}</div>`;
  if (style === "rank") {
    const all = [...sticks].sort((a, b) => a.rank - b.rank);
    html += `<div>เรียงจากสั้นไปยาว</div><ol>${all.map((s) => `<li>${s.rank + 1}. ${label(s)}</li>`).join("")}</ol>`;
  }
  $("resultText").innerHTML = html;
  $("resultCta").innerHTML = '<div data-staygo-cta="short-straw" data-staygo-cta-style="mini"></div>';
  $("result").hidden = false;
  layout(); // make room for the card
  setTimeout(() => !$("result").hidden && layout(), 60); // again once the video line is filled in
}
