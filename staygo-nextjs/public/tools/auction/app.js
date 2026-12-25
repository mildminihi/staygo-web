// Auction: the host gives everyone the same money, lists items, and opens them one at a time.
// Players bid from their phones; once someone bids, a countdown runs and resets on every new bid.
// When it runs out (or someone reaches the buy-now price) the highest bidder gets the item.
//
// live/{CODE}/state (host only): { phase: "lobby"|"done", budget, unit, cd (ms), items: {id: item},
//   cur: {id, start, step, buy} | null, open, spent: {uid: total} }
// live/{CODE}/high/{itemId} (players): { uid, amount, t } — the rules only accept a bid that beats the
//   current one by the step, fits the bidder's remaining money, and arrives before the countdown ends.
import {
  connect, createRoom, joinRoom, leaveRoom, watchRoom, roomMeta, normalizeCode,
  write, patch, remove, read, uid, now, serverTime, loadSession, clearSession, joinUrl, qrSvg,
  $, esc, toast, copyText,
} from "/assets/js/live-room.js";

const KIND = "auction";
const NAME_KEY = "staygo-live-name";
const SETTINGS_KEY = "staygo-auction-settings";
const GRACE = 350; // ms after the countdown before the host declares the winner

let code = null;
let role = null;
let room = null;
let unwatch = null;
let joined = false;

const show = (id) => {
  for (const s of ["start", "host", "player"]) $(s).hidden = s !== id;
  document.body.classList.toggle("au-playing", id === "player");
  $("loading").hidden = true;
};
const sfx = (n, a, g) => window.SFX?.play(n, a, g);
const t = (x) => window.STAYGO_I18N?.t(x) ?? x;
const S = () => room?.state || {};
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const money = (n) => `${fmt(n)} ${S().unit || ""}`.trim();
const intOrNull = (v) => {
  const n = Math.floor(Number(v));
  return v === "" || v == null || !Number.isFinite(n) ? null : n;
};

// ---------------------------------------------------------------- start
function startScreen(prefill) {
  show("start");
  try {
    $("nameInput").value = localStorage.getItem(NAME_KEY) || "";
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
    if (s) {
      $("budgetInput").value = s.budget;
      $("unitInput").value = s.unit;
      $("cdInput").value = String(s.cd);
    }
  } catch {}
  if (prefill) {
    $("codeInput").value = prefill;
    pick("player");
  }
}
function pick(which) {
  $("pickHost").classList.toggle("active", which === "host");
  $("pickPlayer").classList.toggle("active", which === "player");
  $("joinForm").hidden = which !== "player";
  $("hostForm").hidden = which !== "host";
}
$("pickHost").onclick = () => pick("host");
$("pickPlayer").onclick = () => pick("player");
$("codeInput").oninput = (e) => (e.target.value = normalizeCode(e.target.value));
$("createBtn").onclick = async () => {
  const budget = intOrNull($("budgetInput").value);
  if (!budget || budget < 1) return toast("ใส่จำนวนเงินที่ทุกคนจะได้");
  const unit = $("unitInput").value.trim().slice(0, 12);
  const cd = Math.min(60, Math.max(3, intOrNull($("cdInput").value) || 3));
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ budget, unit, cd }));
  } catch {}
  $("createBtn").disabled = true;
  try {
    const c = await createRoom(KIND);
    await patch(`live/${c}/state`, { phase: "lobby", budget, unit, cd: cd * 1000, open: false });
    enterHost(c);
  } catch (e) {
    toast(e.message);
  } finally {
    $("createBtn").disabled = false;
  }
};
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

// ---------------------------------------------------------------- shared
const playerList = () =>
  Object.entries(room?.players || {})
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
const nameOf = (id) => room?.players?.[id]?.name || "?";
const itemList = () =>
  Object.entries(S().items || {})
    .map(([id, it]) => ({ id, ...it }))
    .sort((a, b) => (a.o || 0) - (b.o || 0));
const left = (id) => (S().budget || 0) - (S().spent?.[id] || 0);
const wonBy = (id) => itemList().filter((it) => it.status === "sold" && it.winner === id);

