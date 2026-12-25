// Time bomb: pass the phone around the circle. The fuse length is picked at random when the
// round starts and never shown; the ticking speeds up with time passed (not time left), so it
// only adds tension. Whoever is holding the phone when it goes off loses.
const $ = (id) => document.getElementById(id);
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const pick = (a) => a[rnd(a.length)];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const KEY = "staygo.timeBomb.v1";

const FUSES = { short: [10, 25], mid: [20, 45], long: [40, 80] };
const TOPICS = [
  "ผลไม้", "สัตว์", "ประเทศ", "จังหวัดในไทย", "อาหารไทย", "ขนม", "เครื่องดื่ม", "ยี่ห้อรถ", "อาชีพ", "สี",
  "กีฬา", "ดารา / นักร้อง", "ตัวการ์ตูน", "ของในห้องครัว", "ของในห้องน้ำ", "เครื่องเขียน", "ผัก", "เมนูก๋วยเตี๋ยว",
  "ยี่ห้อมือถือ", "แอปในมือถือ", "วิดีโอเกม", "บอร์ดเกม", "ร้านในห้าง", "สัตว์น้ำ", "นก", "แมลง", "ดอกไม้",
  "อวัยวะในร่างกาย", "เสื้อผ้า / เครื่องแต่งกาย", "ของที่พกไปทะเล", "คำที่ขึ้นต้นด้วย ก", "คำที่ขึ้นต้นด้วย ม",
  "คำที่ขึ้นต้นด้วย ส", "วิชาในโรงเรียน", "ยานพาหนะ", "เครื่องดนตรี", "ชื่อหนัง", "ซูเปอร์ฮีโร่", "ของที่มีสีแดง",
  "ของที่เป็นทรงกลม", "ของในตู้เย็น", "คำภาษาอังกฤษที่ขึ้นต้นด้วย B", "ร้านอาหารเชน", "ขนมในเซเว่น",
  "สถานที่เที่ยวในไทย", "เมนูไข่", "สิ่งที่มีปีก", "ของที่ใช้ไฟฟ้า", "ท่าเต้น", "คำที่มีสองพยางค์",
];
const DARES = [
  "ทำท่าไก่ 5 วินาที",
  "ร้องท่อนฮุกเพลงที่ชอบ 1 ท่อน",
  "ชมคนทางซ้าย 3 อย่าง",
  "ทำหน้าตลกให้ทุกคนถ่ายรูป",
  "เต้นท่าอะไรก็ได้ 10 วินาที",
  "เลียนเสียงสัตว์ที่คนทางขวาเลือก",
  "พูดสำเนียงนักข่าวจนจบรอบหน้า",
  "ห้ามพูดคำว่า \"ไม่\" ตลอดรอบหน้า",
  "ให้คนทางขวาตั้งชื่อเล่นใหม่ให้ แล้วใช้ชื่อนั้นถึงรอบหน้า",
  "เล่าเรื่องน่าอายสั้นๆ 1 เรื่อง",
  "ทำท่าโพสต์แบบนายแบบ / นางแบบ 3 ท่า",
  "พูดประโยคต่อไปด้วยเสียงกระซิบเท่านั้น",
  "เป็นคนถือระเบิดเริ่มรอบหน้า",
  "ยิ้มกว้างที่สุดค้างไว้ 10 วินาที",
  "ให้ทุกคนเลือกอีโมจิ แล้วทำหน้าตามนั้น",
];

// ---------------------------------------------------------------- settings
let rule = "topic";
let fuse = "mid";
function loadSettings() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!d) return;
    if (d.rule in { topic: 1, none: 1 }) rule = d.rule;
    if (d.fuse in FUSES) fuse = d.fuse;
    $("custom").value = d.custom || "";
    $("onlyCustom").checked = !!d.onlyCustom;
    $("dare").checked = d.dare !== false;
    if (d.custom) $("customBox").open = true;
  } catch {}
}
function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ rule, fuse, custom: $("custom").value, onlyCustom: $("onlyCustom").checked, dare: $("dare").checked }));
  } catch {}
}
function renderSettings() {
  for (const b of $("rules").children) b.classList.toggle("active", b.dataset.rule === rule);
  for (const b of $("fuses").children) b.classList.toggle("active", b.dataset.fuse === fuse);
}
$("rules").onclick = (e) => {
  const b = e.target.closest("[data-rule]");
  if (!b) return;
  rule = b.dataset.rule;
  window.SFX?.play("select");
  renderSettings();
  saveSettings();
};
$("fuses").onclick = (e) => {
  const b = e.target.closest("[data-fuse]");
  if (!b) return;
  fuse = b.dataset.fuse;
  window.SFX?.play("select");
  renderSettings();
  saveSettings();
};
for (const id of ["custom", "onlyCustom", "dare"]) $(id).addEventListener("change", saveSettings);

const customTopics = () =>
  $("custom")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
let lastTopic = "";
function nextTopic() {
  const own = customTopics();
  const pool = $("onlyCustom").checked && own.length ? own : TOPICS.concat(own);
  let t = pick(pool);
  if (pool.length > 1 && t === lastTopic) t = pick(pool.filter((x) => x !== lastTopic));
  lastTopic = t;
  return t;
}

