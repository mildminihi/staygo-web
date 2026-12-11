// Card deck: the host screen is the table and holds the deck; every player holds their hand on
// their own phone. The host is the only one who moves cards: players send requests to
// live/{CODE}/req and the host screen carries them out.
//   liveDeck/{CODE}/deck          draw pile, top = last          (host only)
//   liveDeck/{CODE}/hands/{uid}   {cardId: order}                (host + that player)
//   liveDeck/{CODE}/hidden/{key}  face-down cards on the table   (host only)
//   live/{CODE}/state             counts, table, discard, log    (everyone)
//   live/{CODE}/faceup/{uid}/{id} cards a player shows; the player writes these themself
const LOCAL_DEV = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const MOCK = LOCAL_DEV && new URLSearchParams(location.search).has("mock");
const L = await import(MOCK ? "/assets/js/live-room-mock.js" : "/assets/js/live-room.js");
const {
  connect, createRoom, joinRoom, leaveRoom, watchRoom, watch, roomMeta, normalizeCode,
  read, write, patch, remove, uid, serverTime, loadSession, clearSession, joinUrl, qrSvg,
  $, esc, toast, copyText,
} = L;

const KIND = "deck";
const SETUP_KEY = "staygo-deck-setup";
const NAME_KEY = "staygo-live-name";
const SORT_KEY = "staygo-deck-sort";
const LOG_MAX = 8;
const SUITS = { S: "♠", H: "♥", D: "♦", C: "♣" };
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

const sfx = (n, a) => window.SFX?.play(n, a);
const buzz = (ms = 15) => navigator.vibrate?.(ms);
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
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
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const asArr = (v) => (Array.isArray(v) ? v : v ? Object.values(v) : []);

// ---------------------------------------------------------------- cards
// ids: "AS", "10H", "QDb" (b = second deck), "JK1".."JK4"
function buildDeck(decks, jokers) {
  const out = [];
  for (let d = 0; d < decks; d++) {
    const tag = d ? "b" : "";
    for (const s of Object.keys(SUITS)) for (const r of RANKS) out.push(r + s + tag);
    if (jokers) out.push(`JK${d * 2 + 1}`, `JK${d * 2 + 2}`);
  }
  return out;
}
function parse(id) {
  if (id.startsWith("JK")) return { joker: true, red: +id[2] % 2 === 0, rank: "JOKER", order: 99 };
  const m = id.match(/^(10|[2-9AJQK])([SHDC])b?$/);
  if (!m) return { rank: "?", suit: "", order: 100 };
  return { rank: m[1], s: m[2], suit: SUITS[m[2]], red: m[2] === "H" || m[2] === "D", order: RANKS.indexOf(m[1]) };
}
const cardName = (id) => {
  const c = parse(id);
  return c.joker ? "โจ๊กเกอร์" : `${c.rank}${c.suit}`;
};
const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
const byRank = (a, b) => parse(a).order - parse(b).order || (SUIT_ORDER[parse(a).s] ?? 9) - (SUIT_ORDER[parse(b).s] ?? 9);
const bySuit = (a, b) => (SUIT_ORDER[parse(a).s] ?? 9) - (SUIT_ORDER[parse(b).s] ?? 9) || parse(a).order - parse(b).order;

function cardHTML(id, { cls = "", attrs = "" } = {}) {
  if (!id) return `<div class="cd-card back ${cls}" ${attrs}><span>STAYGO</span></div>`;
  const c = parse(id);
  if (c.joker)
    return `<div class="cd-card joker ${c.red ? "red" : ""} ${cls}" ${attrs}><span class="cd-jk">🃏</span><span class="cd-jkt">JOKER</span></div>`;
  return `<div class="cd-card ${c.red ? "red" : ""} ${cls}" ${attrs}>
    <span class="cd-corner">${c.rank}<i>${c.suit}</i></span>
    <span class="cd-pip">${c.suit}</span>
    <span class="cd-corner br">${c.rank}<i>${c.suit}</i></span>
  </div>`;
}
function stackHTML(n, top) {
  if (!n) return `<div class="cd-empty">ว่าง</div>`;
  const layers = Math.min(4, Math.ceil(n / 12));
  let h = "";
  for (let i = layers - 1; i > 0; i--) h += `<div class="cd-layer" style="--o:${i}"></div>`;
  return h + cardHTML(top || null);
}

