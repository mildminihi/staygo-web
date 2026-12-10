// ปิดไฟวาด! party mode: the host's big screen and every phone see the same picture for 3 s, then everyone
// draws it in the dark on their phone. When time is up the host scores every drawing (same scoring as solo)
// and the big screen turns the lights on: everyone's drawing slid onto the original with its % and a
// best / wildest award. Five pictures a game, easy to hard; highest total wins.
//
// Timing comes from shared server timestamps (state.roundStart + PEEK + drawMs), like วาดไว 15 วิ, so a
// slow host tab can't stall the phones. Drawings go to blind/{game}/{round}/{uid} as compact stroke text.
import {
  connect, createRoom, joinRoom, leaveRoom, watchRoom, roomMeta, normalizeCode,
  write, patch, remove, uid, now, loadSession, clearSession, joinUrl, qrSvg,
  $, esc, toast, copyText, sfx,
} from "/assets/js/live-room.js";

const BD = window.BD;
const KIND = "blind-draw";
const NAME_KEY = "staygo-live-name";
const SETTINGS_KEY = "staygo-blind-party";
const HISTORY_KEY = "staygo-blind-party-history";
const ROUNDS = 5;
const PEEK_MS = 3000;
const LEAD_MS = 3500;      // 3-2-1 before the first picture
const NEXT_LEAD_MS = 2500; // shorter breather between pictures
const GRACE_MS = 3000;     // wait this long after drawing ends for late uploads
const FADE_MS = 700;
const tt = (s) => (window.STAYGO_I18N ? window.STAYGO_I18N.t(s) : s);

let FB = null, code = null, role = null, room = null, unwatch = null, joined = false;

const show = (id) => {
  for (const s of ["start", "host", "player"]) $(s).hidden = s !== id;
  $("loading").hidden = true;
  document.body.classList.toggle("bdp-joined", id === "player");
};
const toggle = (ids, on) => ids.forEach((id) => ($(id).hidden = id !== on));
const secs = (ms) => Math.max(0, Math.ceil(ms / 1000));
const nameOf = (id) => room?.players?.[id]?.name || "ผู้เล่นที่ออกไปแล้ว";
const sortedPlayers = () =>
  Object.entries(room?.players || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

/** Where the game is right now, from the shared timestamps. */
function phaseOf(st, t = now()) {
  if (!st?.game) return { name: "lobby" };
  if (st.final) return { name: "final" };
  const r = st.r || 0, t0 = st.roundStart, pe = t0 + PEEK_MS, de = pe + (st.drawMs || 15000);
  if (t < t0) return { name: "count", r, left: t0 - t };
  if (t < pe) return { name: "peek", r, left: pe - t, frac: (pe - t) / PEEK_MS };
  if (t < de) return { name: "draw", r, left: de - t, frac: (de - t) / (st.drawMs || 15000) };
  if (!st.res?.[r]) return { name: "judge", r, since: t - de };
  return { name: "reveal", r };
}
const shapeOf = (st, r) => BD.shapeById(st.shapes[r]);
/** Totals over the rounds scored so far, best first. */
function standings(st) {
  const tot = {};
  for (const [r, res] of Object.entries(st.res || {})) {
    for (const [id, pct] of Object.entries(res || {})) if (id !== "_none") tot[id] = (tot[id] || 0) + (pct || 0);
    void r;
  }
  for (const id of Object.keys(st.ingame || {})) tot[id] = tot[id] || 0;
  const rows = Object.entries(tot).map(([id, total]) => ({ id, total, name: nameOf(id) }));
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "th"));
  rows.forEach((row) => (row.rank = 1 + rows.filter((x) => x.total > row.total).length));
  return rows;
}

// ---------------------------------------------------------------- start screen
function startScreen(prefill) {
  show("start");
  try { $("nameInput").value = localStorage.getItem(NAME_KEY) || ""; } catch {}
  if (prefill) { $("codeInput").value = prefill; pick("player"); $("nameInput").focus(); }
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
  try { enterHost(await createRoom(KIND)); } catch (e) { toast(e.message); } finally { $("createBtn").disabled = false; }
};
$("joinBtn").onclick = async () => {
  const c = normalizeCode($("codeInput").value), name = $("nameInput").value.trim();
  if (c.length !== 4) return toast("ใส่รหัสห้อง 4 ตัว");
  if (!name) return toast("ใส่ชื่อของคุณก่อน");
  try { localStorage.setItem(NAME_KEY, name); } catch {}
  $("joinBtn").disabled = true;
  try { await joinRoom(KIND, c, name); enterPlayer(c); } catch (e) { toast(e.message); } finally { $("joinBtn").disabled = false; }
};