/** Live view of the item on the block. */
function lot() {
  const st = S();
  const cur = st.cur;
  if (!cur) return null;
  const item = st.items?.[cur.id];
  if (!item) return null;
  const high = room.high?.[cur.id] || null;
  const tHigh = typeof high?.t === "number" ? high.t : now();
  const remain = high ? tHigh + (st.cd || 3000) - now() : null;
  const buyHit = !!(high && cur.buy && high.amount >= cur.buy);
  const status = item.status === "sold" || item.status === "unsold" ? item.status : !st.open ? "closed" : high && (remain <= 0 || buyHit) ? "ending" : "open";
  const minBid = high ? high.amount + cur.step : cur.start;
  return { cur, item, high, remain, buyHit, status, minBid };
}

function thumb(img, cls = "") {
  return img ? `<img class="au-thumb ${cls}" src="${esc(img)}" alt="" />` : `<span class="au-thumb au-thumb-empty ${cls}">🎁</span>`;
}
function priceNotes(it) {
  const bits = [];
  bits.push(it.start ? `เปิด ${money(it.start)}` : "ไม่มีราคาเปิด");
  if (it.step > 1) bits.push(`บิดครั้งละ ${money(it.step)}`);
  if (it.buy) bits.push(`ราคาปิด ${money(it.buy)}`);
  return bits.join(" · ");
}

/** Big item card used on the host stage and on phones. */
// 3D gavel on the "sold" banner: strikes once per lot, then rests
let S3 = null;
const struck = new Set();
function gavel(root, L) {
  const el = root.querySelector(".au-gavel");
  if (!el || !S3) return;
  const first = !struck.has(L.cur.id);
  struck.add(L.cur.id);
  if (S3.show(el, "gavel", 96, { view: "front", yaw: 0.2, ink: 0.016, ...(first ? { once: 0.6 } : {}) })) el.classList.add("is-3d");
}
import("/assets/js/fx3d/sprites.js").then((m) => (S3 = m)).catch((e) => console.warn("3D pictures unavailable", e));

function lotHTML(L, { big = false, me = null } = {}) {
  const { item, high, remain, status, cur } = L;
  const cd = S().cd || 3000;
  let banner = "";
  if (status === "sold" || status === "ending") {
    const w = status === "sold" ? item.winner : high.uid;
    const p = status === "sold" ? item.price : high.amount;
    const name = status === "sold" ? item.winnerName || nameOf(w) : nameOf(w);
    banner = `<div class="au-sold${w === me ? " me" : ""}"><span class="au-gavel">🔨</span> ขายแล้ว! <b data-i18n-skip>${esc(name)}</b> ได้ไปที่ <b class="tl-num">${money(p)}</b>${w === me ? "<br>🎉 ของคุณ!" : ""}</div>`;
  } else if (status === "unsold") {
    banner = `<div class="au-sold none">ไม่มีใครประมูลชิ้นนี้</div>`;
  } else if (status === "closed") {
    banner = `<div class="au-sold none">ปิดรับบิดแล้ว</div>`;
  }
  let timer = "";
  if (status === "open") {
    if (high) {
      const secs = Math.max(0, Math.ceil(remain / 1000));
      const pct = Math.max(0, Math.min(100, (remain / cd) * 100));
      timer = `<div class="au-timer${secs <= 1 ? " hot" : ""}"><span class="au-secs tl-num">${secs}</span><div class="au-bar"><i style="width:${pct}%"></i></div></div>`;
    } else {
      timer = `<div class="au-wait">⏳ ยังไม่มีใครบิด · นับถอยหลังเริ่มเมื่อมีคนบิดแรก</div>`;
    }
  }
  const priceLine = high
    ? `<div class="au-price tl-num">${money(high.amount)}</div><div class="au-leader">${high.uid === me ? "👑 คุณให้ราคาสูงสุด" : `สูงสุด: <b data-i18n-skip>${esc(nameOf(high.uid))}</b>`}</div>`
    : `<div class="au-price tl-num muted">${money(cur.start)}</div><div class="au-leader">ราคาเริ่มต้น</div>`;
  return `<div class="au-lot${big ? " big" : ""}">
    <div class="au-lot-img${item.img ? "" : " noimg"}">${item.img ? `<img src="${esc(item.img)}" alt="" />` : '<span>🎁</span>'}</div>
    <div class="au-lot-body">
      <h2 class="au-lot-name" data-i18n-skip>${esc(item.name)}</h2>
      <p class="tl-hint" style="margin:0">${priceNotes(item)}</p>
      ${status === "sold" || status === "unsold" || status === "ending" ? "" : priceLine}
      ${timer}${banner}
    </div>
  </div>`;
}

