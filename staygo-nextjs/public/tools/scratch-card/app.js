// Scratch cards: someone sets what each card holds, everyone picks a card and scratches it.
// Local mode plays on one screen. Online mode: the host screen shows the cards, players join
// from their phones, claim a card and scratch it there. What a card holds lives in
// liveScratch/{CODE}/cards/{i}, readable only by the host and by whoever claimed that card.
import { createScratch, confetti, sparkles, SKINS } from "./scratch.js";
import {
  connect, createRoom, joinRoom, leaveRoom, watchRoom, roomMeta, normalizeCode,
  read, write, patch, remove, uid, loadSession, clearSession, joinUrl, qrSvg,
  $, esc, toast, copyText,
} from "/assets/js/live-room.js";

if (window.SFX) window.SFX.confetti = false; // this page throws its own
const KIND = "scratch";
const SETUP_KEY = "staygo-scratch-setup";
const LOCAL_KEY = "staygo-scratch-local";
const NAME_KEY = "staygo-live-name";
const MAX_CARDS = 60;
const MAX_ITEMS = 20;

const PRESETS = [
  { label: "🎁 จับรางวัล", title: "ลุ้นรางวัล", items: [["🎁 รางวัลใหญ่", 1, 1], ["🧧 อั่งเปา 100 บาท", 2, 0], ["🍫 ขนม 1 ชิ้น", 3, 0], ["😅 เสียใจด้วย", 4, 0]] },
  { label: "💀 ใครโดน", title: "ใครโดน?", items: [["💀 โดน!", 1, 1], ["😇 รอด", 5, 0]] },
  { label: "🍻 บทลงโทษ", title: "บทลงโทษ", items: [["🍺 ดื่ม 1 แก้ว", 2, 0], ["💃 เต้น 10 วิ", 1, 0], ["🤳 เซลฟี่หน้าตลก", 1, 0], ["🙊 เล่าเรื่องน่าอาย", 1, 0], ["🎉 รอด! สั่งคนอื่นได้", 1, 1]] },
  { label: "🎭 แจกบทลับ", title: "บทของคุณ", hide: true, items: [["🐺 หมาป่า", 2, 1], ["🔮 หมอดู", 1, 0], ["🛡️ บอดี้การ์ด", 1, 0], ["🧑‍🌾 ชาวบ้าน", 4, 0]] },
  { label: "🔢 สุ่มลำดับ", title: "ลำดับเล่น", items: [["🥇 คนที่ 1", 1, 1], ["🥈 คนที่ 2", 1, 0], ["🥉 คนที่ 3", 1, 0], ["4️⃣ คนที่ 4", 1, 0], ["5️⃣ คนที่ 5", 1, 0], ["6️⃣ คนที่ 6", 1, 0]] },
];
const SKIN_LABEL = { silver: "เงิน", gold: "ทอง", holo: "รุ้ง", rose: "ชมพู" };

