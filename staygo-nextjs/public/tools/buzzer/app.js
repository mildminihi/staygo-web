// Buzzer: host screen shows the press order; each player's phone is a big button.
// Only the host listens to the whole room. Phones listen to the round state and their own data, so a
// press isn't broadcast to everyone; the host works out the order and publishes who was first
// (state/first) and each presser's rank (players/{uid}/rank).
import {
  connect, createRoom, joinRoom, leaveRoom, watchRoom, watch, roomMeta, normalizeCode,
  write, patch, remove, serverTime, uid, loadSession, clearSession, joinUrl, qrSvg,
  $, esc, toast, beep, copyText, sfx,
} from "/assets/js/live-room.js";

const KIND = "buzzer";
const NAME_KEY = "staygo-live-name";
let code = null;
let role = null;
let room = null;
let unwatch = null;
let lastCount = 0;
let seenPlayers = -1;
let playerSig = "";
let lastFirst = null; // host: uid of the first presser this round, to beep once
let joined = false;

const show = (id) => {
  for (const s of ["start", "host", "player"]) $(s).hidden = s !== id;
  $("loading").hidden = true;
};

// ---------------------------------------------------------------- start screen
function startScreen(prefill) {
  show("start");
  try {
    $("nameInput").value = localStorage.getItem(NAME_KEY) || "";
  } catch {}
  if (prefill) {
    $("codeInput").value = prefill;
    pick("player");
    $("nameInput").focus();
  }
}
function pick(which) {
  $("pickHost").classList.toggle("active", which === "host");
  $("pickPlayer").classList.toggle("active", which === "player");
  $("joinForm").hidden = which !== "player";
  $("createBtn").hidden = which !== "host";
}
$("pickHost").onclick = () => pick("host");
$("pickPlayer").onclick = () => pick("player");
$("codeInput").oninput = (e) => (e.target.value = normalizeCode(e.target.value));

$("createBtn").onclick = async () => {
  $("createBtn").disabled = true;
  try {
    enterHost(await createRoom(KIND));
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

// ---------------------------------------------------------------- host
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
    scheduleRender();
    schedulePublish();
  });
}

// Draws the first change at once, then at most every 100 ms, so a burst of presses is a few redraws.
// A timer rather than requestAnimationFrame: the sounds must still play when the tab is in the background.
const RENDER_MS = 100;
let renderTimer = null;
let lastRender = 0;
function scheduleRender() {
  renderTimer ||= setTimeout(() => {
    renderTimer = null;
    if (role !== "host" || !room?.meta) return;
    renderHost();
    lastRender = performance.now();
  }, Math.max(0, lastRender + RENDER_MS - performance.now()));
}
// Leaves the list alone when nothing in it changed (a press doesn't touch the player list).
const drawn = {};
function setHtml(id, html) {
  if (drawn[id] === html) return;
  drawn[id] = html;
  $(id).innerHTML = html;
}

// Batches a burst of presses into one write. Only what changed is sent, so the echo of our own write stops here.
let publishTimer = null;
function schedulePublish() {
  publishTimer ||= setTimeout(publishOrder, 40);
}
function stopPublish() {
  clearTimeout(publishTimer);
  publishTimer = null;
}
function publishOrder() {
  publishTimer = null;
  if (role !== "host" || !room?.state) return;
  const round = room.state.round;
  const order = pressOrder();
  const changes = {};
  order.forEach((b, i) => {
    const p = room.players?.[b.id];
    if (p && (p.rank?.round !== round || p.rank.n !== i + 1)) changes[`players/${b.id}/rank`] = { round, n: i + 1 };
  });
  if (order.length) {
    const name = room.players?.[order[0].id]?.name || "";
    const cur = room.state.first;
    if (cur?.round !== round || cur.name !== name) changes["state/first"] = { round, name };
  }
  if (Object.keys(changes).length) patch(`live/${code}`, changes).catch(() => {});
}