function summaryHTML(me = null) {
  const players = playerList()
    .map((p) => ({ ...p, items: wonBy(p.id), left: left(p.id) }))
    .sort((a, b) => b.items.length - a.items.length || b.left - a.left);
  // winners who left the room still appear
  const known = new Set(players.map((p) => p.id));
  for (const it of itemList())
    if (it.status === "sold" && !known.has(it.winner)) {
      known.add(it.winner);
      players.push({ id: it.winner, name: it.winnerName || "?", items: wonBy(it.winner), left: left(it.winner) });
    }
  const unsold = itemList().filter((it) => it.status !== "sold");
  const rows = players
    .map(
      (p) => `<li class="au-sum-row${p.id === me ? " me" : ""}">
        <div class="au-sum-head"><b data-i18n-skip>${esc(p.name)}</b>${p.id === me ? " <small>(คุณ)</small>" : ""}
          <span class="au-sum-left">เหลือ <b class="tl-num">${money(p.left)}</b></span></div>
        ${
          p.items.length
            ? `<div class="au-sum-items">${p.items
                .map((it) => `<span class="au-chip">${thumb(it.img, "sm")}<span data-i18n-skip>${esc(it.name)}</span> <b class="tl-num">${money(it.price)}</b></span>`)
                .join("")}</div><p class="tl-hint" style="margin:4px 0 0">ใช้ไป ${money(S().budget - p.left)}</p>`
            : '<p class="tl-hint" style="margin:4px 0 0">ไม่ได้ของสักชิ้น</p>'
        }
      </li>`,
    )
    .join("");
  return `<h2 class="au-sum-title">🏁 สรุปผลการประมูล</h2>
    <ul class="au-sum">${rows || '<li class="tl-hint">ยังไม่มีผู้ประมูล</li>'}</ul>
    ${unsold.length ? `<p class="tl-hint">ไม่มีคนซื้อ: <span data-i18n-skip>${unsold.map((it) => esc(it.name)).join(", ")}</span></p>` : ""}`;
}

// ---------------------------------------------------------------- host
let editing = null; // item id being edited, or "new"
let formImg = null;

async function enterHost(c) {
  code = c;
  role = "host";
  show("host");
  $("hostCode").textContent = c;
  $("qr").innerHTML = await qrSvg(joinUrl(c));
  unwatch?.();
  unwatch = watchRoom(c, (v) => {
    room = v;
    if (!v?.meta) return closedRoom();
    renderHost();
  });
  startTicker();
}

let seenPlayers = -1, lastHighSig = "", lastSecs = null, finalizing = null;
function renderHost() {
  const st = S();
  const players = playerList();
  if (players.length > seenPlayers && seenPlayers >= 0) sfx("join");
  seenPlayers = players.length;
  $("hostRules").textContent = `${t("ทุกคนได้")} ${money(st.budget)} · ${t("นับถอยหลัง")} ${(st.cd || 3000) / 1000} ${t("วินาที")}`;
  $("playerCount").textContent = `(${players.filter((p) => p.online).length}/${players.length})`;
  $("playerList").innerHTML = players.length
    ? players
        .map((p) => {
          const n = wonBy(p.id).length;
          return `<li><span class="tl-dot${p.online ? " on" : ""}"></span><span data-i18n-skip>${esc(p.name)}</span>
            <span class="au-pl-money tl-num">${money(left(p.id))}${n ? ` · 🎁${n}` : ""}</span>
            <button class="au-kick" data-kick="${p.id}" title="เอาออกจากห้อง" aria-label="เอาออกจากห้อง">✕</button></li>`;
        })
        .join("")
    : '<li class="tl-hint">ยังไม่มีใครเข้าห้อง</li>';

  const done = st.phase === "done";
  const L = lot();
  $("summary").hidden = !done;
  if (done) $("summary").innerHTML = summaryHTML();
  $("endAuction").hidden = done;
  $("reopenAuction").hidden = !done;
  $("itemsPanel").hidden = done || !!(L && (L.status === "open" || L.status === "ending"));
  $("stage").hidden = done || !L;
  renderStage(L);
  renderItems();
}