// ---------------------------------------------------------------- helpers
const sfx = (n, a) => window.SFX?.play(n, a);
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pad = (i) => String(i + 1).padStart(2, "0");
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem(k) || "null");
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};
const EMOJI = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[0-9#*]️?⃣)(?:️|‍(?:\p{Extended_Pictographic}|\p{Emoji_Component})|\p{Emoji_Modifier}|\p{Regional_Indicator})*)\s*/u;
function splitEmoji(t) {
  const m = String(t || "").match(EMOJI);
  return m ? { e: m[1], text: t.slice(m[0].length) } : { e: "", text: String(t || "") };
}
function resultHTML(card, small) {
  const { e, text } = splitEmoji(card.t);
  const len = [...text].length;
  const fs = small ? (len > 14 ? 11 : 13) : len > 26 ? 18 : len > 16 ? 22 : len > 8 ? 28 : 34;
  return `${e ? `<span class="sc-emo">${e}</span>` : ""}${text ? `<span class="sc-txt" style="font-size:${fs}px">${esc(text)}</span>` : ""}`;
}
function ticketHTML({ title, no, skin, card }) {
  return `<div class="sc-ticket sk-${skin}${card.s ? " star" : ""}">
    <div class="sc-head"><span class="sc-brand">★ ${esc(title || "บัตรขูด")}</span><span class="sc-no">No.${no}</span></div>
    <div class="sc-win"><div class="sc-res">${resultHTML(card)}</div><div class="sc-hint"><span>🪙</span>ขูดเลย!</div></div>
    <div class="sc-foot"><span>ขูดเพื่อดูผล</span><span>STAYGO</span></div>
  </div>`;
}
// a card in a grid; state: free | taken | done | mine
function miniHTML(i, { skin, state, name, card, hidden, tag }) {
  const showRes = state === "done" && card && !hidden;
  const face = showRes
    ? `<div class="sc-mres">${resultHTML(card, true)}</div>`
    : state === "done"
      ? `<div class="sc-mres secret">✓ ขูดแล้ว</div>`
      : `<div class="sc-mfoil sk-${skin}">${state === "taken" ? "<span>กำลังขูด…</span>" : ""}</div>`;
  return `<button class="sc-mini sk-${skin} is-${state}${showRes && card.s ? " star" : ""}" data-i="${i}" style="--i:${Math.min(i, 30) * 25}">
    <span class="sc-mno">${pad(i)}</span>${face}
    ${name ? `<span class="sc-mname">${esc(name)}</span>` : tag ? `<span class="sc-mname">${tag}</span>` : ""}
  </button>`;
}

// ---------------------------------------------------------------- screens
const SECTIONS = ["setup", "join", "board", "host", "player"];
function show(id) {
  for (const s of SECTIONS) $(s).hidden = s !== id;
  $("loading").hidden = true;
  document.querySelector(".tl-hero").hidden = id === "host" || id === "player" || id === "board";
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- setup editor
let setup = store.get(SETUP_KEY) || { title: "ลุ้นรางวัล", items: PRESETS[0].items.map(([t, n, s]) => ({ t, n, s: !!s })), skin: "silver", mode: "local", hide: false };
let editing = null; // null | "local" | "online": setup opened from a running game

function saveSetup() {
  setup.title = $("title").value.trim();
  setup.hide = $("hideResult").checked;
  store.set(SETUP_KEY, setup);
}
const totalCards = () => setup.items.reduce((s, it) => s + (it.t.trim() ? it.n : 0), 0);

function renderSetup() {
  $("title").value = setup.title || "";
  $("hideResult").checked = !!setup.hide;
  $("presets").innerHTML = PRESETS.map((p, i) => `<button class="sg-btn small" data-preset="${i}">${p.label}</button>`).join("");
  $("skins").innerHTML = Object.keys(SKINS)
    .map((k) => `<button class="sc-skin sk-${k}${setup.skin === k ? " active" : ""}" data-skin="${k}"><i></i>${SKIN_LABEL[k]}</button>`)
    .join("");
  for (const b of $("modes").children) b.classList.toggle("active", b.dataset.mode === setup.mode);
  renderItems();
  syncGo();
}
function renderItems() {
  $("items").innerHTML = setup.items
    .map(
      (it, i) => `<div class="sc-item">
        <input class="sg-input" data-t="${i}" maxlength="40" value="${esc(it.t)}" placeholder="เช่น 🎁 รางวัลใหญ่" />
        <div class="sc-step">
          <button class="sg-btn" data-dec="${i}" aria-label="ลด">−</button>
          <b class="tl-num">${it.n}</b>
          <button class="sg-btn" data-inc="${i}" aria-label="เพิ่ม">+</button>
        </div>
        <button class="sc-star${it.s ? " on" : ""}" data-star="${i}" aria-label="ใบเด็ด" title="ใบเด็ด (มีพลุ)">⭐</button>
        <button class="sc-del" data-del="${i}" aria-label="ลบ">✕</button>
      </div>`,
    )
    .join("");
  updateTotal();
}
function updateTotal() {
  const n = totalCards();
  $("total").textContent = n;
  $("total").parentElement.classList.toggle("warn", n > MAX_CARDS || n < 1);
  $("addItem").disabled = setup.items.length >= MAX_ITEMS;
}
function syncGo() {
  $("modeBox").hidden = !!editing;
  $("joinLink").hidden = !!editing;
  $("cancelEdit").hidden = !editing;
  $("go").textContent = editing ? "ใช้ชุดนี้ (สับบัตรใหม่)" : setup.mode === "online" ? "สร้างห้อง" : "เริ่มเลย";
}

$("presets").onclick = (e) => {
  const b = e.target.closest("[data-preset]");
  if (!b) return;
  const p = PRESETS[+b.dataset.preset];
  const t = (x) => window.STAYGO_I18N?.t(x) ?? x;
  setup.title = t(p.title);
  setup.items = p.items.map(([x, n, s]) => ({ t: t(x), n, s: !!s }));
  setup.hide = !!p.hide;
  $("title").value = setup.title;
  $("hideResult").checked = setup.hide;
  renderItems();
  saveSetup();
  sfx("deal");
};
$("items").oninput = (e) => {
  const i = e.target.dataset.t;
  if (i === undefined) return;
  setup.items[+i].t = e.target.value;
  updateTotal();
  saveSetup();
};
$("items").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.inc !== undefined) {
    if (totalCards() >= MAX_CARDS) return toast(`บัตรได้สูงสุด ${MAX_CARDS} ใบ`);
    setup.items[+d.inc].n = Math.min(99, setup.items[+d.inc].n + 1);
  } else if (d.dec !== undefined) setup.items[+d.dec].n = Math.max(1, setup.items[+d.dec].n - 1);
  else if (d.star !== undefined) setup.items[+d.star].s = !setup.items[+d.star].s;
  else if (d.del !== undefined) {
    setup.items.splice(+d.del, 1);
    if (!setup.items.length) setup.items.push({ t: "", n: 1, s: false });
  } else return;
  renderItems();
  saveSetup();
};
$("addItem").onclick = () => {
  if (setup.items.length >= MAX_ITEMS) return;
  setup.items.push({ t: "", n: 1, s: false });
  renderItems();
  $("items").querySelector(`[data-t="${setup.items.length - 1}"]`)?.focus();
};
$("clearItems").onclick = () => {
  setup.items = [{ t: "", n: 1, s: false }];
  renderItems();
  saveSetup();
};
$("skins").onclick = (e) => {
  const b = e.target.closest("[data-skin]");
  if (!b) return;
  setup.skin = b.dataset.skin;
  for (const x of $("skins").children) x.classList.toggle("active", x === b);
  saveSetup();
};
$("modes").onclick = (e) => {
  const b = e.target.closest("[data-mode]");
  if (!b) return;
  setup.mode = b.dataset.mode;
  for (const x of $("modes").children) x.classList.toggle("active", x === b);
  saveSetup();
  syncGo();
};
$("title").oninput = saveSetup;
$("hideResult").onchange = saveSetup;
$("toJoin").onclick = (e) => {
  e.preventDefault();
  joinScreen("");
};
$("toSetup").onclick = (e) => {
  e.preventDefault();
  setupScreen();
};

