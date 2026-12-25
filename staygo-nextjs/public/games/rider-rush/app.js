/* ด่วนจี๋ทะลุแยก — endless rotate-the-road puzzle against the clock.
 * Tap road tiles to rotate them and link the rider 🛵 to the yellow goal:
 * shop (pick up) -> customer (deliver) -> next shop ... until time runs out.
 * Every leg carves a guaranteed route, scrambles it, then adds obstacles off that route.
 */
(() => {
  'use strict';

  const COLS = 6, ROWS = 8, SIZE = COLS * ROWS;
  const N = 1, E = 2, S = 4, W = 8;
  const DIRS = [
    { b: N, dx: 0, dy: -1, o: S, c: 'n' },
    { b: E, dx: 1, dy: 0, o: W, c: 'e' },
    { b: S, dx: 0, dy: 1, o: N, c: 's' },
    { b: W, dx: -1, dy: 0, o: E, c: 'w' },
  ];
  const SHAPE = { I: N | S, L: N | E, T: N | E | S, X: 15 };

  const START_TIME = 40;
  const MAX_TIME = 99;
  const PICKUP_BONUS = 3;
  const STEP_MS = 110; // ride speed per tile
  const TRAFFIC_MS = 1100; // extra per 🚗 tile
  const WARM_DECAY = 4; // heat lost per second while carrying food (100 -> 0 in 25 s)
  const DOG_TAPS = 3;
  const BEST_KEY = 'staygo-rider-best';
  const URL = 'https://www.staygoch.com/games/rider-rush/';

  const SHOPS = [
    { e: '🍜', n: 'ก๋วยเตี๋ยวเรือ' },
    { e: '🍛', n: 'ข้าวกะเพรา' },
    { e: '🍗', n: 'ข้าวมันไก่' },
    { e: '🍢', n: 'หมูปิ้ง' },
    { e: '🥭', n: 'ข้าวเหนียวมะม่วง' },
    { e: '🧋', n: 'ชานมไข่มุก' },
    { e: '🍕', n: 'พิซซ่า' },
    { e: '🍣', n: 'ซูชิ' },
    { e: '🍔', n: 'เบอร์เกอร์' },
    { e: '🥘', n: 'แกงเขียวหวาน' },
    { e: '🦐', n: 'ต้มยำกุ้ง' },
    { e: '🥗', n: 'ส้มตำ' },
  ];
  const HOMES = ['🏠', '🏡', '🏢', '🏘️'];
  // obstacles introduced as deliveries go up
  const NEWS = {
    2: '🚧 เริ่มมีถนนปิดซ่อม หาทางอ้อมนะ',
    3: '🔩 ถนนบางช่องหมุนไม่ได้แล้ว',
    4: '🚗 รถติด! ผ่านได้แต่ช้า',
    6: '🐕 ระวังหมาวิ่งขวางทาง',
    8: '🌧️ ระวังฝนตก เวลาจะเดินไวขึ้น',
    10: '📞 ลูกค้าอาจขอเปลี่ยนที่ส่งกลางทาง',
  };

  const $ = (id) => document.getElementById(id);
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const xy = (i) => [i % COLS, Math.floor(i / COLS)];
  const idx = (x, y) => y * COLS + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const rotMask = (m, r) => { for (let k = 0; k < ((r % 4) + 4) % 4; k++) m = ((m << 1) | (m >> 3)) & 15; return m; };
  const sfx = (n) => { try { if (window.SFX) window.SFX.play(n); } catch { /* no sound */ } };
  const track = (action, extra) => {
    if (typeof window.gtag === 'function') window.gtag('event', 'rider_rush', Object.assign({ game_action: action }, extra || {}));
  };
  const readBest = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || null; } catch { return null; } };
  const writeBest = (b) => { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch { /* private mode */ } };

  const el = {
    hero: $('hero'), start: $('scrStart'), play: $('scrPlay'), over: $('scrOver'),
    board: $('board'), wrap: $('boardWrap'), toasts: $('toasts'),
    time: $('hudTime'), clock: $('clockBox'), score: $('hudScore'), count: $('hudCount'),
    ordEmo: $('ordEmo'), ordTitle: $('ordTitle'), ordSub: $('ordSub'),
    heat: $('heat'), heatBar: $('heatBar'), heatIcon: $('heatIcon'),
    countLayer: $('countLayer'), pauseLayer: $('pauseLayer'),
  };

  let G = null;
  let cellEls = [];
  let rider = null;

  /* ---------- cells ---------- */
  // road: {t:'road', base, r, lock, traffic} | block: {t:'block'} | spot: {t:'spot', kind, emo}
  function randomRoad() {
    const s = Math.random();
    const base = s < 0.42 ? SHAPE.I : s < 0.84 ? SHAPE.L : s < 0.97 ? SHAPE.T : SHAPE.X;
    return { t: 'road', base, r: rnd(4), lock: false, traffic: false };
  }
  const maskOf = (c) => (c.t === 'spot' ? 15 : c.t === 'road' ? rotMask(c.base, c.r) : 0);

  function buildBoard() {
    el.board.innerHTML = '';
    cellEls = [];
    for (let i = 0; i < SIZE; i++) {
      const b = document.createElement('button');
      const [x, y] = xy(i);
      b.type = 'button';
      b.className = 'rr-cell' + ((x + y) % 2 ? ' alt' : '');
      b.dataset.i = i;
      b.setAttribute('aria-label', `ช่อง ${x + 1},${y + 1}`);
      el.board.appendChild(b);
      cellEls.push(b);
    }
    rider = document.createElement('div');
    rider.className = 'rr-rider';
    rider.setAttribute('aria-hidden', 'true');
    faceRider(1, 0);
    el.board.appendChild(rider);
  }

  // 3D pictures of the town (assets/js/fx3d/sprites.js); emoji until they load
  let S3 = null;
  const pic = (name, emoji, opts) => {
    const src = S3 && S3.url(name, 150, opts);
    return src ? `<img class="rr-pic" src="${src}" alt="">` : emoji;
  };
  function faceRider(dx, dy) {
    rider.innerHTML = pic('rider', '🛵', S3 ? { yaw: S3.heading(dx, dy) } : {});
  }

  function cellHTML(c, i) {
    let h = '';
    if (c.t === 'block') h = '<span class="rr-ob">' + pic('barrier', '🚧', { yaw: 0.3 }) + '</span>';
    else if (c.t === 'spot') h = `<span class="rr-pad"></span><span class="rr-spot">${c.kind === 'home' ? pic(`home:${HOMES.indexOf(c.emo)}`, c.emo, { yaw: 0.35 }) : c.kind === 'shop' ? pic(`shop:${c.emo}`, c.emo, { yaw: 0.2 }) : ''}</span>`;
    else {
      let arms = '';
      for (const d of DIRS) if (c.base & d.b) arms += `<i class="${d.c}"></i>`;
      h = `<span class="rr-rd" style="transform:rotate(${c.r * 90}deg)">${arms}<i class="hub"></i></span>`;
      if (c.lock) h += `<span class="rr-lock">${pic('bolt', '🔩')}</span>`;
      if (c.traffic) h += `<span class="rr-car">${pic(`car:${['#e8202a', '#7b4fd6', '#ffc21a', '#22b573'][i % 4]}`, '🚗', { yaw: 0.6 + (i % 5) })}</span>`;
    }
    if (G.dog && G.dog.i === i) h += `<span class="rr-dog">${pic('dog', '🐕', { yaw: 0.7 })}</span>`;
    return h;
  }

  function renderCell(i, lit) {
    const c = G.cells[i];
    const b = cellEls[i];
    const dog = G.dog && G.dog.i === i;
    const key = [c.t, c.base, c.lock, c.traffic, c.emo, dog].join('|');
    if (b.dataset.key !== key) {
      b.dataset.key = key;
      b.innerHTML = cellHTML(c, i);
    } else if (c.t === 'road') {
      b.firstChild.style.transform = `rotate(${c.r * 90}deg)`;
    }
    b.classList.toggle('block', c.t === 'block');
    b.classList.toggle('locked', c.t === 'road' && c.lock);
    b.classList.toggle('spot', c.t === 'spot');
    b.classList.toggle('goal', i === G.target);
    b.classList.toggle('lit', !!(lit && lit[i]));
    b.classList.toggle('hasdog', dog);
  }

  function renderAll() {
    const t = trace();
    for (let i = 0; i < SIZE; i++) renderCell(i, t.seen);
    return t;
  }

  function placeRider(i, instant) {
    const [x, y] = xy(i);
    if (instant) rider.classList.add('snap');
    else {
      const [px, py] = rider.at || [x, y];
      if (px !== x || py !== y) faceRider(x - px, y - py);
    }
    rider.at = [x, y];
    rider.style.left = (x * 100) / COLS + '%';
    rider.style.top = (y * 100) / ROWS + '%';
    if (instant) { void rider.offsetWidth; rider.classList.remove('snap'); }
  }

  /* ---------- routes ---------- */
  // flood from the rider through matching road ends; reports whether the goal is reached
  function trace() {
    const prev = new Int16Array(SIZE).fill(-1);
    const seen = new Uint8Array(SIZE);
    const q = [G.rider];
    seen[G.rider] = 1;
    let found = false;
    while (q.length) {
      const i = q.shift();
      if (i === G.target) { found = true; break; }
      const [x, y] = xy(i);
      const m = maskOf(G.cells[i]);
      for (const d of DIRS) {
        if (!(m & d.b)) continue;
        const nx = x + d.dx, ny = y + d.dy;
        if (!inside(nx, ny)) continue;
        const j = idx(nx, ny);
        if (seen[j]) continue;
        const c = G.cells[j];
        if (c.t === 'block' || (G.dog && G.dog.i === j)) continue;
        if (c.t === 'spot' && j !== G.target) continue;
        if (!(maskOf(c) & d.o)) continue;
        seen[j] = 1;
        prev[j] = i;
        q.push(j);
      }
    }
    return { found, prev, seen };
  }

  // a winding route (random-weight shortest path) from -> to, ignoring obstacles
  function carve(from, to) {
    const w = Array.from({ length: SIZE }, () => 1 + Math.random() * 3);
    const dist = new Array(SIZE).fill(Infinity);
    const prev = new Array(SIZE).fill(-1);
    const done = new Uint8Array(SIZE);
    dist[from] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < SIZE; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === to) break;
      done[u] = 1;
      const [x, y] = xy(u);
      for (const d of DIRS) {
        const nx = x + d.dx, ny = y + d.dy;
        if (!inside(nx, ny)) continue;
        const j = idx(nx, ny);
        if (G.cells[j].t === 'spot' && j !== to) continue;
        if (dist[u] + w[j] < dist[j]) { dist[j] = dist[u] + w[j]; prev[j] = u; }
      }
    }
    const path = [];
    for (let i = to; i !== -1; i = prev[i]) path.unshift(i);
    // Make sure every step can join: keep the player's piece (and its rotation) when its shape fits,
    // only swap in a new piece where it can't, e.g. a corner where the route runs straight or a 🚧.
    const dirTo = (a, b) => { const [ax, ay] = xy(a), [bx, by] = xy(b); return DIRS.find((d) => ax + d.dx === bx && ay + d.dy === by).b; };
    for (let k = 1; k < path.length - 1; k++) {
      const need = dirTo(path[k], path[k - 1]) | dirTo(path[k], path[k + 1]);
      const straight = need === (N | S) || need === (E | W);
      const c = G.cells[path[k]];
      const fits = c.t === 'road' && (c.base === SHAPE.T || c.base === SHAPE.X || c.base === (straight ? SHAPE.I : SHAPE.L));
      if (fits) { if (c.lock) { c.lock = false; G.changed.add(path[k]); } continue; }
      const base = straight ? (Math.random() < 0.85 ? SHAPE.I : SHAPE.T) : (Math.random() < 0.8 ? SHAPE.L : SHAPE.T);
      G.cells[path[k]] = { t: 'road', base, r: rnd(4), lock: false, traffic: false };
      G.changed.add(path[k]);
    }
    G.route = new Set(path);
    return path;
  }

  function scrambleUntilBroken(path) {
    for (let tries = 0; tries < 40 && trace().found; tries++) {
      const i = path[1 + rnd(path.length - 2)];
      const c = G.cells[i];
      if (c.t === 'road' && !c.lock) { c.r += 1 + rnd(3); G.changed.add(i); }
    }
  }

  function chooseGoal() {
    const L = G.count;
    const dmin = Math.min(3 + Math.floor(L / 3), 8);
    const dmax = dmin + 3;
    const [rx, ry] = xy(G.rider);
    const ok = (lo, hi) => {
      const out = [];
      for (let i = 0; i < SIZE; i++) {
        if (i === G.rider || G.cells[i].t === 'spot') continue;
        const [x, y] = xy(i);
        const d = Math.abs(x - rx) + Math.abs(y - ry);
        if (d >= lo && d <= hi) out.push(i);
      }
      return out;
    };
    let list = ok(dmin, dmax);
    if (!list.length) list = ok(3, 99);
    return pick(list);
  }

  // Obstacles stay where they are; only top up to this level's counts (off the new route).
  function placeObstacles() {
    const L = G.count;
    const have = { block: 0, lock: 0, car: 0 };
    for (const c of G.cells) {
      if (c.t === 'block') have.block++;
      else if (c.t === 'road') { if (c.lock) have.lock++; if (c.traffic) have.car++; }
    }
    const free = () => {
      const out = [];
      for (let i = 0; i < SIZE; i++) if (G.cells[i].t === 'road' && !G.route.has(i) && !G.cells[i].lock) out.push(i);
      return out;
    };
    const take = (list, n, fn) => {
      for (let k = 0; k < n && list.length; k++) fn(list.splice(rnd(list.length), 1)[0]);
    };
    const blocks = L < 2 ? 0 : Math.min(9, 1 + Math.floor(L / 2));
    const locks = L < 3 ? 0 : Math.min(7, Math.floor((L - 1) / 2));
    const cars = L < 4 ? 0 : Math.min(5, 1 + Math.floor((L - 4) / 3));
    take(free(), blocks - have.block, (i) => { G.cells[i] = { t: 'block' }; G.changed.add(i); });
    take(free(), locks - have.lock, (i) => { G.cells[i].lock = true; G.changed.add(i); });
    const roads = [];
    for (let i = 0; i < SIZE; i++) if (G.cells[i].t === 'road' && !G.cells[i].traffic) roads.push(i);
    take(roads, cars - have.car, (i) => { G.cells[i].traffic = true; G.changed.add(i); });
  }

  function newLeg() {
    G.changed = new Set();
    if (G.from != null && G.from !== G.rider && G.cells[G.from].t === 'spot') { G.cells[G.from] = randomRoad(); G.changed.add(G.from); }
    G.from = G.rider;
    G.dog = null;
    const goal = chooseGoal();
    G.cells[goal] = G.leg === 'pickup'
      ? { t: 'spot', kind: 'shop', emo: G.order.e }
      : { t: 'spot', kind: 'home', emo: pick(HOMES) };
    G.target = goal;
    const path = carve(G.rider, goal);
    placeObstacles();
    scrambleUntilBroken(path);
    G.moveAt = G.leg === 'deliver' && G.count >= 10 && Math.random() < 0.3 ? G.clock + 4 + Math.random() * 5 : Infinity;
    renderOrder();
    renderAll();
    flashChanged();
  }

  // briefly mark tiles the game rewrote, so a changed road never looks like it moved by itself
  function flashChanged() {
    for (const i of G.changed) {
      const b = cellEls[i];
      b.classList.remove('fresh'); void b.offsetWidth; b.classList.add('fresh');
      setTimeout(() => b.classList.remove('fresh'), 900);
    }
    G.changed = new Set();
  }

  /* ---------- order card / HUD ---------- */
  function renderOrder() {
    el.ordEmo.textContent = G.order.e;
    if (G.leg === 'pickup') {
      el.ordTitle.textContent = `ไปรับ${G.order.n}ที่ร้าน`;
      el.ordSub.textContent = 'ต่อถนนจาก 🛵 ไปที่ช่องสีเหลือง';
      el.heat.hidden = true;
    } else {
      el.ordTitle.textContent = `ส่ง${G.order.n}ให้ลูกค้า`;
      el.ordSub.textContent = 'รีบส่งก่อนข้าวเย็น!';
      el.heat.hidden = false;
    }
  }

  let lastSec = -1;
  function hud() {
    const sec = Math.ceil(G.time);
    el.time.textContent = sec;
    el.clock.classList.toggle('hurry', G.time <= 10);
    if (sec !== lastSec) {
      if (sec <= 5 && sec > 0 && lastSec !== -1) sfx('tick');
      lastSec = sec;
    }
    el.score.textContent = `฿${G.score}`;
    el.count.textContent = G.count;
    if (G.leg === 'deliver') {
      el.heatBar.style.width = G.warm + '%';
      el.heat.classList.toggle('cold', G.warm < 35);
      el.heatIcon.textContent = G.warm >= 35 ? '🔥' : G.warm > 0 ? '💨' : '🧊';
    }
  }

  function toast(text, kind) {
    const t = document.createElement('div');
    t.className = 'rr-toast' + (kind ? ' ' + kind : '');
    t.textContent = text;
    el.toasts.appendChild(t);
    while (el.toasts.children.length > 2) el.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 2600);
  }

  function addTime(s) { G.time = Math.min(MAX_TIME, G.time + s); }

  /* ---------- play ---------- */
  function onTap(e) {
    const b = e.target.closest('.rr-cell');
    if (!b || !G || !G.running || G.busy || G.paused || G.counting) return;
    const i = +b.dataset.i;
    if (G.dog && G.dog.i === i) {
      G.dog.taps++;
      b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
      sfx('pop');
      if (G.dog.taps >= DOG_TAPS) { G.dog = null; toast('🐕 ไล่หมาไปแล้ว!'); afterChange(); }
      return;
    }
    const c = G.cells[i];
    if (c.t !== 'road') return;
    if (c.lock) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); sfx('wrong'); return; }
    c.r += 1;
    sfx('flip');
    afterChange();
  }

  function afterChange() {
    const t = renderAll();
    if (t.found) ride(t.prev);
  }

  // a lucky board can already link the rider to the goal: drive off without waiting for a tap
  function autoRide() {
    setTimeout(() => {
      if (!G || !G.running || G.busy || G.paused || G.counting) return;
      const t = trace();
      if (t.found) { toast('🍀 ทางโล่งพอดี! ซิ่งเลย'); ride(t.prev); }
    }, 450);
  }

  function ride(prev) {
    const steps = [];
    for (let i = G.target; i !== G.rider; i = prev[i]) steps.unshift(i);
    G.busy = true;
    el.wrap.classList.add('riding');
    sfx('go');
    let k = 0;
    const step = () => {
      if (!G.running) return;
      if (k >= steps.length) { arrive(); return; }
      const i = steps[k++];
      placeRider(i);
      let ms = STEP_MS;
      const c = G.cells[i];
      if (c.t === 'road' && c.traffic) {
        ms += TRAFFIC_MS;
        cellEls[i].classList.add('jam');
        sfx('buzz');
      }
      G.rideTimer = setTimeout(step, ms);
    };
    step();
  }

  function arrive() {
    el.wrap.classList.remove('riding');
    cellEls.forEach((b) => b.classList.remove('jam'));
    G.rider = G.target;
    if (G.leg === 'pickup') {
      G.leg = 'deliver';
      G.warm = 100;
      addTime(PICKUP_BONUS);
      sfx('coin');
      toast(`รับ${G.order.n}แล้ว! +${PICKUP_BONUS} วิ`);
    } else {
      const tip = 5 + Math.round(G.warm * 0.25);
      const bonus = Math.max(5, Math.round(11 - G.count * 0.25));
      G.score += tip;
      G.count++;
      addTime(bonus);
      sfx(G.warm >= 70 ? 'combo' : 'point');
      toast(`ทิป ฿${tip} · +${bonus} วิ`, 'good');
      toast(review(G.warm), 'review');
      const news = NEWS[G.count];
      if (news) setTimeout(() => G && G.running && toast(news, 'news'), 700);
      G.leg = 'pickup';
      G.order = pick(SHOPS.filter((s) => s !== G.order));
    }
    newLeg();
    G.busy = false;
    hud();
    autoRide();
  }

  function review(w) {
    if (w >= 70) return '⭐⭐⭐⭐⭐ ร้อนมาก! ไรเดอร์บินมาเหรอ';
    if (w >= 40) return '⭐⭐⭐⭐ ยังอุ่นอยู่ ขอบคุณครับ';
    if (w > 0) return '⭐⭐ เริ่มเย็นแล้วนะ…';
    return '⭐ เย็นเฉียบ ต้องเข้าไมโครเวฟก่อน';
  }

  function spawnDog() {
    const onRoute = [...G.route].filter((i) => i !== G.rider && i !== G.target && G.cells[i].t === 'road');
    const roads = [];
    for (let i = 0; i < SIZE; i++) if (G.cells[i].t === 'road' && i !== G.rider) roads.push(i);
    const list = onRoute.length && Math.random() < 0.65 ? onRoute : roads;
    if (!list.length) return;
    G.dog = { i: pick(list), taps: 0, until: G.clock + 9 };
    sfx('buzz');
    toast(`🐕 หมาขวางทาง! แตะ ${DOG_TAPS} ทีไล่ไป`, 'news');
    renderAll();
  }

  function moveCustomer() {
    G.moveAt = Infinity;
    G.changed = new Set([G.target]);
    G.cells[G.target] = randomRoad();
    G.dog = null;
    const goal = chooseGoal();
    G.cells[goal] = { t: 'spot', kind: 'home', emo: pick(HOMES) };
    G.target = goal;
    const path = carve(G.rider, goal);
    scrambleUntilBroken(path);
    addTime(3);
    sfx('notify');
    toast('📞 ลูกค้าขอเปลี่ยนที่ส่ง! +3 วิ', 'news');
    renderAll();
    flashChanged();
    autoRide();
  }

  function events() {
    const L = G.count;
    if (G.dog && G.clock >= G.dog.until) { G.dog = null; if (G.busy) renderAll(); else afterChange(); }
    if (!G.busy && L >= 6 && !G.dog && G.clock >= G.nextDog) {
      spawnDog();
      G.nextDog = G.clock + 10 + Math.random() * 7;
    }
    if (L >= 8 && G.clock >= G.nextRain && !G.raining) {
      G.raining = true;
      G.rainUntil = G.clock + 10;
      G.nextRain = G.clock + 30 + Math.random() * 12;
      el.wrap.classList.add('raining');
      sfx('notify');
      toast('🌧️ ฝนตก! เวลาเดินไวขึ้น', 'news');
    }
    if (G.raining && G.clock >= G.rainUntil) {
      G.raining = false;
      el.wrap.classList.remove('raining');
      toast('☀️ ฝนหยุดแล้ว');
    }
    if (!G.busy && G.clock >= G.moveAt) moveCustomer();
  }

  function frame(ts) {
    if (!G || !G.running) return;
    const dt = Math.min(0.1, (ts - (G.last || ts)) / 1000);
    G.last = ts;
    if (!G.paused && !G.counting) {
      G.clock += dt;
      G.time -= dt * (G.raining ? 1.5 : 1);
      if (G.leg === 'deliver') G.warm = Math.max(0, G.warm - dt * WARM_DECAY);
      events();
      if (G.time <= 0) { G.time = 0; hud(); gameOver(); return; }
      hud();
    }
    requestAnimationFrame(frame);
  }

  function show(scr) {
    for (const s of [el.start, el.play, el.over]) s.hidden = s !== scr;
    el.hero.hidden = scr === el.play;
  }

  function startGame() {
    clearTimeout(G && G.rideTimer);
    G = {
      cells: Array.from({ length: SIZE }, randomRoad),
      rider: 0, target: -1, from: null, route: new Set(), changed: new Set(),
      leg: 'pickup', order: pick(SHOPS), warm: 100,
      time: START_TIME, clock: 0, score: 0, count: 0,
      dog: null, nextDog: 0, raining: false, rainUntil: 0, nextRain: 0, moveAt: Infinity,
      running: true, busy: false, paused: false, counting: true, last: 0,
    };
    lastSec = -1;
    el.toasts.innerHTML = '';
    el.wrap.classList.remove('raining', 'riding');
    el.pauseLayer.hidden = true;
    show(el.play);
    buildBoard();
    G.rider = idx(rnd(COLS), ROWS - 1);
    G.cells[G.rider] = { t: 'spot', kind: 'base', emo: '' };
    placeRider(G.rider, true);
    newLeg();
    hud();
    el.play.scrollIntoView({ block: 'start', behavior: 'smooth' });
    track('start');
    countdown(['3', '2', '1', 'ไป!'], () => {
      G.counting = false;
      requestAnimationFrame(frame);
      autoRide();
    });
  }

  function countdown(seq, done) {
    el.countLayer.hidden = false;
    let k = 0;
    const next = () => {
      if (!G || !G.running) return;
      if (k >= seq.length) { el.countLayer.hidden = true; done(); return; }
      el.countLayer.innerHTML = `<b>${seq[k]}</b>`;
      sfx(k === seq.length - 1 ? 'go' : 'count');
      k++;
      setTimeout(next, k === seq.length ? 450 : 650);
    };
    next();
  }

  function rankOf(n) {
    if (n === 0) return 'ยังไม่ได้ส่งเลยสักออเดอร์ 😅';
    if (n < 5) return 'ไรเดอร์มือใหม่ 🛵';
    if (n < 10) return 'ไรเดอร์ขาประจำ ⭐';
    if (n < 20) return 'ไรเดอร์ดาวรุ่ง 🌟';
    if (n < 30) return 'ไรเดอร์ระดับตำนาน 🏆';
    return 'ไรเดอร์เทพเจ้าความเร็ว ⚡';
  }

  function gameOver() {
    G.running = false;
    clearTimeout(G.rideTimer);
    sfx('timeup');
    const best = readBest();
    const record = !best || G.score > best.score;
    if (record) writeBest({ score: G.score, count: G.count });
    G.record = record && G.score > 0;
    G.best = best;
    $('overScore').textContent = `฿${G.score}`;
    $('overCount').textContent = G.count;
    $('overRank').textContent = rankOf(G.count);
    $('overRecord').hidden = !record || G.score === 0;
    $('overBest').textContent = record ? '' : `สถิติสูงสุด ฿${best.score} · ส่ง ${best.count} ออเดอร์`;
    track('over', { score: G.score, deliveries: G.count });
    setTimeout(() => {
      show(el.over);
      if (record && G.score > 0) sfx('fanfare');
      el.over.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 900);
  }

  function renderBest() {
    const b = readBest();
    $('bestBox').textContent = b ? `🏆 สถิติสูงสุด ฿${b.score} · ส่ง ${b.count} ออเดอร์` : 'ยังไม่มีสถิติ ลองเล่นรอบแรกเลย!';
  }

  function setPaused(p) {
    if (!G || !G.running || G.counting) return;
    G.paused = p;
    el.pauseLayer.hidden = !p;
    G.last = 0;
    if (!p) autoRide();
  }

  /* ---------- score card image ---------- */
  const tt = (str) => (window.STAYGO_I18N ? window.STAYGO_I18N.t(str) : str);
  const loadImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const shareText = () => tt(`🛵 ด่วนจี๋ทะลุแยก: ส่งได้ ${G.count} ออเดอร์ รายได้ ฿${G.score}`) + `\n${tt('มาแข่งกัน')} 👉 ${URL}`;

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
    c.fillStyle = '#231f20';
    rrect(c, x, y + shadow, w, h, r); c.fill();
    c.fillStyle = fill;
    rrect(c, x, y, w, h, r); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#231f20'; c.stroke();
  }
  function fitText(c, text, x, y, maxW, font, size) {
    let s = size;
    do { c.font = font.replace('{s}', s); s -= 2; } while (c.measureText(text).width > maxW && s > 20);
    c.fillText(text, x, y);
  }

  async function drawCard() {
    const W = 1080, H = 1350, CX = W / 2;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const th = '"Mitr", "Kanit", sans-serif', head = '"Kanit", "Mitr", sans-serif', num = '"Fredoka", "Mitr", sans-serif';
    try {
      await Promise.all(['800 80px Kanit', '600 48px Mitr', '400 36px Mitr', '700 120px Fredoka'].map((f) => document.fonts.load(f)));
    } catch { /* system fonts */ }
    const logo = await loadImg('/assets/image/staygo-logo.png');

    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W, H);
    panel(c, 50, 44, W - 100, H - 110, 56, '#ffffff', 14);

    if (logo) { const lw = 230, lh = lw * (logo.height / logo.width); c.drawImage(logo, CX - lw / 2, 84, lw, lh); }

    // little road scene: shop -> rider on a blue route -> house
    const bx = 110, by = 260, bw = W - 220, bh = 250;
    c.save(); rrect(c, bx, by, bw, bh, 34); c.clip();
    c.fillStyle = '#b7e19c'; c.fillRect(bx, by, bw, bh);
    c.fillStyle = '#a9d98d';
    for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) c.fillRect(bx + i * (bw / 12), by + j * (bh / 3), bw / 12, bh / 3);
    c.restore();
    rrect(c, bx, by, bw, bh, 34); c.lineWidth = 7; c.strokeStyle = '#231f20'; c.stroke();
    c.strokeStyle = '#1a9bf0'; c.lineWidth = 46; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath(); c.moveTo(bx + 110, by + 170); c.lineTo(bx + 330, by + 170); c.lineTo(bx + 330, by + 85); c.lineTo(bx + bw - 330, by + 85); c.lineTo(bx + bw - 330, by + 170); c.lineTo(bx + bw - 110, by + 170); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [e, x, y] of [['🍜', bx + 95, by + 170], ['🏠', bx + bw - 95, by + 170]]) {
      panel(c, x - 58, y - 58, 116, 116, 26, '#ffc21a', 6);
      c.font = '70px sans-serif'; c.fillStyle = '#000'; c.fillText(e, x, y + 4);
    }
    c.font = '96px sans-serif'; c.fillText('🛵', CX, by + 80);

    c.fillStyle = '#231f20';
    fitText(c, tt('ด่วนจี๋ทะลุแยก'), CX, 600, W - 220, `800 {s}px ${head}`, 92);
    fitText(c, tt(rankOf(G.count)), CX, 690, W - 220, `600 {s}px ${th}`, 50);

    const sy = 750, sw = 400, sh = 250;
    for (const [k, label, val, color] of [[0, tt('รายได้'), `฿${G.score}`, '#0f7a4f'], [1, tt('ส่งสำเร็จ'), String(G.count), '#231f20']]) {
      const x = k ? CX + 20 : CX - 20 - sw;
      panel(c, x, sy, sw, sh, 36, '#fff3d6', 8);
      c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`; c.fillText(label, x + sw / 2, sy + 62);
      c.fillStyle = color; fitText(c, val, x + sw / 2, sy + 160, sw - 50, `700 {s}px ${num}`, 128);
    }

    let fy = 1090;
    if (G.record) {
      c.font = `600 44px ${th}`;
      const t = tt('🏆 สถิติใหม่!');
      const tw = c.measureText(t).width + 70;
      panel(c, CX - tw / 2, fy - 42, tw, 84, 42, '#ffc21a', 6);
      c.fillStyle = '#231f20'; c.fillText(t, CX, fy + 2);
    } else if (G.best) {
      c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`;
      c.fillText(tt(`สถิติสูงสุด ฿${G.best.score} · ส่ง ${G.best.count} ออเดอร์`), CX, fy);
    }

    c.fillStyle = '#231f20'; c.font = `600 40px ${th}`; c.fillText(tt('มาแข่งกันได้ที่'), CX, 1185);
    c.fillStyle = '#1a9bf0'; c.font = `600 44px ${num}`; c.fillText('staygoch.com/games/rider-rush', CX, 1240);

    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }

  const sheet = {
    el: $('shareSheet'), img: $('shareImg'), go: $('shareGo'), save: $('shareSave'), copy: $('shareCopy'),
    blob: null, url: '',
  };
  async function openShare() {
    track('share_open');
    sheet.el.hidden = false;
    sheet.img.removeAttribute('src');
    sheet.el.classList.add('loading');
    sheet.copy.textContent = 'คัดลอกข้อความ 📋';
    if (sheet.url) URL_.revokeObjectURL(sheet.url);
    sheet.blob = await drawCard();
    sheet.url = URL_.createObjectURL(sheet.blob);
    sheet.img.src = sheet.url;
    sheet.save.href = sheet.url;
    sheet.save.download = `staygo-express-rush-${G.score}.png`;
    sheet.el.classList.remove('loading');
    const file = new File([sheet.blob], sheet.save.download, { type: 'image/png' });
    sheet.go.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
    sheet.file = file;
  }
  async function shareImage() {
    track('share', { share_type: 'image' });
    try { await navigator.share({ files: [sheet.file], text: shareText() }); } catch { /* cancelled */ }
  }
  async function copyText() {
    track('share', { share_type: 'text' });
    try { await navigator.clipboard.writeText(shareText()); sheet.copy.textContent = 'คัดลอกแล้ว ✓'; } catch { /* blocked */ }
  }
  const URL_ = window.URL;

  el.board.addEventListener('click', onTap);
  $('startBtn').addEventListener('click', startGame);
  $('againBtn').addEventListener('click', startGame);
  $('pauseBtn').addEventListener('click', () => setPaused(true));
  $('resumeBtn').addEventListener('click', () => setPaused(false));
  $('quitBtn').addEventListener('click', () => { el.pauseLayer.hidden = true; G.paused = false; G.time = 0; G.last = 0; hud(); gameOver(); });
  $('shareBtn').addEventListener('click', openShare);
  sheet.go.addEventListener('click', shareImage);
  sheet.copy.addEventListener('click', copyText);
  sheet.save.addEventListener('click', () => track('share', { share_type: 'save' }));
  $('shareClose').addEventListener('click', () => { sheet.el.hidden = true; });
  addEventListener('staygo:lang', () => { if (!sheet.el.hidden && G) openShare(); });
  sheet.el.addEventListener('click', (e) => { if (e.target === sheet.el) sheet.el.hidden = true; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.el.hidden) { sheet.el.hidden = true; return; }
    if (e.key === 'Escape' && G && G.running) setPaused(!G.paused);
  });
  renderBest();
  import('/assets/js/fx3d/sprites.js')
    .then((m) => {
      if (!m.url('rider', 150)) return;
      S3 = m;
      if (!G || !rider) return;
      cellEls.forEach((b) => delete b.dataset.key);
      renderAll();
      faceRider(1, 0);
    })
    .catch((e) => console.warn('3D pictures unavailable', e));
})();