// ================================================================ HOST
let shownKey = "", lastBeep = "", judging = "", seenPlayers = -1;
const scoreCache = new Map(); // `${game}/${r}/${uid}` -> { strokes, result }

async function enterHost(c) {
  code = c; role = "host"; shownKey = "";
  show("host");
  $("hostCode").textContent = c;
  $("qr").innerHTML = await qrSvg(joinUrl(c));
  unwatch?.();
  unwatch = watchRoom(c, (v) => {
    room = v;
    if (!v?.meta) return closedRoom();
    renderPlayers();
    hostTick(true);
  });
}

function renderPlayers() {
  const st = room.state || {}, ph = phaseOf(st), players = sortedPlayers();
  const sub = st.game ? room.blind?.[st.game]?.[st.r || 0] || {} : {};
  const tot = Object.fromEntries(standings(st).map((r) => [r.id, r.total]));
  $("playerCount").textContent = `(${players.filter((p) => p.online).length}/${players.length})`;
  if (players.length > seenPlayers && seenPlayers >= 0) sfx("join");
  seenPlayers = players.length;
  $("playerList").innerHTML = players.length
    ? players.map((p) => {
        let tag = "";
        if (ph.name === "draw" || ph.name === "judge") tag = sub[p.id] != null ? "✅" : st.ingame?.[p.id] ? "✏️" : "–";
        else if (st.game) tag = tot[p.id] ?? "–";
        return `<li><span class="tl-dot${p.online ? " on" : ""}"></span><span class="bdp-pname">${esc(p.name)}</span><b class="tl-num">${tag}</b>
          <button class="bdp-kick tl-nobig" data-kick="${p.id}" aria-label="เอาออก">✕</button></li>`;
      }).join("")
    : `<li class="tl-hint">${tt("ยังไม่มีใครเข้าห้อง")}</li>`;
}

function hostTick(fromWatch) {
  if (role !== "host" || !room) return;
  const st = room.state || {}, ph = phaseOf(st);
  const key = ph.name + (ph.r ?? "") + (st.game || "");
  if (key !== shownKey) {
    shownKey = key;
    toggle(["hLobby", "hCount", "hPlay", "hReveal", "hFinal"], {
      lobby: "hLobby", count: "hCount", peek: "hPlay", draw: "hPlay", judge: "hPlay", reveal: "hReveal", final: "hFinal",
    }[ph.name]);
    $("againBtn").hidden = !["final", "reveal"].includes(ph.name) || (ph.name === "reveal" && (st.r || 0) < ROUNDS - 1);
    $("stopBtn").hidden = ["lobby", "final"].includes(ph.name);
    if (ph.name === "peek") {
      const sh = shapeOf(st, ph.r);
      $("hRound").textContent = ph.r + 1;
      $("hLevel").textContent = tt(BD.LV_NAME[sh.lv]);
      $("hPrompt").textContent = tt(sh.n);
      sfx("reveal");
    }
    if (ph.name === "draw") { $("hPrompt").textContent = tt("ไฟดับแล้ว! วาดเลย"); sfx("drain"); }
    if (ph.name === "judge") { $("hPrompt").textContent = tt("กำลังเปิดไฟ…"); sfx("drumroll"); }
    if (ph.name === "count") $("hCountTitle").textContent = ph.r ? tt("ภาพต่อไป!") : tt("เตรียมตัว!");
    if (ph.name === "reveal") renderReveal(st, ph.r);
    if (ph.name === "final") renderFinal(st);
    renderPlayers();
  }
  if (ph.name === "count") {
    const n = Math.min(3, secs(ph.left));
    $("hCountNum").textContent = n;
    if (lastBeep !== "c" + n) sfx("count");
    lastBeep = "c" + n;
  } else if (ph.name === "peek" || ph.name === "draw" || ph.name === "judge") {
    $("hBar").style.width = `${(ph.frac ?? 0) * 100}%`;
    const s = ph.name === "draw" ? secs(ph.left) : ph.name === "peek" ? secs(ph.left) : "";
    $("hBig").textContent = ph.name === "draw" ? s : ph.name === "peek" ? s : "💡";
    if (ph.name === "draw" && s <= 3 && lastBeep !== `d${ph.r}-${s}`) sfx("tick");
    if (ph.name === "draw") lastBeep = `d${ph.r}-${s}`;
    drawHostCanvas(st, ph);
    const inGame = Object.keys(st.ingame || {});
    const sub = room.blind?.[st.game]?.[ph.r] || {};
    $("hSent").textContent = ph.name === "peek" ? tt("จำไว้ให้ดี!") : `${tt("ส่งภาพแล้ว")} ${inGame.filter((id) => sub[id] != null).length}/${inGame.length}`;
    if (ph.name === "judge") maybeJudge(st, ph);
  }
  if (fromWatch && ph.name === "judge") maybeJudge(st, ph);
}

