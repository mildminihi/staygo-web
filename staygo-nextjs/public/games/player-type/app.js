// "ในวงบอร์ดเกม คุณคือสายไหน?" — a 10-question quiz with a shareable result image.
// The result pages /games/player-type/r/<type>/ are copies of this page with their own preview
// image and <body data-friend="<type>">, so a shared link shows what the friend got.
import { TYPES, QUESTIONS, ORDER } from "./data.js";

const $ = (id) => document.getElementById(id);
const I = window.STAYGO_I18N;
const en = () => I && I.lang === "en";
const t = (s) => (I ? I.t(s) : s);
const L = (pair) => pair[0]; // pages are written in Thai; the language switch translates
const rnd = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const KEY = "staygo.playerType.v1";
const SITE = "https://www.staygoch.com";
const linkFor = (id) => `${SITE}/games/player-type/r/${id}/`;
const gtag = (...a) => window.gtag?.(...a);

// teach the language switch every Thai string in the data
if (I) {
  const d = {};
  const add = (p) => (d[p[0]] = p[1]);
  Object.values(TYPES).forEach((x) => [x.name, x.quote, x.desc, x.good, x.warn].forEach(add));
  QUESTIONS.forEach((q) => (add(q.q), q.a.forEach((a) => add(a[0]))));
  I.add(d);
  I.add({
    "ในวงบอร์ดเกม คุณคือสายไหน?": "At the board game table, which type are you?",
    "ตอบ 10 ข้อ รู้เลยว่าเวลาอยู่ในวงบอร์ดเกม คุณคือสายไหนใน 8 สาย พร้อมคู่หู คู่กัด และเกมที่เหมาะกับคุณ":
      "Answer 10 questions to find out which of 8 board gamer types you are, plus your best match, your rival and the games that suit you.",
    "🎲 เริ่มทำแบบทดสอบ": "🎲 Start the quiz",
    "ดูผลล่าสุดของฉัน": "See my last result",
    "ใช้เวลาไม่ถึง 1 นาที · ทำเสร็จแล้วแชร์รูปผลลัพธ์ไปให้เพื่อนทายได้ว่าตรงไหม":
      "Takes under a minute · share your result image and let friends judge if it's right",
    "คุณคือ…": "You are…",
    '👆 กดค้างที่รูป แล้วเลือก "บันทึกรูปภาพ"': '👆 Press and hold the image, then choose "Save Image"',
    "บันทึกแล้วเอาไปลง Story หรือส่งให้เพื่อนได้เลย": "Then post it to your Story or send it to friends",
    "👍 จุดเด่น": "👍 Strength",
    "⚠️ ข้อควรระวัง": "⚠️ Watch out",
    "💛 คู่หู": "💛 Best match",
    "⚔️ คู่กัด": "⚔️ Rival",
    "📤 แชร์รูปผลลัพธ์": "📤 Share result image",
    "⬇️ บันทึกรูป": "⬇️ Save image",
    "🔗 คัดลอกลิงก์": "🔗 Copy link",
    "ลง IG Story, LINE หรือ Facebook แล้วแท็กเพื่อนที่เป็นคู่หูกับคู่กัดของคุณ":
      "Post it to your IG Story, LINE or Facebook and tag your best match and your rival",
    "สายของคุณมีกี่ %": "Your mix of types",
    "🎬 เกมที่เหมาะกับสายนี้ ดู STAYGO เล่นจริง": "🎬 Games for your type: watch STAYGO play",
    "🔄 ทำใหม่อีกครั้ง": "🔄 Take it again",
    "ย้อนกลับ": "Back",
    "คัดลอกลิงก์แล้ว": "Link copied",
    "บันทึกรูปแล้ว": "Image saved",
    "กำลังสร้างรูป…": "Making the image…",
    "เพื่อนคุณคือ": "Your friend is",
    "แล้วคุณล่ะ เป็นสายไหน?": "What about you?",
    "ลองทำของคุณ": "Find out yours",
    "ลองทำของคุณที่": "Find yours at",
    "คุณเป็นสายไหน? ลองทำดู": "Which type are you? Try it",
  });
  I.addPatterns([
    [/^ข้อ (\d+)\/(\d+)$/, "Q$1/$2"],
    [/^ฉันคือ (\S+) (.+) แล้วคุณล่ะ\?$/, (m, e, a) => `I'm ${e} ${t(a)}. What about you?`],
  ]);
}

