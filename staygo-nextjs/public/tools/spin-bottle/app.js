// Spin the bottle: drag/flick the bottle around its centre and it keeps the speed you gave it,
// then slows down with friction. A little randomness is added to every flick so nobody can aim.
// Angles are radians, 0 = neck pointing up, clockwise positive.
const $ = (id) => document.getElementById(id);
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const rand = () => rnd(1e6) / 1e6;
const pick = (a) => a[rnd(a.length)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const KEY = "staygo.spinBottle.v1";
const TAU = Math.PI * 2;

const TRUTHS = [
  "ครั้งล่าสุดที่โกหกคือเรื่องอะไร",
  "ใครในวงนี้ที่คุยด้วยแล้วสบายใจที่สุด",
  "ความกลัวแปลกๆ ของเรามีอะไรบ้าง",
  "เพลงที่แอบฟังบ่อยแต่ไม่กล้าบอกใคร",
  "ของที่ซื้อมาแล้วเสียดายเงินที่สุด",
  "ถ้าสลับร่างกับคนในวงนี้ได้ 1 วัน จะเลือกใคร เพราะอะไร",
  "เรื่องน่าอายที่สุดที่เคยเกิดในที่ทำงานหรือโรงเรียน",
  "นิสัยของตัวเองที่อยากเปลี่ยนที่สุด",
  "ความประทับใจแรกที่มีต่อคนทางซ้าย",
  "แอปที่เปิดบ่อยที่สุดในมือถือ (เปิดให้ดูด้วย)",
  "ถ้าถูกรางวัลที่ 1 จะทำอะไรเป็นอย่างแรก",
  "คนดังที่เคยแอบชอบ",
  "ฝันที่แปลกที่สุดที่ยังจำได้",
  "เคยแกล้งป่วยเพื่อเลี่ยงอะไรไหม",
  "ข้อความล่าสุดที่ส่งหาใคร เรื่องอะไร",
  "สิ่งที่ชอบทำตอนอยู่คนเดียวแต่ไม่ค่อยบอกใคร",
  "คำชมที่ได้แล้วยังจำได้จนทุกวันนี้",
  "ถ้าต้องกินอาหารอย่างเดียวไปตลอดชีวิต จะเลือกอะไร",
  "เคยแอบร้องไห้กับหนังหรือซีรีส์เรื่องไหน",
  "ใครในวงนี้ที่น่าจะรอดถ้าซอมบี้บุก และใครจะโดนก่อน",
  "อะไรคือสิ่งที่ทำแล้วรู้สึกภูมิใจที่สุดในปีนี้",
  "ถ้าย้อนเวลาได้ 1 วัน จะกลับไปวันไหน",
];
const DARES = [
  "ทำท่าไก่ 5 วินาที",
  "ร้องท่อนฮุกเพลงที่ชอบ 1 ท่อน",
  "เลียนแบบคนในวงสัก 1 คน ให้ทุกคนทายว่าใคร",
  "เต้นท่าอะไรก็ได้ 10 วินาที",
  "ทำหน้าตามอีโมจิที่ทุกคนช่วยกันเลือก",
  "พูดประโยคต่อไปแบบละครหลังข่าว",
  "เล่ามุกตลก 1 มุก ถ้าไม่มีใครขำต้องเล่าใหม่",
  "ถือมือถือเป็นไมค์ แล้วรายงานข่าวสถานการณ์ในวงนี้ 15 วินาที",
  "ให้ทุกคนดู 1 รูป จาก 5 รูปล่าสุดในแกลเลอรี (เลือกเอง)",
  "พูดโดยห้ามมีตัว ร เรือ จนถึงตาหน้า",
  "ชมทุกคนในวงคนละ 1 อย่าง",
  "ทำท่าโพสต์แบบนายแบบ / นางแบบ 3 ท่า",
  "เลียนเสียงสัตว์ที่คนทางขวาเลือก",
  "ยิ้มกว้างที่สุดค้างไว้ 10 วินาที",
  "ให้คนทางซ้ายจัดทรงผมให้ใหม่",
  "พูดภาษาอังกฤษอย่างเดียวจนถึงตาหน้า",
];

// ---------------------------------------------------------------- settings
const nameList = () =>
  $("names")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 16);