// ---------------------------------------------------------------- screens
const SCREENS = ["setup", "join", "host", "player", "loading"];
function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  document.body.classList.toggle("cd-playing", id === "player");
  document.querySelector(".tl-hero").hidden = id === "host" || id === "player";
  window.scrollTo(0, 0);
}

let code = null, role = null, room = null, unwatch = null;

// ---------------------------------------------------------------- setup
const setup = { decks: 1, jokers: false, deal: 5, selfDraw: true, ...(store.get(SETUP_KEY) || {}) };
const dealLabel = (n) => (n === 0 ? "หมด" : n);
function renderSetup() {
  for (const b of $("decks").children) b.classList.toggle("active", +b.dataset.v === setup.decks);
  $("jokers").checked = setup.jokers;
  $("selfDraw").checked = setup.selfDraw;
  $("dealN").textContent = dealLabel(setup.deal);
  $("dealAllPick").classList.toggle("yellow", setup.deal === 0);
}
function setupScreen() {
  show("setup");
  renderSetup();
}
$("decks").onclick = (e) => {
  const b = e.target.closest("[data-v]");
  if (!b) return;
  setup.decks = +b.dataset.v;
  renderSetup();
};
$("jokers").onchange = (e) => (setup.jokers = e.target.checked);
$("selfDraw").onchange = (e) => (setup.selfDraw = e.target.checked);
document.querySelectorAll("[data-step]").forEach(
  (b) =>
    (b.onclick = () => {
      setup.deal = Math.max(0, Math.min(26, setup.deal + +b.dataset.step));
      renderSetup();
    }),
);
$("dealAllPick").onclick = () => {
  setup.deal = 0;
  renderSetup();
};
$("toJoin").onclick = (e) => {
  e.preventDefault();
  joinScreen();
};
$("toSetup").onclick = (e) => {
  e.preventDefault();
  setupScreen();
};

$("go").onclick = async () => {
  store.set(SETUP_KEY, setup);
  $("go").disabled = true;
  try {
    await connect();
    const c = await createRoom(KIND);
    const deck = shuffle(buildDeck(setup.decks, setup.jokers));
    await write(`liveDeck/${c}`, { deck });
    await patch(`live/${c}/state`, {
      cfg: { decks: setup.decks, jokers: setup.jokers, deal: setup.deal, selfDraw: setup.selfDraw },
      deckN: deck.length,
      total: deck.length,
      log: [{ x: `สับไพ่ ${deck.length} ใบ รอผู้เล่นเข้าห้อง`, t: Date.now() }],
    });
    sfx("shuffle");
    enterHost(c);
  } catch (e) {
    toast(e.message || "เปิดห้องไม่สำเร็จ");
  } finally {
    $("go").disabled = false;
  }
};

// ---------------------------------------------------------------- host
// G is the host's copy of everything; commit() writes it back.
let G = null;
let handled = new Set();
let queue = Promise.resolve();
let seenTable = new Set();
const run = (fn) => (queue = queue.then(fn).catch((e) => console.error(e)));

const st = () => room?.state || {};
const players = () =>
  Object.entries(room?.players || {})
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const nameOf = (id) => (id === "host" ? "โฮสต์" : room?.players?.[id]?.name || "?");
const handIds = (h) => Object.entries(h || {}).sort((a, b) => a[1] - b[1]).map(([id]) => id);