// ---------------------------------------------------------------- state
let answers = []; // index of the chosen answer per question
let order = []; // shuffled answer order per question
let result = null; // { id, pct }

function saveLast(id, pct) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ id, pct }));
  } catch {}
}
function loadLast() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    return d && TYPES[d.id] ? d : null;
  } catch {
    return null;
  }
}

function show(id) {
  ["intro", "quiz", "result"].forEach((s) => ($(s).hidden = s !== id));
  window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
}

// ---------------------------------------------------------------- intro
const friend = document.body.dataset.friend;
if (TYPES[friend]) {
  const f = TYPES[friend];
  const el = $("friend");
  el.hidden = false;
  el.style.setProperty("--c", f.color);
  el.innerHTML = `<span class="pt-friend-emoji"></span><div><small>เพื่อนคุณคือ</small><b></b><span>แล้วคุณล่ะ เป็นสายไหน?</span></div>`;
  el.querySelector(".pt-friend-emoji").textContent = f.emoji;
  el.querySelector("b").textContent = L(f.name);
}
if (loadLast()) $("last").hidden = false;

function start() {
  answers = [];
  order = QUESTIONS.map(() => {
    const o = [0, 1, 2, 3];
    for (let i = 3; i > 0; i--) {
      const j = rnd(i + 1);
      [o[i], o[j]] = [o[j], o[i]];
    }
    return o;
  });
  window.SFX?.play("select");
  show("quiz");
  renderQ();
  gtag("event", "quiz_start", { quiz: "player-type" });
}

// ---------------------------------------------------------------- quiz
function renderQ() {
  const n = answers.length;
  const q = QUESTIONS[n];
  $("count").textContent = `ข้อ ${n + 1}/${QUESTIONS.length}`;
  $("bar").style.width = (n / QUESTIONS.length) * 100 + "%";
  $("back").style.visibility = n ? "visible" : "hidden";
  $("question").textContent = L(q.q);
  const box = $("answers");
  document.activeElement?.blur?.(); // nothing carried over from the last tap
  box.textContent = "";
  order[n].forEach((ai) => {
    const b = document.createElement("button");
    b.className = "pt-answer";
    b.textContent = L(q.a[ai][0]);
    b.onclick = () => pickAnswer(ai, b);
    box.appendChild(b);
  });
  const card = $("qcard");
  card.classList.remove("pt-in");
  void card.offsetWidth;
  card.classList.add("pt-in");
}

let busy = false;
function pickAnswer(ai, btn) {
  if (busy) return;
  busy = true;
  btn.classList.add("picked");
  window.SFX?.play("select");
  setTimeout(() => {
    busy = false;
    answers.push(ai);
    if (answers.length < QUESTIONS.length) renderQ();
    else finish();
  }, 220);
}

$("back").onclick = () => {
  if (!answers.length) return;
  answers.pop();
  renderQ();
};

// ---------------------------------------------------------------- scoring
function score() {
  const s = Object.fromEntries(ORDER.map((k) => [k, 0]));
  answers.forEach((ai, qi) => {
    const a = QUESTIONS[qi].a[ai];
    s[a[1]] += 2;
    s[a[2]] += 1;
  });
  const top = Math.max(...Object.values(s));
  const tied = ORDER.filter((k) => s[k] === top);
  const id = tied[rnd(tied.length)];
  const total = Object.values(s).reduce((a, b) => a + b, 0) || 1;
  // whole-number percentages that still add up to 100
  const raw = ORDER.map((k) => ({ k, v: (s[k] / total) * 100 }));
  const pct = Object.fromEntries(raw.map((r) => [r.k, Math.floor(r.v)]));
  let left = 100 - Object.values(pct).reduce((a, b) => a + b, 0);
  raw.sort((a, b) => (b.v % 1) - (a.v % 1)).forEach((r) => left-- > 0 && pct[r.k]++);
  // the winning type always shows the biggest number, even after rounding
  const others = Math.max(...ORDER.filter((k) => k !== id).map((k) => pct[k]));
  if (pct[id] < others) {
    const k = ORDER.find((x) => x !== id && pct[x] === others);
    [pct[id], pct[k]] = [pct[k], pct[id]];
  }
  return { id, pct };
}