try {
  const d = JSON.parse(localStorage.getItem(KEY) || "null");
  if (d) {
    $("names").value = d.names || "";
    $("tod").checked = d.tod !== false;
  }
} catch {}
const saveSettings = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ names: $("names").value, tod: $("tod").checked }));
  } catch {}
};
$("names").addEventListener("change", saveSettings);
$("tod").addEventListener("change", saveSettings);

// ---------------------------------------------------------------- stage
const stage = $("stage");
const bottle = $("bottle");
let names = [];
let theta = 0;
let omega = 0;
let raf = 0;
let dragging = null; // { id, grab, samples: [{t, a}] }
let W = 0, H = 0, cx = 0, cy = 0;

function geo() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  cx = W / 2;
  cy = H * 0.46;
  const m = Math.min(W, H * 0.92);
  const len = names.length ? m * 0.5 : m * 0.66;
  bottle.style.height = len + "px";
  bottle.style.width = len * 0.3 + "px";
  bottle.style.left = cx + "px";
  bottle.style.top = cy + "px";
  // names around the edge
  const R = Math.min(W / 2 - 46, H * 0.46 - 30);
  const ring = $("ring");
  [...ring.children].forEach((el, i) => {
    const a = (i / names.length) * TAU;
    el.style.left = cx + Math.sin(a) * R + "px";
    el.style.top = cy - Math.cos(a) * R + "px";
  });
  bottle3?.place(cx, cy, len * 1.04);
  draw();
}

// 3D bottle (assets/js/fx3d/bottle.js); the SVG one stays where 3D isn't available
let bottle3 = null;
let loading3 = null;
const load3D = () =>
  (loading3 ||= import("/assets/js/fx3d/bottle.js").then(async (fx) => {
    if (!fx.can3D()) return;
    await fx.fontsReady();
    bottle3 = fx.createBottle(stage);
    bottle.style.display = "none";
    if (!stage.hidden) bottle3.stage.resize(), geo();
  }).catch((e) => console.warn("3D bottle unavailable", e)));

function draw() {
  if (bottle3) return bottle3.set(theta, omega);
  bottle.style.transform = `translate(-50%, -50%) rotate(${theta}rad)`;
}

function renderRing() {
  const ring = $("ring");
  ring.textContent = "";
  names.forEach((n) => {
    const el = document.createElement("div");
    el.className = "sb-name";
    el.textContent = n;
    ring.appendChild(el);
  });
}

function open() {
  names = nameList();
  stage.hidden = false;
  document.body.style.overflow = "hidden";
  document.documentElement.requestFullscreen?.().catch(() => {});
  renderRing();
  hideResult();
  $("hint").hidden = false;
  theta = rand() * TAU;
  load3D();
  requestAnimationFrame(() => (bottle3?.stage.resize(), geo()));
}

function close() {
  cancelAnimationFrame(raf);
  omega = 0;
  stage.hidden = true;
  document.body.style.overflow = "";
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
}

// ---------------------------------------------------------------- physics
function spin(w) {
  hideResult();
  $("hint").hidden = true;
  // every flick gets a bit of chaos, and a lazy one is topped up to a proper spin
  const dir = Math.sign(w) || (rnd(2) ? 1 : -1);
  let speed = Math.abs(w);
  if (speed < 9) speed = 12 + rand() * 10;
  speed = Math.min(speed, 42) * (0.85 + rand() * 0.3);
  omega = dir * speed;
  if (reduced) {
    theta += dir * (TAU * 2 + rand() * TAU);
    omega = 0;
    draw();
    return stop();
  }
  cancelAnimationFrame(raf);
  let last = performance.now();
  let lastQuarter = Math.floor(theta / (Math.PI / 2));
  let lastSound = 0;
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const s = Math.abs(omega);
    const decel = 1.6 + 0.32 * s; // rolling friction + drag
    const ns = Math.max(0, s - decel * dt);
    omega = Math.sign(omega) * ns;
    theta += omega * dt;
    draw();
    const q = Math.floor(theta / (Math.PI / 2));
    if (q !== lastQuarter && now - lastSound > 70) {
      lastQuarter = q;
      lastSound = now;
      window.SFX?.tone(320 + Math.min(ns, 30) * 12, 30, "triangle", 0.08);
    }
    if (ns > 0.04) raf = requestAnimationFrame(step);
    else stop();
  };
  raf = requestAnimationFrame(step);
}