function sizeCanvas(cv) {
  const w = cv.clientWidth;
  if (!w) return 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5), px = Math.round(w * dpr);
  if (cv.width !== px) { cv.width = cv.height = px; }
  return px;
}
function drawHostCanvas(st, ph) {
  const cv = $("hCanvas"), px = sizeCanvas(cv);
  if (!px) return;
  const c = cv.getContext("2d"), k = px / 100;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  cv.classList.toggle("dark", ph.name !== "peek");
  if (ph.name === "peek") { c.setTransform(k, 0, 0, k, 0, 0); BD.drawShape(c, shapeOf(st, ph.r)); }
}

/** Once everyone in the round has sent a drawing (or the grace time is over), score them all. */
function maybeJudge(st, ph) {
  const r = ph.r, tag = `${st.game}/${r}`;
  if (judging === tag || st.res?.[r]) return;
  const sub = room.blind?.[st.game]?.[r] || {};
  const waiting = Object.keys(st.ingame || {}).filter((id) => room.players?.[id]?.online && sub[id] == null);
  if (waiting.length && ph.since < GRACE_MS) return;
  judging = tag;
  const res = {};
  for (const id of new Set([...Object.keys(st.ingame || {}), ...Object.keys(sub)])) res[id] = scored(st, r, id).result.pct;
  if (!Object.keys(res).length) res._none = 0;
  patch(`live/${code}/state/res`, { [r]: res }).catch(() => (judging = ""));
}
function scored(st, r, id) {
  const k = `${st.game}/${r}/${id}`;
  let v = scoreCache.get(k);
  const raw = room.blind?.[st.game]?.[r]?.[id];
  if (!v || v.raw !== raw) {
    const strokes = BD.decodeStrokes(raw);
    v = { raw, strokes, result: BD.scoreDrawing(shapeOf(st, r), strokes) };
    scoreCache.set(k, v);
  }
  return v;
}