function buildDeck() {
  const deck = [];
  for (const it of setup.items) {
    const t = it.t.trim().slice(0, 40);
    if (!t) continue;
    for (let k = 0; k < it.n; k++) deck.push({ t, s: !!it.s });
  }
  return shuffle(deck);
}

$("go").onclick = async () => {
  saveSetup();
  const n = totalCards();
  if (n < 1) return toast("ใส่อย่างน้อย 1 รายการ");
  if (n > MAX_CARDS) return toast(`บัตรได้สูงสุด ${MAX_CARDS} ใบ ลดจำนวนลงหน่อย`);
  if (editing === "local") return startLocal();
  if (editing === "online") {
    editing = null;
    show("host");
    return newRound(true);
  }
  if (setup.mode === "local") return startLocal();
  $("go").disabled = true;
  try {
    await connect();
    const c = await createRoom(KIND);
    await hostDeal(c, 1);
    enterHost(c);
  } catch (e) {
    toast(e.message || "สร้างห้องไม่สำเร็จ");
  } finally {
    $("go").disabled = false;
  }
};
$("cancelEdit").onclick = () => {
  const was = editing;
  editing = null;
  if (was === "local") show("board");
  else show("host");
};

function setupScreen() {
  editing = null;
  show("setup");
  renderSetup();
}