async function enterHost(c) {
  code = c;
  role = "host";
  show("host");
  $("hostCode").textContent = c;
  $("bigCode").textContent = c;
  qrSvg(joinUrl(c)).then((svg) => ($("qr").innerHTML = svg));
  const saved = (await read(`liveDeck/${c}`)) || {};
  G = {
    deck: asArr(saved.deck),
    hands: saved.hands || {},
    hidden: saved.hidden || {},
    table: null,
    discard: null,
    log: null,
    seq: Date.now(),
  };
  handled = new Set();
  unwatch?.();
  unwatch = watchRoom(c, (v) => {
    room = v;
    if (!v?.meta) return closedRoom();
    const s = v.state || {};
    // table/discard/log are public, so after a refresh they come back from state
    if (G.table === null) {
      G.table = asArr(s.table);
      G.discard = asArr(s.discard);
      G.log = asArr(s.log);
      G.table.forEach((t) => seenTable.add(t.k));
    }
    for (const [id, req] of Object.entries(v.req || {})) {
      if (handled.has(id)) continue;
      handled.add(id);
      run(() => handle(id, req));
    }
    renderHost();
  });
}

function say(x) {
  G.log = [...G.log, { x, t: Date.now() }].slice(-LOG_MAX);
}
function giveCard(to, id) {
  (G.hands[to] ||= {})[id] = ++G.seq;
}
function takeFromHand(from, id) {
  if (!G.hands[from]?.[id]) return false;
  delete G.hands[from][id];
  return true;
}
const handCount = (id) => Object.keys(G.hands[id] || {}).length;

async function commit() {
  const counts = {};
  for (const [id, h] of Object.entries(G.hands)) counts[id] = Object.keys(h).length;
  await patch(`liveDeck/${code}`, { deck: G.deck.length ? G.deck : null, hands: G.hands, hidden: G.hidden });
  const up = {
    "state/deckN": G.deck.length,
    "state/n": counts,
    "state/table": G.table,
    "state/discard": G.discard,
    "state/log": G.log,
  };
  // a card that left someone's hand is no longer shown
  for (const [u, cards] of Object.entries(room?.faceup || {}))
    for (const id of Object.keys(cards)) if (!G.hands[u]?.[id]) up[`faceup/${u}/${id}`] = null;
  await patch(`live/${code}`, up);
}

// player requests
async function handle(id, q) {
  const who = q.uid;
  const name = nameOf(who);
  const cards = String(q.c || "").split(",").filter(Boolean);
  const self = st().cfg?.selfDraw;
  let changed = true;
  switch (q.a) {
    case "draw":
      if (!self) changed = false;
      else if (!G.deck.length) changed = false;
      else {
        giveCard(who, G.deck.pop());
        say(`${name} จั่ว 1 ใบ`);
        sfx("deal");
      }
      break;
    case "play":
    case "down": {
      const ok = cards.filter((c) => takeFromHand(who, c));
      if (!ok.length) {
        changed = false;
        break;
      }
      for (const c of ok) {
        const k = rid();
        if (q.a === "play") G.table.push({ k, c, by: who });
        else {
          G.table.push({ k, by: who });
          G.hidden[k] = c;
        }
      }
      say(q.a === "play" ? `${name} ลง ${ok.map(cardName).join(" ")}` : `${name} คว่ำลงโต๊ะ ${ok.length} ใบ`);
      sfx("place");
      break;
    }
    case "discard": {
      const ok = cards.filter((c) => takeFromHand(who, c));
      if (!ok.length) {
        changed = false;
        break;
      }
      G.discard.push(...ok);
      say(`${name} ทิ้ง ${ok.map(cardName).join(" ")}`);
      sfx("place");
      break;
    }
    case "give": {
      if (!room?.players?.[q.to] || q.to === who) {
        changed = false;
        break;
      }
      const ok = cards.filter((c) => takeFromHand(who, c));
      if (!ok.length) {
        changed = false;
        break;
      }
      ok.forEach((c) => giveCard(q.to, c));
      say(`${name} ส่งไพ่ ${ok.length} ใบให้ ${nameOf(q.to)}`);
      sfx("move");
      break;
    }
    case "take": {
      // pick a card up from the table (face-up or face-down)
      const i = G.table.findIndex((t) => t.k === q.c);
      if (!self || i < 0) {
        changed = false;
        break;
      }
      const [t] = G.table.splice(i, 1);
      const c = t.c || G.hidden[t.k];
      delete G.hidden[t.k];
      giveCard(who, c);
      say(t.c ? `${name} หยิบ ${cardName(c)} จากกลางโต๊ะ` : `${name} หยิบไพ่คว่ำจากกลางโต๊ะ`);
      sfx("deal");
      break;
    }
    case "takeDiscard":
      if (!self || !G.discard.length) changed = false;
      else {
        const c = G.discard.pop();
        giveCard(who, c);
        say(`${name} หยิบ ${cardName(c)} จากกองทิ้ง`);
        sfx("deal");
      }
      break;
    default:
      changed = false;
  }
  if (changed) await commit();
  await remove(`live/${code}/req/${id}`).catch(() => {});
}