let revealAnim = 0;
function renderReveal(st, r) {
  const sh = shapeOf(st, r), res = st.res?.[r] || {};
  $("hRevRound").textContent = `${tt("ภาพที่")} ${r + 1}/${ROUNDS} · ${tt(BD.LV_NAME[sh.lv])}`;
  $("hRevName").textContent = tt(sh.n);
  $("nextBtn").textContent = r < ROUNDS - 1 ? tt("ภาพถัดไป ▶") : tt("ดูผลรวม 🏁");
  const rows = Object.entries(res).filter(([id]) => id !== "_none").sort((a, b) => b[1] - a[1]);
  const drew = rows.filter(([id]) => scored(st, r, id).strokes.length);
  const best = drew.length ? drew[0][0] : null, worst = drew.length > 1 ? drew[drew.length - 1][0] : null;
  $("hGrid").innerHTML = rows.length
    ? rows.map(([id, pct]) => `<figure class="bdp-card${id === best ? " best" : ""}${id === worst ? " worst" : ""}">
        <canvas data-id="${id}"></canvas>
        <figcaption><span class="bdp-cname">${esc(nameOf(id))}</span><b class="tl-num">${scored(st, r, id).strokes.length ? pct + "%" : "–"}</b></figcaption>
        ${id === best ? `<i class="bdp-award">🏆 ${tt("เหมือนสุด")}</i>` : id === worst ? `<i class="bdp-award">🤪 ${tt("เพี้ยนสุด")}</i>` : ""}
      </figure>`).join("")
    : `<p class="tl-hint">${tt("ไม่มีใครส่งภาพรอบนี้")}</p>`;
  sfx("fanfare");
  const t0 = performance.now(), id = ++revealAnim;
  const step = () => {
    if (id !== revealAnim) return;
    const e = Math.min(1, Math.max(0, (performance.now() - t0 - 600) / 900)), ease = e * e * (3 - 2 * e);
    document.querySelectorAll("#hGrid canvas").forEach((cv) => {
      const px = sizeCanvas(cv);
      if (!px) return;
      const c = cv.getContext("2d"), k = px / 100, v = scored(st, r, cv.dataset.id);
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, px, px); c.setTransform(k, 0, 0, k, 0, 0);
      BD.drawCompare(c, sh, v.strokes, v.result.tf ? v.result : null, ease, 2.6);
    });
    if (e < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderFinal(st) {
  const rows = standings(st);
  $("hBoard").innerHTML = rows.length
    ? rows.map((r) => `<li class="${r.rank === 1 ? "first" : ""}"><span class="bdp-rank">${r.rank === 1 ? "👑" : r.rank}</span><span class="bdp-cname">${esc(r.name)}</span><b class="tl-num">${r.total}</b></li>`).join("")
    : `<li class="tl-hint">${tt("ไม่มีผู้เล่น")}</li>`;
  // the single closest and wildest drawings of the whole game
  let hi = null, lo = null;
  for (const [r, res] of Object.entries(st.res || {})) for (const [id, pct] of Object.entries(res || {})) {
    if (id === "_none" || !scored(st, +r, id).strokes.length) continue;
    if (!hi || pct > hi.pct) hi = { r: +r, id, pct };
    if (!lo || pct < lo.pct) lo = { r: +r, id, pct };
  }
  const award = (a, title) => (a ? `<figure class="bdp-card"><canvas data-r="${a.r}" data-id="${a.id}"></canvas>
      <figcaption><span class="bdp-cname">${esc(nameOf(a.id))}<small>${esc(tt(shapeOf(st, a.r).n))}</small></span><b class="tl-num">${a.pct}%</b></figcaption>
      <i class="bdp-award">${title}</i></figure>` : "");
  $("hAwards").innerHTML = award(hi, `🏆 ${tt("เหมือนสุดของเกม")}`) + (lo && hi && (lo.id !== hi.id || lo.r !== hi.r) ? award(lo, `🤪 ${tt("เพี้ยนสุดของเกม")}`) : "");
  requestAnimationFrame(() => document.querySelectorAll("#hAwards canvas").forEach((cv) => {
    const px = sizeCanvas(cv);
    if (!px) return;
    const r = +cv.dataset.r, v = scored(st, r, cv.dataset.id), c = cv.getContext("2d"), k = px / 100;
    c.setTransform(k, 0, 0, k, 0, 0);
    BD.drawCompare(c, shapeOf(st, r), v.strokes, v.result.tf ? v.result : null, 1, 2.6);
  }));
  sfx("win");
}

// ---- host controls
try {
  const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  if (s.secs) $("drawSecs").value = String(s.secs);
  if (s.mode) $("modeSel").value = s.mode;
} catch {}
if (!$("drawSecs").value) $("drawSecs").value = "15";
if (!$("modeSel").value) $("modeSel").value = "dark";
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ secs: +$("drawSecs").value, mode: $("modeSel").value })); } catch {} };
$("drawSecs").onchange = saveSettings;
$("modeSel").onchange = saveSettings;