// ---------------------------------------------------------------- the card up close (shared by every mode)
let open = null; // { i, scratch, done }
function openCard({ i, title, skin, card, scratched, local, name, onDone, onClose, onCancel }) {
  closeCard(true);
  const m = $("modal");
  $("mTop").textContent = `บัตรใบที่ ${i + 1}`;
  $("mName").hidden = !local || scratched;
  $("mName").style.visibility = "";
  $("mName").value = name || "";
  $("ticketHost").innerHTML = ticketHTML({ title, no: pad(i), skin, card });
  const ticket = $("ticketHost").firstElementChild;
  const win = ticket.querySelector(".sc-win");
  m.hidden = false;
  document.body.classList.add("sc-lock");
  ticket.classList.add("enter");
  sfx("deal");
  $("keep").hidden = !scratched;
  $("revealNow").hidden = scratched;
  $("mClose").hidden = false;
  $("mClose").title = scratched ? "ปิด" : "ไม่เอาใบนี้";
  open = { i, scratch: null, onClose, onCancel, done: scratched, started: false };
  if (scratched) {
    win.classList.add("revealed", "static");
    return;
  }
  // foil goes on right away, before the browser paints the ticket, so the result is never seen
  {
    open.scratch = createScratch(win, {
      skin,
      tiltEl: ticket,
      onStart: () => {
        // once the foil is touched the card is yours: no putting it back
        open.started = true;
        $("mClose").hidden = true;
        sfx("flip");
      },
      onReveal: () => {
        open.done = true;
        $("mClose").hidden = false;
        $("mClose").title = "ปิด";
        $("revealNow").hidden = true;
        $("keep").hidden = false;
        $("mName").blur();
        $("mName").style.visibility = "hidden"; // keep its space so the ticket doesn't jump
        const r = win.getBoundingClientRect();
        if (card.s) {
          ticket.classList.add("win");
          sfx("fanfare");
          confetti(r.left + r.width / 2, r.top + r.height / 2, 160);
          navigator.vibrate?.([30, 40, 60]);
        } else {
          sfx("reveal");
        }
        sparkles(r, card.s ? 40 : 22);
        onDone?.($("mName").value.trim());
      },
    });
  }
}
function closeCard(silent) {
  if (!open) return;
  const o = open;
  open = null;
  o.scratch?.destroy();
  $("modal").hidden = true;
  $("ticketHost").innerHTML = "";
  document.body.classList.remove("sc-lock");
  if (!silent) o.onClose?.(o.done);
}
// close without scratching puts the card back; after scratching it just closes
function dismissCard() {
  if (!open) return;
  const o = open;
  if (o.scratch && !o.done) {
    if (o.started) return; // half scratched: finish it
    closeCard(true);
    o.onCancel?.();
  } else closeCard();
}
$("revealNow").onclick = () => {
  if (!open?.scratch) return;
  open.started = true;
  open.scratch.reveal();
};
$("keep").onclick = () => closeCard();
$("mClose").onclick = dismissCard;
$("modal").onclick = (e) => {
  if (e.target === $("modal")) dismissCard();
};
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("summary").hidden) $("summary").hidden = true;
  else if (open) dismissCard();
  else setBig(false);
});

// ---------------------------------------------------------------- summary
let sumText = "";
function showSummary(title, rows) {
  $("sumList").innerHTML = rows
    .map((r) => `<li class="${r.done ? "" : "muted"}${r.card?.s ? " star" : ""}"><b class="tl-num">${pad(r.i)}</b><span>${esc(r.name || "—")}</span><span class="sc-sumres">${r.done ? esc(r.card?.t || "") : "ยังไม่ขูด"}</span></li>`)
    .join("");
  sumText = `${title}\n` + rows.filter((r) => r.done).map((r) => `${pad(r.i)} ${r.name ? r.name + " – " : ""}${r.card?.t}`).join("\n");
  $("summary").hidden = false;
}
$("sumClose").onclick = () => ($("summary").hidden = true);
$("summary").onclick = (e) => e.target === $("summary") && ($("summary").hidden = true);
$("sumCopy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(sumText);
    toast("คัดลอกผลแล้ว");
  } catch {
    prompt("คัดลอกผล", sumText);
  }
};

// ---------------------------------------------------------------- local mode
let local = store.get(LOCAL_KEY); // { title, skin, hide, deck, got: { i: { name } } }