// host actions
function dealRound(n) {
  const ps = players();
  if (!ps.length) return toast("ยังไม่มีผู้เล่นในห้อง");
  if (!G.deck.length) return toast("กองจั่วหมดแล้ว");
  const all = n === 0;
  let given = 0;
  for (let r = 0; all || r < n; r++) {
    for (const p of ps) {
      if (!G.deck.length) break;
      giveCard(p.id, G.deck.pop());
      given++;
    }
    if (!G.deck.length) break;
  }
  const each = Math.floor(given / ps.length);
  say(all ? `แจกไพ่จนหมดกอง (${given} ใบ)` : given < n * ps.length ? `แจกได้ ${given} ใบ กองจั่วหมด` : `แจกคนละ ${each} ใบ`);
  sfx("shuffle");
  return commit();
}
$("dealBtn").onclick = () => run(() => dealRound(st().cfg?.deal ?? 5));
$("dealOne").onclick = () => run(() => dealRound(1));
document.querySelectorAll("[data-hstep]").forEach(
  (b) =>
    (b.onclick = () => {
      const cur = st().cfg?.deal ?? 5;
      patch(`live/${code}/state/cfg`, { deal: Math.max(0, Math.min(26, cur + +b.dataset.hstep)) });
    }),
);
$("hSelfDraw").onchange = (e) => patch(`live/${code}/state/cfg`, { selfDraw: e.target.checked });

function flip(up) {
  if (!G.deck.length) return toast("กองจั่วหมดแล้ว");
  const c = G.deck.pop();
  const k = rid();
  if (up) G.table.push({ k, c, by: "host" });
  else {
    G.table.push({ k, by: "host" });
    G.hidden[k] = c;
  }
  say(up ? `เปิด ${cardName(c)} กลางโต๊ะ` : "จั่ว 1 ใบลงกลางโต๊ะ");
  sfx("flip");
  return commit();
}
// host draws land face down; tap the card on the table to turn it over
$("deckPile").onclick = () => run(() => flip(false));
$("flipDown").onclick = () => run(() => flip(false));

// tap a face-down table card to turn it over, a face-up one to turn it back
$("table").onclick = (e) => {
  const el = e.target.closest("[data-k]");
  if (!el) return;
  run(() => {
    const t = G.table.find((x) => x.k === el.dataset.k);
    if (!t) return;
    if (t.c) {
      G.hidden[t.k] = t.c;
      delete t.c;
      say(t.by === "host" ? "คว่ำไพ่กลางโต๊ะ" : `คว่ำไพ่ของ${nameOf(t.by)}`);
    } else {
      t.c = G.hidden[t.k];
      delete G.hidden[t.k];
      say(t.by === "host" ? `เปิดไพ่กลางโต๊ะ: ${cardName(t.c)}` : `เปิดไพ่ของ${nameOf(t.by)}: ${cardName(t.c)}`);
    }
    sfx("flip");
    return commit();
  });
};

$("sweep").onclick = () =>
  run(() => {
    if (!G.table.length) return toast("กลางโต๊ะว่างอยู่แล้ว");
    for (const t of G.table) G.discard.push(t.c || G.hidden[t.k]);
    G.table = [];
    G.hidden = {};
    say("เก็บไพ่กลางโต๊ะลงกองทิ้ง");
    sfx("whoosh");
    return commit();
  });
$("recycle").onclick = () =>
  run(() => {
    if (!G.discard.length) return toast("กองทิ้งว่างอยู่");
    const n = G.discard.length;
    G.deck = shuffle([...G.discard, ...G.deck]);
    G.discard = [];
    say(`สับกองทิ้ง ${n} ใบกลับเข้ากองจั่ว`);
    sfx("shuffle");
    return commit();
  });