let stageSig = "";
function renderStage(L) {
  if (!L || S().phase === "done") return (stageSig = "");
  const sig = `${L.cur.id}-${L.high?.amount ?? ""}-${L.status}`;
  updateTimers(L);
  const full = `${sig}-${L.item.name}-${L.item.img?.length || 0}-${L.high?.uid || ""}`;
  if (full === stageSig) return;
  stageSig = full;
  if (sig !== lastHighSig) {
    if (lastHighSig) {
      if (L.status === "sold") sfx("fanfare");
      else if (L.status === "unsold") sfx("lose");
      else if (L.high && lastHighSig.startsWith(L.cur.id)) sfx("coin");
      else if (!L.high) sfx("go");
    }
    lastHighSig = sig;
  }
  const settled = L.status === "sold" || L.status === "unsold" || L.status === "closed";
  $("stage").innerHTML = `${lotHTML(L, { big: true })}
    <div class="tl-row tl-nobig au-stage-btns">
      ${
        settled
          ? `<button class="sg-btn blue" data-act="next">ชิ้นถัดไป →</button>`
          : L.high
            ? `<button class="sg-btn yellow" data-act="hammer">🔨 ขายเลยตอนนี้</button>`
            : `<button class="sg-btn" data-act="skip">ข้ามชิ้นนี้ (ไม่มีคนซื้อ)</button>`
      }
    </div>`;
  gavel($("stage"), L);
}

$("stage").onclick = async (e) => {
  const act = e.target.closest("[data-act]")?.dataset.act;
  if (!act) return;
  const L = lot();
  if (!L) return;
  if (act === "next") return patch(`live/${code}/state`, { cur: null, open: false });
  if (act === "hammer" && L.high) return finalize(L, true);
  if (act === "skip" && !L.high) return finalize(L, true);
};

/** Settles the item on the block: highest bidder wins, or nobody if there were no bids. */
async function finalize(L, force = false) {
  if (finalizing === L.cur.id) return;
  if (!force && L.status !== "ending") return;
  finalizing = L.cur.id;
  try {
    const st = S();
    const id = L.cur.id;
    // close bidding first so nothing slips in, then read the final high bid
    await write(`live/${code}/state/open`, false);
    const high = (await read(`live/${code}/high/${id}`)) || null;
    const up = {};
    if (high) {
      up[`items/${id}/status`] = "sold";
      up[`items/${id}/winner`] = high.uid;
      up[`items/${id}/winnerName`] = nameOf(high.uid);
      up[`items/${id}/price`] = high.amount;
      up[`spent/${high.uid}`] = (st.spent?.[high.uid] || 0) + high.amount;
    } else {
      up[`items/${id}/status`] = "unsold";
    }
    await patch(`live/${code}/state`, up);
  } catch (e) {
    toast("บันทึกผลไม่สำเร็จ ลองอีกครั้ง");
  } finally {
    finalizing = null;
  }
}

/** Moves the countdown number and bar without rebuilding the card (so taps on buttons are not lost). */
function updateTimers(L) {
  if (!L.high || L.status !== "open") return;
  const cd = S().cd || 3000;
  const secs = Math.max(0, Math.ceil(L.remain / 1000));
  const pct = Math.max(0, Math.min(100, (L.remain / cd) * 100));
  for (const el of document.querySelectorAll(".au-timer")) {
    el.classList.toggle("hot", secs <= 1);
    el.querySelector(".au-secs").textContent = secs;
    el.querySelector(".au-bar i").style.width = `${pct}%`;
  }
}

