/* ปิดไฟวาด! — look at a line drawing for 3 s, draw it from memory in the dark, then see how close you got. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const tt = (s) => (window.STAYGO_I18N ? window.STAYGO_I18N.t(s) : s);
  const sfx = (n, a) => { try { if (window.SFX) window.SFX.play(n, a); } catch { /* no sound */ } };
  const track = (action, extra) => {
    if (typeof window.gtag === 'function') window.gtag('event', 'blind_draw', Object.assign({ game_action: action }, extra || {}));
  };
  const BEST_KEY = 'staygo-blind-best';
  const GAME_BEST_KEY = 'staygo-blind-best-game';
  const RECENT_KEY = 'staygo-blind-recent';
  const ROUNDS = 5;
  const URL_TEXT = 'staygoch.com/games/blind-draw';
  const LINK = 'https://www.staygoch.com/games/blind-draw/';
  const DEBUG = /[?&]debug\b/.test(location.search);
  const PEEK_T = 3, DRAW_T = 15, FADE_T = 0.7;

  const { SHAPES, LV_NAME, shapeById, pickSet, scoreDrawing, displayPct, rankOf, drawShape, drawCompare } = window.BD;

  /* ---------- DOM & canvas ---------- */
  const el = {
    stage: $('stage'), board: $('board'), overlay: $('overlayText'), scoreBox: $('scoreBox'), pct: $('scorePct'), rank: $('scoreRank'),
    phase: $('phaseText'), prompt: $('promptText'), timerBox: $('timerBox'), timerBar: $('timerBar'),
    idle: $('idleActions'), drawA: $('drawActions'), result: $('resultActions'), over: $('overActions'), progress: $('progress'),
  };
  const ctx = el.board.getContext('2d');
  let k = 1;
  function resize() {
    const w = el.board.clientWidth;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    el.board.width = el.board.height = Math.round(w * dpr);
    k = el.board.width / 100;
    render();
  }

  /* ---------- state ---------- */
  const readJSON = (key, fb) => { try { return JSON.parse(localStorage.getItem(key)) || fb; } catch { return fb; } };
  const saveJSON = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* private mode */ } };
  const readBest = () => readJSON(BEST_KEY, {});
  // G: the current 5-picture game; rounds holds each finished picture
  const S = { phase: 'idle', mode: 'dark', shape: null, strokes: [], cur: null, t: 0, result: null, view: 'cmp', reveal: 0 };
  let G = null;
  const total = () => (G ? G.rounds.reduce((a, r) => a + r.result.pct, 0) : 0);

  function newGame() {
    const recent = readJSON(RECENT_KEY, []);
    const ids = pickSet(ROUNDS, recent);
    saveJSON(RECENT_KEY, [...ids, ...recent].slice(0, 15));
    G = { ids, i: 0, rounds: [], mode: S.mode, record: false, prevBest: null };
    track('game_start', { mode: S.mode });
    start();
  }
  function renderProgress() {
    el.progress.hidden = !G;
    if (!G) return;
    el.progress.innerHTML = G.ids.map((id, i) => {
      const r = G.rounds[i], cls = r ? 'done' : i === G.i ? 'now' : '';
      return `<i class="${cls}">${r ? r.result.pct : i + 1}</i>`;
    }).join('') + `<b>${tt('รวม')} <span>${total()}</span></b>`;
  }

  function setPhase(p) {
    S.phase = p;
    el.stage.hidden = p === 'over';
    el.over.hidden = p !== 'over';
    el.idle.hidden = p !== 'idle';
    el.drawA.hidden = p !== 'draw';
    el.result.hidden = p !== 'result';
    el.timerBox.hidden = !(p === 'peek' || p === 'draw');
    el.scoreBox.hidden = p !== 'result';
    el.stage.classList.toggle('dark', p === 'draw');
  }
  function overlay(text, cls = 'pop') {
    el.overlay.textContent = text;
    el.overlay.className = '';
    void el.overlay.offsetWidth;
    if (text) el.overlay.className = cls;
  }

  function start() {
    S.shape = shapeById(G.ids[G.i]);
    S.strokes = []; S.cur = null; S.result = null; S.t = PEEK_T;
    setPhase('peek');
    renderProgress();
    el.phase.textContent = `${tt('ภาพที่')} ${G.i + 1}/${ROUNDS} · ${tt('จำภาพนี้ไว้!')} · ${tt(LV_NAME[S.shape.lv])}`;
    el.prompt.textContent = tt(S.shape.n);
    overlay('');
    sfx('reveal');
    track('start', { shape: S.shape.id, mode: S.mode });
    el.stage.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function beginDraw() {
    S.t = DRAW_T;
    fadeTrail.length = 0;
    setPhase('draw');
    el.phase.textContent = tt('ไฟดับแล้ว! วาดตามความจำ');
    overlay(tt('ปิดไฟ! วาดเลย'), 'fadeout');
    sfx('drain');
  }
  function finishDraw() {
    if (S.phase !== 'draw') return;
    endStroke();
    S.result = scoreDrawing(S.shape, S.strokes);
    S.reveal = 0; S.view = 'cmp';
    const best = readBest(), key = `${S.shape.id}:${S.mode}`, prev = best[key];
    S.result.record = S.result.pct > 0 && (prev == null || S.result.pct > prev);
    if (S.result.record) { best[key] = S.result.pct; saveJSON(BEST_KEY, best); }
    G.rounds.push({ shape: S.shape, strokes: S.strokes, result: S.result });
    setPhase('result');
    renderProgress();
    $('againBtn').textContent = G.i < ROUNDS - 1 ? tt('ภาพถัดไป ▶') : tt('ดูสรุปผล 🏁');
    el.phase.textContent = tt('เปิดไฟ!');
    overlay('');
    $('precText').textContent = `${Math.round(S.result.prec * 100)}%`;
    $('recText').textContent = `${Math.round(S.result.rec * 100)}%`;
    $('bestText').textContent = S.result.record ? `${S.result.pct}% 🏆` : prev != null ? `${prev}%` : '-';
    el.pct.textContent = '0%'; el.rank.textContent = '';
    syncView();
    sfx('drumroll');
    track('result', { shape: S.shape.id, mode: S.mode, pct: S.result.pct });
  }

  /* ---------- end of game ---------- */
  function showOver() {
    const sum = total(), bests = readJSON(GAME_BEST_KEY, {}), prev = bests[G.mode];
    G.prevBest = prev ?? null;
    G.record = sum > 0 && (prev == null || sum > prev);
    if (G.record) { bests[G.mode] = sum; saveJSON(GAME_BEST_KEY, bests); }
    setPhase('over');
    el.progress.hidden = true;
    el.phase.textContent = tt('จบเกม!');
    el.prompt.textContent = tt(rankOf(Math.round(sum / ROUNDS)));
    $('overTotal').textContent = sum;
    $('overRecord').hidden = !G.record;
    $('overInfo').textContent = G.record
      ? (prev != null ? `${tt('สถิติเดิม')} ${prev}` : '')
      : `${tt('สถิติสูงสุด')} ${prev}`;
    $('overGrid').innerHTML = G.rounds.map((r, i) => `<figure><canvas data-i="${i}"></canvas><figcaption><span>${tt(r.shape.n)}</span><b>${r.result.pct}%</b></figcaption></figure>`).join('');
    requestAnimationFrame(() => document.querySelectorAll('#overGrid canvas').forEach((cv) => {
      const w = cv.clientWidth;
      if (!w) return;
      const px = Math.round(w * Math.min(window.devicePixelRatio || 1, 2.5)), r = G.rounds[+cv.dataset.i];
      cv.width = cv.height = px;
      const c = cv.getContext('2d');
      c.setTransform(px / 100, 0, 0, px / 100, 0, 0);
      drawCompare(c, r.shape, r.strokes, r.result.tf ? r.result : null, 1, 2.6);
    }));
    sfx(G.record ? 'win' : 'fanfare');
    track('game_over', { mode: G.mode, total: sum, record: G.record });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- share card ---------- */
  const shareText = () => `🔦 ${tt('ปิดไฟวาด!')}: ${tt('วาดในความมืด 5 ภาพ ได้')} ${total()}/500\n${tt('มาแข่งกัน')} 👉 ${LINK}`;
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function panel(c, x, y, w, h, r, fill, shadow = 10) {
    c.fillStyle = '#231f20'; rrect(c, x, y + shadow, w, h, r); c.fill();
    c.fillStyle = fill; rrect(c, x, y, w, h, r); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#231f20'; c.stroke();
  }
  function fitText(c, text, x, y, maxW, font, size) {
    let s = size;
    do { c.font = font.replace('{s}', s); s -= 2; } while (c.measureText(text).width > maxW && s > 20);
    c.fillText(text, x, y);
  }
  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  async function drawCard() {
    const CW = 1080, CH = 1350, CX = CW / 2;
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    const c = cv.getContext('2d');
    const th = '"Mitr", "Kanit", sans-serif', head = '"Kanit", "Mitr", sans-serif', num = '"Fredoka", "Mitr", sans-serif';
    try { await Promise.all(['800 80px Kanit', '600 48px Mitr', '400 36px Mitr', '700 120px Fredoka'].map((f) => document.fonts.load(f))); } catch { /* system fonts */ }
    const logo = await loadImg('/assets/image/staygo-logo.png');
    c.fillStyle = '#15131f'; c.fillRect(0, 0, CW, CH);
    panel(c, 50, 44, CW - 100, CH - 110, 56, '#ffffff', 14);
    if (logo) { const lw = 200, lh = lw * (logo.height / logo.width); c.drawImage(logo, CX - lw / 2, 78, lw, lh); }
    c.fillStyle = '#231f20'; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitText(c, `🔦 ${tt('ปิดไฟวาด!')}`, CX, 250, CW - 220, `800 {s}px ${head}`, 84);
    fitText(c, tt(rankOf(Math.round(total() / ROUNDS))), CX, 330, CW - 220, `600 {s}px ${th}`, 46);
    panel(c, CX - 260, 380, 520, 170, 36, G.record ? '#ffc21a' : '#fff3d6', 8);
    c.fillStyle = '#6b6461'; c.font = `400 34px ${th}`;
    c.fillText(G.record ? tt('🏆 สถิติใหม่! รวม 5 ภาพ') : tt('รวม 5 ภาพ'), CX, 420);
    c.fillStyle = '#231f20'; c.font = `700 96px ${num}`; c.fillText(`${total()}`, CX - 40, 495);
    c.fillStyle = '#6b6461'; c.font = `600 44px ${num}`; c.textAlign = 'left'; c.fillText('/500', CX - 40 + c.measureText(`${total()}`).width / 2 + 60, 505);
    c.textAlign = 'center';
    const S2 = 250, GAP = 40, ys = [600, 920];
    G.rounds.forEach((r, i) => {
      const row = i < 3 ? 0 : 1, inRow = row ? 2 : 3, col = row ? i - 3 : i;
      const x = CX - (inRow * S2 + (inRow - 1) * GAP) / 2 + col * (S2 + GAP), y = ys[row];
      panel(c, x, y, S2, S2, 28, '#fffaf0', 6);
      c.save(); rrect(c, x, y, S2, S2, 28); c.clip(); c.translate(x, y); c.scale(S2 / 100, S2 / 100);
      drawCompare(c, r.shape, r.strokes, r.result.tf ? r.result : null, 1, 2.4);
      c.restore();
      c.fillStyle = '#231f20'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, `${tt(r.shape.n)} · ${r.result.pct}%`, x + S2 / 2, y + S2 + 40, S2 + GAP - 6, `600 {s}px ${th}`, 34);
    });
    c.fillStyle = '#1a9bf0'; c.font = `600 42px ${num}`; c.fillText(URL_TEXT, CX, 1250);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }
  const sheet = { el: $('shareSheet'), img: $('shareImg'), go: $('shareGo'), save: $('shareSave'), copy: $('shareCopy'), url: '', file: null };
  async function openShare() {
    track('share_open');
    sheet.el.hidden = false;
    sheet.img.removeAttribute('src');
    sheet.el.classList.add('loading');
    sheet.copy.textContent = tt('คัดลอกข้อความ 📋');
    if (sheet.url) window.URL.revokeObjectURL(sheet.url);
    const blob = await drawCard();
    sheet.url = window.URL.createObjectURL(blob);
    sheet.img.src = sheet.url;
    sheet.save.href = sheet.url;
    sheet.save.download = `staygo-blind-draw-${total()}.png`;
    sheet.el.classList.remove('loading');
    sheet.file = new File([blob], sheet.save.download, { type: 'image/png' });
    sheet.go.hidden = !(navigator.canShare && navigator.canShare({ files: [sheet.file] }));
  }
  $('shareBtn').addEventListener('click', openShare);
  sheet.go.addEventListener('click', async () => {
    track('share', { share_type: 'image' });
    try { await navigator.share({ files: [sheet.file], text: shareText() }); } catch { /* cancelled */ }
  });
  sheet.copy.addEventListener('click', async () => {
    track('share', { share_type: 'text' });
    try { await navigator.clipboard.writeText(shareText()); sheet.copy.textContent = tt('คัดลอกแล้ว ✓'); } catch { /* blocked */ }
  });
  sheet.save.addEventListener('click', () => track('share', { share_type: 'save' }));
  $('shareClose').addEventListener('click', () => { sheet.el.hidden = true; });
  sheet.el.addEventListener('click', (e) => { if (e.target === sheet.el) sheet.el.hidden = true; });
  addEventListener('staygo:lang', () => { if (!sheet.el.hidden && G) openShare(); });

  /* ---------- drawing input ---------- */
  const toUnits = (e) => { const r = el.board.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100]; };
  function endStroke() { if (S.cur) { S.strokes.push(S.cur.pts); S.cur = null; } }
  el.board.addEventListener('pointerdown', (e) => {
    if (S.phase !== 'draw') return;
    e.preventDefault();
    try { el.board.setPointerCapture(e.pointerId); } catch { /* old browser */ }
    S.cur = { pts: [toUnits(e)], ts: [performance.now()] };
  });
  el.board.addEventListener('pointermove', (e) => {
    if (S.phase !== 'draw' || !S.cur) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const p = toUnits(ev), q = S.cur.pts[S.cur.pts.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.6) continue;
      S.cur.pts.push(p); S.cur.ts.push(performance.now());
    }
  });
  const up = () => { if (S.phase === 'draw') endStroke(); };
  el.board.addEventListener('pointerup', up);
  el.board.addEventListener('pointercancel', up);
  // fade mode needs per-point times for strokes already finished too
  const fadeTrail = [];
  el.board.addEventListener('pointermove', () => {
    if (S.phase === 'draw' && S.mode === 'fade' && S.cur && S.cur.pts.length > 1) {
      const n = S.cur.pts.length;
      fadeTrail.push({ a: S.cur.pts[n - 2], b: S.cur.pts[n - 1], t: performance.now() });
    }
  });

  /* ---------- render ---------- */
  function render() {
    const c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, el.board.width, el.board.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (S.phase === 'peek') drawShape(c, S.shape);
    else if (S.phase === 'draw') {
      if (S.mode === 'fade') {
        const now = performance.now();
        c.lineWidth = 2;
        for (const f of fadeTrail) {
          const a = 1 - (now - f.t) / 1000 / FADE_T;
          if (a <= 0) continue;
          c.strokeStyle = `rgba(255,236,170,${a})`;
          c.beginPath(); c.moveTo(f.a[0], f.a[1]); c.lineTo(f.b[0], f.b[1]); c.stroke();
        }
      }
    } else if (S.phase === 'result' && S.result) {
      const cmp = S.view === 'cmp' && S.result.tf;
      const e = cmp ? Math.min(1, S.reveal / 0.8) : 0;
      drawCompare(c, S.shape, S.strokes, cmp ? S.result : null, e * e * (3 - 2 * e));
    }
  }

  /* ---------- loop ---------- */
  let last = 0, shownPct = -1;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (S.phase === 'peek' || S.phase === 'draw') {
      const before = Math.ceil(S.t);
      S.t -= dt;
      const total = S.phase === 'peek' ? PEEK_T : DRAW_T;
      el.timerBar.style.width = `${Math.max(0, (S.t / total) * 100)}%`;
      if (S.phase === 'peek' && Math.ceil(S.t) < before && S.t > 0) { overlay(String(Math.ceil(S.t))); sfx('tick'); }
      if (S.phase === 'draw' && S.t <= 3 && Math.ceil(S.t) < before && S.t > 0) sfx('tick');
      if (S.t <= 0) { if (S.phase === 'peek') beginDraw(); else finishDraw(); }
    }
    if (S.phase === 'result' && S.result) {
      const was = S.reveal;
      S.reveal += dt;
      const p = Math.round(S.result.pct * Math.min(1, Math.max(0, (S.reveal - 0.4) / 1.2)));
      if (p !== shownPct) { el.pct.textContent = `${p}%`; shownPct = p; }
      if (was < 1.6 && S.reveal >= 1.6) {
        el.rank.textContent = tt(rankOf(S.result.pct));
        sfx(S.result.pct >= 65 ? 'fanfare' : S.result.pct >= 35 ? 'correct' : 'wrong');
      }
    }
    if (S.phase !== 'idle') render();
  }

  function syncView() {
    $('viewRaw').classList.toggle('on', S.view === 'raw');
    $('viewCmp').classList.toggle('on', S.view === 'cmp');
  }

  /* ---------- wiring ---------- */
  document.querySelectorAll('.bd-mode').forEach((b) => b.addEventListener('click', () => {
    S.mode = b.dataset.mode;
    document.querySelectorAll('.bd-mode').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
  }));
  $('startBtn').addEventListener('click', newGame);
  $('againBtn').addEventListener('click', () => {
    if (S.phase !== 'result' || !G) return;
    if (G.i < ROUNDS - 1) { G.i++; start(); } else showOver();
  });
  $('newGameBtn').addEventListener('click', newGame);
  $('menuBtn').addEventListener('click', () => {
    G = null; renderProgress(); setPhase('idle');
    el.phase.textContent = tt('พร้อมไหม?'); el.prompt.textContent = tt('กดเริ่มเพื่อเล่น 5 ภาพ');
  });
  $('doneBtn').addEventListener('click', finishDraw);
  $('viewRaw').addEventListener('click', () => { S.view = 'raw'; syncView(); });
  $('viewCmp').addEventListener('click', () => { S.view = 'cmp'; S.reveal = Math.max(S.reveal, 0); syncView(); });
  addEventListener('resize', resize);

  setPhase('idle');
  resize();
  requestAnimationFrame(frame);

  if (DEBUG) {
    window.__bd = {
      SHAPES, score: (id, strokes) => scoreDrawing(SHAPES.find((s) => s.id === id), strokes), displayPct, state: () => S,
      start: newGame, next: () => $('againBtn').click(), game: () => G, finish: finishDraw, setStrokes: (st) => { S.strokes = st; },
      tune: window.BD.tune,
    };
  }
})();