$("newRound").onclick = () => {
  if (!confirm("เก็บไพ่ทุกใบ (ในมือทุกคน กลางโต๊ะ กองทิ้ง) แล้วสับใหม่?")) return;
  run(async () => {
    const cfg = st().cfg || {};
    G.deck = shuffle(buildDeck(cfg.decks || 1, cfg.jokers));
    G.hands = {};
    G.hidden = {};
    G.table = [];
    G.discard = [];
    say(`เก็บไพ่ทั้งหมดแล้วสับใหม่ ${G.deck.length} ใบ`);
    sfx("shuffle");
    await patch(`live/${code}`, { faceup: null, "state/round": (st().round || 1) + 1 });
    room.faceup = null;
    return commit();
  });
};

// one seat
let seatId = null;
$("seats").onclick = (e) => {
  const el = e.target.closest("[data-seat-id]");
  if (!el) return;
  seatId = el.dataset.seatId;
  const n = st().cfg?.deal ?? 5;
  $("seatTitle").textContent = `${nameOf(seatId)} · ถือ ${handCount(seatId)} ใบ`;
  document.querySelector('[data-seat="dealN"]').hidden = !n;
  document.querySelector('[data-seat="dealN"]').textContent = `แจก ${n} ใบให้คนนี้`;
  $("seatModal").hidden = false;
};
$("seatClose").onclick = () => ($("seatModal").hidden = true);
$("seatModal").onclick = (e) => {
  if (e.target === $("seatModal")) $("seatModal").hidden = true;
  const b = e.target.closest("[data-seat]");
  if (!b || !seatId) return;
  const who = seatId;
  $("seatModal").hidden = true;
  const act = b.dataset.seat;
  if (act === "kick" && !confirm(`เอา ${nameOf(who)} ออกจากห้อง?`)) return;
  run(async () => {
    if (act === "deal1" || act === "dealN") {
      const n = act === "deal1" ? 1 : st().cfg?.deal ?? 5;
      let k = 0;
      while (k < n && G.deck.length) {
        giveCard(who, G.deck.pop());
        k++;
      }
      if (!k) return toast("กองจั่วหมดแล้ว");
      say(`แจก ${k} ใบให้ ${nameOf(who)}`);
      sfx("deal");
      return commit();
    }
    if (act === "kick") {
      const name = nameOf(who);
      G.discard.push(...handIds(G.hands[who]));
      delete G.hands[who];
      say(`${name} ออกจากห้อง`);
      await commit();
      await patch(`live/${code}`, { [`faceup/${who}`]: null, [`players/${who}`]: null });
    }
  });
};

$("copyLink").onclick = () => copyText(joinUrl(code));
function setBig(on) {
  document.body.classList.toggle("tl-big", on);
  document.body.classList.toggle("cd-big", on);
}
$("bigBtn").onclick = () => setBig(true);
$("exitBig").onclick = () => setBig(false);

$("endRoom").onclick = async () => {
  if (!confirm("ปิดห้องนี้? ผู้เล่นทุกคนจะหลุดจากห้อง")) return;
  const c = code;
  unwatch?.();
  await remove(`liveDeck/${c}`).catch(() => {});
  await patch(`live/${c}`, { faceup: null, req: null }).catch(() => {});
  for (const id of Object.keys(room?.players || {})) await remove(`live/${c}/players/${id}`).catch(() => {});
  await remove(`live/${c}/state`).catch(() => {});
  await remove(`live/${c}/meta`).catch(() => {});
  clearSession(KIND);
  code = role = room = G = null;
  setBig(false);
  setupScreen();
};

function logHTML(log) {
  return asArr(log)
    .slice()
    .reverse()
    .map((l, i) => `<li class="${i === 0 ? "new" : ""}">${esc(l.x)}</li>`)
    .join("");
}
function tableHTML(table, small) {
  const t = asArr(table);
  if (!t.length) return `<div class="cd-tableempty">${small ? "กลางโต๊ะว่าง" : "กลางโต๊ะ"}</div>`;
  return t
    .map((x) => {
      const fresh = !seenTable.has(x.k);
      seenTable.add(x.k);
      const by = x.by && x.by !== "host" ? `<span class="cd-by">${esc(nameOf(x.by))}</span>` : "";
      return `<div class="cd-tslot" data-k="${x.k}">${cardHTML(x.c, { cls: fresh ? "fly" : "" })}${by}</div>`;
    })
    .join("");
}