function stop() {
  omega = 0;
  window.SFX?.play("land");
  const norm = ((theta % TAU) + TAU) % TAU;
  let text = "ขวดชี้ไปที่ใคร <b>คนนั้นเลย!</b>";
  [...$("ring").children].forEach((el) => el.classList.remove("win"));
  if (names.length) {
    const i = Math.round(norm / (TAU / names.length)) % names.length;
    $("ring").children[i].classList.add("win");
    text = `ขวดชี้ไปที่ <b></b>!`;
    $("resultText").innerHTML = text;
    $("resultText").querySelector("b").textContent = names[i];
    window.SFX?.play("ding");
  } else {
    $("resultText").innerHTML = text;
  }
  $("truth").hidden = $("dare").hidden = !$("tod").checked;
  $("card").hidden = true;
  $("result").hidden = false;
  $("spinBtn").hidden = true;
  $("resultCta").innerHTML = '<div data-staygo-cta="spin-bottle" data-staygo-cta-style="mini"></div>';
}

function hideResult() {
  $("result").hidden = true;
  $("resultCta").textContent = "";
  $("spinBtn").hidden = false;
  [...$("ring").children].forEach((el) => el.classList.remove("win"));
}

function showCard(kind) {
  const c = $("card");
  c.hidden = false;
  c.className = "sb-card " + kind;
  c.textContent = (kind === "truth" ? "🙊 " : "🔥 ") + pick(kind === "truth" ? TRUTHS : DARES);
  window.SFX?.play("flip");
}

// ---------------------------------------------------------------- drag to spin
const angleAt = (e) => Math.atan2(e.clientX - stage.getBoundingClientRect().left - cx, -(e.clientY - stage.getBoundingClientRect().top - cy));
const unwrap = (a, ref) => a + Math.round((ref - a) / TAU) * TAU;

stage.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, a, .sb-result") || dragging) return;
  cancelAnimationFrame(raf);
  omega = 0;
  hideResult();
  const a = angleAt(e);
  dragging = { id: e.pointerId, grab: a - theta, samples: [{ t: performance.now(), a: theta }], moved: 0 };
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {}
});
stage.addEventListener("pointermove", (e) => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const a = unwrap(angleAt(e) - dragging.grab, theta);
  dragging.moved += Math.abs(a - theta);
  theta = a;
  draw();
  const now = performance.now();
  dragging.samples.push({ t: now, a: theta });
  while (dragging.samples.length > 2 && now - dragging.samples[0].t > 100) dragging.samples.shift();
});
const endDrag = (e) => {
  if (!dragging || e.pointerId !== dragging.id) return;
  const s = dragging.samples;
  const now = performance.now();
  const first = s[0];
  const dt = (now - first.t) / 1000;
  const w = dt > 0.005 ? (theta - first.a) / dt : 0;
  const moved = dragging.moved;
  dragging = null;
  // a plain tap (barely moved) spins too; a slow drag just turns the bottle
  if (moved < 0.15 || Math.abs(w) > 3) spin(w);
  else $("hint").hidden = false;
};
stage.addEventListener("pointerup", endDrag);
stage.addEventListener("pointercancel", endDrag);

$("go").onclick = open;
$("close").onclick = close;
$("spinBtn").onclick = () => spin(0);
$("again").onclick = () => spin(0);
$("truth").onclick = () => showCard("truth");
$("dare").onclick = () => showCard("dare");
document.addEventListener("keydown", (e) => {
  if (stage.hidden) return;
  if (e.key === "Escape") close();
  else if (e.key === " " && !e.target.closest("button")) {
    e.preventDefault();
    if (!omega) spin(0);
  }
});
new ResizeObserver(() => !stage.hidden && geo()).observe(stage);