function finish() {
  $("bar").style.width = "100%";
  const r = score();
  saveLast(r.id, r.pct);
  showResult(r);
  window.SFX?.play("ding");
  gtag("event", "quiz_result", { quiz: "player-type", result: r.id, from_friend: friend || "" });
}

// ---------------------------------------------------------------- result
function showResult(r) {
  result = r;
  const x = TYPES[r.id];
  const card = $("card");
  card.style.setProperty("--c", x.color);
  $("rEmoji").textContent = x.emoji;
  $("rName").textContent = L(x.name);
  $("rQuote").textContent = L(x.quote);
  $("rDesc").textContent = L(x.desc);
  $("rGood").textContent = L(x.good);
  $("rWarn").textContent = L(x.warn);
  // emoji and name in separate nodes so the language switch can translate the name
  const tag = (el, ty) => {
    el.innerHTML = "<span></span> <span></span>";
    el.children[0].textContent = ty.emoji;
    el.children[1].textContent = L(ty.name);
  };
  tag($("rBuddy"), TYPES[x.buddy]);
  tag($("rRival"), TYPES[x.rival]);

  const bars = $("bars");
  bars.textContent = "";
  [...ORDER]
    .sort((a, b) => (r.pct[b] || 0) - (r.pct[a] || 0))
    .forEach((k) => {
      const row = document.createElement("div");
      row.className = "pt-barrow" + (k === r.id ? " me" : "");
      row.style.setProperty("--c", TYPES[k].color);
      row.innerHTML = `<span class="pt-barlabel"></span><span class="pt-bartrack"><i></i></span><b></b>`;
      tag(row.querySelector(".pt-barlabel"), TYPES[k]);
      row.querySelector("b").textContent = (r.pct[k] || 0) + "%";
      bars.appendChild(row);
      requestAnimationFrame(() => (row.querySelector("i").style.width = (r.pct[k] || 0) + "%"));
    });

  $("cta").innerHTML = `<div data-staygo-cta="player-type-${r.id}"></div>`;
  show("result");
  card.classList.remove("pt-pop");
  void card.offsetWidth;
  card.classList.add("pt-pop");
  imgBlob = null;
  makeImage().catch(() => {}); // get it ready so the share tap opens the sheet straight away
}

// ---------------------------------------------------------------- share image (1080x1920, story size)
let imgBlob = null;
let imgFor = "";

const logo = new Image();
logo.src = "/games/reveal-board/staygo-logo.png";