function sortedPlayers() {
  return Object.entries(room?.players || {})
    .map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

function pressOrder() {
  const round = room?.state?.round ?? 1;
  return Object.entries(room?.buzz?.[round] || {})
    .map(([id, b]) => ({ id, t: b.t }))
    .sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
}

function renderHost() {
  const players = sortedPlayers();
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]));
  const state = room.state || { round: 1, locked: false };
  $("roundNo").textContent = state.round;
  $("lockTag").hidden = !state.locked;
  $("lockBtn").innerHTML = state.locked ? "🔓 ปลดล็อก <small>(L)</small>" : "🔒 ล็อกปุ่ม <small>(L)</small>";
  $("playerCount").textContent = `(${players.filter((p) => p.online).length}/${players.length})`;
  setHtml("playerList", players.length
    ? players
        .map(
          (p) => `<li><span class="tl-dot${p.online ? " on" : ""}"></span><span class="bz-pname">${esc(p.name)}</span>
          <b class="tl-num">${p.score || 0}</b>
          <span class="bz-pbtns tl-nobig"><button data-score="${p.id}" data-d="1" aria-label="บวกแต้ม">+1</button><button data-score="${p.id}" data-d="-1" aria-label="ลบแต้ม">−1</button><button data-kick="${p.id}" aria-label="เอาออก">✕</button></span></li>`,
        )
        .join("")
    : '<li class="tl-hint">ยังไม่มีใครเข้าห้อง</li>');

  const order = pressOrder();
  const first = order[0];
  if (first && first.id !== lastFirst) sfx("buzz");
  else if (order.length > lastCount && lastCount > 0) sfx("tap");
  lastFirst = first?.id || null;
  lastCount = order.length;
  if (players.length > seenPlayers && seenPlayers >= 0) sfx("join");
  seenPlayers = players.length;
  $("buzzEmpty").hidden = order.length > 0;
  $("buzzEmpty").textContent = state.locked ? "ล็อกปุ่มอยู่ กด ปลดล็อก เพื่อเริ่ม" : "รอคนกด…";
  setHtml("buzzList", order
    .map(
      (b, i) => `<li class="${i === 0 ? "first" : ""}"><span class="bz-rank tl-num">${i + 1}</span>
        <span class="bz-bname">${esc(names[b.id] || "?")}</span>
        <span class="bz-delta tl-num">${i === 0 ? "ก่อนใคร!" : `+${((b.t - first.t) / 1000).toFixed(2)} วิ`}</span>
        ${i === 0 ? `<button class="sg-btn small yellow tl-nobig" data-score="${b.id}" data-d="1">+1 แต้ม</button>` : ""}</li>`,
    )
    .join(""));
}

$("host").addEventListener("click", (e) => {
  const s = e.target.closest("[data-score]");
  if (s) {
    const p = room?.players?.[s.dataset.score];
    if (p) write(`live/${code}/players/${s.dataset.score}/score`, Math.max(0, (p.score || 0) + +s.dataset.d));
    if (p) sfx(+s.dataset.d > 0 ? "point" : "minus");
  }
  const k = e.target.closest("[data-kick]");
  if (k && confirm(`เอา ${room?.players?.[k.dataset.kick]?.name || "ผู้เล่น"} ออกจากห้อง?`)) remove(`live/${code}/players/${k.dataset.kick}`);
});

async function nextRound() {
  const round = room?.state?.round ?? 1;
  sfx("whoosh");
  await patch(`live/${code}/state`, { round: round + 1, locked: false });
  remove(`live/${code}/buzz/${round}`).catch(() => {});
}
async function toggleLock() {
  sfx(room?.state?.locked ? "go" : "block");
  await patch(`live/${code}/state`, { locked: !room?.state?.locked });
}
$("nextRound").onclick = nextRound;
$("lockBtn").onclick = toggleLock;
$("copyLink").onclick = () => copyText(joinUrl(code));
document.addEventListener("keydown", (e) => {
  if (role !== "host" || e.target.closest("input, textarea")) return;
  if (e.key === "n" || e.key === "N") nextRound();
  if (e.key === "l" || e.key === "L") toggleLock();
  if (e.key === "Escape") setBig(false);
});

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
  stopPublish();
  for (const id of Object.keys(room?.players || {})) await remove(`live/${c}/players/${id}`).catch(() => {});
  await remove(`live/${c}/buzz`).catch(() => {});
  await remove(`live/${c}/state`).catch(() => {});
  await remove(`live/${c}/meta`).catch(() => {});
  clearSession(KIND);
  code = role = room = null;
  setBig(false);
  startScreen();
};

// ---------------------------------------------------------------- player
let mine; // my press this round: undefined = not loaded yet, null = not pressed