function startLocal() {
  editing = null;
  local = { title: setup.title, skin: setup.skin, hide: setup.hide, deck: buildDeck(), got: {} };
  store.set(LOCAL_KEY, local);
  sfx("shuffle");
  enterLocal(true);
}
function enterLocal(dealt) {
  show("board");
  $("boardTitle").textContent = local.title || "บัตรขูด";
  renderLocal(dealt);
}
function renderLocal(dealt) {
  const n = local.deck.length;
  const done = Object.keys(local.got).length;
  $("boardCount").textContent = `ขูดแล้ว ${done}/${n}`;
  $("grid").innerHTML = local.deck
    .map((card, i) => miniHTML(i, { skin: local.skin, state: local.got[i] ? "done" : "free", name: local.got[i]?.name, card, hidden: local.hide }))
    .join("");
  if (dealt) {
    $("grid").classList.remove("deal");
    void $("grid").offsetWidth;
    $("grid").classList.add("deal");
  }
}
$("grid").onclick = (e) => {
  const b = e.target.closest("[data-i]");
  if (!b) return;
  const i = +b.dataset.i;
  const got = local.got[i];
  if (got && local.hide) return toast("ใบนี้ขูดไปแล้ว (ผลเป็นความลับ)");
  openCard({
    i,
    title: local.title,
    skin: local.skin,
    card: local.deck[i],
    scratched: !!got,
    local: true,
    name: got?.name,
    onDone: (name) => {
      local.got[i] = { name };
      store.set(LOCAL_KEY, local);
    },
    onClose: () => {
      renderLocal();
      if (Object.keys(local.got).length === local.deck.length) {
        sfx("fanfare");
        setTimeout(localSummary, 250);
      }
    },
  });
};
function localSummary() {
  showSummary(
    local.title || "บัตรขูด",
    local.deck.map((card, i) => ({ i, card, name: local.got[i]?.name, done: !!local.got[i] })),
  );
}
$("summaryBtn").onclick = () => {
  if (local.hide && Object.keys(local.got).length < local.deck.length && !confirm("ผลเป็นความลับ เปิดสรุปให้เห็นทุกใบเลยไหม?")) return;
  localSummary();
};
$("reshuffle").onclick = () => {
  if (Object.keys(local.got).length && !confirm("สับบัตรใหม่ทั้งหมด? ผลที่ขูดไปแล้วจะหายไป")) return;
  local.deck = shuffle(local.deck.slice());
  local.got = {};
  store.set(LOCAL_KEY, local);
  sfx("shuffle");
  renderLocal(true);
};
$("editLocal").onclick = () => {
  editing = "local";
  show("setup");
  renderSetup();
};

// ---------------------------------------------------------------- online: host
let code = null, role = null, room = null, unwatch = null, deck = [];

async function hostDeal(c, round) {
  deck = buildDeck();
  const state = { round, locked: false, open: true, n: deck.length, title: setup.title || "บัตรขูด", skin: setup.skin, hide: !!setup.hide };
  // take everyone's access away first, then put the new cards in
  await patch(`live/${c}`, { claims: null, mine: null, done: null, shown: null, state });
  await write(`liveScratch/${c}/cards`, Object.fromEntries(deck.map((d, i) => [i, d])));
}
async function newRound(fromEdit) {
  if (!fromEdit && Object.keys(room?.claims || {}).length && !confirm("เริ่มรอบใหม่? บัตรจะถูกสับใหม่และทุกคนหยิบได้อีกครั้ง")) return;
  try {
    await hostDeal(code, (room?.state?.round || 0) + 1);
    sfx("shuffle");
    $("hostGrid").classList.remove("deal");
    void $("hostGrid").offsetWidth;
    $("hostGrid").classList.add("deal");
  } catch {
    toast("สับบัตรไม่สำเร็จ ลองใหม่");
  }
}

async function enterHost(c) {
  code = c;
  role = "host";
  show("host");
  $("hostCode").textContent = c;
  $("qr").innerHTML = await qrSvg(joinUrl(c));
  if (!deck.length) {
    const cards = (await read(`liveScratch/${c}/cards`).catch(() => null)) || {};
    deck = Object.keys(cards).sort((a, b) => a - b).map((k) => cards[k]);
  }
  unwatch?.();
  unwatch = watchRoom(c, (v) => {
    room = v;
    if (!v?.meta) return closedRoom();
    renderHost();
  });
}