function renderHost() {
  if (role !== "host" || !G) return;
  const s = st();
  const cfg = s.cfg || {};
  const ps = players();
  $("deckN").textContent = G.deck.length;
  $("deckPile").innerHTML = stackHTML(G.deck.length);
  $("discardN").textContent = G.discard.length;
  $("discardPile").innerHTML = stackHTML(G.discard.length, G.discard[G.discard.length - 1]);
  $("table").innerHTML = tableHTML(G.table);
  $("tableHint").textContent = G.table.some((t) => !t.c)
    ? "แตะไพ่คว่ำเพื่อหงาย แตะอีกครั้งเพื่อคว่ำกลับ"
    : G.deck.length
      ? "แตะกองจั่วเพื่อจั่ว 1 ใบลงกลางโต๊ะ แล้วแตะไพ่เพื่อหงาย"
      : "";
  $("hDealN").textContent = dealLabel(cfg.deal ?? 5);
  $("dealBtn").textContent = cfg.deal === 0 ? "แจกจนหมดกอง" : `แจกทุกคน คนละ ${cfg.deal ?? 5} ใบ`;
  $("hSelfDraw").checked = !!cfg.selfDraw;
  const faceup = room.faceup || {};
  $("seats").innerHTML = ps.length
    ? ps
        .map((p) => {
          const n = handCount(p.id);
          const shown = handIds(G.hands[p.id]).filter((id) => faceup[p.id]?.[id]);
          const backs = Math.min(n - shown.length, 12);
          let fan = shown.map((id) => cardHTML(id, { cls: "mini" })).join("");
          for (let i = 0; i < backs; i++) fan += cardHTML(null, { cls: "mini" });
          return `<button class="cd-seat${p.online === false ? " off" : ""}" data-seat-id="${p.id}">
            <span class="cd-seatname">${p.online === false ? "⚪" : "🟢"} ${esc(p.name)}</span>
            <span class="cd-seatn">${n} ใบ${shown.length ? ` · โชว์ ${shown.length}` : ""}</span>
            <span class="cd-fan">${fan || '<i class="cd-nohand">ไม่มีไพ่</i>'}</span>
          </button>`;
        })
        .join("")
    : `<p class="tl-hint cd-wait">ให้ทุกคนสแกน QR หรือเปิด staygoch.com/tools/card-deck แล้วใส่รหัส <b>${code}</b></p>`;
  $("hostLog").innerHTML = logHTML(G.log);
}

// ---------------------------------------------------------------- player
let joined = false, myHand = [], handRaw = {}, unwatchHand = null, sel = new Set(), lastLog = 0;
let sortMode = store.get(SORT_KEY) || "draw";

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
  sel = new Set();
  show("player");
  $("meCode").textContent = c;
  unwatch?.();
  unwatchHand?.();
  unwatch = watchRoom(c, (v) => {
    room = v;
    if (!v?.meta) return closedRoom();
    const me = v.players?.[uid()];
    if (!me) return joined ? kicked() : undefined;
    joined = true;
    $("meName").textContent = me.name;
    renderPlayer();
  });
  unwatchHand = watch(`liveDeck/${c}/hands/${uid()}`, (h) => {
    const before = new Set(myHand);
    handRaw = h || {};
    myHand = handIds(handRaw);
    const added = myHand.filter((id) => !before.has(id));
    for (const id of [...sel]) if (!handRaw[id]) sel.delete(id);
    if (added.length && before.size + added.length > 0) {
      sfx("deal");
      buzz(20);
    }
    renderPlayer();
    renderHand(new Set(added));
  });
}