function enterPlayer(c) {
  code = c;
  role = "player";
  joined = false;
  room = {};
  mine = undefined;
  show("player");
  $("meCode").textContent = c;
  unwatch?.();
  let round = null;
  let offMine = null;
  let live = true;
  const base = `live/${c}`;
  // each callback can end the session, so later ones must not touch the page
  const on = (path, cb) => watch(path, (v) => live && cb(v));
  const offs = [
    on(`${base}/meta`, (v) => {
      if (!v) closedRoom();
    }),
    on(`${base}/state`, (v) => {
      room.state = v || { round: 1, locked: false };
      if (room.state.round !== round) {
        if (round !== null) mine = null;
        round = room.state.round;
        offMine?.();
        offMine = on(`${base}/buzz/${round}/${uid()}`, (b) => {
          mine = b;
          renderPlayer();
        });
      }
      renderPlayer();
    }),
    on(`${base}/players/${uid()}`, (v) => {
      room.me = v;
      if (v) joined = true;
      else if (joined) return kicked();
      renderPlayer();
    }),
  ];
  unwatch = () => {
    live = false;
    offMine?.();
    for (const off of offs) off();
  };
}

function renderPlayer() {
  const { state, me } = room;
  if (!state || !me || mine === undefined) return;
  const first = state.first?.round === state.round ? state.first : null;
  const myRank = mine && me.rank?.round === state.round ? me.rank.n : 0;
  const waiting = mine && !myRank; // pressed, the host hasn't sent the rank yet
  const sig = `${state.round}-${myRank}-${state.locked}`;
  if (sig !== playerSig) {
    if (myRank === 1 && playerSig && !playerSig.endsWith("-1-false") ) sfx("win");
    else if (!state.locked && !mine && playerSig && (playerSig.endsWith("true") || !playerSig.startsWith(state.round + "-"))) sfx("notify");
    playerSig = sig;
  }
  $("meName").textContent = me.name;
  $("meScore").textContent = me.score || 0;
  const btn = $("buzz");
  btn.disabled = state.locked || !!mine;
  btn.className = "bz-buzz" + (myRank === 1 ? " won" : mine ? " late" : state.locked ? " locked" : "");
  btn.textContent = myRank === 1 ? "อันดับ 1!" : myRank > 1 ? `อันดับ ${myRank}` : waiting ? "กดแล้ว" : state.locked ? "รอ…" : "กด!";
  $("buzzStatus").textContent =
    myRank === 1 ? "🎉 คุณกดก่อนใคร!" :
    myRank > 1 ? `คุณกดเป็นอันดับ ${myRank} · ${first?.name || ""} กดก่อน` :
    waiting ? "กดแล้ว รอผลจากจอโฮสต์" :
    state.locked ? "โฮสต์ล็อกปุ่มอยู่ รอเริ่มคำถาม" :
    first ? `${first.name || "มีคน"} กดไปแล้ว ยังกดต่อได้` : `รอบที่ ${state.round} · พร้อมแล้ว กดได้เลย!`;
}

async function press() {
  if (role !== "player" || $("buzz").disabled) return;
  const round = room?.state?.round ?? 1;
  $("buzz").disabled = true;
  navigator.vibrate?.(60);
  sfx("buzz");
  try {
    await write(`live/${code}/buzz/${round}/${uid()}`, { t: serverTime() });
  } catch {
    /* locked or already pressed — the next update re-renders the button */
  }
}
$("buzz").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  press();
});
document.addEventListener("keydown", (e) => {
  if (role === "player" && (e.key === " " || e.key === "Enter") && !e.target.closest("input")) {
    e.preventDefault();
    press();
  }
});

$("leaveBtn").onclick = () => {
  unwatch?.();
  leaveRoom(KIND, code);
  code = role = room = null;
  startScreen();
};

function kicked() {
  unwatch?.();
  clearSession(KIND);
  code = role = room = null;
  toast("คุณถูกเอาออกจากห้อง");
  startScreen();
}
function closedRoom() {
  unwatch?.();
  clearSession(KIND);
  const was = role;
  code = role = room = null;
  if (was) toast("ห้องนี้ปิดแล้ว");
  setBig(false);
  startScreen();
}

// ---------------------------------------------------------------- boot
(async function boot() {
  const params = new URLSearchParams(location.search);
  const joinCode = normalizeCode(params.get("join"));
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