const playerList = () =>
  Object.entries(room?.players || {})
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

let seenPlayers = -1, seenDone = -1, hostRound = 0;
function renderHost() {
  const st = room.state || {};
  const players = playerList();
  const claims = room.claims || {};
  const done = room.done || {};
  const byUid = Object.fromEntries(players.map((p) => [p.id, p]));
  if (players.length > seenPlayers && seenPlayers >= 0) sfx("join");
  seenPlayers = players.length;
  const nDone = Object.keys(done).length;
  if (st.round !== hostRound) {
    hostRound = st.round;
    seenDone = nDone;
  }
  if (nDone > seenDone && seenDone >= 0) {
    // someone finished scratching: on the big screen, celebrate a star card
    const fresh = Object.keys(done).find((i) => !hostSeen.has(`${st.round}-${i}`));
    if (fresh !== undefined && deck[fresh]?.s && !st.hide) sfx("fanfare");
    else sfx("reveal");
  }
  seenDone = nDone;
  for (const i of Object.keys(done)) hostSeen.add(`${st.round}-${i}`);

  // tell everyone what each finished card was, unless the results are secret
  if (!st.hide) {
    for (const i of Object.keys(done)) if (!room.shown?.[i] && deck[i]) write(`live/${code}/shown/${i}`, deck[i]).catch(() => {});
  }

  const taken = Object.keys(claims).length;
  $("hostTitle").textContent = st.title || "บัตรขูด";
  $("hostCount").textContent = `หยิบแล้ว ${taken}/${st.n || deck.length} · ขูดแล้ว ${nDone}`;
  $("hostOpen").textContent = st.open ? "🟢 เปิดให้หยิบ" : "⏸️ ปิดรับหยิบ";
  $("toggleOpen").textContent = st.open ? "⏸️ ปิดรับหยิบ" : "▶️ เปิดให้หยิบ";
  $("playerCount").textContent = `(${players.filter((p) => p.online).length}/${players.length})`;
  $("playerList").innerHTML = players.length
    ? players
        .map((p) => {
          const i = room.mine?.[p.id];
          const tag = i === undefined ? "" : done[i] ? ` <span class="sc-tick">✓ ใบ ${pad(i)}</span>` : ` <span class="sc-tick wait">ใบ ${pad(i)}…</span>`;
          return `<li><span class="tl-dot${p.online ? " on" : ""}"></span>${esc(p.name)}${tag}</li>`;
        })
        .join("")
    : '<li class="tl-hint">ยังไม่มีใครเข้าห้อง</li>';
  const n = st.n || deck.length;
  let html = "";
  for (let i = 0; i < n; i++) {
    const who = claims[i];
    const state = done[i] ? "done" : who ? "taken" : "free";
    html += miniHTML(i, { skin: st.skin || "silver", state, name: who ? byUid[who]?.name || "?" : "", card: deck[i], hidden: st.hide });
  }
  $("hostGrid").innerHTML = html;
}
const hostSeen = new Set();

$("hostGrid").onclick = (e) => {
  const b = e.target.closest("[data-i]");
  if (!b || !room) return;
  const i = +b.dataset.i;
  if (room.done?.[i] && !room.state?.hide) {
    openCard({ i, title: room.state.title, skin: room.state.skin, card: deck[i], scratched: true });
  }
};
$("toggleOpen").onclick = () => write(`live/${code}/state/open`, !room?.state?.open);
$("newRound").onclick = () => newRound(false);
$("editOnline").onclick = () => {
  editing = "online";
  show("setup");
  renderSetup();
};
$("hostSummary").onclick = () => {
  const st = room?.state || {};
  if (st.hide && !confirm("ผลเป็นความลับ เปิดสรุปบนจอนี้เลยไหม? (ระวังคนอื่นเห็น)")) return;
  const names = Object.fromEntries(playerList().map((p) => [p.id, p.name]));
  showSummary(
    st.title || "บัตรขูด",
    deck.map((card, i) => ({ i, card, name: names[room.claims?.[i]] || "", done: !!room.done?.[i] })),
  );
};
$("copyLink").onclick = () => copyText(joinUrl(code));

function setBig(on) {
  document.body.classList.toggle("tl-big", on);
  $("exitBig").hidden = !on;
}
$("bigBtn").onclick = () => setBig(true);
$("exitBig").onclick = () => setBig(false);