const onlineIds = () => sortedPlayers().filter((p) => p.online).map((p) => p.id);
async function startGame() {
  const ids = onlineIds();
  if (!ids.length) return toast(tt("ยังไม่มีผู้เล่นในห้อง"));
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch {}
  const shapes = BD.pickSet(ROUNDS, recent);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify([...shapes, ...recent].slice(0, 20))); } catch {}
  judging = "";
  await remove(`live/${code}/blind`).catch(() => {});
  await write(`live/${code}/state`, {
    round: 1, locked: false, game: Date.now().toString(36), n: ROUNDS, shapes, mode: $("modeSel").value,
    drawMs: +$("drawSecs").value * 1000, r: 0, roundStart: now() + LEAD_MS, final: false,
    ingame: Object.fromEntries(ids.map((id) => [id, true])),
  });
}
$("startBtn").onclick = startGame;
$("againBtn").onclick = startGame;
$("nextBtn").onclick = () => {
  const st = room?.state;
  if (!st?.game) return;
  const r = st.r || 0;
  if (r >= ROUNDS - 1) return patch(`live/${code}/state`, { final: true });
  // anyone who joined during the last picture plays from this one
  const ingame = { ...(st.ingame || {}) };
  for (const id of onlineIds()) ingame[id] = true;
  patch(`live/${code}/state`, { r: r + 1, roundStart: now() + NEXT_LEAD_MS, ingame });
};
$("stopBtn").onclick = () => {
  if (confirm(tt("หยุดเกมนี้แล้วกลับไปหน้ารอ?"))) write(`live/${code}/state`, { round: 1, locked: false });
};
$("host").addEventListener("click", (e) => {
  const k = e.target.closest("[data-kick]");
  if (k && confirm(`${tt("เอาออกจากห้อง:")} ${room?.players?.[k.dataset.kick]?.name || ""}?`)) remove(`live/${code}/players/${k.dataset.kick}`);
});
$("copyLink").onclick = () => copyText(joinUrl(code));
function setBig(on) { document.body.classList.toggle("tl-big", on); $("exitBig").hidden = !on; }
$("bigBtn").onclick = () => setBig(true);
$("exitBig").onclick = () => setBig(false);
document.addEventListener("keydown", (e) => { if (role === "host" && e.key === "Escape") setBig(false); });
$("endRoom").onclick = async () => {
  if (!confirm(tt("ปิดห้องนี้? ผู้เล่นทุกคนจะหลุดจากห้อง"))) return;
  const c = code;
  unwatch?.();
  for (const id of Object.keys(room?.players || {})) await remove(`live/${c}/players/${id}`).catch(() => {});
  for (const p of ["blind", "state", "meta"]) await remove(`live/${c}/${p}`).catch(() => {});
  clearSession(KIND);
  code = role = room = null;
  setBig(false);
  startScreen();
};

// ================================================================ PLAYER
// P: this phone's drawing for the current picture
let P = null, pShown = "", pLastBeep = "";
const fadeTrail = [];

function enterPlayer(c) {
  code = c; role = "player"; joined = false; pShown = ""; P = null;
  show("player");
  $("meCode").textContent = c;
  unwatch?.();
  const { m, db } = FB, v = {}, loaded = {};
  // players skip the drawings branch: they only need their own strokes, which stay in memory
  const offs = ["meta", "state", "players"].map((k) => m.onValue(m.ref(db, `live/${c}/${k}`), (s) => {
    v[k] = s.val(); loaded[k] = true;
    room = v;
    if (loaded.meta && !v.meta) return closedRoom();
    if (!loaded.players) return;
    const me = v.players?.[uid()];
    if (!me) { if (joined) kicked(); return; }
    joined = true;
    $("meName").textContent = me.name;
    playerTick();
  }));
  unwatch = () => offs.forEach((off) => off());
}

function playerTick() {
  if (role !== "player" || !room || !joined) return;
  const st = room.state || {}, ph = phaseOf(st), inGame = !!st.ingame?.[uid()];
  const key = ph.name + (ph.r ?? "") + (st.game || "") + (inGame ? "i" : "");
  if (st.game && (!P || P.game !== st.game || P.r !== (st.r || 0))) {
    P = { game: st.game, r: st.r || 0, strokes: [], cur: null, sent: false, result: null };
    fadeTrail.length = 0;
  }
  if (key !== pShown) {
    pShown = key;
    const playing = inGame && ["count", "peek", "draw", "judge", "reveal"].includes(ph.name);
    $("pWait").hidden = playing;
    $("pPlay").hidden = !playing;
    document.body.classList.toggle("bdp-ingame", playing);
    if (!playing) renderWait(st, ph, inGame);
    else enterPhase(st, ph);
  }
  if (!P || $("pPlay").hidden) return;
  if (ph.name === "count") {
    const n = Math.min(3, secs(ph.left));
    $("pOverlay").textContent = n;
    if (pLastBeep !== "c" + n) sfx("count");
    pLastBeep = "c" + n;
    $("pBar").style.width = "100%";
  } else if (ph.name === "peek" || ph.name === "draw") {
    $("pBar").style.width = `${ph.frac * 100}%`;
    const s = secs(ph.left);
    if (ph.name === "draw" && s <= 3 && pLastBeep !== `d${ph.r}-${s}`) { sfx("tick"); pLastBeep = `d${ph.r}-${s}`; }
    if (ph.name === "peek") $("pOverlay").textContent = s;
  } else if (ph.name === "judge" && !P.sent) submit();
  renderPhone(st, ph);
}