let ticker = null;
function startTicker() {
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (!room || S().phase === "done") return;
    const L = lot();
    if (!L) return (lastSecs = null);
    if (L.status === "open" && L.high) {
      const secs = Math.max(0, Math.ceil(L.remain / 1000));
      if (secs !== lastSecs && secs > 0 && secs <= 3) sfx(secs === 1 ? "count" : "tick");
      lastSecs = secs;
    }
    if (role === "host" && L.high && (L.buyHit || L.remain < -GRACE) && S().open) finalize({ ...L, status: "ending" });
    if (role === "host") renderStage(L);
    else renderPlayer();
  }, 200);
}

function renderItems() {
  const items = itemList();
  const L = lot();
  const busy = !!(L && (L.status === "open" || L.status === "ending"));
  $("itemCount").textContent = `(${items.length})`;
  $("itemList").innerHTML = items.length
    ? items
        .map((it) => {
          let st = "";
          if (it.status === "sold") st = `<span class="au-tag sold">🔨 <span data-i18n-skip>${esc(it.winnerName || nameOf(it.winner))}</span> · ${money(it.price)}</span>`;
          else if (it.status === "unsold") st = '<span class="au-tag none">ไม่มีคนซื้อ</span>';
          const waiting = !it.status;
          return `<li class="au-item${waiting ? "" : " done"}">
            ${thumb(it.img)}
            <div class="au-item-body"><b data-i18n-skip>${esc(it.name)}</b><small>${priceNotes(it)}</small>${st}</div>
            <div class="au-item-btns">
              ${waiting ? `<button class="sg-btn small blue" data-open="${it.id}" ${busy ? "disabled" : ""}>เปิดประมูล</button>` : `<button class="sg-btn small" data-reset="${it.id}" title="ประมูลชิ้นนี้ใหม่">↺</button>`}
              ${waiting ? `<button class="sg-btn small" data-edit="${it.id}" aria-label="แก้ไข">✏️</button>` : ""}
              <button class="sg-btn small" data-del="${it.id}" aria-label="ลบ">🗑️</button>
            </div></li>`;
        })
        .join("")
    : '<li class="tl-hint">ยังไม่มีของ กด "+ เพิ่มของ" เพื่อใส่ชิ้นแรก</li>';
}

$("itemList").onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const items = S().items || {};
  if (b.dataset.open) {
    const it = items[b.dataset.open];
    if (!it) return;
    const step = Math.max(1, it.step || 1);
    const start = it.start > 0 ? it.start : step;
    await remove(`live/${code}/high/${b.dataset.open}`).catch(() => {});
    await patch(`live/${code}/state`, { cur: { id: b.dataset.open, start, step, buy: it.buy || 0 }, open: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (b.dataset.edit) {
    openForm(b.dataset.edit);
  } else if (b.dataset.del) {
    const it = items[b.dataset.del];
    if (!it || !confirm(`${t("ลบ")} "${it.name}"?${it.status === "sold" ? `\n${t("เงินจะคืนให้คนที่ประมูลได้")}` : ""}`)) return;
    await refundAndClear(b.dataset.del, true);
  } else if (b.dataset.reset) {
    const it = items[b.dataset.reset];
    if (!it || !confirm(`${t("ประมูล")} "${it.name}" ${t("ใหม่อีกรอบ?")}${it.status === "sold" ? `\n${t("เงินจะคืนให้คนที่ประมูลได้")}` : ""}`)) return;
    await refundAndClear(b.dataset.reset, false);
  }
};

async function refundAndClear(id, del) {
  const st = S();
  const it = st.items?.[id];
  if (!it) return;
  const up = {};
  if (it.status === "sold" && it.winner) up[`spent/${it.winner}`] = Math.max(0, (st.spent?.[it.winner] || 0) - (it.price || 0));
  if (del) up[`items/${id}`] = null;
  else for (const k of ["status", "winner", "winnerName", "price"]) up[`items/${id}/${k}`] = null;
  if (st.cur?.id === id) {
    up.cur = null;
    up.open = false;
  }
  await patch(`live/${code}/state`, up);
  remove(`live/${code}/high/${id}`).catch(() => {});
}

$("playerList").onclick = async (e) => {
  const id = e.target.closest("[data-kick]")?.dataset.kick;
  if (!id || !confirm(`${t("เอา")} ${nameOf(id)} ${t("ออกจากห้อง?")}`)) return;
  await remove(`live/${code}/players/${id}`).catch(() => {});
};

// ---- item form
function openForm(id) {
  editing = id || "new";
  const it = id ? S().items?.[id] : null;
  $("fName").value = it?.name || "";
  $("fStart").value = it?.start || "";
  $("fStep").value = it?.step > 1 ? it.step : "";
  $("fBuy").value = it?.buy || "";
  setFormImg(it?.img || null);
  $("itemForm").hidden = false;
  $("addItemBtn").hidden = true;
  $("fName").focus();
}
function closeForm() {
  editing = null;
  setFormImg(null);
  $("fImg").value = "";
  $("itemForm").hidden = true;
  $("addItemBtn").hidden = false;
}
function setFormImg(src) {
  formImg = src;
  const p = $("fImgPreview");
  p.outerHTML = src ? `<img id="fImgPreview" class="au-thumb" src="${esc(src)}" alt="" />` : `<span id="fImgPreview" class="au-thumb au-thumb-empty">📷</span>`;
  $("fImgClear").hidden = !src;
}
$("addItemBtn").onclick = () => openForm(null);
$("fCancel").onclick = closeForm;
$("fImgClear").onclick = () => {
  $("fImg").value = "";
  setFormImg(null);
};
$("fImg").onchange = async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    setFormImg(await shrinkImage(file));
  } catch {
    toast("เปิดรูปนี้ไม่ได้ ลองรูปอื่น");
  }
};
/** Resizes a photo to a small JPEG data URL so it fits in the room data. */
function shrinkImage(file, max = 560) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let q = 0.75, out = c.toDataURL("image/jpeg", q);
      while (out.length > 90000 && q > 0.3) out = c.toDataURL("image/jpeg", (q -= 0.15));
      resolve(out);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}