// break Thai text into lines that fit, at word boundaries
function wrap(ctx, text, maxW) {
  const seg = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(en() ? "en" : "th", { granularity: "word" }) : null;
  const words = seg ? [...seg.segment(text)].map((s) => s.segment) : text.split(/(\s+)/);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line + w;
    if (ctx.measureText(test).width > maxW && line.trim()) {
      lines.push(line.trim());
      line = w.trimStart();
    } else line = test;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// a box with an ink outline and a hard drop shadow, like the site's cards
function box(ctx, x, y, w, h, r, fill, shadow = 14, line = 7) {
  ctx.fillStyle = "#231f20";
  rr(ctx, x, y + shadow, w, h, r);
  ctx.fill();
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.lineWidth = line;
  ctx.strokeStyle = "#231f20";
  ctx.stroke();
}

async function makeImage() {
  const r = result;
  const key = r.id + (en() ? "-en" : "-th");
  if (imgBlob && imgFor === key) return imgBlob;
  const x = TYPES[r.id];
  const TH = '"Kanit", "Mitr", sans-serif';
  try {
    await Promise.all([document.fonts.load(`800 60px Kanit`, "สาย"), document.fonts.load(`500 40px Mitr`, "สาย"), document.fonts.load(`700 40px Kanit`, "A")]);
  } catch {}
  if (!logo.complete) await new Promise((res) => ((logo.onload = logo.onerror = res), setTimeout(res, 1500)));

  const W = 1080, H = 1920;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  ctx.textBaseline = "alphabetic";

  // background
  ctx.fillStyle = "#fff9ed";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#ffe8a5";
  ctx.beginPath();
  ctx.arc(W + 60, 120, 380, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#d9e6ee";
  ctx.beginPath();
  ctx.arc(-80, H - 160, 340, 0, 7);
  ctx.fill();

  // header
  if (logo.naturalWidth) {
    const lh = 72;
    ctx.drawImage(logo, 80, 150, (logo.naturalWidth / logo.naturalHeight) * lh, lh);
  }
  ctx.fillStyle = "#231f20";
  ctx.font = `700 54px ${TH}`;
  ctx.textAlign = "left";
  ctx.fillText(t("ในวงบอร์ดเกม คุณคือสายไหน?"), 80, 300);

  // card
  const cx = 70, cy = 340, cw = W - 140, ch = 1190;
  box(ctx, cx, cy, cw, ch, 48, "#ffffff", 16, 8);
  // coloured top band
  ctx.save();
  rr(ctx, cx, cy, cw, ch, 48);
  ctx.clip();
  ctx.fillStyle = x.color;
  ctx.fillRect(cx, cy, cw, 360);
  ctx.fillStyle = "rgba(255,255,255,.14)";
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.arc(cx + 80 + i * 190, cy + 340, 70, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "#231f20";
  ctx.beginPath();
  ctx.moveTo(cx, cy + 360);
  ctx.lineTo(cx + cw, cy + 360);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  ctx.font = `500 44px ${TH}`;
  ctx.fillText(t("คุณคือ…"), W / 2, cy + 80);
  // emoji in a white circle
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(W / 2, cy + 220, 110, 0, 7);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.font = `140px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillText(x.emoji, W / 2, cy + 232);
  ctx.textBaseline = "alphabetic";

  // name, shrunk to fit
  let size = 108;
  const name = t(L(x.name));
  ctx.fillStyle = "#231f20";
  do {
    ctx.font = `800 ${size}px ${TH}`;
    size -= 4;
  } while (ctx.measureText(name).width > cw - 80 && size > 50);
  ctx.fillText(name, W / 2, cy + 500);

  ctx.fillStyle = x.color;
  ctx.font = `600 46px ${TH}`;
  ctx.fillText(t(L(x.quote)), W / 2, cy + 578);

  // strength / watch out
  ctx.textAlign = "left";
  let y = cy + 665;
  for (const [label, text] of [
    [t("👍 จุดเด่น"), t(L(x.good))],
    [t("⚠️ ข้อควรระวัง"), t(L(x.warn))],
  ]) {
    ctx.fillStyle = "#6b6461";
    ctx.font = `500 34px ${TH}`;
    ctx.fillText(label, cx + 60, y);
    ctx.fillStyle = "#231f20";
    ctx.font = `500 40px ${TH}`;
    const lines = wrap(ctx, text, cw - 120).slice(0, 2);
    lines.forEach((ln, i) => ctx.fillText(ln, cx + 60, y + 54 + i * 52));
    y += 54 + lines.length * 52 + 34;
  }

  // best match / rival
  const by = cy + ch - 172, bw = (cw - 150) / 2;
  [
    [t("💛 คู่หู"), TYPES[x.buddy], "#fff3d6"],
    [t("⚔️ คู่กัด"), TYPES[x.rival], "#ffe3e0"],
  ].forEach(([label, ty], i) => {
    const bx = cx + 60 + i * (bw + 30);
    box(ctx, bx, by, bw, 138, 28, i ? "#ffe3e0" : "#fff3d6", 6, 5);
    ctx.textAlign = "center";
    ctx.fillStyle = "#6b6461";
    ctx.font = `500 32px ${TH}`;
    ctx.fillText(label, bx + bw / 2, by + 48);
    ctx.fillStyle = "#231f20";
    let s = 44;
    const txt = `${ty.emoji} ${t(L(ty.name))}`;
    do {
      ctx.font = `700 ${s}px ${TH}`;
      s -= 2;
    } while (ctx.measureText(txt).width > bw - 30 && s > 24);
    ctx.fillText(txt, bx + bw / 2, by + 104);
  });

  // footer call to action
  ctx.textAlign = "center";
  ctx.fillStyle = "#231f20";
  ctx.font = `600 50px ${TH}`;
  ctx.fillText(t("แล้วคุณล่ะ เป็นสายไหน?"), W / 2, 1620);
  ctx.font = `700 40px ${TH}`;
  const url = "staygoch.com/games/player-type";
  const pw = ctx.measureText(url).width + 90;
  box(ctx, (W - pw) / 2, 1655, pw, 88, 46, "#ffc21a", 7, 6);
  ctx.fillStyle = "#231f20";
  ctx.fillText(url, W / 2, 1713);

  imgBlob = await new Promise((res) => c.toBlob(res, "image/png"));
  imgFor = key;
  return imgBlob;
}

function toast(msg) {
  const el = $("toast");
  el.textContent = t(msg);
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), 2000);
}

const shareText = () => `${t(`ฉันคือ ${TYPES[result.id].emoji} ${L(TYPES[result.id].name)} แล้วคุณล่ะ?`)} ${linkFor(result.id)}`;
const fileName = () => `staygo-${result.id}.png`;

function download(blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName();
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// Where the page is open decides how an image can leave it:
// - LINE / IG / Facebook / TikTok in-app browsers usually can't share files or download, so we show
//   the image full screen and the person long-presses it to save (works in those apps too).
// - iPhone saves a download to the Files app, not Photos; its share sheet has "Save Image" instead.
// - Android Chrome and computers download fine.
const UA = navigator.userAgent;
const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Twitter|MicroMessenger/i.test(UA);
const IOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const TOUCH = matchMedia("(pointer: coarse)").matches;
const track = (method) => gtag("event", "quiz_share", { quiz: "player-type", result: result.id, method, in_app: IN_APP });

const canShareFile = (file) => !IN_APP && !!navigator.canShare?.({ files: [file] });
const asFile = (blob) => new File([blob], fileName(), { type: "image/png" });

// full-screen image to long-press and save; a data: URL because some in-app browsers won't save blob: images
let viewer = null;
async function showViewer(blob) {
  if (!viewer) {
    viewer = document.createElement("div");
    viewer.className = "pt-viewer";
    viewer.innerHTML =
      '<p class="pt-viewer-hint">👆 กดค้างที่รูป แล้วเลือก "บันทึกรูปภาพ"</p><img alt="" /><p class="pt-viewer-sub">บันทึกแล้วเอาไปลง Story หรือส่งให้เพื่อนได้เลย</p><button class="sg-btn" type="button">ปิด</button>';
    viewer.querySelector("button").onclick = () => (viewer.hidden = true);
    viewer.addEventListener("click", (e) => e.target === viewer && (viewer.hidden = true));
    document.body.appendChild(viewer);
  }
  const url = await new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.readAsDataURL(blob);
  });
  const img = viewer.querySelector("img");
  img.alt = L(TYPES[result.id].name);
  img.src = url;
  viewer.hidden = false;
}

$("shareImg").onclick = async () => {
  const btn = $("shareImg");
  btn.disabled = true;
  try {
    const blob = await makeImage();
    const file = asFile(blob);
    if (canShareFile(file)) {
      track("image");
      await navigator.share({ files: [file], text: shareText() });
    } else if (IN_APP || TOUCH) {
      track("viewer");
      await showViewer(blob);
    } else {
      track("download");
      download(blob);
      toast("บันทึกรูปแล้ว");
    }
  } catch (e) {
    // the person closed the share sheet; nothing to do
  } finally {
    btn.disabled = false;
  }
};

$("saveImg").onclick = async () => {
  const blob = await makeImage();
  const file = asFile(blob);
  try {
    if (IN_APP) {
      track("viewer");
      await showViewer(blob);
    } else if (IOS && canShareFile(file)) {
      // only the file, so the sheet leads with "Save Image" (Photos)
      track("ios-save");
      await navigator.share({ files: [file] });
    } else if (IOS) {
      track("viewer");
      await showViewer(blob);
    } else {
      track("download");
      download(blob);
      toast("บันทึกรูปแล้ว");
    }
  } catch (e) {
    // share sheet closed
  }
};

$("copyLink").onclick = async () => {
  const url = linkFor(result.id);
  gtag("event", "quiz_share", { quiz: "player-type", result: result.id, method: "link" });
  try {
    await navigator.clipboard.writeText(`${t(`ฉันคือ ${TYPES[result.id].emoji} ${L(TYPES[result.id].name)} แล้วคุณล่ะ?`)} ${url}`);
    toast("คัดลอกลิงก์แล้ว");
  } catch {
    prompt("", url);
  }
};

// a language switch changes the text drawn in the image
window.addEventListener("staygo:lang", () => {
  imgBlob = null;
});

$("start").onclick = start;
$("again").onclick = start;
$("last").onclick = () => {
  const d = loadLast();
  if (d) showResult(d);
};
