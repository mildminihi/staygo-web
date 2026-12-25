/* มีเพิลรวมร่าง — pack board game pieces into a bag; two of a kind merge into the next piece. */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const tt = (str) => (window.STAYGO_I18N ? window.STAYGO_I18N.t(str) : str);
  const sfx = (n, a) => { try { if (window.SFX) window.SFX.play(n, a); } catch { /* no sound */ } };
  const track = (action, extra) => {
    if (typeof window.gtag === 'function') window.gtag('event', 'meeple_merge', Object.assign({ game_action: action }, extra || {}));
  };
  const BEST_KEY = 'staygo-meeple-best';
  const SEEN_KEY = 'staygo-meeple-seen';
  const URL = 'https://www.staygoch.com/games/meeple-merge/';
  const DEBUG = /[?&]debug\b/.test(location.search);

  /* ---------- tuning ---------- */
  const W = 400, H = 600;          // bag interior, logical units
  const LINE_Y = 96;               // the zipper: anything sticking above it for too long ends the game
  const FLOOR_STEP = 14, FLOOR_MAX = 84;   // friends' snacks pile up in the bottom of the bag each level
  const DROP_Y = 46;               // where the held piece hangs
  const GRAV = 1900, REST = 0.12, FRIC = 0.06, ITER = 6, STEP = 1 / 120;
  const DROP_CD = 0.45, DANGER_T = 3, COMBO_T = 1.1;
  const LEVEL_DROPS = 20, HOLD0 = 6, HOLD_MIN = 2.5, HOLD_STEP = 0.5;   // level every 20 drops; seconds you may hold a piece
  const WILD = -1, JUNK = -2, JUNK_R = 24;
  const TIERS = [
    { n: 'มีเพิล', r: 17, c: '#ff5a5f' },
    { n: 'ลูกเต๋า', r: 22, c: '#dbeafe', e: '🎲' },
    { n: 'เหรียญ', r: 28, c: '#fde68a', e: '🪙' },
    { n: 'การ์ด', r: 35, c: '#bbf7d0', e: '🃏' },
    { n: 'นาฬิกาทราย', r: 43, c: '#fed7aa', e: '⏳' },
    { n: 'จิ๊กซอว์', r: 52, c: '#c7d2fe', e: '🧩' },
    { n: 'หมากรุก', r: 62, c: '#fbcfe8', e: '♟️' },
    { n: 'อัญมณี', r: 73, c: '#a5f3fc', e: '💎' },
    { n: 'มงกุฎ', r: 88, c: '#fef08a', e: '👑' },
    { n: 'ถ้วยแชมป์', r: 102, c: '#fdba74', e: '🏆' },
    { n: 'กล่อง STAYGO', r: 112, c: '#ffc21a' },
  ];
  const MAX = TIERS.length - 1;
  const WILD_R = 20;
  // which pieces you get to drop: bigger ones show up as the level climbs
  const dropWeights = (lv) => (lv >= 6 ? [20, 22, 24, 18, 11, 5] : lv >= 4 ? [24, 25, 24, 16, 9, 2] : lv >= 2 ? [28, 26, 23, 15, 8] : [30, 27, 22, 14, 7]);
  const POINTS = [0, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66];
  const BOX_BONUS = 200;
  const POWERS = ['shake', 'take', 'yolo'];
  const POW_LABEL = { shake: '🎲 เขย่า', take: '✋ Take', yolo: '🌈 Yolo' };
  const meterNeed = (n) => 220 + n * 120;
  const RANKS = [
    [0, 'มือใหม่หัดหยอด'], [400, 'นักจัดกระเป๋า'], [1000, 'สายรวมร่าง'], [1800, 'เซียนมีเพิล'], [2800, 'ปรมาจารย์กล่องเกม'], [4000, 'ตำนาน STAYGO'],
  ];
  const rankOf = (s) => RANKS.reduce((a, [min, n]) => (s >= min ? n : a), RANKS[0][1]);

  const readJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
  let seenMax = Math.max(4, Number(readJSON(SEEN_KEY)) || 0);

  const randTier = () => {
    const w = dropWeights(G ? G.level : 1);
    let t = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { t -= w[i]; if (t < 0) return i; }
    return 0;
  };
  const radius = (tier) => (tier === WILD ? WILD_R : tier === JUNK ? JUNK_R : TIERS[tier].r);
  const colorOf = (tier) => (tier === WILD ? '#a78bfa' : tier === JUNK ? '#c4d4e8' : TIERS[tier].c);

  /* ---------- drawing a piece ---------- */
  function meeplePath(c, s) {
    c.beginPath();
    c.arc(0, -0.5 * s, 0.27 * s, 0, Math.PI * 2);
    c.moveTo(-0.17 * s, -0.27 * s);
    for (const [x, y] of [[-0.72, -0.1], [-0.68, 0.12], [-0.28, 0.12], [-0.52, 0.72], [-0.14, 0.72], [0, 0.4], [0.14, 0.72], [0.52, 0.72], [0.28, 0.12], [0.68, 0.12], [0.72, -0.1], [0.17, -0.27]]) c.lineTo(x * s, y * s);
    c.closePath();
  }
  // 3D pieces (assets/js/fx3d). Until they load, or without WebGL, the flat emoji pieces below are used.
  let S3 = null, P3 = null, slow = 0;
  function drawPiece(c, tier, x, y, r, ang = 0) {
    const pic = S3 && S3.bake(`piece:${tier}`, r / 0.44, { view: 'flat' });
    if (pic) {
      c.save(); c.translate(x, y); c.rotate(ang);
      c.drawImage(pic, -pic.width / 2, -pic.height / 2);
      c.restore();
      return;
    }
    c.save();
    c.translate(x, y);
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2);
    if (tier === WILD) {
      const g = c.createLinearGradient(-r, -r, r, r);
      ['#ff5a5f', '#ffc21a', '#4ade80', '#38bdf8', '#a78bfa'].forEach((col, i) => g.addColorStop(i / 4, col));
      c.fillStyle = g;
    } else c.fillStyle = colorOf(tier);
    c.fill();
    c.lineWidth = Math.max(1.5, r * 0.09); c.strokeStyle = '#231f20'; c.stroke();
    c.beginPath(); c.arc(-r * 0.32, -r * 0.36, r * 0.22, 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
    c.rotate(ang);
    if (tier === 0) {
      meeplePath(c, r * 0.78);
      c.fillStyle = '#fff'; c.fill(); c.lineJoin = 'round'; c.lineWidth = Math.max(1, r * 0.07); c.stroke();
    } else if (tier === MAX) {
      c.fillStyle = '#231f20'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `800 ${Math.round(r * 0.42)}px "Kanit", "Mitr", sans-serif`;
      c.fillText('STAYGO', 0, r * 0.04);
      c.font = `${Math.round(r * 0.36)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.fillText('📦', 0, -r * 0.5);
    } else {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `${Math.round(r * 1.1)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.fillText(tier === WILD ? '🌈' : tier === JUNK ? '🧦' : TIERS[tier].e, 0, r * 0.08);
    }
    c.restore();
  }
  function iconCanvas(cv, tier) {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, cv.width, cv.height);
    if (tier == null) return;
    const s = cv.width / 2;
    drawPiece(c, tier, s, s, s - 3);
  }

  /* ---------- DOM ---------- */
  const el = {
    hero: $('hero'), start: $('scrStart'), play: $('scrPlay'), over: $('scrOver'),
    wrap: $('jarWrap'), jar: $('jar'), next: $('nextCv'), score: $('hudScore'), best: $('hudBest'), level: $('hudLevel'),
    meter: $('meterBar'), chain: $('chain'), startChain: $('startChain'), toasts: $('toasts'),
    pauseLayer: $('pauseLayer'), takeHint: $('takeHint'),
    pows: Object.fromEntries([...document.querySelectorAll('.mm-pow')].map((b) => [b.dataset.pow, b])),
  };
  const ctx = el.jar.getContext('2d');

  function buildChain(box, size) {
    box.innerHTML = '';
    TIERS.forEach((_, i) => {
      if (i) { const a = document.createElement('i'); a.textContent = '›'; box.appendChild(a); }
      const cv = document.createElement('canvas');
      cv.width = cv.height = size * 2;
      if (i > seenMax) { cv.className = 'locked'; cv.title = '???'; } else cv.title = TIERS[i].n;
      iconCanvas(cv, i);
      box.appendChild(cv);
    });
  }

  function toast(text, kind = '') {
    const t = document.createElement('div');
    t.className = `mm-toast ${kind}`;
    t.textContent = text;
    el.toasts.appendChild(t);
    while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 2500);
  }

  function show(scr) {
    for (const s of [el.start, el.play, el.over]) s.hidden = s !== scr;
    el.hero.hidden = scr === el.play;
  }

  /* ---------- sizing & sprites ---------- */
  let scale = 1, dpr = 1;
  const sprites = new Map();
  function resize() {
    const w = el.wrap.clientWidth;
    if (!w) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    scale = (w - 6) / W;   // borders
    el.jar.width = Math.round((w - 6) * dpr);
    el.jar.height = Math.round((w - 6) * (H / W) * dpr);
    sprites.clear();
  }
  function sprite(tier) {
    let s = sprites.get(tier);
    if (s) return s;
    const r = radius(tier) * scale * dpr;
    s = document.createElement('canvas');
    s.width = s.height = Math.ceil(r * 2.3 + 6);
    drawPiece(s.getContext('2d'), tier, s.width / 2, s.width / 2, r);
    sprites.set(tier, s);
    return s;
  }

  /* ---------- game state ---------- */
  let G = null;
  function newGame() {
    const best = readJSON(BEST_KEY);
    G = null;
    G = {
      bodies: [], merges: [], fx: [], floats: [],
      cur: randTier(), next: randTier(), saved: null,
      aim: W / 2, cd: 0, danger: 0, grace: 0,
      score: 0, merged: 0, maxTier: 0, combo: 0, comboT: 0, bestCombo: 0, boxes: 0,
      level: 1, drops: 0, floor: H, floorTarget: H, hold: HOLD0, junkIn: 0, junkSeen: false,
      meter: 0, earned: 0, pow: { shake: 1, take: 1, yolo: 0 }, taking: false,
      running: true, paused: false, ending: 0, best: best || null, record: false,
    };
    G.cur = Math.min(G.cur, 2); G.next = Math.min(G.next, 2);
  }

  function addBody(tier, x, y, vx = 0, vy = 0) {
    const r = radius(tier);
    const b = { tier, x, y, vx, vy, r, m: r * r, ang: 0, age: 0, born: 0, dead: false, merging: false };
    G.bodies.push(b);
    return b;
  }

  /* ---------- physics ---------- */
  function collide(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, rr = a.r + b.r, d2 = dx * dx + dy * dy;
    if (d2 >= rr * rr) return;
    if (!a.merging && !b.merging) {
      if ((a.tier === WILD || b.tier === WILD) && a.tier !== JUNK && b.tier !== JUNK) {
        const [w, o] = a.tier === WILD ? [a, b] : [b, a];
        const t = o.tier === WILD ? 0 : o.tier;
        w.tier = t; w.r = radius(t); w.m = w.r * w.r;
        if (o.tier === WILD) { o.tier = 0; o.r = radius(0); o.m = o.r * o.r; }
      }
      if (a.tier === b.tier && a.tier >= 0) { a.merging = b.merging = true; G.merges.push([a, b]); return; }
    }
    const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, ov = rr - d;
    const ia = 1 / a.m, ib = 1 / b.m, s = ia + ib;
    const corr = (ov * 0.6) / s;
    a.x -= nx * corr * ia; a.y -= ny * corr * ia;
    b.x += nx * corr * ib; b.y += ny * corr * ib;
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const j = (-(1 + REST) * vn) / s;
      a.vx -= j * nx * ia; a.vy -= j * ny * ia;
      b.vx += j * nx * ib; b.vy += j * ny * ib;
      const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty, jt = (vt * FRIC) / s;
      a.vx += jt * tx * ia; a.vy += jt * ty * ia;
      b.vx -= jt * tx * ib; b.vy -= jt * ty * ib;
      if (-vn > 260 && (a.age < 1.5 || b.age < 1.5) && G.landT <= 0) { sfx('place'); G.landT = 0.12; }
    }
  }
  function walls(b) {
    if (b.x - b.r < 0) { b.x = b.r; if (b.vx < 0) b.vx *= -0.2; }
    if (b.x + b.r > W) { b.x = W - b.r; if (b.vx > 0) b.vx *= -0.2; }
    if (b.y + b.r > G.floor) {
      b.y = G.floor - b.r;
      if (b.vy > 0) b.vy *= -0.15;
      b.vx *= 0.97;
      if (b.tier === WILD) { b.tier = 0; b.r = radius(0); b.m = b.r * b.r; }
    }
  }
  function step(h) {
    const bs = G.bodies;
    for (const b of bs) {
      b.vy += GRAV * h;
      b.vx *= 0.999; b.vy *= 0.999;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 1600) { b.vx *= 1600 / sp; b.vy *= 1600 / sp; }
      b.x += b.vx * h; b.y += b.vy * h;
      b.ang += (b.vx * h) / b.r;
      b.age += h;
    }
    for (let it = 0; it < ITER; it++) {
      for (let i = 0; i < bs.length; i++) {
        const a = bs[i];
        if (a.dead) continue;
        for (let j = i + 1; j < bs.length; j++) if (!bs[j].dead) collide(a, bs[j]);
      }
      for (const b of bs) walls(b);
    }
    if (G.merges.length) doMerges();
  }

  function doMerges() {
    for (const [a, b] of G.merges) {
      a.dead = b.dead = true;
      const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, t = a.tier;
      G.comboT > 0 ? G.combo++ : (G.combo = 1);
      G.comboT = COMBO_T;
      G.bestCombo = Math.max(G.bestCombo, G.combo);
      const mult = Math.min(3, 1 + (G.combo - 1) * 0.25) * (1 + (G.level - 1) * 0.1);
      G.merged++;
      burst(x, y, TIERS[t].c, 8 + t * 2);
      if (t === MAX) {
        const pts = Math.round(BOX_BONUS * mult);
        addScore(pts, x, y, true);
        G.boxes++;
        burst(x, y, '#ffc21a', 40);
        clearJunk(x, y, TIERS[MAX].r * 1.6);
        sfx('fanfare');
        toast(tt('📦📦 กล่อง STAYGO ชนกัน! โบนัส +') + pts, 'news');
        continue;
      }
      const nt = t + 1;
      const nb = addBody(nt, x, y, (a.vx + b.vx) / 2, Math.min((a.vy + b.vy) / 2, -60));
      nb.age = Math.min(a.age, b.age); nb.born = 0.18;
      clearJunk(x, y, nb.r + JUNK_R + 10);
      addScore(Math.round(POINTS[nt] * mult), x, y);
      if (nt > G.maxTier) G.maxTier = nt;
      if (nt > seenMax) {
        seenMax = nt; writeJSON(SEEN_KEY, seenMax);
        buildChain(el.chain, 13); buildChain(el.startChain, 17);
        toast(`✨ ${tt('ชิ้นใหม่!')} ${tt(TIERS[nt].n)}`, 'news');
        sfx('reveal');
      } else if (nt >= 6) sfx('match');
      else sfx('combo', G.combo);
      if (G.combo >= 3) G.floats.push({ x, y: y - 26, text: tt(`คอมโบ x${G.combo}!`), t: 1, big: true });
    }
    G.merges.length = 0;
    G.bodies = G.bodies.filter((b) => !b.dead);
  }

  // a merge right next to a sock knocks it out of the bag
  function clearJunk(x, y, reach) {
    for (const j of G.bodies) {
      if (j.tier !== JUNK || j.dead || Math.hypot(j.x - x, j.y - y) > reach) continue;
      j.dead = true;
      burst(j.x, j.y, colorOf(JUNK), 12);
      addScore(10, j.x, j.y);
      sfx('break');
    }
  }

  function addScore(pts, x, y, big = false) {
    G.score += pts;
    G.floats.push({ x, y, text: `+${pts}`, t: 1, big });
    G.meter += pts;
    let need = meterNeed(G.earned);
    while (G.meter >= need) {
      G.meter -= need; G.earned++;
      const p = POWERS[Math.floor(Math.random() * POWERS.length)];
      G.pow[p]++;
      toast(`${tt('ได้การ์ดพลัง')} ${tt(POW_LABEL[p])}!`, 'good');
      sfx('powerup');
      el.pows[p].classList.remove('got'); void el.pows[p].offsetWidth; el.pows[p].classList.add('got');
      need = meterNeed(G.earned);
    }
    hud(true);
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 260;
      G.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 80, t: 0.5 + Math.random() * 0.4, c: color, r: 2 + Math.random() * 4 });
    }
  }

  /* ---------- actions ---------- */
  const heldR = () => radius(G.cur);
  const clampAim = (x) => Math.max(heldR() + 1, Math.min(W - heldR() - 1, x));

  function drop() {
    if (!G || !G.running || G.paused || G.ending || G.cd > 0 || G.taking) return;
    const x = clampAim(G.aim);
    const b = addBody(G.cur, x, DROP_Y, 0, 60);
    b.dropped = true;
    sfx('tap');
    if (G.saved != null) { G.cur = G.saved; G.saved = null; } else { G.cur = G.next; G.next = randTier(); }
    G.cd = DROP_CD;
    G.drops++;
    if (G.drops % LEVEL_DROPS === 0) levelUp();
    if (G.level >= 2 && --G.junkIn <= 0) { spawnJunk(); G.junkIn = Math.max(4, 11 - G.level); }
    G.hold = holdLimit();
    hud();
  }

  const holdLimit = () => Math.max(HOLD_MIN, HOLD0 - (G.level - 1) * HOLD_STEP);
  function levelUp() {
    G.level++;
    const floor = H - Math.min(FLOOR_MAX, (G.level - 1) * FLOOR_STEP);
    G.grace = Math.max(G.grace, 1.5);
    toast(tt(floor < G.floorTarget ? `⬆️ เลเวล ${G.level}! เพื่อนฝากขนมมาด้วย ก้นกระเป๋าแน่นขึ้น` : `⬆️ เลเวล ${G.level}! หยอดไวขึ้น`), 'news');
    G.floorTarget = floor;
    if (G.level === 2) G.junkIn = 2;
    sfx('levelup');
    track('level', { level: G.level });
  }
  function spawnJunk() {
    addBody(JUNK, JUNK_R + Math.random() * (W - JUNK_R * 2), -JUNK_R, 0, 120);
    if (!G.junkSeen) { G.junkSeen = true; toast(tt('🧦 เพื่อนแอบยัดถุงเท้าใส่กระเป๋า! รวมร่างข้างๆ เพื่อดันออก')); }
    sfx('whoosh');
  }

  function usePower(p) {
    if (!G || !G.running || G.paused || G.ending) return;
    if (p === 'take' && G.taking) { setTaking(false); return; }
    if (G.pow[p] <= 0) return;
    if (p === 'shake') {
      G.pow.shake--;
      for (const b of G.bodies) { b.vy -= 380 + Math.random() * 380; b.vx += (Math.random() - 0.5) * 520; }
      G.grace = 2.2;
      el.wrap.classList.remove('shake'); void el.wrap.offsetWidth; el.wrap.classList.add('shake');
      sfx('dice');
      track('power', { power: 'shake' });
    } else if (p === 'take') {
      if (!G.bodies.length) return;
      setTaking(true);
      sfx('select');
    } else if (p === 'yolo') {
      if (G.cur === WILD) return;
      G.pow.yolo--;
      G.saved = G.cur; G.cur = WILD;
      sfx('reveal');
      track('power', { power: 'yolo' });
    }
    hud();
  }
  function setTaking(on) {
    G.taking = on;
    el.takeHint.hidden = !on;
    el.wrap.classList.toggle('taking', on);
    el.pows.take.classList.toggle('on', on);
  }
  function takeAt(x, y) {
    let hit = null, bestD = Infinity;
    for (const b of G.bodies) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < b.r + 10 && d < bestD) { hit = b; bestD = d; }
    }
    if (!hit) return;
    G.bodies.splice(G.bodies.indexOf(hit), 1);
    burst(hit.x, hit.y, colorOf(hit.tier), 14);
    G.pow.take--;
    setTaking(false);
    sfx('erase');
    track('power', { power: 'take' });
    hud();
  }

  /* ---------- loop ---------- */
  let last = 0, acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!G || el.play.hidden) { last = now; return; }
    let dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (G.paused) dt = 0;
    if (G.running && dt) {
      acc += dt;
      while (acc >= STEP) { step(STEP); acc -= STEP; }
      tick(dt);
    } else if (G.ending && dt) {
      G.ending -= dt;
      fxTick(dt);
      if (G.ending <= 0) { G.ending = 0; finish(); }
    }
    draw();
  }

  function fxTick(dt) {
    for (const f of G.fx) { f.t -= dt; f.vy += 600 * dt; f.x += f.vx * dt; f.y += f.vy * dt; }
    G.fx = G.fx.filter((f) => f.t > 0);
    for (const f of G.floats) { f.t -= dt * 0.9; f.y -= 40 * dt; }
    G.floats = G.floats.filter((f) => f.t > 0);
  }

  function tick(dt) {
    G.cd = Math.max(0, G.cd - dt);
    G.landT = Math.max(0, (G.landT || 0) - dt);
    G.grace = Math.max(0, G.grace - dt);
    G.floor += (G.floorTarget - G.floor) * Math.min(1, dt * 1.5);
    if (!G.taking && G.cd <= 0) {
      const before = Math.ceil(G.hold);
      G.hold -= dt;
      if (G.hold <= 2 && G.hold > 0 && Math.ceil(G.hold) < before) sfx('tick');
      if (G.hold <= 0) drop();
    }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
    for (const b of G.bodies) if (b.born > 0) b.born -= dt;
    fxTick(dt);
    const over = G.grace <= 0 && G.bodies.some((b) => b.age > 1.2 && b.y - b.r < LINE_Y && Math.abs(b.vy) < 220);
    if (over) {
      const before = Math.ceil(DANGER_T - G.danger);
      G.danger += dt;
      if (Math.ceil(DANGER_T - G.danger) < before && G.danger < DANGER_T) sfx('tick');
      if (G.danger >= DANGER_T) endGame();
    } else G.danger = Math.max(0, G.danger - dt * 2);
  }

  /* ---------- render ---------- */
  function draw() {
    const c = ctx, k = scale * dpr;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, el.jar.width, el.jar.height);
    c.setTransform(k, 0, 0, k, 0, 0);

    drawBag(c, G.floor, G.danger > 0);
    const warn = G.danger > 0;

    // aim guide + held piece
    if (G.running && !G.taking) {
      const x = clampAim(G.aim), r = heldR();
      c.save();
      c.setLineDash([4, 8]); c.lineWidth = 2; c.strokeStyle = 'rgba(35,31,32,0.25)';
      c.beginPath(); c.moveTo(x, DROP_Y + r); c.lineTo(x, H); c.stroke();
      c.restore();
      c.globalAlpha = G.cd > 0 ? 0.35 : 1;
      blit(G.cur, x, DROP_Y, 0, 1);
      c.globalAlpha = 1;
      if (G.cd <= 0) {
        const f = Math.max(0, G.hold / holdLimit());
        c.beginPath(); c.arc(x, DROP_Y, r + 6, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2);
        c.lineWidth = 4; c.lineCap = 'round'; c.strokeStyle = G.hold < 2 ? '#e8202a' : '#1a9bf0'; c.stroke();
      }
    }

    const grow = (b) => (b.born > 0 ? 1 - b.born * 2.2 : 1);
    if (P3 && !P3.lost && slow < 40) {
      const t0 = performance.now();
      const pic = P3.draw(G.bodies.map((b) => ({ tier: b.tier, x: b.x, y: b.y, r: b.r, ang: b.ang, s: grow(b), vx: b.vx })), el.jar.width);
      c.drawImage(pic, 0, 0, W, H);
      // a phone that can't keep up falls back to ready-made pictures of the same pieces
      slow = Math.max(0, slow + (performance.now() - t0 > 14 ? 1 : -0.5));
    } else for (const b of G.bodies) blit(b.tier, b.x, b.y, b.ang, grow(b));

    for (const f of G.fx) {
      c.globalAlpha = Math.min(1, f.t * 2);
      c.fillStyle = f.c; c.beginPath(); c.arc(f.x, f.y, f.r, 0, Math.PI * 2); c.fill();
      c.lineWidth = 1; c.strokeStyle = '#231f20'; c.stroke();
    }
    c.globalAlpha = 1;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const f of G.floats) {
      c.globalAlpha = Math.min(1, f.t * 2);
      c.font = `700 ${f.big ? 28 : 20}px "Fredoka", "Mitr", sans-serif`;
      c.lineWidth = 4; c.strokeStyle = '#fff'; c.strokeText(f.text, f.x, f.y);
      c.fillStyle = f.big ? '#e8202a' : '#231f20'; c.fillText(f.text, f.x, f.y);
    }
    c.globalAlpha = 1;

    if (warn && G.running) {
      const n = Math.max(1, Math.ceil(DANGER_T - G.danger));
      c.font = '700 44px "Fredoka", sans-serif';
      c.lineWidth = 6; c.strokeStyle = '#fff'; c.strokeText(String(n), W / 2, LINE_Y + 40);
      c.fillStyle = '#e8202a'; c.fillText(String(n), W / 2, LINE_Y + 40);
    }
    if (G.taking) { c.fillStyle = 'rgba(255,194,26,0.12)'; c.fillRect(0, 0, W, H); }
    if (G.ending) { c.fillStyle = `rgba(232,32,42,${0.25 * Math.min(1, G.ending)})`; c.fillRect(0, 0, W, H); }
  }
  // canvas tote: weave, stitching, the open flap above the zipper, snacks piling up at the bottom
  function drawBag(c, floor, warn) {
    c.fillStyle = '#f1e2c4'; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(160,120,60,0.07)';
    for (let y = 0; y < H; y += 6) c.fillRect(0, y, W, 2);
    for (let x = 0; x < W; x += 6) c.fillRect(x, 0, 2, H);
    c.save();
    c.setLineDash([9, 7]); c.lineWidth = 2.5; c.strokeStyle = 'rgba(120,84,40,0.45)';
    c.strokeRect(10, LINE_Y + 14, W - 20, H - LINE_Y - 24);
    c.restore();
    // flap above the zipper
    c.fillStyle = '#e4cfa6'; c.fillRect(0, 0, W, LINE_Y);
    c.fillStyle = 'rgba(35,31,32,0.08)'; c.fillRect(0, LINE_Y - 6, W, 6);
    // zipper teeth
    const pulse = warn ? 0.5 + 0.5 * Math.sin(performance.now() / 80) : 0;
    c.fillStyle = warn ? `rgb(${200 + 32 * pulse},${40 - 20 * pulse},${40})` : '#8a8f99';
    for (let x = 4; x < W; x += 10) { c.fillRect(x, LINE_Y - 4, 5, 4); c.fillRect(x + 5, LINE_Y, 5, 4); }
    // zipper pull
    c.fillStyle = '#5b6170'; c.strokeStyle = '#231f20'; c.lineWidth = 2;
    c.beginPath(); c.roundRect ? c.roundRect(W - 34, LINE_Y - 7, 22, 14, 4) : c.rect(W - 34, LINE_Y - 7, 22, 14); c.fill(); c.stroke();
    c.beginPath(); c.roundRect ? c.roundRect(W - 29, LINE_Y + 5, 12, 20, 5) : c.rect(W - 29, LINE_Y + 5, 12, 20); c.fill(); c.stroke();
    // snacks your friends asked you to bring
    if (floor < H - 0.5) {
      c.fillStyle = '#d9b27a'; c.fillRect(0, floor, W, H - floor);
      c.strokeStyle = '#231f20'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(0, floor); c.lineTo(W, floor); c.stroke();
      c.save();
      c.beginPath(); c.rect(0, floor, W, H - floor); c.clip();
      c.font = '24px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const snacks = ['🍪', '🥤', '🍫', '🍿', '🧃', '🍬'];
      let i = 0;
      for (let y = floor + 16; y < H + 10; y += 26) for (let x = 18 + ((i % 2) * 13); x < W; x += 34) c.fillText(snacks[(i++ * 7) % snacks.length], x, y);
      c.restore();
    }
  }

  function blit(tier, x, y, ang, s) {
    const sp = sprite(tier), k = scale * dpr, half = sp.width / 2 / k;
    const c = ctx;
    if (s !== 1 || ang) {
      c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s);
      c.drawImage(sp, -half, -half, half * 2, half * 2);
      c.restore();
    } else c.drawImage(sp, x - half, y - half, half * 2, half * 2);
  }

  let shownScore = -1;
  function hud(bump) {
    if (G.score !== shownScore) {
      el.score.textContent = G.score;
      if (bump) { el.score.classList.remove('bump'); void el.score.offsetWidth; el.score.classList.add('bump'); }
      shownScore = G.score;
    }
    el.level.textContent = G.level;
    el.best.textContent = Math.max(G.score, G.best ? G.best.score : 0);
    iconCanvas(el.next, G.saved != null ? G.saved : G.next);
    el.meter.style.width = `${Math.min(100, (G.meter / meterNeed(G.earned)) * 100)}%`;
    for (const p of POWERS) {
      el.pows[p].querySelector('b').textContent = G.pow[p];
      el.pows[p].disabled = G.pow[p] <= 0 && !(p === 'take' && G.taking);
    }
  }

  /* ---------- flow ---------- */
  function startGame() {
    newGame();
    show(el.play);
    resize();
    setTaking(false);
    el.pauseLayer.hidden = true;
    el.toasts.innerHTML = '';
    buildChain(el.chain, 13);
    shownScore = -1;
    hud();
    acc = 0; last = 0;
    track('start');
    const hdr = document.querySelector('.header');
    window.scrollTo({ top: el.play.getBoundingClientRect().top + window.scrollY - (hdr ? hdr.offsetHeight : 0) - 8, behavior: 'smooth' });
  }

  function endGame() {
    if (!G.running) return;
    G.running = false;
    G.ending = 1.1;
    setTaking(false);
    sfx('lose');
  }

  function finish() {
    const prev = G.best;
    G.record = !prev || G.score > prev.score;
    if (G.record && G.score > 0) writeJSON(BEST_KEY, { score: G.score, tier: Math.max(G.maxTier, prev ? prev.tier : 0) });
    else if (prev && G.maxTier > prev.tier) writeJSON(BEST_KEY, { score: prev.score, tier: G.maxTier });
    G.record = G.record && G.score > 0;
    $('overScore').textContent = G.score;
    $('overRank').textContent = rankOf(G.score);
    $('overRecord').hidden = !G.record;
    iconCanvas($('overTierCv'), G.maxTier);
    $('overTier').textContent = TIERS[G.maxTier].n;
    $('overInfo').textContent = `ถึงเลเวล ${G.level} · รวมร่าง ${G.merged} ครั้ง · คอมโบสูงสุด x${G.bestCombo}` + (prev && !G.record ? ` · สถิติ ${prev.score}` : '');
    show(el.over);
    renderBest();
    track('over', { score: G.score, max_tier: G.maxTier, merges: G.merged, level: G.level });
  }

  function renderBest() {
    const b = readJSON(BEST_KEY);
    $('bestBox').textContent = b ? `🏆 สถิติสูงสุด ${b.score} แต้ม · ชิ้นใหญ่สุด ${TIERS[b.tier].n}` : 'ยังไม่มีสถิติ ลองหยอดรอบแรกเลย!';
  }

  function setPaused(p) {
    if (!G || !G.running) return;
    G.paused = p;
    el.pauseLayer.hidden = !p;
    last = 0;
  }

  /* ---------- input ---------- */
  const toLogical = (e) => {
    const r = el.jar.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  let aiming = false;
  el.jar.addEventListener('pointerdown', (e) => {
    if (!G || !G.running || G.paused) return;
    e.preventDefault();
    if (G.taking) { const [x, y] = toLogical(e); takeAt(x, y); return; }
    aiming = true;
    try { el.jar.setPointerCapture(e.pointerId); } catch { /* old browser */ }
    G.aim = toLogical(e)[0];
  });
  el.jar.addEventListener('pointermove', (e) => {
    if (!G || !G.running || G.taking) return;
    if (aiming || e.pointerType === 'mouse') G.aim = toLogical(e)[0];
  });
  const release = (e) => {
    if (!aiming) return;
    aiming = false;
    if (e.type === 'pointerup') { G.aim = toLogical(e)[0]; drop(); }
  };
  el.jar.addEventListener('pointerup', release);
  el.jar.addEventListener('pointercancel', release);
  addEventListener('keydown', (e) => {
    if (!G || !G.running || el.play.hidden || G.paused) return;
    if (e.key === 'ArrowLeft') { G.aim = clampAim(G.aim) - 14; e.preventDefault(); }
    else if (e.key === 'ArrowRight') { G.aim = clampAim(G.aim) + 14; e.preventDefault(); }
    else if (e.key === ' ' || e.key === 'ArrowDown') { drop(); e.preventDefault(); }
  });
  for (const p of POWERS) el.pows[p].addEventListener('click', () => usePower(p));

  $('startBtn').addEventListener('click', startGame);
  $('againBtn').addEventListener('click', startGame);
  $('pauseBtn').addEventListener('click', () => setPaused(true));
  $('resumeBtn').addEventListener('click', () => setPaused(false));
  $('quitBtn').addEventListener('click', () => { el.pauseLayer.hidden = true; G.paused = false; endGame(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  addEventListener('resize', () => { if (!el.play.hidden) resize(); });

  /* ---------- score card ---------- */
  const loadImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const shareText = () => tt(`🎒 มีเพิลรวมร่าง: ได้ ${G.score} แต้ม ชิ้นใหญ่สุด ${TIERS[G.maxTier].n}`) + `\n${tt('มาแข่งกัน')} 👉 ${URL}`;
  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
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
  async function drawCard() {
    const CW = 1080, CH = 1350, CX = CW / 2;
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    const c = cv.getContext('2d');
    const th = '"Mitr", "Kanit", sans-serif', head = '"Kanit", "Mitr", sans-serif', num = '"Fredoka", "Mitr", sans-serif';
    try { await Promise.all(['800 80px Kanit', '600 48px Mitr', '400 36px Mitr', '700 120px Fredoka'].map((f) => document.fonts.load(f))); } catch { /* system fonts */ }
    const logo = await loadImg('/assets/image/staygo-logo.png');

    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, CW, CH);
    panel(c, 50, 44, CW - 100, CH - 110, 56, '#ffffff', 14);
    if (logo) { const lw = 230, lh = lw * (logo.height / logo.width); c.drawImage(logo, CX - lw / 2, 84, lw, lh); }

    // the evolution chain up to the biggest piece made
    const top = Math.max(G.maxTier, 1), n = top + 1, gap = 12, size = Math.min(120, (CW - 220 - gap * (n - 1)) / n);
    let x = CX - (n * size + (n - 1) * gap) / 2 + size / 2;
    for (let i = 0; i <= top; i++, x += size + gap) {
      const r = (size / 2) * (0.55 + 0.45 * (i / top));
      drawPiece(c, i, x, 360 + (size / 2 - r), r);
    }

    c.fillStyle = '#231f20'; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitText(c, tt('มีเพิลรวมร่าง'), CX, 540, CW - 220, `800 {s}px ${head}`, 92);
    fitText(c, tt(rankOf(G.score)), CX, 630, CW - 220, `600 {s}px ${th}`, 50);

    const sy = 700, sw = 400, sh = 280;
    panel(c, CX - 20 - sw, sy, sw, sh, 36, '#fff3d6', 8);
    c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`; c.fillText(tt('คะแนน'), CX - 20 - sw / 2, sy + 62);
    c.fillStyle = '#231f20'; fitText(c, String(G.score), CX - 20 - sw / 2, sy + 170, sw - 50, `700 {s}px ${num}`, 128);
    panel(c, CX + 20, sy, sw, sh, 36, '#fff3d6', 8);
    c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`; c.fillText(tt('ชิ้นใหญ่สุด'), CX + 20 + sw / 2, sy + 62);
    drawPiece(c, G.maxTier, CX + 20 + sw / 2, sy + 150, 58);
    c.fillStyle = '#231f20'; fitText(c, tt(TIERS[G.maxTier].n), CX + 20 + sw / 2, sy + 240, sw - 50, `600 {s}px ${th}`, 40);

    const fy = 1070;
    if (G.record) {
      c.font = `600 44px ${th}`;
      const t = tt('🏆 สถิติใหม่!'), tw = c.measureText(t).width + 70;
      panel(c, CX - tw / 2, fy - 42, tw, 84, 42, '#ffc21a', 6);
      c.fillStyle = '#231f20'; c.fillText(t, CX, fy + 2);
    } else {
      c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`;
      c.fillText(tt(`ถึงเลเวล ${G.level} · รวมร่าง ${G.merged} ครั้ง · คอมโบสูงสุด x${G.bestCombo}`), CX, fy);
    }
    c.fillStyle = '#231f20'; c.font = `600 40px ${th}`; c.fillText(tt('มาแข่งกันได้ที่'), CX, 1185);
    c.fillStyle = '#1a9bf0'; c.font = `600 44px ${num}`; c.fillText('staygoch.com/games/meeple-merge', CX, 1240);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }

  const sheet = { el: $('shareSheet'), img: $('shareImg'), go: $('shareGo'), save: $('shareSave'), copy: $('shareCopy'), url: '', file: null };
  async function openShare() {
    track('share_open');
    sheet.el.hidden = false;
    sheet.img.removeAttribute('src');
    sheet.el.classList.add('loading');
    sheet.copy.textContent = 'คัดลอกข้อความ 📋';
    if (sheet.url) window.URL.revokeObjectURL(sheet.url);
    const blob = await drawCard();
    sheet.url = window.URL.createObjectURL(blob);
    sheet.img.src = sheet.url;
    sheet.save.href = sheet.url;
    sheet.save.download = `staygo-meeple-merge-${G.score}.png`;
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
    try { await navigator.clipboard.writeText(shareText()); sheet.copy.textContent = 'คัดลอกแล้ว ✓'; } catch { /* blocked */ }
  });
  sheet.save.addEventListener('click', () => track('share', { share_type: 'save' }));
  $('shareClose').addEventListener('click', () => { sheet.el.hidden = true; });
  sheet.el.addEventListener('click', (e) => { if (e.target === sheet.el) sheet.el.hidden = true; });
  addEventListener('staygo:lang', () => { if (!sheet.el.hidden && G) openShare(); });

  /* ---------- boot ---------- */
  buildChain(el.startChain, 17);
  renderBest();
  requestAnimationFrame(frame);
  (document.fonts ? document.fonts.ready : Promise.resolve())
    .then(() => Promise.all([import('/assets/js/fx3d/sprites.js'), import('/assets/js/fx3d/pieces.js')]))
    .then(([s, p]) => {
      if (!s.bake('piece:0', 64, { view: 'flat' })) return;
      S3 = s;
      P3 = p.createPieces(W, H);
      sprites.clear();
      buildChain(el.startChain, 17);
      if (G) { buildChain(el.chain, 13); hud(); }
    })
    .catch((e) => console.warn('3D pieces unavailable', e));
  if (document.fonts) document.fonts.ready.then(() => { sprites.clear(); buildChain(el.startChain, 17); });

  if (DEBUG) {
    window.__mm = {
      state: () => G, start: startGame, step: (n = 120) => { for (let i = 0; i < n; i++) { step(STEP); tick(STEP); } },
      add: (tier, x, y) => addBody(tier, x, y), drop: (x) => { G.aim = x; G.cd = 0; drop(); },
      power: (p, n = 1) => { G.pow[p] += n; hud(); }, end: endGame, TIERS, JUNK, drawPiece,
    };
  }
})();