function sortedHand() {
  const h = [...myHand];
  if (sortMode === "rank") h.sort(byRank);
  else if (sortMode === "suit") h.sort(bySuit);
  return h;
}
const SORT_LABEL = { draw: "เรียง: ตามที่ได้", rank: "เรียง: ตามแต้ม", suit: "เรียง: ตามดอก" };

function renderHand(fresh = new Set()) {
  const faceup = room?.faceup?.[uid()] || {};
  const h = sortedHand();
  $("hand").innerHTML = h
    .map((id) =>
      cardHTML(id, {
        cls: `hc${sel.has(id) ? " sel" : ""}${faceup[id] ? " shown" : ""}${fresh.has(id) ? " fly" : ""}`,
        attrs: `data-id="${id}"`,
      }),
    )
    .join("");
  $("hand").style.setProperty("--n", h.length);
  $("handN").textContent = h.length;
  $("handEmpty").hidden = h.length > 0;
  $("sortBtn").textContent = SORT_LABEL[sortMode];
  const allShown = h.length && h.every((id) => faceup[id]);
  $("showAll").textContent = allShown ? "🙈 ซ่อนทั้งหมด" : "👁 โชว์ทั้งหมด";
  $("showAll").disabled = !h.length;
  renderSel();
}
function renderSel() {
  const faceup = room?.faceup?.[uid()] || {};
  $("selActs").hidden = !sel.size;
  $("drawBtn").hidden = !!sel.size;
  if (!sel.size) return;
  const allShown = [...sel].every((id) => faceup[id]);
  document.querySelector('[data-act="show"]').textContent = allShown ? "🙈 ซ่อน" : "👁 โชว์";
  document.querySelector('[data-act="play"]').textContent = `⬆ ลงโต๊ะ${sel.size > 1 ? ` ${sel.size} ใบ` : ""}`;
}

function renderPlayer() {
  if (role !== "player" || !room) return;
  const s = st();
  const self = !!s.cfg?.selfDraw;
  const deckN = s.deckN || 0;
  const discard = asArr(s.discard);
  $("pDeck").innerHTML = stackHTML(deckN) + `<b class="cd-badge">${deckN}</b>`;
  $("pDeck").disabled = !self || !deckN;
  $("pDiscard").innerHTML = stackHTML(discard.length, discard[discard.length - 1]) + `<b class="cd-badge">${discard.length}</b>`;
  $("pDiscard").disabled = !self || !discard.length;
  $("pTable").innerHTML = tableHTML(s.table, true);
  $("pTable").classList.toggle("can-take", self);
  $("drawBtn").disabled = !self || !deckN;
  $("drawBtn").textContent = !self ? "โฮสต์เป็นคนแจกไพ่" : deckN ? "จั่ว 1 ใบ" : "กองจั่วหมด";
  // everyone else: how many cards, and what they show
  const faceup = room.faceup || {};
  const others = players().filter((p) => p.id !== uid());
  $("pOthers").innerHTML = others
    .map((p) => {
      const shown = Object.keys(faceup[p.id] || {});
      const n = s.n?.[p.id] || 0;
      return `<div class="cd-other${p.online === false ? " off" : ""}">
        <span class="cd-oname">${esc(p.name)} <i>${n} ใบ</i></span>
        <span class="cd-ofan">${shown.map((id) => cardHTML(id, { cls: "mini" })).join("")}</span>
      </div>`;
    })
    .join("");
  const log = asArr(s.log);
  const last = log[log.length - 1];
  $("pLast").textContent = last ? last.x : "";
  if (last && last.t !== lastLog) {
    if (lastLog) $("pLast").classList.remove("pop"), void $("pLast").offsetWidth, $("pLast").classList.add("pop");
    lastLog = last.t;
  }
  renderHand();
}

async function ask(a, extra = {}) {
  try {
    await write(`live/${code}/req/${rid()}`, { uid: uid(), a, t: serverTime(), ...extra });
    return true;
  } catch {
    toast("ส่งไม่สำเร็จ ลองใหม่");
    return false;
  }
}