function renderWait(st, ph, inGame) {
  let icon = "🔦", title = tt("เข้าห้องแล้ว!"), hint = tt("รอโฮสต์กดเริ่มเกม");
  if (ph.name === "final") {
    const rows = standings(st), me = rows.find((r) => r.id === uid());
    icon = me?.rank === 1 ? "👑" : "🏁";
    title = me ? `${tt("จบเกม! อันดับ")} ${me.rank}/${rows.length}` : tt("จบเกมแล้ว");
    hint = me ? `${tt("รวม 5 ภาพ")} ${me.total} ${tt("แต้ม")} · ${tt("รอโฮสต์เริ่มเกมใหม่")}` : tt("รอโฮสต์เริ่มเกมใหม่");
    sfx(me?.rank === 1 ? "win" : "fanfare");
  } else if (st.game && !inGame) {
    icon = "⏳"; title = tt("เกมกำลังเล่นอยู่"); hint = tt("รอภาพถัดไป แล้วจะได้เข้าร่วม");
  }
  $("pWaitIcon").textContent = icon;
  $("pWaitTitle").textContent = title;
  $("pWaitHint").textContent = hint;
}

function enterPhase(st, ph) {
  const sh = shapeOf(st, ph.r), stage = $("pStage");
  stage.classList.toggle("dark", ph.name === "draw");
  $("pScoreBox").hidden = ph.name !== "reveal";
  $("pDone").hidden = ph.name !== "draw" || P.sent;
  $("pInfo").textContent = "";
  $("pOverlay").className = "";
  if (ph.name === "judge" || ph.name === "reveal") $("pBar").style.width = "0%";
  if (ph.name === "count") {
    $("pPhase").textContent = `${tt("ภาพที่")} ${ph.r + 1}/${ROUNDS}`;
    $("pPrompt").textContent = tt("เตรียมตัว!");
  } else if (ph.name === "peek") {
    $("pPhase").textContent = `${tt("ภาพที่")} ${ph.r + 1}/${ROUNDS} · ${tt("จำภาพนี้ไว้!")}`;
    $("pPrompt").textContent = tt(sh.n);
    sfx("reveal");
  } else if (ph.name === "draw") {
    $("pPhase").textContent = tt("ไฟดับแล้ว! วาดตามความจำ");
    $("pOverlay").textContent = tt("ปิดไฟ! วาดเลย");
    $("pOverlay").className = "fadeout";
    sfx("drain");
  } else if (ph.name === "judge") {
    $("pPhase").textContent = tt("ส่งภาพแล้ว");
    $("pPrompt").textContent = tt("รอเปิดไฟบนจอใหญ่…");
    $("pOverlay").textContent = "💡";
  } else if (ph.name === "reveal") {
    P.result = P.result || BD.scoreDrawing(sh, P.strokes);
    P.revealAt = performance.now();
    const res = st.res?.[ph.r] || {}, pct = res[uid()] ?? P.result.pct;
    const order = Object.entries(res).filter(([id]) => id !== "_none").sort((a, b) => b[1] - a[1]);
    const rank = 1 + order.filter(([, p]) => p > pct).length;
    const me = standings(st).find((r) => r.id === uid());
    $("pPhase").textContent = `${tt("เปิดไฟ!")} · ${tt(sh.n)}`;
    $("pPrompt").textContent = `${tt("อันดับ")} ${rank}/${order.length}`;
    $("pPct").textContent = `${pct}%`;
    $("pRank").textContent = tt(BD.rankOf(pct));
    $("pInfo").textContent = me ? `${tt("คะแนนรวม")} ${me.total} ${tt("แต้ม")} · ${tt("ดูภาพของทุกคนบนจอใหญ่")}` : "";
    $("pOverlay").textContent = "";
    sfx(pct >= 65 ? "fanfare" : pct >= 35 ? "correct" : "wrong");
  }
}