$("endRoom").onclick = async () => {
  if (!confirm("ปิดห้องนี้? ผู้เล่นทุกคนจะหลุดจากห้อง")) return;
  const c = code;
  unwatch?.();
  await remove(`liveScratch/${c}`).catch(() => {});
  await patch(`live/${c}`, { claims: null, mine: null, done: null, shown: null }).catch(() => {});
  for (const id of Object.keys(room?.players || {})) await remove(`live/${c}/players/${id}`).catch(() => {});
  await remove(`live/${c}/state`).catch(() => {});
  await remove(`live/${c}/meta`).catch(() => {});
  clearSession(KIND);
  code = role = room = null;
  deck = [];
  setBig(false);
  setupScreen();
};

// ---------------------------------------------------------------- online: player
let joined = false, myCard = null, myRound = 0, autoOpened = "";

function joinScreen(prefill) {
  show("join");
  try {
    $("nameInput").value = localStorage.getItem(NAME_KEY) || "";
  } catch {}
  $("codeInput").value = prefill || "";
  (prefill ? $("nameInput") : $("codeInput")).focus();
}
$("codeInput").oninput = (e) => (e.target.value = normalizeCode(e.target.value));
$("joinBtn").onclick = async () => {
  const c = normalizeCode($("codeInput").value);
  const name = $("nameInput").value.trim();
  if (c.length !== 4) return toast("ใส่รหัสห้อง 4 ตัว");
  if (!name) return toast("ใส่ชื่อของคุณก่อน");
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {}
  $("joinBtn").disabled = true;
  try {
    await joinRoom(KIND, c, name);
    enterPlayer(c);
  } catch (e) {
    toast(e.message);
  } finally {
    $("joinBtn").disabled = false;
  }
};

function enterPlayer(c) {
  code = c;
  role = "player";
  joined = false;
  myCard = null;
  show("player");
  $("meCode").textContent = c;
  unwatch?.();
  unwatch = watchRoom(c, (v) => {
    room = v;
    if (!v?.meta) return closedRoom();
    const me = v.players?.[uid()];
    if (!me) return joined ? kicked() : undefined;
    joined = true;
    $("meName").textContent = me.name;
    renderPlayer();
  });
}

async function fetchMine(i) {
  if (myCard?.i === i && myCard.round === room.state.round) return myCard.card;
  const card = await read(`liveScratch/${code}/cards/${i}`).catch(() => null);
  if (card) myCard = { i, round: room.state.round, card };
  return card;
}

function renderPlayer() {
  const st = room.state || {};
  if (st.round !== myRound) {
    if (myRound && open) closeCard(true);
    myRound = st.round;
    myCard = null;
  }
  const mine = room.mine?.[uid()];
  const claims = room.claims || {};
  const done = room.done || {};
  const names = Object.fromEntries(Object.entries(room.players || {}).map(([id, p]) => [id, p.name]));
  $("pTitle").textContent = st.title || "บัตรขูด";
  $("pStatus").textContent =
    mine !== undefined
      ? done[mine]
        ? "ขูดบัตรของคุณแล้ว รอรอบหน้า"
        : `คุณหยิบใบที่ ${mine + 1} แล้ว ขูดได้เลย!`
      : st.open
        ? "แตะบัตรที่อยากได้ 1 ใบ แล้วขูดลุ้นบนมือถือ"
        : "โฮสต์ยังไม่เปิดให้หยิบ รอสักครู่…";
  let html = "";
  for (let i = 0; i < (st.n || 0); i++) {
    const who = claims[i];
    const isMine = mine === i;
    const state = done[i] ? "done" : who ? "taken" : "free";
    const card = isMine ? myCard?.card : room.shown?.[i];
    html += miniHTML(i, {
      skin: st.skin || "silver",
      state: isMine && state === "taken" ? "mine" : state,
      name: isMine ? "ของฉัน" : who ? names[who] || "?" : "",
      card,
      hidden: !card,
    });
  }
  $("playerGrid").innerHTML = html;
  $("playerGrid").classList.toggle("closed", !st.open || mine !== undefined);
  $("openMine").hidden = mine === undefined;
  $("openMine").textContent = done[mine] ? "ดูบัตรของฉัน" : "ขูดบัตรของฉัน 🪙";
  // came back after a refresh with a card still to scratch: open it again once
  const key = `${st.round}-${mine}`;
  if (mine !== undefined && !done[mine] && !open && autoOpened !== key) {
    autoOpened = key;
    openMine();
  }
  if (mine !== undefined && !myCard) fetchMine(mine).then(() => renderPlayerGridOnly());
}
function renderPlayerGridOnly() {
  if (role === "player" && room) renderPlayer();
}