$("hand").onclick = (e) => {
  const el = e.target.closest("[data-id]");
  if (!el) return;
  const id = el.dataset.id;
  sel.has(id) ? sel.delete(id) : sel.add(id);
  el.classList.toggle("sel", sel.has(id));
  sfx("select");
  buzz(8);
  renderSel();
};
$("sortBtn").onclick = () => {
  sortMode = { draw: "rank", rank: "suit", suit: "draw" }[sortMode];
  store.set(SORT_KEY, sortMode);
  renderHand();
};
$("showAll").onclick = () => {
  const faceup = room?.faceup?.[uid()] || {};
  const allShown = myHand.length && myHand.every((id) => faceup[id]);
  setShown(myHand, !allShown);
};
function setShown(ids, on) {
  const up = {};
  for (const id of ids) up[id] = on ? true : null;
  patch(`live/${code}/faceup/${uid()}`, up).then(
    () => sfx(on ? "reveal" : "flip"),
    () => toast("ทำไม่สำเร็จ ลองใหม่"),
  );
}
$("drawBtn").onclick = async () => {
  $("drawBtn").disabled = true;
  await ask("draw");
  setTimeout(renderPlayer, 600);
};
$("pDeck").onclick = () => $("drawBtn").onclick();
$("pDiscard").onclick = () => ask("takeDiscard");
$("pTable").onclick = (e) => {
  const el = e.target.closest("[data-k]");
  if (!el || !st().cfg?.selfDraw) return;
  const t = asArr(st().table).find((x) => x.k === el.dataset.k);
  if (!t) return;
  if (confirm(t.c ? `หยิบ ${cardName(t.c)} จากกลางโต๊ะเข้ามือ?` : "หยิบไพ่คว่ำใบนี้เข้ามือ?")) ask("take", { c: t.k });
};

$("selActs").onclick = (e) => {
  const b = e.target.closest("[data-act]");
  if (!b || !sel.size) return;
  const ids = [...sel];
  const act = b.dataset.act;
  if (act === "show") {
    const faceup = room?.faceup?.[uid()] || {};
    setShown(ids, !ids.every((id) => faceup[id]));
    sel.clear();
    renderHand();
    return;
  }
  if (act === "give") return openGive(ids);
  sel.clear();
  // take them out of the hand right away; the host's write puts things right either way
  for (const id of ids) $("hand").querySelector(`[data-id="${id}"]`)?.classList.add("leaving");
  renderSel();
  ask(act, { c: ids.join(",") });
};

let giveIds = [];
function openGive(ids) {
  giveIds = ids;
  const others = players().filter((p) => p.id !== uid());
  if (!others.length) return toast("ยังไม่มีคนอื่นในห้อง");
  $("giveTitle").textContent = `ส่ง ${ids.length} ใบให้ใคร?`;
  $("giveList").innerHTML = others.map((p) => `<button class="sg-btn block" data-to="${p.id}">${esc(p.name)}</button>`).join("");
  $("giveModal").hidden = false;
}
$("giveClose").onclick = () => ($("giveModal").hidden = true);
$("giveModal").onclick = (e) => {
  if (e.target === $("giveModal")) return ($("giveModal").hidden = true);
  const b = e.target.closest("[data-to]");
  if (!b) return;
  $("giveModal").hidden = true;
  sel.clear();
  for (const id of giveIds) $("hand").querySelector(`[data-id="${id}"]`)?.classList.add("leaving");
  renderSel();
  ask("give", { c: giveIds.join(","), to: b.dataset.to });
};

function stopPlayer() {
  unwatch?.();
  unwatchHand?.();
  unwatchHand = null;
  myHand = [];
  sel.clear();
}
$("leaveBtn").onclick = () => {
  if (myHand.length && !confirm("ออกจากห้อง? ไพ่ในมือยังอยู่ ถ้ากลับเข้ามาด้วยเครื่องนี้จะได้คืน")) return;
  stopPlayer();
  leaveRoom(KIND, code);
  code = role = room = null;
  setupScreen();
};
function kicked() {
  stopPlayer();
  clearSession(KIND);
  code = role = room = null;
  toast("คุณถูกเอาออกจากห้อง");
  setupScreen();
}
function closedRoom() {
  const was = role;
  stopPlayer();
  clearSession(KIND);
  code = role = room = G = null;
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
  setupScreen();
})();