$("itemForm").onsubmit = async (e) => {
  e.preventDefault();
  const name = $("fName").value.trim();
  if (!name) return toast("ใส่ชื่อของก่อน");
  const start = intOrNull($("fStart").value);
  const step = intOrNull($("fStep").value);
  const buy = intOrNull($("fBuy").value);
  const budget = S().budget || 0;
  if (start != null && start < 0) return toast("ราคาเปิดต้องไม่ติดลบ");
  if (step != null && step < 1) return toast("บิดขั้นต่ำต้องอย่างน้อย 1");
  if (start != null && start > budget) return toast("ราคาเปิดสูงกว่าเงินที่ทุกคนมี");
  if (buy != null && buy <= (start || 0)) return toast("ราคาปิดต้องสูงกว่าราคาเปิด");
  const it = { name, img: formImg || null, start: start || 0, step: step || 1, buy: buy || 0 };
  const id = editing === "new" ? Date.now().toString(36) : editing;
  const prev = S().items?.[id];
  it.o = prev?.o ?? Date.now();
  $("fSave").disabled = true;
  try {
    await write(`live/${code}/state/items/${id}`, it);
    closeForm();
    sfx("pop");
  } catch {
    toast("บันทึกไม่สำเร็จ รูปอาจใหญ่เกินไป");
  } finally {
    $("fSave").disabled = false;
  }
};

$("endAuction").onclick = async () => {
  if (!confirm("จบการประมูลและสรุปผล?")) return;
  const L = lot();
  if (L && (L.status === "open" || L.status === "ending")) await finalize(L, true);
  await patch(`live/${code}/state`, { phase: "done", cur: null, open: false });
  sfx("fanfare");
};
$("reopenAuction").onclick = () => patch(`live/${code}/state`, { phase: "lobby" });
$("copyLink").onclick = () => copyText(joinUrl(code));

function setBig(on) {
  document.body.classList.toggle("tl-big", on);
  $("exitBig").hidden = !on;
}
$("bigBtn").onclick = () => setBig(true);
$("exitBig").onclick = () => setBig(false);
document.addEventListener("keydown", (e) => e.key === "Escape" && setBig(false));