async function openMine() {
  const i = room?.mine?.[uid()];
  if (i === undefined) return;
  const card = await fetchMine(i);
  if (!card) return toast("โหลดบัตรไม่สำเร็จ ลองใหม่");
  const round = room.state.round;
  openCard({
    i,
    title: room.state.title,
    skin: room.state.skin,
    card,
    scratched: !!room.done?.[i],
    onDone: () => {
      if (room?.state?.round === round) write(`live/${code}/done/${i}`, true).catch(() => {});
    },
    onCancel: async () => {
      if (room?.state?.round !== round || room.mine?.[uid()] !== i) return;
      try {
        await patch(`live/${code}`, { [`claims/${i}`]: null, [`mine/${uid()}`]: null });
        toast("วางบัตรคืนแล้ว เลือกใบใหม่ได้เลย");
      } catch {
        toast("คืนบัตรไม่สำเร็จ ลองใหม่");
        openMine();
      }
    },
  });
}
$("openMine").onclick = openMine;

$("playerGrid").onclick = async (e) => {
  const b = e.target.closest("[data-i]");
  if (!b || !room) return;
  const i = +b.dataset.i;
  const st = room.state || {};
  const mine = room.mine?.[uid()];
  if (mine === i) return openMine();
  if (mine !== undefined) return toast("หยิบได้คนละ 1 ใบ");
  if (!st.open) return toast("โฮสต์ยังไม่เปิดให้หยิบ");
  if (room.claims?.[i]) return toast("ใบนี้มีคนหยิบไปแล้ว");
  b.classList.add("picking");
  navigator.vibrate?.(20);
  try {
    await patch(`live/${code}`, { [`claims/${i}`]: uid(), [`mine/${uid()}`]: i });
    autoOpened = `${st.round}-${i}`;
    sfx("select");
    await openMine();
  } catch {
    b.classList.remove("picking");
    toast("ใบนี้มีคนหยิบตัดหน้าไปแล้ว ลองใบอื่น");
  }
};

$("leaveBtn").onclick = () => {
  unwatch?.();
  closeCard(true);
  leaveRoom(KIND, code);
  code = role = room = null;
  setupScreen();
};
function kicked() {
  unwatch?.();
  closeCard(true);
  clearSession(KIND);
  code = role = room = null;
  toast("คุณถูกเอาออกจากห้อง");
  setupScreen();
}
function closedRoom() {
  unwatch?.();
  closeCard(true);
  clearSession(KIND);
  const was = role;
  code = role = room = null;
  deck = [];
  if (was) toast("ห้องนี้ปิดแล้ว");
  setBig(false);
  setupScreen();
}

// ---------------------------------------------------------------- boot
(async function boot() {
  const joinCode = normalizeCode(new URLSearchParams(location.search).get("join"));
  const s = loadSession(KIND);
  if (joinCode.length === 4 || s) {
    try {
      await connect();
      if (s && (!joinCode || joinCode === s.code)) {
        const meta = await roomMeta(s.code).catch(() => null);
        if (meta && s.role === "host" && meta.hostUid === uid()) return enterHost(s.code);
        if (meta && s.role === "player" && s.name) {
          try {
            await joinRoom(KIND, s.code, s.name);
            return enterPlayer(s.code);
          } catch {}
        }
        clearSession(KIND);
      }
    } catch {
      if (joinCode) {
        $("loading").textContent = "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า";
        return;
      }
    }
    if (joinCode.length === 4) return joinScreen(joinCode);
  }
  // an unfinished one-screen game picks up where it left off
  if (local?.deck?.length && Object.keys(local.got || {}).length < local.deck.length && Object.keys(local.got || {}).length > 0) return enterLocal();
  setupScreen();
})();