function renderPhone(st, ph) {
  const cv = $("pCanvas"), px = sizeCanvas(cv);
  if (!px) return;
  const c = cv.getContext("2d"), k = px / 100;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, px, px);
  c.setTransform(k, 0, 0, k, 0, 0);
  if (ph.name === "peek") BD.drawShape(c, shapeOf(st, ph.r));
  else if (ph.name === "draw" && st.mode === "fade") {
    const t = performance.now();
    c.lineCap = "round"; c.lineWidth = 2;
    for (const f of fadeTrail) {
      const a = 1 - (t - f.t) / FADE_MS;
      if (a <= 0) continue;
      c.strokeStyle = `rgba(255,236,170,${a})`;
      c.beginPath(); c.moveTo(f.a[0], f.a[1]); c.lineTo(f.b[0], f.b[1]); c.stroke();
    }
  } else if (ph.name === "reveal" && P?.result) {
    const e = Math.min(1, Math.max(0, (performance.now() - (P.revealAt || 0) - 400) / 800));
    BD.drawCompare(c, shapeOf(st, ph.r), P.strokes, P.result.tf ? P.result : null, e * e * (3 - 2 * e));
  }
}

function submit() {
  if (!P || P.sent) return;
  if (P.cur) { P.strokes.push(P.cur); P.cur = null; }
  P.sent = true;
  $("pDone").hidden = true;
  const st = room.state;
  write(`live/${code}/blind/${st.game}/${P.r}/${uid()}`, BD.encodeStrokes(P.strokes, 1000) || "-")
    .then(() => sfx("pop"))
    .catch(() => toast(tt("ส่งภาพไม่ทัน")));
  if (phaseOf(st).name === "draw") {
    $("pInfo").textContent = tt("ส่งภาพแล้ว รอเพื่อนวาดเสร็จ…");
    $("pStage").classList.remove("dark");
  }
}
$("pDone").onclick = submit;

// drawing input (only counts while the lights are off)
const toUnits = (e) => { const r = $("pCanvas").getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]; };
const canDraw = () => role === "player" && P && !P.sent && phaseOf(room?.state).name === "draw";
$("pCanvas").addEventListener("pointerdown", (e) => {
  if (!canDraw()) return;
  e.preventDefault();
  try { $("pCanvas").setPointerCapture(e.pointerId); } catch {}
  P.cur = [toUnits(e)];
});
$("pCanvas").addEventListener("pointermove", (e) => {
  if (!canDraw() || !P.cur) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
  for (const ev of evs.length ? evs : [e]) {
    const p = toUnits(ev), q = P.cur[P.cur.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.6) continue;
    P.cur.push(p);
    if (room.state.mode === "fade") fadeTrail.push({ a: q, b: p, t: performance.now() });
  }
});
const penUp = () => { if (P?.cur) { P.strokes.push(P.cur); P.cur = null; } };
$("pCanvas").addEventListener("pointerup", penUp);
$("pCanvas").addEventListener("pointercancel", penUp);

$("leaveBtn").onclick = () => { leaveRoom(KIND, code); unwatch?.(); code = role = room = null; startScreen(); };
function kicked() { unwatch?.(); clearSession(KIND); code = role = room = null; toast(tt("คุณถูกเอาออกจากห้อง")); startScreen(); }
function closedRoom() {
  unwatch?.();
  clearSession(KIND);
  const was = role;
  code = role = room = null;
  document.body.classList.remove("bdp-ingame");
  if (was) toast(tt("ห้องนี้ปิดแล้ว"));
  setBig(false);
  startScreen();
}

// ---------------------------------------------------------------- loops & boot
setInterval(() => (role === "host" ? hostTick(false) : playerTick()), 100);
(function frame() {
  requestAnimationFrame(frame);
  if (role === "player" && room && P) {
    const ph = phaseOf(room.state);
    if (ph.name === "draw" || ph.name === "reveal") renderPhone(room.state, ph);
  }
})();

(async function boot() {
  const joinCode = normalizeCode(new URLSearchParams(location.search).get("join"));
  try { FB = await connect(); } catch {
    $("loading").textContent = tt("เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วรีเฟรชหน้า");
    return;
  }
  const s = loadSession(KIND);
  if (s && (!joinCode || joinCode === s.code)) {
    const meta = await roomMeta(s.code).catch(() => null);
    if (meta && s.role === "host" && meta.hostUid === uid()) return enterHost(s.code);
    if (meta && s.role === "player" && s.name) {
      try { await joinRoom(KIND, s.code, s.name); return enterPlayer(s.code); } catch {}
    }
    clearSession(KIND);
  }
  startScreen(joinCode.length === 4 ? joinCode : "");
})();