$("endRoom").onclick = async () => {
  if (!confirm("ปิดห้องนี้? ผู้ประมูลทุกคนจะหลุดจากห้อง")) return;
  const c = code;
  unwatch?.();
  clearInterval(ticker);
  for (const id of Object.keys(room?.players || {})) await remove(`live/${c}/players/${id}`).catch(() => {});
  await remove(`live/${c}/high`).catch(() => {});
  await remove(`live/${c}/state`).catch(() => {});
  await remove(`live/${c}/meta`).catch(() => {});
  clearSession(KIND);
  code = role = room = null;
  setBig(false);
  startScreen();
};

// ---------------------------------------------------------------- player
let pSig = "", pHighSig = "", bidding = false, custom = "";

function enterPlayer(c) {
  code = c;
  role = "player";
  joined = false;
  pSig = "";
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
  startTicker();
}

function renderPlayer() {
  if (!room) return;
  const st = S();
  const me = uid();
  const mine = left(me);
  $("meMoney").textContent = money(mine);
  const won = wonBy(me);
  $("pMine").hidden = !won.length || st.phase === "done";
  $("pMine").innerHTML = `<b>ของที่คุณได้ (${won.length})</b><div class="au-sum-items">${won
    .map((it) => `<span class="au-chip">${thumb(it.img, "sm")}<span data-i18n-skip>${esc(it.name)}</span> <b class="tl-num">${money(it.price)}</b></span>`)
    .join("")}</div>`;

  const box = $("pStage");
  if (st.phase === "done") {
    if (pSig !== "done") {
      pSig = "done";
      sfx("fanfare");
      box.innerHTML = `<div class="sg-panel tl-stack">${summaryHTML(me)}</div>`;
    }
    return;
  }
  const L = lot();
  if (!L) {
    const waiting = itemList().filter((it) => !it.status);
    const sig = `wait-${waiting.map((w) => w.id + w.name).join()}-${st.budget}`;
    if (sig === pSig) return;
    pSig = sig;
    box.innerHTML = `<div class="sg-panel tl-stack">
      <p class="au-bigwait">⏳ รอโฮสต์เปิดประมูลชิ้นถัดไป…</p>
      <p class="tl-hint" style="text-align:center;margin:0">ทุกคนได้ ${money(st.budget)} · นับถอยหลัง ${(st.cd || 3000) / 1000} วินาทีหลังบิดล่าสุด</p>
      ${
        waiting.length
          ? `<div><span class="tl-label">ของที่รอประมูล</span><ul class="au-items small">${waiting
              .map((it) => `<li class="au-item">${thumb(it.img)}<div class="au-item-body"><b data-i18n-skip>${esc(it.name)}</b><small>${priceNotes(it)}</small></div></li>`)
              .join("")}</ul></div>`
          : ""
      }
    </div>`;
    return;
  }

  // sounds for what changed
  const hs = `${L.cur.id}-${L.high?.amount ?? ""}-${L.status}`;
  if (hs !== pHighSig) {
    if (pHighSig) {
      if (L.status === "sold") sfx(L.item.winner === me ? "win" : "reveal");
      else if (L.high && L.high.uid !== me && pHighSig.startsWith(L.cur.id)) {
        sfx("notify");
        navigator.vibrate?.(40);
      } else if (!pHighSig.startsWith(L.cur.id)) sfx("go");
    }
    pHighSig = hs;
  }
  updateTimers(L);
  const sig = `${hs}-${L.high?.uid || ""}-${mine}-${bidding}`;
  if (sig === pSig) return;
  const el = document.getElementById("customBid");
  if (el) custom = el.value;
  const focused = document.activeElement?.id === "customBid";
  pSig = sig;

  let controls = "";
  if (L.status === "open") {
    const leading = L.high?.uid === me;
    const cap = L.cur.buy || Infinity;
    const steps = [1, 5, 10].map((k) => (L.high ? L.high.amount : L.cur.start - L.cur.step) + L.cur.step * k);
    const opts = [...new Set([L.minBid, ...steps.slice(1)].map((v) => Math.min(v, cap)))].filter((v) => v >= L.minBid);
    const canAfford = mine >= L.minBid;
    if (leading) controls = `<p class="au-note good">👑 คุณให้ราคาสูงสุดอยู่ รอดูว่าจะมีใครสู้ไหม</p>`;
    else if (!canAfford) controls = `<p class="au-note bad">เงินเหลือไม่พอบิดชิ้นนี้ (ต้องมีอย่างน้อย ${money(L.minBid)})</p>`;
    else
      controls = `<button class="sg-btn blue block au-bidbig" data-bid="${L.minBid}" ${bidding ? "disabled" : ""}>🔨 บิด ${money(L.minBid)}</button>
        <div class="au-quick">${opts
          .slice(1)
          .filter((v) => v <= mine)
          .map((v) => `<button class="sg-btn" data-bid="${v}" ${bidding ? "disabled" : ""}>${money(v)}</button>`)
          .join("")}
          ${L.cur.buy && L.cur.buy <= mine && !opts.includes(L.cur.buy) ? `<button class="sg-btn yellow" data-bid="${L.cur.buy}" ${bidding ? "disabled" : ""}>⚡ ซื้อทันที ${money(L.cur.buy)}</button>` : ""}
          ${!L.cur.buy && mine > L.minBid ? `<button class="sg-btn yellow" data-bid="${mine}" ${bidding ? "disabled" : ""}>💸 ทุ่มหมดตัว ${money(mine)}</button>` : ""}
        </div>
        <div class="au-custom"><input id="customBid" class="sg-input tl-num" type="number" inputmode="numeric" min="${L.minBid}" max="${Math.min(mine, cap)}" placeholder="ใส่ราคาเอง" value="${esc(custom)}" />
          <button class="sg-btn" data-bid="custom" ${bidding ? "disabled" : ""}>บิด</button></div>`;
  }
  box.innerHTML = `<div class="sg-panel">${lotHTML(L, { me })}</div>${controls ? `<div class="sg-panel tl-stack au-controls">${controls}</div>` : ""}`;
  gavel(box, L);
  if (focused) {
    const el = document.getElementById("customBid");
    el?.focus();
    el?.setSelectionRange?.(el.value.length, el.value.length);
  }
}