// ---------------------------------------------------------------- round
const stage = $("stage");
// 3D bomb and blast (assets/js/fx3d/sprites.js); the drawn bomb stays when WebGL is missing.
// The fuse flickers at a fixed speed, so the picture never says how much time is left.
let S3 = null;
(document.fonts ? document.fonts.load('800 40px Kanit').catch(() => {}) : Promise.resolve())
  .then(() => import("/assets/js/fx3d/sprites.js"))
  .then((m) => {
    const b = document.createElement("div");
    if (!m.show(b, "bomb", 340, { loop: 0.9, view: "front", ink: 0.012 })) return;
    S3 = m;
    b.className = $("bomb").getAttribute("class") + " is-3d";
    $("bomb").replaceWith(b);
    b.id = "bomb";
    $("boom").classList.toggle("is-3d", !reduced);
  })
  .catch((e) => console.warn("3D pictures unavailable", e));
let phase = "idle"; // idle | count | live | boom | done
let timers = [];
let passes = 0;
let lastPass = 0;
let startAt = 0;
let fuseMs = 0;
let wake = null;

const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers = [];
};

async function lockScreen() {
  try {
    wake = await navigator.wakeLock?.request("screen");
  } catch {}
}
function unlockScreen() {
  wake?.release?.().catch(() => {});
  wake = null;
}

function open() {
  stage.hidden = false;
  document.body.style.overflow = "hidden";
  document.documentElement.requestFullscreen?.().catch(() => {});
  lockScreen();
  newRound();
}

function close() {
  clearTimers();
  phase = "idle";
  stage.hidden = true;
  document.body.style.overflow = "";
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  unlockScreen();
}

function setTopic() {
  const on = rule === "topic";
  $("topicLabel").hidden = $("topic").hidden = $("skipTopic").hidden = !on;
  if (on) $("topic").textContent = nextTopic();
}

function newRound() {
  clearTimers();
  passes = 0;
  stage.classList.remove("boomed", "shake", "live");
  $("result").hidden = true;
  $("resultCta").textContent = "";
  $("boom").hidden = true;
  $("bomb").classList.remove("gone");
  setTopic();
  phase = "count";
  const [lo, hi] = FUSES[fuse];
  fuseMs = (lo + (rnd(1000) / 1000) * (hi - lo)) * 1000;
  let n = 3;
  const step = () => {
    if (n > 0) {
      $("passes").textContent = `เริ่มใน ${n}…`;
      window.SFX?.play("count");
      n--;
      later(step, 700);
    } else {
      $("passes").textContent = "แตะจอทุกครั้งที่ส่งต่อ";
      window.SFX?.play("go");
      go();
    }
  };
  step();
}

function go() {
  phase = "live";
  stage.classList.add("live");
  startAt = performance.now();
  const maxMs = FUSES[fuse][1] * 1000;
  let tock = false;
  const tick = () => {
    if (phase !== "live") return;
    const el = performance.now() - startAt;
    if (el >= fuseMs) return explode();
    window.SFX?.play(tock ? "tock" : "tick");
    tock = !tock;
    const b = $("bomb");
    b.classList.remove("throb");
    void b.getBoundingClientRect();
    b.classList.add("throb");
    // speeds up with time passed against the longest possible fuse, so it says nothing about time left
    const f = Math.min(1, el / maxMs);
    const gap = 720 - 560 * f * f;
    later(tick, Math.min(gap, fuseMs - el + 5));
  };
  tick();
}

function pass() {
  if (phase !== "live") return;
  const now = performance.now();
  if (now - lastPass < 350) return;
  lastPass = now;
  passes++;
  $("passes").textContent = `ส่งต่อแล้ว ${passes} ครั้ง`;
  window.SFX?.play("whoosh");
  const w = $("bombWrap");
  w.classList.remove("hop");
  void w.offsetWidth;
  w.classList.add("hop");
}

function explode() {
  phase = "boom";
  clearTimers();
  stage.classList.remove("live");
  stage.classList.add("boomed");
  if (!reduced) stage.classList.add("shake");
  $("bomb").classList.add("gone");
  $("boom").hidden = false;
  if (S3 && !reduced) S3.show($("boom"), "boom", 460, { once: 0.85, view: "flat", ink: 0.008 });
  window.SFX?.play("explode");
  navigator.vibrate?.([400, 80, 300]);
  const f = $("flash");
  f.classList.remove("on");
  void f.offsetWidth;
  f.classList.add("on");
  later(showResult, 1000);
}

function showResult() {
  phase = "done";
  stage.classList.remove("shake");
  const secs = Math.round(fuseMs / 100) / 10;
  $("resultText").innerHTML =
    `คนที่ถือมือถืออยู่ <b>โดน!</b><br><small>ส่งต่อกัน ${passes} ครั้ง · ชนวน ${secs} วินาที</small>`;
  const d = $("dare").checked;
  $("dareText").hidden = !d;
  if (d) $("dareText").textContent = "บทลงโทษ: " + pick(DARES);
  $("result").hidden = false;
  $("resultCta").innerHTML = '<div data-staygo-cta="time-bomb" data-staygo-cta-style="mini"></div>';
}

// ---------------------------------------------------------------- events
$("go").onclick = open;
$("close").onclick = close;
$("settings").onclick = close;
$("again").onclick = () => {
  window.SFX?.play("click");
  newRound();
};
$("skipTopic").onclick = (e) => {
  e.stopPropagation();
  $("topic").textContent = nextTopic();
  window.SFX?.play("flip");
};
stage.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, a, .tb-result")) return;
  pass();
});
document.addEventListener("keydown", (e) => {
  if (stage.hidden) return;
  if (e.key === "Escape") close();
  else if (e.key === " " || e.key === "Enter") {
    if (e.target.closest("button") && phase !== "live") return;
    e.preventDefault();
    if (phase === "live") pass();
    else if (phase === "done") newRound();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !stage.hidden) lockScreen();
});

loadSettings();
renderSettings();