$("pStage").onclick = async (e) => {
  const b = e.target.closest("[data-bid]");
  if (!b || bidding) return;
  const L = lot();
  if (!L || L.status !== "open") return;
  let amount = b.dataset.bid === "custom" ? intOrNull($("customBid")?.value) : +b.dataset.bid;
  if (amount == null) return toast("ใส่ราคาที่จะบิด");
  if (L.cur.buy) amount = Math.min(amount, L.cur.buy);
  if (amount < L.minBid) return toast(`${t("ต้องบิดอย่างน้อย")} ${money(L.minBid)}`);
  if (amount > left(uid())) return toast("เงินไม่พอ");
  bidding = true;
  pSig = "";
  navigator.vibrate?.(30);
  try {
    await write(`live/${code}/high/${L.cur.id}`, { uid: uid(), amount, t: serverTime() });
    custom = "";
    sfx("coin");
  } catch {
    toast("ไม่ทัน! มีคนบิดสูงกว่า หรือหมดเวลาแล้ว");
    sfx("wrong");
  } finally {
    bidding = false;
    pSig = "";
    renderPlayer();
  }
};
$("pStage").onkeydown = (e) => {
  if (e.key === "Enter" && e.target.id === "customBid") $("pStage").querySelector('[data-bid="custom"]')?.click();
};

$("leaveBtn").onclick = () => {
  unwatch?.();
  clearInterval(ticker);
  leaveRoom(KIND, code);
  code = role = room = null;
  startScreen();
};
function kicked() {
  unwatch?.();
  clearInterval(ticker);
  clearSession(KIND);
  code = role = room = null;
  toast("คุณถูกเอาออกจากห้อง");
  startScreen();
}
function closedRoom() {
  unwatch?.();
  clearInterval(ticker);
  clearSession(KIND);
  const was = role;
  code = role = room = null;
  if (was) toast("ห้องนี้ปิดแล้ว");
  setBig(false);
  startScreen();
}

// ---------------------------------------------------------------- boot
(async function boot() {
  const joinCode = normalizeCode(new URLSearchParams(location.search).get("join"));
  try {
    await connect();
  } catch {
    $("loading").textContent = "เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า";
    return;
  }
  const s = loadSession(KIND);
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
  startScreen(joinCode.length === 4 ? joinCode : "");
})();
