/* แก๊งค์ซ่า ฝ่าบอร์ดเกม! — an endless survivor game starring the STAYGO crew.
 * The crew is trapped inside a giant board game box. Drag anywhere to walk; weapons fire on
 * their own. Board pieces that came alive pour in, a boss arrives every 10 minutes, and a
 * "house rule" card flips every 90 s and changes the game for a while. Survive as long as you can.
 *
 * Tables live in data.js, drawing in art.js. Follows OpenGame's split of config / systems /
 * debug checks (github.com/leigest519/OpenGame): selfCheck() runs on load and ?debug exposes
 * fast-forward hooks used for bot balancing.
 */
(() => {
  'use strict';
  const { CONFIG, CHARACTERS, WEAPONS, PASSIVES, COMBOS, MISSIONS, STAT_LABELS, ENEMIES, TIMELINE, HOUSE_RULES, BOSSES, FATE, DUOS, ART } = window.GS;
  const STEP = 1 / 60;
  const BEST_KEY = 'staygo-gang-best';
  const BOOK_KEY = 'staygo-gang-combos'; // combos this device has ever found, for the combo book
  const URL = 'https://www.staygoch.com/games/gang-survivors/';

  /* ---------- helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const rnd = Math.random;
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const tt = (s) => (window.STAYGO_I18N ? window.STAYGO_I18N.t(s) : s);
  const sfxLast = {};
  const sfx = (n, gap = 0) => {
    const now = performance.now();
    if (gap && sfxLast[n] && now - sfxLast[n] < gap) return;
    sfxLast[n] = now;
    try { if (window.SFX && !BOT) window.SFX.play(n); } catch { /* no sound */ }
  };
  const track = (action, extra) => { if (typeof window.gtag === 'function' && !BOT) window.gtag('event', 'gang_survivors', Object.assign({ game_action: action }, extra || {})); };
  const readBest = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || {}; } catch { return {}; } };
  const readBook = () => { try { const b = JSON.parse(localStorage.getItem(BOOK_KEY)); return Array.isArray(b) ? b : []; } catch { return []; } };
  const writeBest = (b) => { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch { /* private mode */ } };
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  let BOT = false;
  // seeded RNG (mulberry32) for the daily challenge: same character, buddy, level-up offers and rule cards for everyone that day
  function makeRng(str) {
    let h = 1779033703 ^ str.length;
    for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const todayKey = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const dailyMain = (key) => CHARACTERS[Math.floor(makeRng('daily|' + key)() * CHARACTERS.length)];
  const dayLabel = (key) => { const [, m, d] = key.split('-'); return `${+d}/${+m}`; };
  const R = () => (S && S.rng ? S.rng() : Math.random());
  const pickR = (a) => a[Math.floor(R() * a.length)];

  /* ---------- OpenGame debug-protocol self check ---------- */
  function selfCheck() {
    const errs = [];
    CHARACTERS.forEach((ch) => {
      if (!WEAPONS[ch.weapon]) errs.push(`${ch.id}: unknown weapon "${ch.weapon}"`);
      if (!['timesup', 'newrule', 'pokerface', 'fate', 'flip'].includes(ch.special.id)) errs.push(`${ch.id}: unknown special "${ch.special.id}"`);
      Object.keys(ch.stats).forEach((k) => { if (!['speedX', 'xpX', 'dodge', 'crit', 'hpX'].includes(k)) errs.push(`${ch.id}: unknown stat "${k}"`); });
    });
    const kinds = ['bounce', 'fan', 'rulezone', 'pulse', 'stomp', 'coin', 'cone', 'scatter'];
    Object.entries(WEAPONS).forEach(([id, w]) => {
      if (!kinds.includes(w.kind)) errs.push(`${id}: unknown kind "${w.kind}"`);
      if (w.lv.length !== CONFIG.maxLevel - 1) errs.push(`${id}: needs ${CONFIG.maxLevel - 1} level steps`);
      [...w.lv, w.evo.mods].forEach((m) => Object.keys(m).forEach((k) => { const b = k.endsWith('X') ? k.slice(0, -1) : k; if (!(b in w.base)) errs.push(`${id}: mod "${k}" has no base stat`); }));
    });
    Object.entries(PASSIVES).forEach(([id, p]) => Object.keys(p.mods).forEach((k) => { if (!['hpX', 'speedX', 'magnetX', 'crit', 'cdX', 'areaX'].includes(k)) errs.push(`passive ${id}: unknown mod "${k}"`); }));
    const drawn = ART.enemyTypes();
    Object.entries(ENEMIES).forEach(([id, e]) => {
      if (!drawn.includes(id)) errs.push(`enemy ${id} has no drawing`);
      if (e.splitInto && !ENEMIES[e.splitInto]) errs.push(`enemy ${id} splits into unknown "${e.splitInto}"`);
    });
    TIMELINE.forEach((m, i) => Object.keys(m.mix).forEach((t) => { if (!ENEMIES[t]) errs.push(`minute ${i}: unknown enemy "${t}"`); }));
    if (TIMELINE.length !== 10) errs.push('TIMELINE should script exactly 10 minutes');
    if (FATE.length !== 6) errs.push('FATE needs 6 faces');
    Object.entries(HOUSE_RULES).forEach(([id, r]) => { if (!(r.risk >= 0)) errs.push(`rule ${id} needs a risk`); });
    DUOS.forEach((d) => {
      d.pair.forEach((id) => { if (!CHARACTERS.some((c) => c.id === id)) errs.push(`duo "${d.name}": unknown character "${id}"`); });
      Object.keys(d.mods).forEach((k) => { if (!['hpX', 'speedX', 'crit', 'cdX', 'areaX', 'xpX', 'dodge'].includes(k)) errs.push(`duo "${d.name}": unknown mod "${k}"`); });
    });
    Object.entries(COMBOS).forEach(([id, c]) => [c.a, c.b].forEach((x) => { if (!WEAPONS[x] && !PASSIVES[x]) errs.push(`combo ${id}: unknown item "${x}"`); }));
    Object.values(WEAPONS).forEach((w) => Object.keys(w.base).forEach((k) => { if (!STAT_LABELS[k]) errs.push(`weapon stat "${k}" has no label in STAT_LABELS`); }));
    if (errs.length) console.error('[gang-survivors] self check failed:\n- ' + errs.join('\n- '));
    return errs;
  }
  window.__gangCheck = selfCheck;
  selfCheck();
  ART.loadOverrides(CHARACTERS);

  /* ---------- state ---------- */
  let S = null;
  let chosen = CHARACTERS[0].id;
  let soonOpen = false; // the mystery 'coming soon' card is being shown
  const MYSTERY = { id: 'soon', look: { skin: '#3d3a4a', hair: '#26232f', hairStyle: 'spiky', shirt: '#3d3a4a', pants: '#26232f', acc: 'none', accColor: '#26232f' } };
  const el = {
    hero: $('hero'), select: $('scrSelect'), play: $('scrPlay'), over: $('scrOver'), stage: $('stage'), cv: $('cv'),
    toasts: $('toasts'), pick: $('pickLayer'), pause: $('pauseLayer'), rule: $('ruleCard'), boss: $('bossBar'),
    hp: $('hpFill'), hpText: $('hpText'), xp: $('xpFill'), lv: $('hudLv'), time: $('hudTime'), kills: $('hudKills'), special: $('specialBtn'),
  };
  const ctx = el.cv.getContext('2d');
  const HUE_OK = 'filter' in ctx; // canvas filters (hue-rotate) where the browser supports them; the rainbow ring shows everywhere

  function newRun(chId, daily) {
    const ch = CHARACTERS.find((c) => c.id === chId) || CHARACTERS[0];
    S = {
      daily: daily || null, rng: daily ? makeRng('run|' + daily) : null, buddy: null, bud: null, duo: null,
      ch, t: 0, running: true, paused: false, offer: null, offerQueue: 0, rev: 1, st: null, statRev: 0,
      p: { x: 0, y: 0, hp: 1, r: CONFIG.player.r, inv: 0, face: 1, moving: false, anim: 0, mx: 0, my: 0 },
      weapons: [], passives: {}, lv: 1, xp: 0, need: CONFIG.xpNeed(1), kills: 0, bossKills: 0, charge: 0,
      enemies: [], eproj: [], proj: [], gems: [], fx: [], texts: [], chests: [], potions: [], potionNext: CONFIG.potion.every, marks: [],
      rule: null, ruleNext: CONFIG.rules.first, lastRule: null,
      bossNext: CONFIG.bossEvery, bossNum: 0, bosses: [],
      spawnAcc: 0, events: new Set(), specialUses: 0, specialCd: 0, freezeT: 0, slowT: 0, invulnT: 0, decoy: null,
      shake: 0, hitstop: 0, dealt: 0, combos: new Set(), casinoT: 3,
      mission: null, missionNext: CONFIG.missions.first, lastMission: null, missionsDone: 0, missionReward: false, gemsGot: 0,
    };
    S.weapons.push(newWeapon(ch.weapon));
    S.p.hp = pstats().maxHp;
  }
  const newWeapon = (id) => ({ id, lv: 1, evo: false, cd: 0.3, rev: 0, sp: null, ring: [] });

  /* ---------- stats ---------- */
  function pstats() {
    if (S.statRev === S.rev && S.st) return S.st;
    const b = CONFIG.player, cs = S.ch.stats;
    let hpX = cs.hpX || 1, speedX = cs.speedX || 1, magnetX = 1, crit = b.crit + (cs.crit || 0), cdX = 1, areaX = 1;
    for (const [id, lv] of Object.entries(S.passives)) {
      const m = PASSIVES[id].mods;
      hpX += (m.hpX || 0) * lv; speedX += (m.speedX || 0) * lv; magnetX += (m.magnetX || 0) * lv;
      crit += (m.crit || 0) * lv; cdX += (m.cdX || 0) * lv; areaX += (m.areaX || 0) * lv;
    }
    let xpX = cs.xpX || 1, dodge = b.dodge + (cs.dodge || 0);
    if (S.buddy) {
      const k = CONFIG.buddy.share, bs = S.buddy.stats;
      if (bs.hpX) hpX += (bs.hpX - 1) * k;
      if (bs.speedX) speedX += (bs.speedX - 1) * k;
      if (bs.xpX) xpX += (bs.xpX - 1) * k;
      crit += (bs.crit || 0) * k; dodge += (bs.dodge || 0) * k;
    }
    if (S.duo) { const m = S.duo.mods; hpX += m.hpX || 0; speedX += m.speedX || 0; crit += m.crit || 0; cdX += m.cdX || 0; areaX += m.areaX || 0; xpX += m.xpX || 0; dodge += m.dodge || 0; }
    S.st = { maxHp: Math.round(b.hp * hpX), speed: b.speed * speedX, magnet: b.magnet * magnetX, crit, cdX: Math.max(0.45, cdX), areaX, xpX, dodge };
    S.statRev = S.rev;
    return S.st;
  }
  function wspec(w) {
    if (w.rev === S.rev && w.sp) return w.sp;
    const d = WEAPONS[w.id];
    const s = Object.assign({}, d.base);
    const apply = (m) => { for (const [k, v] of Object.entries(m)) { if (k.endsWith('X')) s[k.slice(0, -1)] *= v; else s[k] += v; } };
    d.lv.slice(0, w.lv - 1).forEach(apply);
    if (w.evo) apply(d.evo.mods);
    const st = pstats();
    if ('cd' in s) s.cd *= st.cdX;
    if ('tick' in s) s.tick *= st.cdX;
    for (const k of ['radius', 'boomR', 'reach']) if (k in s) s[k] *= st.areaX;
    w.sp = s; w.rev = S.rev;
    return s;
  }
  const minutes = () => S.t / 60;
  const ruleOn = (id) => S.rule && S.rule.on && S.rule.id === id;
  const sizeMul = () => (ruleOn('tiny') ? 0.62 : 1);
  const combo = (id) => S.combos.has(id);
  const itemLv = (id) => (WEAPONS[id] ? (S.weapons.find((w) => w.id === id) || { lv: 0 }).lv : S.passives[id] || 0);
  const combosReady = () => Object.keys(COMBOS).filter((id) => !S.combos.has(id) && itemLv(COMBOS[id].a) >= CONFIG.comboLv && itemLv(COMBOS[id].b) >= CONFIG.comboLv);
  const itemE = (id) => (WEAPONS[id] || PASSIVES[id]).e;
  /* ---------- obstacles on the table (fixed per map chunk, the same for everyone) ---------- */
  const OB = CONFIG.obstacles;
  const obsCache = new Map();
  function chunkObs(cx, cy) {
    const k = cx + ',' + cy;
    let list = obsCache.get(k);
    if (list) return list;
    if (obsCache.size > 600) obsCache.clear();
    const r = makeRng('obs|' + k);
    list = [];
    const roll = r(), n = roll < 0.3 ? 0 : roll < 0.8 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const x = cx * OB.chunk + 50 + r() * (OB.chunk - 100), y = cy * OB.chunk + 50 + r() * (OB.chunk - 100);
      if (Math.hypot(x, y) < OB.clear) continue;
      const rad = OB.r[0] + r() * (OB.r[1] - OB.r[0]);
      if (list.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + rad + 40)) continue;
      list.push({ obstacle: true, x, y, r: rad, kind: OB.kinds[Math.floor(r() * OB.kinds.length)], flip: r() < 0.5, hue: Math.floor(r() * 4) });
    }
    obsCache.set(k, list);
    return list;
  }
  function eachObs(x0, y0, x1, y1, fn) {
    const c0 = Math.floor(x0 / OB.chunk), c1 = Math.floor(x1 / OB.chunk), r0 = Math.floor(y0 / OB.chunk), r1 = Math.floor(y1 / OB.chunk);
    for (let cx = c0; cx <= c1; cx++) for (let cy = r0; cy <= r1; cy++) for (const o of chunkObs(cx, cy)) fn(o);
  }
  // push a round thing out of any obstacle (footprints are squashed ellipses); returns the push normal if it hit
  function pushOut(ent, rad) {
    let hitN = null;
    eachObs(ent.x - rad - OB.r[1], ent.y - rad - OB.r[1], ent.x + rad + OB.r[1], ent.y + rad + OB.r[1], (o) => {
      const dx = ent.x - o.x, dy = (ent.y - o.y) * OB.squash, d = Math.hypot(dx, dy), min = o.r + rad;
      if (d >= min) return;
      const nx = d > 0.01 ? dx / d : 1, ny = d > 0.01 ? dy / d : 0;
      ent.x = o.x + nx * min; ent.y = o.y + (ny * min) / OB.squash;
      hitN = [nx, ny];
    });
    return hitN;
  }
  const ruleXp = () => (S.rule && S.rule.on && S.rule.picked ? 1 + CONFIG.rules.xpPerRisk * S.rule.risk : 1);

  /* ---------- spatial hash ---------- */
  const CELL = 48;
  const grid = new Map();
  const ck = (cx, cy) => (cx + 50000) * 100003 + (cy + 50000);
  function gridBuild() {
    grid.clear();
    for (const e of S.enemies) {
      if (e.dead) continue;
      const k = ck(Math.floor(e.x / CELL), Math.floor(e.y / CELL));
      let a = grid.get(k);
      if (!a) { a = []; grid.set(k, a); }
      a.push(e);
    }
  }
  function query(x, y, r, fn) {
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const a = grid.get(ck(cx, cy));
      if (a) for (let i = 0; i < a.length; i++) if (!a[i].dead && fn(a[i]) === false) return;
    }
  }
  function nearest(x, y, maxR, skip) {
    let best = null, bd = maxR * maxR;
    for (const e of S.enemies) {
      if (e.dead || (skip && skip.has(e))) continue;
      const dx = e.x - x, dy = e.y - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /* ---------- view ---------- */
  let W = 0, H = 0, DPR = 1, SC = 1;
  let tableLight;
  const view = () => ({ hw: W / SC / 2, hh: H / SC / 2 });
  function resize() {
    W = el.stage.clientWidth || innerWidth; H = el.stage.clientHeight || innerHeight;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    SC = clamp(Math.min(W, H) / 480, 0.72, 1.35);
    el.cv.width = Math.round(W * DPR); el.cv.height = Math.round(H * DPR);
    ART.setRes(DPR * SC);
    // Keep the pool of warm light in screen space. Only tint the board,
    // never the danger zones, sprites or HUD.
    tableLight = ctx.createRadialGradient(W * 0.46, H * 0.45, 0, W / 2, H / 2, Math.hypot(W, H) * 0.52);
    tableLight.addColorStop(0, 'rgba(255,247,178,.22)');
    tableLight.addColorStop(0.55, 'rgba(255,255,210,0)');
    tableLight.addColorStop(1, 'rgba(15,57,75,.30)');
  }

  /* ---------- spawning ---------- */
  function spawnEnemy(type, x, y) {
    if (type === 'wizard' && S && !S.sawWizard) { S.sawWizard = true; toast('🧙 หมากพ่อมดเรียกฟ้าผ่า! เห็นวงเหลืองให้รีบหลบ', 'news'); }
    const def = ENEMIES[type], m = minutes();
    const hpMul = 1 + CONFIG.hpRamp[0] * m + CONFIG.hpRamp[1] * m * m;
    const spdMul = Math.min(CONFIG.speedRamp[1], 1 + CONFIG.speedRamp[0] * m);
    const e = {
      type, def, x, y, hp: def.hp * hpMul, max: def.hp * hpMul, spd: def.speed * spdMul * (0.92 + rnd() * 0.16),
      dmg: def.dmg * (1 + CONFIG.dmgRamp * m), r: def.r, xp: def.xp, flash: 0, flip: false, anim: rnd() * 2,
      kx: 0, ky: 0, slowF: 0, slowT: 0, t: rnd() * 3, phase: rnd() * 6.28, ht: null, dead: false, id: (S.uid = (S.uid || 0) + 1),
    };
    S.enemies.push(e);
    return e;
  }
  // 🌈 rainbow elite: much tougher and harder-hitting, drops about 1.5 levels of XP
  function makeElite(e) {
    const E = CONFIG.elite;
    e.elite = true; e.hp *= E.hp; e.max = e.hp; e.dmg = Math.max(e.dmg, 6) * E.dmg; e.spd *= E.speed; e.r *= E.size; e.hue = rnd() * 360;
    if (!S.eliteToast || S.t - S.eliteToast > 25) { S.eliteToast = S.t; toast('🌈 ศัตรูสีรุ้งโผล่มา! อึดมาก แต่ปราบได้แต้มเพียบ', 'news'); }
  }
  function edgePoint() {
    const { hw, hh } = view();
    const a = rnd() * Math.PI * 2, R = Math.hypot(hw, hh) + CONFIG.spawnPad;
    return [S.p.x + Math.cos(a) * R, S.p.y + Math.sin(a) * R];
  }
  function mixAt(m) {
    if (m < 10) {
      const i = Math.floor(m), next = i < 9 ? TIMELINE[i + 1].rate : CONFIG.lateRate[0];
      return { rate: TIMELINE[i].rate + (next - TIMELINE[i].rate) * (m - i), mix: TIMELINE[i].mix };
    }
    const idx = 6 + ((Math.floor(m) - 10) % 4);
    const rate = Math.min(CONFIG.lateRate[2], CONFIG.lateRate[0] + CONFIG.lateRate[1] * (m - 10));
    return { rate, mix: TIMELINE[idx].mix };
  }
  function pickType(mix) {
    let r = rnd() * Object.values(mix).reduce((a, b) => a + b, 0);
    for (const [t, w] of Object.entries(mix)) { r -= w; if (r <= 0) return t; }
    return 'pawn';
  }
  function spawnTick(dt) {
    const m = minutes();
    const entry = mixAt(m);
    const surge = Math.pow(2, Math.floor(S.t / CONFIG.surgeEvery));
    if (surge > (S.surge || 1)) { S.surge = surge; toast(`⚠️ ศัตรูบุกหนักขึ้น! เกิดเพิ่มเป็น ×${surge}`, 'boss'); sfx('alarm'); }
    let rate = Math.min(CONFIG.maxRate, entry.rate * surge) * (ruleOn('double') ? 2 : 1) * (S.bosses.length ? CONFIG.bossSpawnMul : 1);
    S.spawnAcc += rate * dt;
    while (S.spawnAcc >= 1) {
      S.spawnAcc--;
      if (S.enemies.length >= CONFIG.enemyCap) { S.spawnAcc = 0; break; }
      const [x, y] = edgePoint();
      spawnEnemy(pickType(entry.mix), x, y);
    }
    // a rainbow elite every so often
    const E = CONFIG.elite;
    if (S.eliteNext == null) S.eliteNext = E.first * (0.8 + rnd() * 0.4);
    if (S.t >= S.eliteNext && !S.bosses.length) {
      const [x, y] = edgePoint();
      makeElite(spawnEnemy(pickType(entry.mix), x, y));
      const gap = E.every[0] + (E.every[1] - E.every[0]) * Math.min(1, m / E.rampMin);
      S.eliteNext = S.t + gap * (0.8 + rnd() * 0.4);
    }
    // scripted events: a ring of pawns, a swarm of cards; after minute 10 one every 3 minutes
    const mi = Math.floor(m);
    const ev = mi < 10 ? TIMELINE[mi].event : (mi % 3 === 0 ? (mi % 6 === 0 ? 'ring' : 'swarm') : null);
    if (ev && !S.events.has(mi) && !S.bosses.length) {
      S.events.add(mi);
      const { hw, hh } = view();
      if (ev === 'ring') {
        const R = Math.hypot(hw, hh) * 0.95, n = 28 + Math.min(52, mi * 3);
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; spawnEnemy('pawn', S.p.x + Math.cos(a) * R, S.p.y + Math.sin(a) * R); }
        toast('♟️ เบี้ยล้อมวงแล้ว! หาทางฝ่าออกไป', 'news');
      } else {
        const a = rnd() * Math.PI * 2, R = Math.hypot(hw, hh) + 40;
        for (let i = 0; i < 24 + Math.min(50, mi * 2); i++) spawnEnemy('card', S.p.x + Math.cos(a) * R + (rnd() - 0.5) * 120, S.p.y + Math.sin(a) * R + (rnd() - 0.5) * 120);
        toast('🃏 ฝูงไพ่บินมาแล้ว!', 'news');
      }
      sfx('alarm');
    }
  }

  /* ---------- bosses ---------- */
  function spawnBoss(idx, lap, offsetA) {
    const def = BOSSES[idx];
    const [x, y] = edgePoint();
    const ox = Math.cos(offsetA) * 60, oy = Math.sin(offsetA) * 60;
    const hp = def.hp * Math.pow(CONFIG.bossLapMul, lap) * (1 + 0.03 * minutes());
    const b = {
      boss: true, bdef: def, id: def.id, type: def.id, x: x + ox, y: y + oy, hp, max: hp, spd: def.speed, dmg: def.dmg * (1 + CONFIG.dmgRamp * minutes()),
      r: def.r, xp: def.xp, flash: 0, flip: false, anim: 0, kx: 0, ky: 0, slowF: 0, slowT: 0, t: 0, age: 0, lap, enraged: false,
      a1: 2.5, a2: 5, a3: 3, tele: null, lid: 0, dead: false, ht: null, segs: null, trail: null,
    };
    if (def.id === 'dragon') {
      b.trail = [];
      b.segs = [];
      for (let i = 0; i < def.segments; i++) {
        const sgm = { ref: b, seg: true, type: 'seg', face: 1 + Math.floor(rnd() * 6), x: b.x, y: b.y, r: 18, flash: 0, dead: false, roll: 1 + rnd() * 2 };
        b.segs.push(sgm); S.enemies.push(sgm);
      }
    }
    S.enemies.push(b);
    S.bosses.push(b);
  }
  function startBossWave() {
    const n = S.bossNum, idx = n % 3, lap = Math.floor(n / 3);
    spawnBoss(idx, lap, 0);
    if (n >= 5) spawnBoss((idx + 1) % 3, lap, Math.PI);
    S.bossNum++;
    S.bossNext += CONFIG.bossEvery;
    const names = S.bosses.map((b) => b.bdef.name).join(' + ');
    toast(`👑 บอสมาแล้ว: ${names}`, 'boss');
    sfx('alarm');
    S.shake = 0.5;
  }
  function bossUpdate(b, dt, k) {
    const p = targetOf();
    b.age += dt;
    if (!b.enraged && b.age > CONFIG.bossEnrage) { b.enraged = true; toast(`😡 ${b.bdef.name} โกรธแล้ว!`, 'boss'); }
    const rage = b.enraged ? 1.5 : 1, cdm = b.enraged ? 0.6 : 1;
    const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (b.id === 'mimic') {
      if (!b.tele) { b.x += (dx / d) * b.spd * rage * k * dt; b.y += (dy / d) * b.spd * rage * k * dt; }
      b.a1 -= dt * k; b.a2 -= dt * k;
      if (b.a1 <= 0 && !b.tele) { b.tele = { kind: 'slam', t: 0.9, x: b.x, y: b.y - 30, r: 150 }; b.a1 = 4 * cdm; }
      if (b.a2 <= 0) { b.a2 = 6 * cdm; for (let i = 0; i < 6 + b.lap * 2; i++) { const a = (i / 6) * Math.PI * 2; spawnEnemy('pawn', b.x + Math.cos(a) * 50, b.y + Math.sin(a) * 30); } }
      b.lid = Math.max(0, b.lid - dt * 2);
    } else if (b.id === 'keeper') {
      if (!b.tele) { b.x += (dx / d) * b.spd * rage * k * dt; b.y += (dy / d) * b.spd * rage * k * dt; }
      b.a1 -= dt * k; b.a2 -= dt * k;
      if (b.a1 <= 0) { b.a1 = 3 * cdm; burst(b.x, b.y - 50, b.enraged ? 12 : 8, 170, 9); }
      if (b.a2 <= 0 && !b.tele) {
        b.a2 = 6 * cdm;
        const a = rnd() * Math.PI * 2;
        b.tele = { kind: 'warp', t: 0.8, x: p.x + Math.cos(a) * 130, y: p.y + Math.sin(a) * 130, r: 46 };
      }
    } else {
      // dice dragon: weaving chase, the body follows the head's trail
      b.t += dt * k;
      const wv = Math.sin(b.t * 2.2) * 0.9;
      const ang = Math.atan2(dy, dx) + wv;
      b.x += Math.cos(ang) * b.spd * rage * k * dt; b.y += Math.sin(ang) * b.spd * rage * k * dt;
      b.flip = Math.cos(ang) > 0;
      b.trail.unshift([b.x, b.y]);
      if (b.trail.length > 400) b.trail.length = 400;
      b.segs.forEach((sg, i) => {
        const tp = b.trail[Math.min(b.trail.length - 1, (i + 1) * 9)];
        sg.x = tp[0]; sg.y = tp[1];
        sg.roll -= dt * k * (b.enraged ? 1.6 : 1);
        if (sg.roll <= 0) {
          sg.roll = 2.5 + rnd();
          sg.face = 1 + Math.floor(rnd() * 6);
          if (sg.face === 6) shootAt(sg.x, sg.y - 18, p.x, p.y, 200, 10);
        }
      });
    }
    // lap 2+: every boss borrows a move from the others
    if (b.lap >= 1) {
      b.a3 -= dt * k;
      if (b.a3 <= 0) { b.a3 = 5 * cdm; if (b.id === 'mimic') burst(b.x, b.y - 40, 8, 170, 9); else if (!b.tele) b.tele = { kind: 'slam', t: 0.9, x: b.x, y: b.y - 20, r: 130 }; }
    }
    if (b.tele) {
      b.tele.t -= dt * k;
      if (b.tele.t <= 0) {
        const T = b.tele;
        b.tele = null;
        if (T.kind === 'slam') {
          b.lid = 1;
          ringFx(T.x, T.y, T.r, '#e8202a');
          S.shake = Math.max(S.shake, 0.35);
          if (Math.hypot(S.p.x - T.x, S.p.y - T.y) < T.r) hurtPlayer(b.dmg * 1.3);
          sfx('land');
        } else { b.x = T.x; b.y = T.y; puff(b.x, b.y - 40, '#c4b5fd', 2); sfx('flip'); }
      }
    }
  }
  function burst(x, y, n, speed, dmg) {
    const off = rnd() * 6.28;
    for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; S.eproj.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: dmg * (1 + CONFIG.dmgRamp * minutes()), life: 4, rot: a }); }
  }
  function shootAt(x, y, tx, ty, speed, dmg) {
    const a = Math.atan2(ty - y, tx - x);
    S.eproj.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg: dmg * (1 + CONFIG.dmgRamp * minutes()), life: 4, rot: a });
  }
  function bossDown(b) {
    S.bossKills++;
    if (S.bossKills === 1 && !S.buddy) setTimeout(() => S && S.running && joinBuddy(), BOT ? 0 : 1200);
    S.bosses = S.bosses.filter((x) => x !== b);
    if (b.segs) b.segs.forEach((s) => { s.dead = true; puff(s.x, s.y - 18, '#fff', 1.2); });
    for (let i = 0; i < 18; i++) dropGem(b.x + (rnd() - 0.5) * 90, b.y + (rnd() - 0.5) * 60, 5);
    const chest = { x: b.x, y: b.y, t: 0 };
    pushOut(chest, 22);
    S.chests.push(chest);
    S.hitstop = 0.25; S.shake = 0.6;
    toast(`🏆 ปราบ ${b.bdef.name} แล้ว! ไปเปิดหีบสมบัติ`, 'good');
    sfx('fanfare');
  }

  /* ---------- table buddy (joins after the first boss) ---------- */
  function joinBuddy() {
    if (S.buddy) return;
    const st0 = pstats();
    S.buddy = pickR(CHARACTERS.filter((c) => c.id !== S.ch.id));
    S.duo = DUOS.find((d) => d.pair.includes(S.ch.id) && d.pair.includes(S.buddy.id)) || null;
    S.bud = { x: S.p.x - 40, y: S.p.y + 10, face: 1, anim: 0, moving: false, cd: CONFIG.buddy.every };
    S.rev++;
    const st = pstats();
    if (st.maxHp > st0.maxHp) S.p.hp += st.maxHp - st0.maxHp;
    puff(S.bud.x, S.bud.y - 30, '#ffc21a', 2);
    toast(`🤝 ${tt(S.buddy.name)} ${tt('มาเป็นเพื่อนร่วมโต๊ะ!')}`, 'good');
    if (S.duo) setTimeout(() => S && toast(`💞 ${tt('คอมโบ')} ${tt(S.duo.name)}: ${tt(S.duo.desc)}`, 'news'), BOT ? 0 : 1600);
    track('buddy', { buddy: S.buddy.id, duo: S.duo ? S.duo.name : '' });
  }
  function buddyTick(dt) {
    const b = S.bud, p = S.p;
    if (!b) return;
    const tx = p.x - 42 * p.face, ty = p.y + 8;
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    b.moving = d > 6;
    const f = Math.min(1, dt * 6);
    b.x += dx * f; b.y += dy * f;
    if (b.moving) { b.anim += dt * 8; if (Math.abs(dx) > 2) b.face = dx > 0 ? 1 : -1; }
    b.cd -= dt;
    if (b.cd <= 0 && nearest(b.x, b.y, 260)) {
      b.cd = CONFIG.buddy.every;
      castSpecial(S.buddy.special, CONFIG.buddy.power, b);
    }
  }

  /* ---------- player ---------- */
  const targetOf = () => (S.decoy ? S.decoy : S.p);
  function hurtPlayer(dmg) {
    const p = S.p;
    if (p.inv > 0 || S.invulnT > 0 || !S.running) return;
    if (rnd() < pstats().dodge) { text(p.x, p.y - 50, tt('หลบ!'), '#1a9bf0'); p.inv = 0.25; return; }
    p.hp -= dmg;
    if (S.mission) S.mission.hit = true;
    p.inv = CONFIG.player.iframes;
    S.shake = Math.max(S.shake, 0.18);
    sfx('buzz', 120);
    if (navigator.vibrate && !BOT) try { navigator.vibrate(30); } catch { /* none */ }
    if (p.hp <= 0) { p.hp = 0; gameOver(); }
  }

  /* ---------- damage ---------- */
  function hit(e, base, opts) {
    const t = e.ref || e;
    if (t.dead) return false;
    const st = pstats();
    let crit = rnd() < st.crit + (ruleOn('critonly') ? 0.25 : 0);
    let dmg = base * (crit ? CONFIG.player.critMul : 1);
    if (ruleOn('critonly') && !crit) dmg *= 0.2;
    if (S.freezeT > 0) dmg *= 1.25;
    t.hp -= dmg; S.dealt += dmg;
    t.flash = 0.08; e.flash = 0.08;
    if (opts && opts.push && !t.boss) { const dx = t.x - opts.x, dy = t.y - opts.y, d = Math.hypot(dx, dy) || 1; const kb = (t.def && t.def.heavy) || t.elite ? 0.3 : 1; t.kx += (dx / d) * opts.push * kb; t.ky += (dy / d) * opts.push * kb; }
    if (opts && opts.slow) { t.slowF = Math.max(t.slowF, opts.slow); t.slowT = 0.35; }
    if (opts && opts.stun) t.stunT = Math.max(t.stunT || 0, opts.stun * (t.boss ? 0.3 : 1));
    if (opts && opts.root) t.rootT = Math.max(t.rootT || 0, opts.root * (t.boss ? 0.25 : 1));
    if (crit || dmg >= 30 || t.boss) text(e.x + (rnd() - 0.5) * 10, e.y - (e.r || 14) * 2, String(Math.round(dmg)), crit ? '#e8202a' : '#231f20', crit);
    if (t.boss && dmg > 40) S.hitstop = Math.max(S.hitstop, 0.03);
    if (t.hp <= 0) kill(t);
    return crit;
  }
  function kill(e) {
    if (e.dead) return;
    e.dead = true;
    if (e.boss) { bossDown(e); return; }
    S.kills++;
    S.charge++;
    let v = e.xp;
    while (v > 0) { const g = v >= 5 ? 5 : v >= 2 ? 2 : 1; dropGem(e.x + (rnd() - 0.5) * 8, e.y + (rnd() - 0.5) * 8, g); v -= g; }
    if (e.elite) {
      let left = Math.round(S.need * CONFIG.elite.xpLevels / pstats().xpX);
      for (let i = 0; left > 0; i++) { const v = left >= 5 ? 5 : left >= 2 ? 2 : 1, a = i * 2.4, d = 14 + Math.sqrt(i) * 9; dropGem(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, v); left -= v; }
      S.fx.push({ kind: 'rainbow', x: e.x, y: e.y - e.r, t: 0, T: 0.7 });
      S.shake = Math.max(S.shake, 0.25); S.hitstop = Math.max(S.hitstop, 0.06);
      text(e.x, e.y - e.r * 3, tt('🌈 แต้มเพียบ!'), '#7c3aed', true);
      sfx('fanfare');
    }
    if (e.def.splitInto) for (let i = 0; i < e.def.splitCount; i++) { const s = spawnEnemy(e.def.splitInto, e.x + (i ? 10 : -10), e.y); s.kx = (i ? 1 : -1) * 120; }
    puff(e.x, e.y - e.r, '#ffffff', 0.7);
    sfx('pop', 70);
  }
  function dropGem(x, y, v) {
    // too many on the floor: fold the gem farthest from the player into the new one, so kills always drop
    // something you can see (adding to a random old gem used to hide the XP somewhere off screen)
    if (S.gems.length >= CONFIG.gemCap) {
      let far = 0, fd = -1;
      for (let i = 0; i < S.gems.length; i++) { const g = S.gems[i]; if (g.mag) continue; const d = (g.x - S.p.x) ** 2 + (g.y - S.p.y) ** 2; if (d > fd) { fd = d; far = i; } }
      v += S.gems[far].v;
      S.gems.splice(far, 1);
    }
    S.gems.push({ x, y, v, mag: false, vx: 0, vy: 0 });
  }
  function area(x, y, r, dmg, opts) {
    query(x, y, r + 30, (e) => { if (Math.hypot(e.x - x, e.y - y) <= r + (e.r || 12)) hit(e, dmg, opts); });
  }

  /* ---------- weapons ---------- */
  function aimDir() {
    const n = nearest(S.p.x, S.p.y, 420);
    if (n) return Math.atan2(n.y - S.p.y, n.x - S.p.x);
    if (S.p.mx || S.p.my) return Math.atan2(S.p.my, S.p.mx);
    return S.p.face > 0 ? 0 : Math.PI;
  }
  function weaponsTick(dt) {
    const p = S.p;
    if (combo('casino') && (S.casinoT -= dt) <= 0) {
      S.casinoT = 7;
      const dw = S.weapons.find((x) => x.id === 'dice'), dmg = (dw ? wspec(dw).dmg : 12) * 3;
      for (let i = 0; i < 8; i++) { const a = rnd() * 6.28, d = 60 + rnd() * 220, tx = p.x + Math.cos(a) * d, ty = p.y + Math.sin(a) * d; S.fx.push({ kind: 'lob', x0: tx, y0: ty - 320, x: tx, y: ty, t: -i * 0.08, T: 0.5, r: 46, dmg, done: false, dice: true }); }
      text(p.x, p.y - 70, '🎰', '#b45309', true);
    }
    for (const w of S.weapons) {
      const s = wspec(w);
      const kind = WEAPONS[w.id].kind;
      if (kind === 'pulse') {
        // ข้ามตา: a sand pulse every few seconds, everything inside skips its turn (stunned)
        w.cd -= dt;
        if (w.cd <= 0) {
          w.cd = s.tick;
          area(p.x, p.y - 10, s.radius, s.dmg, { stun: s.stun, push: 30, x: p.x, y: p.y });
          S.fx.push({ kind: 'sand', x: p.x, y: p.y - 10, r: s.radius, t: 0, T: 0.55 });
          sfx('flip', 300);
          if (combo('rewind')) S.fx.push({ kind: 'special', t: 0, delay: 0.45, life: 0.5, apply: () => { const r = s.radius * 1.35; area(S.p.x, S.p.y - 10, r, s.dmg * 0.6, { stun: s.stun * 0.6, push: 30, x: S.p.x, y: S.p.y }); S.fx.push({ kind: 'sand', x: S.p.x, y: S.p.y - 10, r, t: 0, T: 0.55 }); } });
        }
        continue;
      }
      w.cd -= dt;
      if (w.cd > 0) continue;
      w.cd = s.cd;
      const n = Math.round(s.count || 1);
      if (kind === 'bounce' || kind === 'coin') {
        const used = new Set();
        for (let i = 0; i < n; i++) {
          const t = nearest(p.x, p.y, 380, used) || nearest(p.x, p.y, 380);
          if (!t) break;
          used.add(t);
          const a = Math.atan2(t.y - (t.r || 12) - (p.y - 20), t.x - p.x) + (i ? (rnd() - 0.5) * 0.3 : 0);
          S.proj.push({ kind: w.id, x: p.x, y: p.y - 20, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, dmg: s.dmg, life: 1.4, bounce: s.bounce || 0, pierce: 0, hitSet: new Set(), rot: 0, s });
        }
        sfx(kind === 'coin' ? 'coin' : 'dice', 150);
      } else if (kind === 'rulezone') {
        // เปิดหน้ากฎ: slam a rulebook open on the floor, everything inside may not move
        // open on the closest threats first, each book on a different one
        const cands = S.enemies.filter((e) => !e.dead && !e.seg && Math.hypot(e.x - p.x, e.y - p.y) < s.reach)
          .sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y));
        for (let i = 0; i < n; i++) {
          const t = cands.length ? cands[Math.min(cands.length - 1, i * 3)] : null;
          const zx = t ? t.x : p.x + (rnd() - 0.5) * 160, zy = t ? t.y : p.y + (rnd() - 0.5) * 160;
          S.fx.push({ kind: 'zone', x: zx, y: zy, r: s.radius, t: 0, T: s.dur + 0.5, dmg: s.dmg, slow: s.slow, root: combo('library') ? 0.8 : 0, done: false });
        }
        sfx('flip', 200);
      } else if (kind === 'fan') {
        const base = aimDir();
        const full = s.spread >= 6.2;
        for (let i = 0; i < n; i++) {
          const a = full ? base + (i / n) * Math.PI * 2 : base + (n > 1 ? (i / (n - 1) - 0.5) * s.spread : 0);
          S.proj.push({ kind: 'cards', x: p.x, y: p.y - 20, vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed, dmg: s.dmg, life: s.life, bounce: 0, pierce: s.pierce, hitSet: new Set(), rot: a, s });
          if (!full && combo('tailwind')) { const b = a + Math.PI; S.proj.push({ kind: 'cards', x: p.x, y: p.y - 20, vx: Math.cos(b) * s.speed, vy: Math.sin(b) * s.speed, dmg: s.dmg, life: s.life, bounce: 0, pierce: s.pierce, hitSet: new Set(), rot: b, s }); }
        }
        sfx('deal', 150);
      } else if (kind === 'stomp') {
        const targets = S.enemies.filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < s.reach);
        for (let i = 0; i < n; i++) {
          const t = targets.length ? targets[Math.floor(rnd() * targets.length)] : null;
          const tx = t ? t.x : p.x + (rnd() - 0.5) * 200, ty = t ? t.y : p.y + (rnd() - 0.5) * 200;
          S.fx.push({ kind: 'knight', x0: p.x + (i - n / 2) * 10, y0: p.y, x: tx, y: ty, t: 0, T: 0.38, r: s.radius, dmg: s.dmg, done: false });
        }
      } else if (kind === 'cone') {
        // กริ่งตบ: a sound wave fanning out towards the nearest enemy
        const a = aimDir();
        for (let i = 0; i < s.rings; i++) S.fx.push({ kind: 'cone', x: p.x, y: p.y - 14, a, half: Math.min(Math.PI, s.spread), r: 0, R: s.radius, t: -i * 0.16, T: 0.36, dmg: s.dmg, push: s.push, hitSet: new Set(), healed: 0 });
        if (combo('rulebell')) { const bk = S.weapons.find((x) => x.id === 'books'), bs = bk && wspec(bk); if (bs) { const d = s.radius * 0.85; S.fx.push({ kind: 'zone', x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, r: bs.radius, t: -0.2, T: bs.dur + 0.5, dmg: bs.dmg, slow: bs.slow, root: combo('library') ? 0.8 : 0, done: false }); } }
        sfx('ding', 200);
      } else if (kind === 'scatter') {
        for (let i = 0; i < n; i++) {
          const t = S.enemies.length ? pick(S.enemies) : null;
          let tx, ty;
          if (t && !t.dead && Math.hypot(t.x - p.x, t.y - p.y) < s.reach) { tx = t.x; ty = t.y; } else { const a = rnd() * 6.28, d = rnd() * s.reach; tx = p.x + Math.cos(a) * d; ty = p.y + Math.sin(a) * d; }
          S.fx.push({ kind: 'lob', x0: p.x, y0: p.y - 20, x: tx, y: ty, t: 0, T: 0.45 + rnd() * 0.15, r: s.radius, dmg: s.dmg, done: false });
        }
        sfx('pop', 200);
      }
    }
  }

  function projTick(dt) {
    for (const pr of S.proj) {
      if (pr.dead) continue;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt; pr.rot += dt * 12;
      if (pr.life <= 0) { pr.dead = true; continue; }
      query(pr.x, pr.y + 12, 30, (e) => {
        if (pr.hitSet.has(e)) return;
        if (Math.hypot(e.x - pr.x, e.y - (e.r || 12) - pr.y) > (e.r || 12) + 8) return;
        pr.hitSet.add(e);
        if (pr.kind === 'coin') {
          if (rnd() < pr.s.boom) {
            area(e.x, e.y - 8, pr.s.boomR, pr.dmg * 1.5); ringFx(e.x, e.y - 8, pr.s.boomR, '#ffc21a'); puff(e.x, e.y - 10, '#ffe08a', 1.2); sfx('reveal', 120);
            if (combo('goldrush')) for (const g of S.gems) if (Math.hypot(g.x - e.x, g.y - e.y) < 240) g.mag = true;
          }
          else hit(e, pr.dmg);
          pr.dead = true; return false;
        }
        const crit = hit(e, pr.dmg, { push: 25, x: pr.x, y: pr.y });
        if (crit && pr.kind === 'dice' && combo('lucky')) { area(e.x, e.y - 8, 54, pr.dmg, { push: 40, x: e.x, y: e.y }); ringFx(e.x, e.y - 8, 54, '#2bb673'); }
        if (pr.bounce > 0) {
          pr.bounce--;
          const nx = nearest(pr.x, pr.y, 190, pr.hitSet);
          if (nx) { const a = Math.atan2(nx.y - (nx.r || 12) - pr.y, nx.x - pr.x), sp = Math.hypot(pr.vx, pr.vy); pr.vx = Math.cos(a) * sp; pr.vy = Math.sin(a) * sp; pr.life = 0.9; }
          else pr.dead = true;
          return false;
        }
        if (pr.pierce > 0) { pr.pierce--; return; }
        pr.dead = true; return false;
      });
    }
    S.proj = S.proj.filter((p) => !p.dead);
  }

  function fxTick(dt) {
    for (const f of S.fx) {
      f.t += dt;
      if (f.kind === 'knight' || f.kind === 'lob') {
        if (!f.done && f.t >= f.T) {
          f.done = true;
          area(f.x, f.y, f.r, f.dmg, { push: f.kind === 'knight' ? 60 : 20, x: f.x, y: f.y });
          ringFx(f.x, f.y, f.r, f.kind === 'knight' ? '#3a3f4b' : '#ffc21a');
          if (f.kind === 'knight') { S.shake = Math.max(S.shake, 0.08); sfx('land', 120); }
          if (f.kind === 'knight' && combo('quake')) { S.fx.push({ kind: 'wave', x: f.x, y: f.y, r: 0, R: f.r * 2.2, t: 0, T: 0.3, dmg: f.dmg * 0.5, push: 90, hitSet: new Set() }); ringFx(f.x, f.y, f.r * 2.2, '#ea580c'); }
          if (f.kind === 'lob' && !f.dice && combo('butter')) S.fx.push({ kind: 'butter', x: f.x, y: f.y, r: f.r * 1.2, t: 0, T: 2 });
        }
      } else if (f.kind === 'wave') {
        if (f.t < 0) continue;
        const k = Math.min(1, f.t / f.T);
        f.r = f.R * k;
        query(f.x, f.y, f.r + 20, (e) => {
          if (f.hitSet.has(e)) return;
          const d = Math.hypot(e.x - f.x, e.y - f.y);
          if (d <= f.r + (e.r || 12)) { f.hitSet.add(e); hit(e, f.dmg, { push: f.push, x: f.x, y: f.y }); }
        });
      } else if (f.kind === 'cone') {
        if (f.t < 0) continue;
        f.r = f.R * Math.min(1, f.t / f.T);
        query(f.x, f.y, f.r + 20, (e) => {
          if (f.hitSet.has(e)) return;
          const dx = e.x - f.x, dy = e.y - (e.r || 12) - f.y, d = Math.hypot(dx, dy);
          if (d > f.r + (e.r || 12)) return;
          let da = Math.atan2(dy, dx) - f.a; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) > f.half + 0.12 && d > 26) return;
          f.hitSet.add(e); hit(e, f.dmg, { push: f.push, x: f.x, y: f.y });
          if (combo('lifebell') && f.healed < 8) { f.healed++; S.p.hp = Math.min(pstats().maxHp, S.p.hp + 1); if (f.healed === 1) text(S.p.x, S.p.y - 46, '💗', '#e11d74'); }
        });
      } else if (f.kind === 'bolt') {
        if (!f.done && f.t >= f.warn) {
          f.done = true;
          if (Math.hypot(S.p.x - f.x, S.p.y - f.y) < f.r * sizeMul() + S.p.r) hurtPlayer(f.dmg);
          S.shake = Math.max(S.shake, 0.12); sfx('reveal', 100);
        }
      } else if (f.kind === 'zone') {
        if (!f.done && f.t >= 0.18) { f.done = true; area(f.x, f.y, f.r, f.dmg, f.root ? { root: f.root } : undefined); S.shake = Math.max(S.shake, 0.06); sfx('land', 150); }
        // everything inside the open rulebook walks at half speed (bosses less)
        if (f.done && f.t < f.T - 0.3) query(f.x, f.y, f.r + 20, (e) => { const t2 = e.ref || e; if (Math.hypot(e.x - f.x, e.y - f.y) <= f.r + (e.r || 12)) { t2.slowF = Math.max(t2.slowF || 0, f.slow * (t2.boss ? 0.5 : 1)); t2.slowT = 0.15; } });
      } else if (f.kind === 'butter') {
        if (f.t < f.T - 0.2) query(f.x, f.y, f.r + 20, (e) => { const t2 = e.ref || e; if (Math.hypot(e.x - f.x, e.y - f.y) <= f.r + (e.r || 12)) { t2.slowF = Math.max(t2.slowF || 0, t2.boss ? 0.2 : 0.45); t2.slowT = 0.15; } });
      } else if (f.kind === 'special') {
        if (f.apply && f.t >= f.delay && !f.done) { f.done = true; f.apply(); }
      }
    }
    S.fx = S.fx.filter((f) => f.t < (f.life || f.T + 0.35));
  }

  /* ---------- enemies ---------- */
  function enemiesTick(dt) {
    const tgt = targetOf();
    const k = (S.freezeT > 0 ? 0 : S.slowT > 0 ? 0.3 : 1) * (ruleOn('speedy') ? 1.35 : 1);
    const sm = sizeMul();
    for (const e of S.enemies) {
      if (e.dead || e.seg) continue;
      if (e.flash > 0) e.flash -= dt;
      if (e.stunT > 0) e.stunT -= dt;
      if (e.rootT > 0) e.rootT -= dt;
      const held = e.stunT > 0 || e.rootT > 0;
      if (e.boss) { bossUpdate(e, dt, k * (held ? 0.35 : 1)); contact(e, sm); continue; }
      if (e.slowT > 0) e.slowT -= dt; else e.slowF = 0;
      const mul = k * (1 - e.slowF) * (e.stunT > 0 ? 0 : 1);
      e.anim += dt * mul * 6;
      e.t += dt * mul;
      const dx = tgt.x - e.x, dy = tgt.y - e.y, d = Math.hypot(dx, dy) || 1;
      let vx = dx / d, vy = dy / d, sp = e.spd;
      const ai = e.def.ai;
      if (ai === 'zigzag') { const s = Math.sin(e.t * 5 + e.phase) * 0.9; const px = -vy, py = vx; vx += px * s; vy += py * s; }
      else if (ai === 'dash') {
        e.dashT = (e.dashT || e.def.dashEvery) - dt * mul;
        if (e.dashing > 0) { e.dashing -= dt * mul; vx = e.dvx; vy = e.dvy; sp = e.def.dashSpeed; }
        else if (e.dashT <= 0) { e.dashT = e.def.dashEvery; e.dashing = e.def.dashFor; e.dvx = vx; e.dvy = vy; }
      } else if (ai === 'bomb') {
        if (e.fuse == null && d < e.def.fuseAt) e.fuse = e.def.fuse;
        if (e.fuse != null) {
          sp = 0; e.fuse -= dt * (k ? 1 : 0);
          if (e.fuse <= 0) {
            e.dead = true;
            ringFx(e.x, e.y - 12, e.def.boomR * sm, '#ef4444'); puff(e.x, e.y - 12, '#fca5a5', 1.4);
            if (Math.hypot(S.p.x - e.x, S.p.y - e.y) < e.def.boomR * sm) hurtPlayer(e.def.boomDmg * (1 + CONFIG.dmgRamp * minutes()));
            sfx('reveal', 100);
            continue;
          }
        }
      } else if (ai === 'caster') {
        // หมากพ่อมด: keeps its distance and calls lightning onto where you stand
        if (d < e.def.keep * 0.7) { vx = -vx; vy = -vy; }
        else if (d < e.def.keep) sp = 0;
        e.cast = (e.cast == null ? 1 + rnd() * e.def.castEvery : e.cast) - dt * mul;
        if (e.cast <= 0 && d < 460) {
          e.cast = e.def.castEvery * (0.85 + rnd() * 0.3);
          S.fx.push({ kind: 'bolt', x: S.p.x, y: S.p.y, r: e.def.boltR, t: 0, warn: e.def.warn, T: e.def.warn + 0.3, dmg: e.def.boltDmg * (1 + CONFIG.dmgRamp * minutes()), done: false });
          sfx('tick', 150);
        }
      } else if (ai === 'ranged') {
        if (d < e.def.keep * 0.7) { vx = -vx; vy = -vy; }
        else if (d < e.def.keep) sp = 0;
        e.shoot = (e.shoot == null ? rnd() * e.def.shootEvery : e.shoot) - dt * mul;
        if (e.shoot <= 0 && d < 420) { e.shoot = e.def.shootEvery; shootAt(e.x, e.y - 16, S.p.x, S.p.y - 16, e.def.shotSpeed * (k ? k : 1), e.def.shotDmg); }
      }
      const go = held ? 0 : 1;
      e.x += (vx * sp * mul * go + e.kx) * dt;
      e.y += (vy * sp * mul * go + e.ky) * dt;
      e.kx *= 0.86; e.ky *= 0.86;
      const hn = pushOut(e, e.r * 0.9);
      if (hn) { const side = e.id % 2 ? 1 : -1; e.x += -hn[1] * side * sp * mul * dt; e.y += hn[0] * side * sp * mul * dt; } // slide along the edge
      if (Math.abs(vx) > 0.1) e.flip = vx > 0;
      // keep the crowd from stacking into one dot
      query(e.x, e.y, e.r * 1.6, (o) => {
        if (o === e || o.boss || o.seg) return;
        const ox = e.x - o.x, oy = e.y - o.y, dd = ox * ox + oy * oy, min = (e.r + o.r) * 0.8;
        if (dd > 0 && dd < min * min) { const dl = Math.sqrt(dd), push = (min - dl) * 0.25; e.x += (ox / dl) * push; e.y += (oy / dl) * push; }
      });
      // far behind the player: bring it back around
      if (d > 1400) { const [x, y] = edgePoint(); e.x = x; e.y = y; }
      contact(e, sm);
    }
    for (const sg of S.enemies) if (sg.seg && !sg.dead) { if (sg.flash > 0) sg.flash -= dt; contact(sg, sm); }
  }
  function contact(e, sm) {
    const dmg = e.seg ? e.ref.dmg : e.dmg;
    if (!dmg || S.freezeT > 0) return;
    const p = S.p;
    if (Math.hypot(p.x - e.x, (p.y - 12) - (e.y - (e.r || 12))) < ((e.r || 12) + p.r) * sm) hurtPlayer(dmg);
  }

  function eprojTick(dt) {
    const k = S.freezeT > 0 ? 0 : S.slowT > 0 ? 0.3 : 1;
    const p = S.p, sm = sizeMul();
    for (const b of S.eproj) {
      b.x += b.vx * dt * k; b.y += b.vy * dt * k; b.life -= dt;
      if (Math.hypot(b.x - p.x, b.y - (p.y - 20)) < (p.r + 5) * sm) { b.life = 0; hurtPlayer(b.dmg); }
    }
    S.eproj = S.eproj.filter((b) => b.life > 0);
  }

  /* ---------- gems, chests, levels ---------- */
  function gemsTick(dt) {
    const p = S.p, st = pstats();
    const shy = ruleOn('shy');
    for (const g of S.gems) {
      const dx = p.x - g.x, dy = (p.y - 14) - g.y, d = Math.hypot(dx, dy) || 1;
      if (shy && !g.mag) {
        if (d < st.magnet * 1.4 && d > CONFIG.player.pickup + 8) { g.x -= (dx / d) * 70 * dt; g.y -= (dy / d) * 70 * dt; }
      } else if (g.mag || d < st.magnet) g.mag = true;
      if (g.mag && !(shy && d > CONFIG.player.pickup + 10)) { const sp = 260 + (g.boost || 0); g.x += (dx / d) * sp * dt; g.y += (dy / d) * sp * dt; }
      if (d < CONFIG.player.pickup + 6) { g.dead = true; S.gemsGot++; gainXp(g.v); }
    }
    S.gems = S.gems.filter((g) => !g.dead);
    for (const c of S.chests) {
      c.t += dt;
      if (Math.hypot(p.x - c.x, p.y - c.y) < 34) { c.dead = true; openChest(); }
    }
    S.chests = S.chests.filter((c) => !c.dead);
    // 🧪 a healing bottle every 2 minutes, dropped at a random spot near you
    const P = CONFIG.potion;
    if (S.t >= S.potionNext) {
      S.potionNext += P.every;
      const a = rnd() * Math.PI * 2, r = P.near[0] + rnd() * (P.near[1] - P.near[0]);
      const pot = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, t: 0 };
      pushOut(pot, 14);
      S.potions.push(pot);
      toast('🧪 ขวดยาเติมเลือดหล่นมา! รีบไปเก็บ', 'good');
      sfx('ding');
    }
    for (const b of S.potions) {
      b.t += dt;
      if (Math.hypot(p.x - b.x, p.y - b.y) < 30) {
        b.dead = true;
        const heal = Math.round(st.maxHp * P.heal);
        S.p.hp = Math.min(st.maxHp, S.p.hp + heal);
        text(p.x, p.y - 40, `+${heal}`, '#2bb673', true);
        puff(b.x, b.y - 10, '#86efac', 1);
        sfx('select');
      }
    }
    S.potions = S.potions.filter((b) => !b.dead);
  }
  function gainXp(v) {
    S.xp += v * pstats().xpX * (ruleOn('double') ? 2 : 1) * ruleXp();
    sfx('point', 60);
    while (S.xp >= S.need) {
      S.xp -= S.need; S.lv++; S.need = CONFIG.xpNeed(S.lv);
      if (levelOptions().length) S.offerQueue++;
      else { const pts = CONFIG.maxedPoints * S.lv; S.bonus = (S.bonus || 0) + pts; text(S.p.x, S.p.y - 70, `🏅 +${pts}`, '#b45309', true); toast(`🏅 ทุกอย่างเลเวลเต็มแล้ว! ได้คะแนนโบนัส +${pts}`, 'good'); }
    }
    if (S.offerQueue && !S.offer) showLevelUp();
  }

  function levelOptions(n = 3) {
    const opts = [];
    const ownedW = S.weapons.map((w) => w.id), ownedP = Object.keys(S.passives);
    S.weapons.forEach((w) => { if (w.lv < CONFIG.maxLevel) opts.push({ kind: 'wup', id: w.id, w: 1.4 }); });
    if (S.weapons.length < CONFIG.maxWeapons) Object.keys(WEAPONS).filter((id) => !ownedW.includes(id)).forEach((id) => opts.push({ kind: 'wnew', id, w: 1 }));
    ownedP.forEach((id) => { if (S.passives[id] < CONFIG.maxLevel) opts.push({ kind: 'pup', id, w: 1.1 }); });
    if (ownedP.length < CONFIG.maxPassives) Object.keys(PASSIVES).filter((id) => !ownedP.includes(id)).forEach((id) => opts.push({ kind: 'pnew', id, w: 0.9 }));
    combosReady().forEach((id) => opts.push({ kind: 'combo', id, w: 3 }));
    const out = [];
    while (out.length < n && opts.length) {
      let r = R() * opts.reduce((a, o) => a + o.w, 0), i = 0;
      for (; i < opts.length - 1; i++) { r -= opts[i].w; if (r <= 0) break; }
      out.push(opts.splice(i, 1)[0]);
    }
    return out;
  }
  const upTargets = () => [...S.weapons.filter((w) => w.lv < CONFIG.maxLevel).map((w) => ({ kind: 'w', id: w.id })), ...Object.keys(S.passives).filter((id) => S.passives[id] < CONFIG.maxLevel).map((id) => ({ kind: 'p', id }))];
  // a cleared mission: smaller than a boss chest (no evolutions)
  function missionOptions() {
    const out = [];
    const cr = combosReady();
    if (cr.length) out.push({ kind: 'combo', id: pickR(cr) });
    const up = upTargets();
    if (up.length) out.push({ kind: 'up2', target: pickR(up) });
    out.push({ kind: 'xpbag' });
    if (out.length < 3) out.push({ kind: 'heal', amt: 0.3 });
    return out;
  }
  function chestOptions() {
    const out = [];
    const evo = S.weapons.filter((w) => w.lv >= CONFIG.maxLevel && !w.evo);
    if (evo.length) out.push({ kind: 'evo', id: pickR(evo).id });
    const cr = combosReady();
    if (cr.length) out.push({ kind: 'combo', id: pickR(cr) });
    const up = upTargets();
    if (up.length) { const u = pickR(up); out.push({ kind: 'up2', target: u }); }
    out.push({ kind: 'bigheal' });
    if (out.length < 3 && S.weapons.length < CONFIG.maxWeapons) { const free = Object.keys(WEAPONS).filter((id) => !S.weapons.some((w) => w.id === id)); if (free.length) out.push({ kind: 'wnew', id: pickR(free) }); }
    return out;
  }
  // which items an item combos with (not yet taken), shown as small icons on its card
  function comboHint(id) {
    const with_ = Object.entries(COMBOS).filter(([cid, c]) => !S.combos.has(cid) && (c.a === id || c.b === id)).map(([, c]) => itemE(c.a === id ? c.b : c.a));
    return with_.length ? `<span class="gs-combohint">🔗 ${with_.join(' ')}</span>` : '';
  }
  function optView(o) {
    if (o.kind === 'wup' || o.kind === 'wnew') { const d = WEAPONS[o.id], w = S.weapons.find((x) => x.id === o.id); return { icon: d.e, title: d.name, tag: w ? `Lv.${w.lv + 1}` : tt('ใหม่!'), desc: d.desc, hint: comboHint(o.id) }; }
    if (o.kind === 'pup' || o.kind === 'pnew') { const d = PASSIVES[o.id], lv = S.passives[o.id]; return { icon: d.e, title: d.name, tag: lv ? `Lv.${lv + 1}` : tt('ใหม่!'), desc: d.desc, hint: comboHint(o.id) }; }
    if (o.kind === 'combo') { const c = COMBOS[o.id]; return { icon: c.e, title: c.name, tag: `${itemE(c.a)}+${itemE(c.b)} ${tt('คอมโบ!')}`, desc: c.desc }; }
    if (o.kind === 'evo') { const d = WEAPONS[o.id]; return { icon: '✨' + d.e, title: d.evo.name, tag: tt('ร่างใหม่!'), desc: d.evo.desc }; }
    if (o.kind === 'up2') { const d = o.target.kind === 'w' ? WEAPONS[o.target.id] : PASSIVES[o.target.id]; return { icon: '⏫' + d.e, title: d.name, tag: '+2 Lv', desc: tt('อัปเกรดทีเดียว 2 ขั้น') }; }
    if (o.kind === 'bigheal') return { icon: '🍰', title: tt('เค้กก้อนโต'), tag: '', desc: tt('ฟื้นเลือดเต็ม และเลือดสูงสุด +15%') };
    if (o.kind === 'xpbag') return { icon: '👜', title: tt('ถุงแต้ม'), tag: '', desc: tt('ได้ XP 60% ของหลอดทันที') };
    return { icon: '🧃', title: tt('พักดื่มน้ำ'), tag: '', desc: tt('ฟื้นเลือด 30%') };
  }
  const DICE_RESULT = (f) => (f === 1 ? 'เหลือให้เลือกอย่างเดียว!' : f === 2 ? 'เหลือให้เลือก 2 อย่าง' : f <= 5 ? 'สุ่มตัวเลือกใหม่' : 'ได้ 4 ตัวเลือก!');
  // pip layout on a 3×3 grid for each face
  const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const dieFace = (f) => Array.from({ length: 9 }, (_, i) => `<i${PIPS[f].includes(i) ? ' class="on"' : ''}></i>`).join('');
  function showOffer(kind, options, rolled = 0) {
    const fresh = !S.offer || S.offer.kind !== kind;
    S.offer = { kind, options, rolled };
    const title = kind === 'chest' ? '🎁 หีบสมบัติบอส! เลือก 1 อย่าง' : kind === 'mission' ? '🎯 ภารกิจสำเร็จ! เลือกรางวัล 1 อย่าง' : `⬆️ เลเวล ${S.lv}! เลือกพลัง 1 อย่าง`;
    const sub = '';
    const dice = kind === 'level'
      ? `<button class="gs-dice" data-dice data-sfx="off" ${rolled ? 'disabled' : ''}>${rolled ? `<span class="gs-dierow"><span class="gs-die f${rolled}">${dieFace(rolled)}</span><span><span>ทอยได้ ${rolled}:</span> <span>${DICE_RESULT(rolled)}</span></span></span>` : '<span>🎲 ทอยเต๋าลุ้นตัวเลือกใหม่</span> <small>1 เหลืออย่างเดียว · 2 เหลือ 2 อย่าง · 3–5 สุ่มใหม่ · 6 ได้ 4 ตัวเลือก</small>'}</button>`
      : '';
    el.pick.innerHTML = `<b class="gs-picktitle">${title}</b>${sub}` + options.map((o, i) => {
      const v = optView(o);
      if (!BOT) v.stats = cardStats(o);
      return `<button class="gs-pickcard k-${o.kind}" data-pick="${i}" data-sfx="off"><span class="gs-pickicon">${v.icon}</span><span class="gs-picktext"><b><span>${v.title}</span> <em>${v.tag}</em></b><small><span>${v.desc}</span>${v.hint || ''}</small>${v.stats || ''}</span></button>`;
    }).join('') + dice;
    el.pick.hidden = false;
    if (fresh) sfx(kind === 'chest' ? 'fanfare' : 'levelup');
  }
  // 1–2 is a penalty (choices get taken away), so rolling is a real gamble, not a free reroll
  function diceResult(face) {
    const cur = S.offer.options;
    if (face >= 3) return levelOptions(face === 6 ? 4 : 3);
    const keep = cur.slice();
    while (keep.length > face) keep.splice(Math.floor(R() * keep.length), 1);
    return keep;
  }
  function rollDice() {
    const o = S.offer;
    if (!o || o.kind !== 'level' || o.rolled || o.rolling) return;
    const face = 1 + Math.floor(R() * 6);
    const options = diceResult(face);
    track('level_dice', { face });
    const land = () => {
      if (S.offer !== o) return;
      sfx(face <= 2 ? 'wrong' : face === 6 ? 'fanfare' : 'land');
      el.pick.classList.remove('gs-rolling');
      showOffer('level', options, face);
    };
    if (BOT) { land(); return; }
    // tumble: the die flicks through faces, slowing down, then lands on the real roll
    o.rolling = true;
    el.pick.classList.add('gs-rolling');
    const btn = el.pick.querySelector('[data-dice]');
    btn.disabled = true;
    btn.innerHTML = `<span class="gs-dierow"><span class="gs-die spin">${dieFace(1 + Math.floor(Math.random() * 6))}</span><span>ทอยเต๋า…</span></span>`;
    const die = btn.querySelector('.gs-die');
    sfx('dice');
    let wait = 50, last = 0;
    const flick = () => {
      if (S.offer !== o) return;
      if (wait > 190) { die.innerHTML = dieFace(face); die.classList.remove('spin'); die.classList.add('landed'); setTimeout(land, 420); return; }
      let f; do { f = 1 + Math.floor(Math.random() * 6); } while (f === last);
      last = f; die.innerHTML = dieFace(f);
      sfx('tick', 0.04);
      wait *= 1.22;
      setTimeout(flick, wait);
    };
    setTimeout(flick, wait);
  }
  // every R.every seconds a random rule flips in on its own (seeded, so the daily run gets the same rules)
  function drawRule() {
    const id = pickR(Object.keys(HOUSE_RULES).filter((r) => r !== S.lastRule));
    S.rule = { id, on: false, t: CONFIG.rules.warn, dur: CONFIG.rules.dur, risk: HOUSE_RULES[id].risk, picked: true };
    S.lastRule = id;
    sfx('flip');
    track('rule', { id });
    ruleCard();
  }
  const showLevelUp = () => showOffer('level', levelOptions());
  const openChest = () => showOffer('chest', chestOptions());
  function upgradeW(id, n = 1) { let w = S.weapons.find((x) => x.id === id); if (!w) { w = newWeapon(id); S.weapons.push(w); n--; } w.lv = Math.min(CONFIG.maxLevel, w.lv + n); }
  function upgradeP(id, n = 1) { S.passives[id] = Math.min(CONFIG.maxLevel, (S.passives[id] || 0) + n); }
  function cakeHp() { S.ch = Object.assign({}, S.ch, { stats: Object.assign({}, S.ch.stats, { hpX: (S.ch.stats.hpX || 1) + 0.15 }) }); }
  function bookAdd(id) {
    if (BOT) return;
    const b = readBook();
    if (b.includes(id)) return;
    b.push(id);
    try { localStorage.setItem(BOOK_KEY, JSON.stringify(b)); } catch { /* private mode */ }
    setTimeout(() => toast(`📒 ค้นพบคอมโบใหม่! ${b.length}/${Object.keys(COMBOS).length}`, 'news'), 900);
  }

  /* ---------- the numbers on a pick card ---------- */
  // stats as they would be after mut(), worked out on a copy so the real run is untouched
  function previewWith(mut) {
    const keep = { weapons: S.weapons, passives: S.passives, ch: S.ch };
    S.weapons = S.weapons.map((w) => Object.assign({}, w, { sp: null, rev: -1 }));
    S.passives = Object.assign({}, S.passives);
    if (mut) mut();
    S.rev++;
    const st = Object.assign({}, pstats()), ws = {};
    S.weapons.forEach((w) => { ws[w.id] = Object.assign({}, wspec(w)); });
    Object.assign(S, keep);
    S.rev++;
    return { st, ws };
  }
  function fmtStat(k, v) {
    const f = STAT_LABELS[k][1];
    if (f === 'int') return String(Math.round(v));
    if (f === 'sec') return `${+v.toFixed(2)}${tt('วิ')}`;
    if (f === 'pct') return `${Math.round(v * 100)}%`;
    if (f === 'pctx') { const d = Math.round((v - 1) * 100); return `${d > 0 ? '+' : ''}${d}%`; }
    if (f === 'deg') return `${Math.min(360, Math.round((v * 180) / Math.PI))}°`;
    return `×${Math.round(v)}`;
  }
  function statSpan(k, a, b) {
    const A = a == null ? null : fmtStat(k, a), B = fmtStat(k, b);
    if (A === B) return '';
    return `<span class="gs-st"><span>${STAT_LABELS[k][0]}</span> <b>${A == null ? B : `${A}→${B}`}</b></span>`;
  }
  const PSTAT = { maxHp: 'maxHp', speed: 'pspeed', magnet: 'magnet', crit: 'crit', cdX: 'cdX', areaX: 'areaX' };
  function cardStats(o) {
    let mut = null, wid = null;
    const t = o.target;
    if (o.kind === 'wup' || o.kind === 'wnew') { wid = o.id; mut = () => upgradeW(o.id); }
    else if (o.kind === 'evo') { wid = o.id; mut = () => { S.weapons.find((w) => w.id === o.id).evo = true; }; }
    else if (o.kind === 'up2' && t.kind === 'w') { wid = t.id; mut = () => upgradeW(t.id, 2); }
    else if (o.kind === 'up2') mut = () => upgradeP(t.id, 2);
    else if (o.kind === 'pup' || o.kind === 'pnew') mut = () => upgradeP(o.id);
    else if (o.kind === 'bigheal') mut = cakeHp;
    else return '';
    const a = previewWith(null), b = previewWith(mut);
    let out;
    if (wid) {
      const A = a.ws[wid], B = b.ws[wid];
      const keys = Object.keys(B).filter((k) => STAT_LABELS[k] && !STAT_LABELS[k][2]);
      // a new weapon shows its main numbers; an upgrade shows only what changes
      out = A ? keys.map((k) => statSpan(k, A[k], B[k])) : keys.filter((k) => ['dmg', 'count', 'cd', 'tick', 'radius'].includes(k)).map((k) => statSpan(k, null, B[k]));
    } else out = Object.entries(PSTAT).map(([sk, lk]) => statSpan(lk, a.st[sk], b.st[sk]));
    out = out.filter(Boolean);
    return out.length ? `<span class="gs-cardstats">${out.join('')}</span>` : '';
  }

  /* ---------- mini missions ---------- */
  function missionTick(dt) {
    const m = S.mission;
    if (!m) {
      if (S.bosses.length || S.t < S.missionNext) return;
      const id = pickR(Object.keys(MISSIONS).filter((k) => k !== S.lastMission)), d = MISSIONS[id];
      S.lastMission = id;
      S.mission = { id, t: d.t, n: d.n ? Math.round(d.n[0] + d.n[1] * minutes()) : 0, k0: S.kills, g0: S.gemsGot, still: 0, hit: false };
      toast(`🎯 ภารกิจ: ${d.name}`, 'news');
      sfx('notify');
      track('mission', { id });
      missionCard();
      return;
    }
    // a boss showing up calls the mission off quietly
    if (S.bosses.length) { S.mission = null; S.missionNext = S.t + CONFIG.missions.gap; missionCard(); return; }
    const d = MISSIONS[m.id];
    m.t -= dt;
    let done = false, fail = false;
    if (m.id === 'kills') done = S.kills - m.k0 >= m.n;
    else if (m.id === 'gems') done = S.gemsGot - m.g0 >= m.n;
    else if (m.id === 'nohit') fail = m.hit;
    else if (m.id === 'move') { m.still = S.p.moving ? 0 : m.still + dt; fail = m.still >= d.still; }
    if (!done && !fail && m.t <= 0) { if (d.n) fail = true; else done = true; }
    if (done || fail) {
      S.mission = null;
      S.missionNext = S.t + CONFIG.missions.gap;
      track('mission_end', { id: m.id, done });
      if (done) {
        S.missionsDone++;
        toast('🎯 ภารกิจสำเร็จ! เลือกรางวัล', 'good');
        sfx('fanfare');
        if (S.offer) S.missionReward = true; else showOffer('mission', missionOptions());
      } else { toast('😵 ภารกิจล้มเหลว', 'bad'); sfx('wrong'); }
    }
    missionCard();
  }
  function missionCard() {
    const m = S && S.mission, box = $('missionCard');
    if (!m) { box.hidden = true; box._h = ''; return; }
    const d = MISSIONS[m.id];
    const goal = m.id === 'kills' ? `<span>ปราบ</span> ${Math.min(m.n, S.kills - m.k0)}/${m.n}`
      : m.id === 'gems' ? `<span>เก็บแต้ม</span> ${Math.min(m.n, S.gemsGot - m.g0)}/${m.n}`
        : m.id === 'nohit' ? '<span>ห้ามโดนตีจนหมดเวลา</span>' : '<span>ห้ามยืนนิ่งจนหมดเวลา</span>';
    const html = `<span class="gs-rulee">${d.e}</span><span class="gs-ruletext"><b><span>ภารกิจ:</span> <span>${d.name}</span></b><small>${goal}</small></span><i>${Math.max(0, Math.ceil(m.t))}</i>`;
    if (box._h === html) return;
    box._h = html; box.innerHTML = html; box.hidden = false;
  }
  function choose(i) {
    if (S.offer && S.offer.rolling) return;
    const o = S.offer && S.offer.options[i];
    if (!o) return;
    const st0 = pstats();
    const upW = upgradeW, upP = upgradeP;
    if (o.kind === 'wup' || o.kind === 'wnew') upW(o.id);
    else if (o.kind === 'pup' || o.kind === 'pnew') upP(o.id);
    else if (o.kind === 'evo') { S.weapons.find((w) => w.id === o.id).evo = true; toast(`✨ ${WEAPONS[o.id].evo.name}!`, 'good'); }
    else if (o.kind === 'combo') { S.combos.add(o.id); toast(`🔗 ${COMBOS[o.id].e} ${COMBOS[o.id].name}!`, 'good'); bookAdd(o.id); }
    else if (o.kind === 'up2') { if (o.target.kind === 'w') upW(o.target.id, 2); else upP(o.target.id, 2); }
    else if (o.kind === 'bigheal') cakeHp();
    S.rev++;
    const st = pstats();
    if (st.maxHp > st0.maxHp) S.p.hp += st.maxHp - st0.maxHp;
    if (o.kind === 'bigheal') S.p.hp = st.maxHp;
    if (o.kind === 'heal') S.p.hp = Math.min(st.maxHp, S.p.hp + st.maxHp * o.amt);
    track('pick', { kind: o.kind, item: o.id || (o.target && o.target.id) || o.kind });
    const wasLevel = S.offer.kind === 'level';
    S.offer = null;
    el.pick.hidden = true;
    sfx('select');
    if (wasLevel) S.offerQueue--;
    if (o.kind === 'xpbag') { S.xp += S.need * 0.6; gainXp(0); }
    if (S.offer) { /* the xp bag already opened a level-up */ } else if (S.offerQueue > 0) showLevelUp();
    else if (S.missionReward) { S.missionReward = false; showOffer('mission', missionOptions()); }
    S.p.inv = Math.max(S.p.inv, 0.5);
  }

  /* ---------- house rules ---------- */
  function rulesTick(dt) {
    const R = CONFIG.rules;
    const keeper = S.bosses.some((b) => b.id === 'keeper');
    if (S.rule) {
      S.rule.t -= dt;
      if (!S.rule.on && S.rule.t <= 0) { S.rule.on = true; S.rule.t = S.rule.dur; sfx('notify'); }
      else if (S.rule.on && S.rule.t <= 0) {
        if (S.rule.picked && S.rule.risk >= 2) { const st = pstats(); S.p.hp = Math.min(st.maxHp, S.p.hp + st.maxHp * R.surviveHeal); toast('💪 รอดกติกาโหดได้! ฟื้นเลือด', 'good'); }
        S.rule = null; ruleCard();
      }
    }
    if (!S.rule && keeper && S.t >= (S.keeperNext || 0)) {
      // the Rulekeeper flips random rules on you, no choice
      const id = pick(Object.keys(HOUSE_RULES).filter((r) => r !== S.lastRule));
      S.lastRule = id;
      S.rule = { id, on: false, t: 1.2, dur: R.keeperEvery, risk: 0, picked: false };
      S.keeperNext = S.t + R.keeperEvery + 1.2;
      sfx('flip');
    } else if (!S.rule && !keeper && S.t >= S.ruleNext - R.warn) {
      S.ruleNext += R.every;
      drawRule();
    }
    if (ruleOn('nostand') && !S.p.moving) { S.p.hp -= 5 * dt; if (S.p.hp <= 0) { S.p.hp = 0; gameOver(); } }
  }
  function ruleCard() {
    const r = S && S.rule;
    if (!r) { el.rule.hidden = true; return; }
    const d = HOUSE_RULES[r.id];
    el.rule.hidden = false;
    el.rule.classList.toggle('warn', !r.on);
    el.rule.innerHTML = `<span class="gs-rulee">${d.e}</span><span class="gs-ruletext"><b>${r.on ? `<span>กติกา:</span> <span>${d.name}</span>` : '<span>กติกากำลังเปลี่ยน…</span>'}</b><small><span>${r.on ? d.desc : d.name}</span>${r.picked && r.risk ? ` · XP ×${1 + CONFIG.rules.xpPerRisk * r.risk}` : ''}</small></span><i>${Math.ceil(r.t)}</i>`;
  }

  /* ---------- specials ---------- */
  const powerMul = () => 1 + 0.12 * minutes();
  // each use costs more kills, with a floor of CONFIG.specialCooldown seconds between uses
  const specialNeed = () => Math.round(CONFIG.specialKills * (1 + CONFIG.specialGrowth * S.specialUses));
  const specialReady = () => S.charge >= specialNeed() && S.specialCd <= 0;
  function useSpecial() {
    if (!S || !S.running || S.paused || S.offer || !specialReady()) return;
    S.charge = 0;
    S.specialUses++;
    S.specialCd = CONFIG.specialCooldown;
    track('special', { id: S.ch.special.id });
    castSpecial(S.ch.special, 1, S.p);
  }
  // k scales the effect (1 = full, the table buddy casts at CONFIG.buddy.power); o is where it comes from
  function castSpecial(sp, k, o) {
    const P = powerMul() * k;
    sfx('fanfare');
    S.shake = Math.max(S.shake, 0.4 * k);
    text(o.x, o.y - 80, `${sp.e} ${tt(sp.name)}`, '#231f20', true);
    if (sp.id === 'timesup') { S.freezeT = Math.max(S.freezeT, 4 * k); ringFx(o.x, o.y, 500 * k, '#7dd3fc'); }
    else if (sp.id === 'newrule') {
      const R0 = 360 * (0.5 + 0.5 * k);
      for (const e of S.enemies) if (!e.dead && !e.boss && !e.seg) { const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy) || 1; if (d < R0) { e.kx += (dx / d) * 520 * k; e.ky += (dy / d) * 520 * k; } }
      S.slowT = Math.max(S.slowT, 6 * k); ringFx(o.x, o.y, R0, '#c4b5fd');
    } else if (sp.id === 'pokerface') {
      if (S.decoy) return;
      S.decoy = { x: o.x, y: o.y, t: 5 * k };
      S.fx.push({ kind: 'special', t: 0, delay: 5 * k, life: 5 * k + 0.4, apply: () => { const d = S.decoy || o; area(d.x, d.y, 170, 70 * P, { push: 300, x: d.x, y: d.y }); ringFx(d.x, d.y, 170, '#e8202a'); puff(d.x, d.y - 30, '#fca5a5', 2.5); S.decoy = null; S.shake = 0.4; sfx('reveal'); } });
    } else if (sp.id === 'fate') fate(1 + Math.floor(R() * 6), P, k);
    else if (sp.id === 'flip') { const r = 270 * (0.5 + 0.5 * k); area(o.x, o.y, r, 75 * P, { push: 560 * k, x: o.x, y: o.y }); ringFx(o.x, o.y, r, '#8b5cf6'); S.shake = Math.max(S.shake, 0.6 * k); }
  }
  function fate(face, P, k = 1) {
    const p = S.p;
    toast(`🎲 ทอยได้ ${face}: ${FATE[face - 1].name}`, 'good');
    const all = face === 6;
    if (face === 1 || all) p.hp = Math.min(pstats().maxHp, p.hp + pstats().maxHp * 0.35 * k);
    if (face === 2 || all) {
      const { hw, hh } = view();
      for (let i = 0; i < Math.round(26 * k); i++) S.fx.push({ kind: 'lob', x0: p.x + (rnd() - 0.5) * hw * 2, y0: p.y - hh - 40, x: p.x + (rnd() - 0.5) * hw * 2, y: p.y + (rnd() - 0.5) * hh * 2, t: -i * 0.05, T: 0.5, r: 46, dmg: 45 * P, done: false, dice: true });
    }
    if (face === 3 || all) S.gems.forEach((g) => { g.mag = true; g.boost = 300; });
    if (face === 4 || all) S.invulnT = Math.max(S.invulnT, 3 * k);
    if (face === 5 || all) { const { hw, hh } = view(); for (const e of S.enemies) if (!e.dead && Math.abs(e.x - p.x) < hw && Math.abs(e.y - p.y) < hh) hit(e, (e.boss ? 0.25 : 1) * 90 * P); S.shake = 0.6; ringFx(p.x, p.y, Math.hypot(hw, hh), '#ffc21a'); }
  }

  /* ---------- effects ---------- */
  function puff(x, y, color, size = 1) { if (S.fx.length < 260) S.fx.push({ kind: 'puff', x, y, color, s: size, t: 0, T: 0.35 }); }
  function ringFx(x, y, r, color) { S.fx.push({ kind: 'ring', x, y, r, color, t: 0, T: 0.4 }); }
  function text(x, y, s, color, big) { if (S.texts.length > 70) S.texts.shift(); S.texts.push({ x, y, s, color, big, t: 0 }); }

  /* ---------- main update ---------- */
  function update(dt) {
    if (!S.running || S.paused || S.offer) return;
    if (S.hitstop > 0) { S.hitstop -= dt; return; }
    S.t += dt;
    const p = S.p, st = pstats();
    // movement
    let mx = 0, my = 0;
    if (BOT && S.botMove) { mx = S.botMove[0]; my = S.botMove[1]; }
    else {
      if (joy.active) { mx = joy.vx; my = joy.vy; }
      if (keys.has('ArrowLeft') || keys.has('a')) mx -= 1;
      if (keys.has('ArrowRight') || keys.has('d')) mx += 1;
      if (keys.has('ArrowUp') || keys.has('w')) my -= 1;
      if (keys.has('ArrowDown') || keys.has('s')) my += 1;
    }
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (ruleOn('mirror')) { mx = -mx; my = -my; }
    p.moving = len > 0.15;
    p.mx = mx; p.my = my;
    const speed = st.speed * (ruleOn('speedy') ? 1.35 : 1);
    p.x += mx * speed * dt; p.y += my * speed * dt;
    pushOut(p, p.r * sizeMul());
    if (Math.abs(mx) > 0.1) p.face = mx > 0 ? 1 : -1;
    p.anim += p.moving ? dt * 8 : 0;
    if (p.inv > 0) p.inv -= dt;
    if (p.hp < st.maxHp) p.hp = Math.min(st.maxHp, p.hp + CONFIG.player.regen * dt);
    if (S.invulnT > 0) S.invulnT -= dt;
    if (S.freezeT > 0) S.freezeT -= dt;
    if (S.slowT > 0) S.slowT -= dt;
    if (S.decoy) { S.decoy.t -= dt; }
    if (S.specialCd > 0) S.specialCd -= dt;
    if (S.shake > 0) S.shake -= dt;

    if (S.t >= S.bossNext) startBossWave();
    buddyTick(dt);
    spawnTick(dt);
    gridBuild();
    weaponsTick(dt);
    projTick(dt);
    fxTick(dt);
    enemiesTick(dt);
    eprojTick(dt);
    gemsTick(dt);
    rulesTick(dt);
    missionTick(dt);
    for (const t of S.texts) t.t += dt;
    S.texts = S.texts.filter((t) => t.t < 0.8);
    S.enemies = S.enemies.filter((e) => !e.dead);
  }

  /* ---------- render ---------- */
  function render() {
    const c = ctx;
    c.setTransform(DPR, 0, 0, DPR, 0, 0);
    c.clearRect(0, 0, W, H);
    const p = S.p, { hw, hh } = view();
    let sx = 0, sy = 0;
    if (S.shake > 0) { sx = (rnd() - 0.5) * 10 * Math.min(1, S.shake * 3); sy = (rnd() - 0.5) * 10 * Math.min(1, S.shake * 3); }
    c.save();
    c.translate(W / 2 + sx, H / 2 + sy);
    c.scale(SC, SC);
    c.translate(-p.x, -p.y + 20);
    // floor
    const TS = 384;
    const x0 = Math.floor((p.x - hw) / TS), x1 = Math.floor((p.x + hw) / TS), y0 = Math.floor((p.y - 20 - hh) / TS), y1 = Math.floor((p.y - 20 + hh) / TS);
    for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
      const v = Math.abs((tx * 73856093) ^ (ty * 19349663)) % 4;
      const s = ART.tile(v);
      c.drawImage(s.c, tx * TS, ty * TS, TS + 0.5, TS + 0.5);
    }
    if (tableLight) {
      c.save();
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      c.fillStyle = tableLight; c.fillRect(0, 0, W, H);
      c.restore();
    }
    const sm = sizeMul();
    // rule zones + sand pulses on the floor
    for (const f of S.fx) {
      if (f.kind === 'butter') {
        const a = f.t < 0.15 ? f.t / 0.15 : Math.min(1, (f.T - f.t) / 0.4);
        c.globalAlpha = Math.max(0, a) * 0.8;
        c.fillStyle = '#fde68a'; c.beginPath(); c.ellipse(f.x, f.y, f.r, f.r * 0.55, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fef9c3'; c.beginPath(); c.ellipse(f.x - f.r * 0.25, f.y - f.r * 0.12, f.r * 0.35, f.r * 0.16, 0, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        continue;
      }
      if (f.kind === 'zone') {
        // the rulebook drops in, slams open, and stamps a no-move zone (striped, like a restricted area)
        const t = f.t, k = t / f.T, land = 0.18;
        const drop = Math.min(1, t / land);
        const fade = k < 0.8 ? 1 : Math.max(0, (1 - k) / 0.2);
        if (t >= land) {
          const grow = Math.min(1, (t - land) / 0.1), zr = f.r * (0.55 + 0.45 * grow) * (k < 0.8 ? 1 : 0.9 + 0.1 * fade);
          c.globalAlpha = fade;
          c.save(); c.beginPath(); c.arc(f.x, f.y, zr, 0, Math.PI * 2); c.clip();
          c.fillStyle = 'rgba(124,58,237,0.16)'; c.fillRect(f.x - zr, f.y - zr, zr * 2, zr * 2);
          c.strokeStyle = 'rgba(124,58,237,0.26)'; c.lineWidth = 5;
          for (let d = -zr * 2; d < zr * 2; d += 14) { c.beginPath(); c.moveTo(f.x + d, f.y - zr); c.lineTo(f.x + d + zr * 2, f.y + zr); c.stroke(); }
          c.restore();
          c.strokeStyle = 'rgba(124,58,237,0.85)'; c.lineWidth = 3;
          c.beginPath(); c.arc(f.x, f.y, zr, 0, Math.PI * 2); c.stroke();
          if (t < land + 0.3) { const q = (t - land) / 0.3; c.globalAlpha = fade * (1 - q); c.lineWidth = 5; c.beginPath(); c.arc(f.x, f.y, f.r * (1 + 0.35 * q), 0, Math.PI * 2); c.stroke(); }
        }
        c.globalAlpha = fade;
        const squash = t >= land && t < land + 0.12 ? 1 + 0.18 * Math.sin(((t - land) / 0.12) * Math.PI) : 1;
        c.fillStyle = 'rgba(35,31,32,0.18)'; c.beginPath(); c.ellipse(f.x, f.y + 10, 16 * (0.5 + 0.5 * drop), 5 * (0.5 + 0.5 * drop), 0, 0, Math.PI * 2); c.fill();
        ART.draw(c, ART.proj('bookOpen'), f.x, f.y + 4 - (1 - drop) * 60, (drop < 1 ? 1.7 - 0.3 * drop : 1.4) * squash);
        c.globalAlpha = 1;
      } else if (f.kind === 'sand') {
        const k = f.t / f.T;
        c.globalAlpha = 1 - k; c.fillStyle = 'rgba(234,179,8,0.18)'; c.strokeStyle = 'rgba(202,138,4,0.8)'; c.lineWidth = 4;
        c.beginPath(); c.arc(f.x, f.y, f.r * (0.3 + 0.7 * Math.min(1, k * 2)), 0, Math.PI * 2); c.fill(); c.stroke();
        c.globalAlpha = 1;
      }
    }
    for (const b of S.bosses) if (b.tele) {
      const T = b.tele;
      c.fillStyle = 'rgba(232,32,42,0.16)'; c.strokeStyle = 'rgba(232,32,42,0.8)'; c.lineWidth = 3; c.setLineDash([10, 8]);
      c.beginPath(); c.arc(T.x, T.y, T.r, 0, Math.PI * 2); c.fill(); c.stroke(); c.setLineDash([]);
    }
    // gems + chests
    for (const g of S.gems) ART.draw(c, ART.proj(g.v >= 5 ? 'gem5' : g.v >= 2 ? 'gem2' : 'gem1', S.t * 2.6 + g.x), g.x, g.y);
    for (const ch of S.chests) { ART.draw(c, ART.proj('chest'), ch.x, ch.y + Math.sin(ch.t * 4) * 2, 1.4); }
    for (const b of S.potions) { ART.draw(c, ART.proj('potion'), b.x, b.y + Math.sin(b.t * 4) * 2, 1.3); }
    // everything with feet, sorted by y
    const list = [];
    for (const e of S.enemies) if (!e.dead && Math.abs(e.x - p.x) < hw + 120 && Math.abs(e.y - p.y) < hh + 160) list.push(e);
    eachObs(p.x - hw - 80, p.y - hh - 40, p.x + hw + 80, p.y + hh + 120, (o) => list.push(o));
    list.push(p);
    if (S.bud) list.push(S.bud);
    if (S.decoy) list.push(S.decoy);
    list.sort((a, b) => a.y - b.y);
    for (const e of list) {
      if (e.obstacle) { ART.draw(c, ART.obstacle(e.kind, e.hue), e.x, e.y, e.r / 40, e.kind !== 'box' && e.flip); continue; }
      if (e === p) { drawPlayer(c, sm); continue; }
      if (e === S.bud) { ART.draw(c, ART.character(S.buddy, e.moving ? 1 + (e.anim % 2) : 0), e.x, e.y, 0.82 * sm, e.face < 0); continue; }
      if (e === S.decoy) { ART.draw(c, ART.proj('decoy'), e.x, e.y, sm, S.p.face < 0); continue; }
      if (e.seg) { ART.draw(c, ART.segment(e.face), e.x, e.y, 1, false, e.flash > 0 || (e.ref && e.ref.flash > 0)); continue; }
      if (e.boss) { drawBoss(c, e); continue; }
      const f = e.anim % 2;
      const flash = e.flash > 0 || (e.fuse != null && Math.floor(e.fuse * 10) % 2 === 0);
      if (e.elite) {
        const cy = e.y - e.r * 0.9, R = e.r * 1.35 * sm, spin = S.t * 3;
        for (let i = 0; i < 6; i++) { c.strokeStyle = `hsl(${(i * 60 + S.t * 120) % 360},95%,58%)`; c.lineWidth = 5; c.beginPath(); c.arc(e.x, cy, R, spin + i * 1.047, spin + i * 1.047 + 0.9); c.stroke(); }
        if (HUE_OK) c.filter = `hue-rotate(${(e.hue + S.t * 160) % 360}deg) saturate(1.8)`;
        ART.draw(c, ART.enemy(e.type, f), e.x, e.y, sm * CONFIG.elite.size, e.flip, flash);
        if (HUE_OK) c.filter = 'none';
        for (let i = 0; i < 4; i++) { const a = -spin * 1.3 + i * 1.57, rr2 = R * 1.15; c.fillStyle = `hsl(${(i * 90 + S.t * 200) % 360},100%,70%)`; c.beginPath(); c.arc(e.x + Math.cos(a) * rr2, cy + Math.sin(a) * rr2 * 0.6, 2.6, 0, Math.PI * 2); c.fill(); }
        const bw = e.r * 2 * sm, by = e.y - e.r * 2.6 * sm;
        c.fillStyle = '#231f20'; c.fillRect(e.x - bw / 2 - 1.5, by - 1.5, bw + 3, 7);
        const g2 = c.createLinearGradient(e.x - bw / 2, 0, e.x + bw / 2, 0); ['#ff4d4d', '#ffc21a', '#2bb673', '#1a9bf0', '#8b5cf6'].forEach((col, i) => g2.addColorStop(i / 4, col));
        c.fillStyle = g2; c.fillRect(e.x - bw / 2, by, bw * Math.max(0, e.hp / e.max), 4);
      } else ART.draw(c, ART.enemy(e.type, f), e.x, e.y, sm, e.flip, flash);
      if (e.stunT > 0 || e.rootT > 0) { c.fillStyle = e.rootT > 0 ? '#7c3aed' : '#eab308'; for (let i = 0; i < 3; i++) { const a = S.t * 5 + i * 2.09; c.beginPath(); c.arc(e.x + Math.cos(a) * 9, e.y - e.r * 2.2 * sm + Math.sin(a) * 3, 2.4, 0, Math.PI * 2); c.fill(); } }
      if (e.slowF > 0 || S.freezeT > 0) { c.fillStyle = S.freezeT > 0 ? 'rgba(125,211,252,0.45)' : 'rgba(125,211,252,0.3)'; c.beginPath(); c.ellipse(e.x, e.y - 2, e.r * sm, e.r * 0.35 * sm, 0, 0, Math.PI * 2); c.fill(); }
    }
    // projectiles
    const solid = ART.is3D(); // models tumble by themselves; the drawings are turned flat
    for (const pr of S.proj) {
      const kind = pr.kind === 'dice' || pr.kind === 'coin' ? pr.kind : 'cards';
      ART.draw(c, ART.proj(kind, pr.rot), pr.x, pr.y, 1.1, false, false, kind === 'cards' ? pr.rot + Math.PI / 2 : solid ? 0 : pr.rot);
    }
    for (const b of S.eproj) ART.draw(c, ART.proj('pencil'), b.x, b.y, 1.2, false, false, b.rot);
    // effects
    for (const f of S.fx) {
      const k = Math.max(0, f.t) / f.T;
      if (f.kind === 'knight') {
        const q = Math.min(1, k), x = f.x0 + (f.x - f.x0) * q, y = f.y0 + (f.y - f.y0) * q, h = Math.sin(q * Math.PI) * 90;
        if (!f.done) {
          airborneShadow(c, x, y, h, 13);
          ART.draw(c, ART.proj('knight'), x, y - h, 1.15);
        } else {
          c.globalAlpha = Math.max(0, 1 - (f.t - f.T) * 3);
          ART.draw(c, ART.proj('knight'), f.x, f.y, 1.15);
          c.globalAlpha = 1;
        }
      } else if (f.kind === 'lob') {
        if (f.t < 0 || f.done) continue;
        const q = Math.min(1, k), x = f.x0 + (f.x - f.x0) * q, y = f.y0 + (f.y - f.y0) * q, h = f.dice ? 0 : Math.sin(q * Math.PI) * 60;
        if (h > 0) airborneShadow(c, x, y, h, 8);
        ART.draw(c, ART.proj(f.dice ? 'dice' : 'popcorn', q * 8), x, y - h, f.dice ? 2.2 : 1.3, false, false, f.dice && ART.is3D() ? 0 : q * 8);
      } else if (f.kind === 'cone') {
        if (f.t < 0) continue;
        const full = f.half >= Math.PI - 0.01, a0 = full ? 0 : f.a - f.half, a1 = full ? Math.PI * 2 : f.a + f.half;
        c.globalAlpha = Math.max(0, 1 - k * 0.55);
        c.fillStyle = 'rgba(255,194,26,0.26)';
        c.beginPath(); c.moveTo(f.x, f.y); c.arc(f.x, f.y, f.r, a0, a1); c.closePath(); c.fill();
        c.strokeStyle = '#ffc21a'; c.lineCap = 'round';
        for (const [m, w] of [[1, 7], [0.78, 5], [0.56, 4]]) { if (f.r * m < 8) continue; c.lineWidth = w + 2.5; c.strokeStyle = 'rgba(35,31,32,0.55)'; c.beginPath(); c.arc(f.x, f.y, f.r * m, a0 + 0.04, a1 - 0.04); c.stroke(); c.lineWidth = w; c.strokeStyle = '#ffc21a'; c.stroke(); }
        c.globalAlpha = 1;
      } else if (f.kind === 'ring') {
        c.strokeStyle = f.color; c.globalAlpha = Math.max(0, 1 - k); c.lineWidth = 5;
        c.beginPath(); c.arc(f.x, f.y, f.r * (0.5 + 0.5 * Math.min(1, k)), 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
      } else if (f.kind === 'bolt') {
        if (!f.done) {
          // warning: a yellow ring with a red ring closing in on the strike spot
          const q = Math.min(1, f.t / f.warn);
          c.fillStyle = `rgba(255,214,0,${0.12 + 0.2 * q})`; c.strokeStyle = '#eab308'; c.lineWidth = 3;
          c.beginPath(); c.ellipse(f.x, f.y, f.r, f.r * 0.55, 0, 0, Math.PI * 2); c.fill(); c.stroke();
          c.strokeStyle = '#e8202a'; c.lineWidth = 2.5;
          c.beginPath(); c.ellipse(f.x, f.y, Math.max(1, f.r * (1 - q)), Math.max(1, f.r * 0.55 * (1 - q)), 0, 0, Math.PI * 2); c.stroke();
          c.fillStyle = '#eab308'; c.font = '700 18px "Fredoka", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('⚡', f.x, f.y - f.r * 0.75);
        } else {
          const q = (f.t - f.warn) / 0.3;
          c.globalAlpha = Math.max(0, 1 - q);
          const pts = [[f.x, f.y - 420]];
          for (let i = 1; i <= 8; i++) pts.push([f.x + (i < 8 ? (((i * 37) % 23) - 11) * 1.6 : 0), f.y - 420 + i * 52.5]);
          for (const [w, col] of [[9, 'rgba(250,204,21,0.75)'], [4, '#ffffff']]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke(); }
          c.fillStyle = 'rgba(255,240,150,0.6)'; c.beginPath(); c.ellipse(f.x, f.y, f.r * (1 + q * 0.4), f.r * 0.55 * (1 + q * 0.4), 0, 0, Math.PI * 2); c.fill();
          c.globalAlpha = 1;
        }
      } else if (f.kind === 'rainbow') {
        for (let i = 0; i < 7; i++) { c.strokeStyle = `hsl(${i * 51},95%,58%)`; c.globalAlpha = Math.max(0, 1 - k); c.lineWidth = 6; c.beginPath(); c.arc(f.x, f.y, 10 + k * (60 + i * 12), 0, Math.PI * 2); c.stroke(); }
        c.globalAlpha = 1;
      } else if (f.kind === 'puff') {
        c.fillStyle = f.color; c.globalAlpha = Math.max(0, 1 - k);
        for (let i = 0; i < 6; i++) { const a = i * 1.047, r = 4 + 14 * k * f.s; c.beginPath(); c.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 3 * f.s, 0, Math.PI * 2); c.fill(); }
        c.globalAlpha = 1;
      }
    }
    // damage numbers
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const t of S.texts) {
      c.globalAlpha = Math.max(0, 1 - t.t / 0.8);
      c.font = `700 ${t.big ? 20 : 13}px "Fredoka", "Mitr", sans-serif`;
      c.lineWidth = 3.5; c.strokeStyle = '#fff'; c.strokeText(t.s, t.x, t.y - t.t * 40);
      c.fillStyle = t.color; c.fillText(t.s, t.x, t.y - t.t * 40);
    }
    c.globalAlpha = 1;
    // off-screen arrows to bosses / chests
    const marks = [...S.bosses.map((b) => [b.x, b.y, '#e8202a']), ...S.chests.map((ch) => [ch.x, ch.y, '#ffc21a']), ...S.potions.map((b) => [b.x, b.y, '#2bb673'])];
    for (const [x, y, col] of marks) {
      if (Math.abs(x - p.x) < hw - 20 && Math.abs(y - p.y + 20) < hh - 20) continue;
      const a = Math.atan2(y - p.y, x - p.x), ex = p.x + Math.cos(a) * (hw - 28), ey = p.y - 20 + Math.sin(a) * (hh - 28);
      c.save(); c.translate(clamp(ex, p.x - hw + 24, p.x + hw - 24), clamp(ey, p.y - 20 - hh + 24, p.y - 20 + hh - 24)); c.rotate(a);
      c.fillStyle = col; c.strokeStyle = '#231f20'; c.lineWidth = 2.5;
      c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, -10); c.lineTo(-8, 10); c.closePath(); c.fill(); c.stroke(); c.restore();
    }
    c.restore();

    // screen-space overlays
    if (ruleOn('dark')) {
      const g = c.createRadialGradient(W / 2, H / 2, 60 * SC, W / 2, H / 2, 170 * SC);
      g.addColorStop(0, 'rgba(10,8,20,0)'); g.addColorStop(1, 'rgba(10,8,20,0.93)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    if (S.freezeT > 0) { c.fillStyle = 'rgba(125,211,252,0.12)'; c.fillRect(0, 0, W, H); }
    if (S.slowT > 0) { c.fillStyle = 'rgba(196,181,253,0.12)'; c.fillRect(0, 0, W, H); }
    if (p.hp < pstats().maxHp * 0.25 && S.running) { const a = 0.15 + Math.sin(S.t * 6) * 0.08; const g2 = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7); g2.addColorStop(0, 'rgba(232,32,42,0)'); g2.addColorStop(1, `rgba(232,32,42,${a})`); c.fillStyle = g2; c.fillRect(0, 0, W, H); }
    if (joy.active) {
      c.globalAlpha = 0.5; c.fillStyle = '#fff'; c.strokeStyle = '#231f20'; c.lineWidth = 3;
      c.beginPath(); c.arc(joy.ox, joy.oy, 48, 0, Math.PI * 2); c.fill(); c.stroke();
      c.globalAlpha = 0.9; c.fillStyle = '#ffc21a';
      c.beginPath(); c.arc(joy.ox + joy.vx * 40, joy.oy + joy.vy * 40, 22, 0, Math.PI * 2); c.fill(); c.stroke();
      c.globalAlpha = 1;
    }
  }
  function airborneShadow(c, x, y, height, radius) {
    const r = radius * (1 + height / 180);
    c.fillStyle = 'rgba(29,25,44,.26)';
    c.globalAlpha = 1 - height / 150;
    c.beginPath(); c.ellipse(x + height * 0.13, y, r, r * 0.38, 0, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
  }
  function drawPlayer(c, sm) {
    const p = S.p;
    const blink = (p.inv > 0 && Math.floor(p.inv * 20) % 2 === 0) || S.invulnT > 0 && Math.floor(S.t * 10) % 2 === 0;
    const frame = p.moving ? 1 + (p.anim % 2) : 0;
    if (S.invulnT > 0) { c.strokeStyle = '#ffc21a'; c.lineWidth = 3; c.beginPath(); c.arc(p.x, p.y - 30, 34, 0, Math.PI * 2); c.stroke(); }
    ART.draw(c, ART.proj('playerBase'), p.x, p.y + 3 * sm, sm);
    c.globalAlpha = blink ? 0.45 : 1;
    ART.draw(c, ART.character(S.ch, frame), p.x, p.y, sm, p.face < 0);
    c.globalAlpha = 1;
  }
  function drawBoss(c, b) {
    const f = (S.t * 4) % 2;
    const flash = b.flash > 0;
    if (b.enraged) { c.fillStyle = 'rgba(232,32,42,0.25)'; c.beginPath(); c.ellipse(b.x, b.y - 4, b.r * 1.5, b.r * 0.5, 0, 0, Math.PI * 2); c.fill(); }
    if (b.id === 'mimic') {
      const open = b.lid > 0 ? Math.sin(Math.min(1, b.lid) * Math.PI) * 0.9 : (b.tele ? 0.5 : 0.08);
      ART.draw(c, ART.boss('mimic', f, open), b.x, b.y, 1, false, flash);
      if (!ART.is3D()) ART.draw(c, ART.boss('mimicLid'), b.x - 53, b.y - 62, 1, false, flash, -open);
    } else if (b.id === 'keeper') ART.draw(c, ART.boss('keeper', f), b.x, b.y, 1, b.flip, flash);
    else ART.draw(c, ART.boss('dragon', f), b.x, b.y, 1, b.flip, flash);
  }

  /* ---------- HUD ---------- */
  function hud() {
    if (!S) return;
    const st = pstats();
    el.hp.style.width = `${clamp(S.p.hp / st.maxHp, 0, 1) * 100}%`;
    el.hpText.textContent = `${Math.ceil(S.p.hp)}/${st.maxHp}`;
    el.xp.style.width = `${clamp(S.xp / S.need, 0, 1) * 100}%`;
    el.lv.textContent = `Lv.${S.lv}`;
    el.time.textContent = fmt(S.t);
    el.time.classList.toggle('boss-soon', S.bossNext - S.t < 10 && !S.bosses.length);
    el.kills.textContent = S.kills;
    const ch = clamp(S.charge / specialNeed(), 0, 1) * (S.specialCd > 0 ? 1 - S.specialCd / CONFIG.specialCooldown : 1);
    el.special.style.setProperty('--p', ch);
    el.special.classList.toggle('ready', specialReady());
    el.special.querySelector('b').textContent = S.ch.special.e;
    if (S.bosses.length) {
      el.boss.hidden = false;
      const hp = S.bosses.reduce((a, b) => a + Math.max(0, b.hp), 0), mx = S.bosses.reduce((a, b) => a + b.max, 0);
      $('bossName').textContent = S.bosses.map((b) => tt(b.bdef.name) + (b.enraged ? ' 😡' : '')).join(' + ');
      $('bossFill').style.width = `${(hp / mx) * 100}%`;
    } else el.boss.hidden = true;
    ruleCard();
  }

  function toast(msg, kind) {
    if (BOT) return;
    const t = document.createElement('div');
    t.className = 'gs-toast' + (kind ? ' ' + kind : '');
    t.textContent = tt(msg);
    el.toasts.appendChild(t);
    while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 2800);
  }

  /* ---------- input ---------- */
  // The site-wide 🔊 button floats bottom-left, right where a thumb drags to move.
  // While playing, park it in the HUD next to pause instead.
  function soundToHud(on) {
    try { if (window.SFX && window.SFX.mountToggle) on ? window.SFX.mountToggle(el.stage.querySelector('.gs-hud'), $('pauseBtn')) : window.SFX.mountToggle(); } catch { /* no toggle */ }
  }
  // no text selection, callout or magnifier while dragging on the stage
  const noDefault = (e) => { if (S && S.running && !e.target.closest('button, a, .gs-pick, .gs-pause')) e.preventDefault(); };
  el.stage.addEventListener('touchstart', noDefault, { passive: false });
  el.stage.addEventListener('touchmove', noDefault, { passive: false });
  el.stage.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('selectstart', (e) => { if (document.body.classList.contains('gs-playing')) e.preventDefault(); });
  const keys = new Set();
  const joy = { active: false, id: null, ox: 0, oy: 0, vx: 0, vy: 0 };
  el.cv.addEventListener('pointerdown', (e) => {
    if (!S || !S.running) return;
    e.preventDefault();
    joy.active = true; joy.id = e.pointerId; joy.ox = e.clientX - el.cv.getBoundingClientRect().left; joy.oy = e.clientY - el.cv.getBoundingClientRect().top; joy.vx = joy.vy = 0;
    try { el.cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
  });
  el.cv.addEventListener('pointermove', (e) => {
    if (!joy.active || e.pointerId !== joy.id) return;
    const r = el.cv.getBoundingClientRect();
    let dx = e.clientX - r.left - joy.ox, dy = e.clientY - r.top - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > 60) { joy.ox += (dx / d) * (d - 60); joy.oy += (dy / d) * (d - 60); dx = e.clientX - r.left - joy.ox; dy = e.clientY - r.top - joy.oy; }
    const m = Math.hypot(dx, dy);
    joy.vx = m < 6 ? 0 : dx / 48; joy.vy = m < 6 ? 0 : dy / 48;
    const l = Math.hypot(joy.vx, joy.vy); if (l > 1) { joy.vx /= l; joy.vy /= l; }
  });
  const joyEnd = (e) => { if (e.pointerId === joy.id) { joy.active = false; joy.vx = joy.vy = 0; } };
  el.cv.addEventListener('pointerup', joyEnd);
  el.cv.addEventListener('pointercancel', joyEnd);
  addEventListener('keydown', (e) => {
    if (!S || el.play.hidden) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
    if (k === ' ') { useSpecial(); return; }
    if (k === 'Escape') { setPaused(!S.paused); return; }
    if (S.offer && ['1', '2', '3', '4'].includes(k)) { choose(+k - 1); return; }
    if (S.offer && k === 'r') { rollDice(); return; }
    keys.add(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));

  /* ---------- screens ---------- */
  function renderSelect() {
    const best = readBest();
    $('charGrid').innerHTML = CHARACTERS.map((ch) => `<button class="gs-char${ch.id === chosen ? ' on' : ''}" data-char="${ch.id}" data-sfx="off" style="--c:${ch.look.shirt}"><canvas width="120" height="120" data-portrait="${ch.id}"></canvas><b>${ch.name}</b><small class="gs-role" title="${ch.role}" aria-label="${ch.role}">${ch.icon}</small>${best[ch.id] ? `<i>🏆 ${fmt(best[ch.id].t)}</i>` : ''}</button>`).join('')
      + `<button class="gs-char gs-soon${soonOpen ? ' on' : ''}" data-soon data-sfx="off" aria-label="ตัวละครลับ เร็วๆ นี้"><canvas width="120" height="120" data-portrait="soon"></canvas><b>???</b><small class="gs-soontag">เร็วๆ นี้</small></button>`;
    document.querySelectorAll('[data-portrait]').forEach((cv) => {
      const c = cv.getContext('2d');
      c.clearRect(0, 0, 120, 120);
      if (cv.dataset.portrait === 'soon') {
        // a dark silhouette with a question mark: someone new is coming
        ART.portrait(c, MYSTERY, 60, 134, 1.8);
        c.fillStyle = '#ffc21a'; c.strokeStyle = '#231f20'; c.lineWidth = 5; c.font = '900 46px "Kanit", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.strokeText('?', 62, 50); c.fillText('?', 62, 50);
        return;
      }
      ART.portrait(c, CHARACTERS.find((x) => x.id === cv.dataset.portrait), 60, 134, 1.8);
    });
    const ch = CHARACTERS.find((c) => c.id === chosen), w = WEAPONS[ch.weapon];
    if (soonOpen) {
      $('charInfo').innerHTML = `
      <div class="gs-infohead"><b>???</b> <span>🔒 ตัวละครลับ</span></div>
      <div class="gs-inforow"><span class="gs-ie">👀</span><span><b>มีใครกำลังจะมาร่วมแก๊ง…</b><small>ตัวละครใหม่กำลังเดินทางมา ติดตามช่อง STAYGO ไว้ อาจเป็นคนที่คุณคิดอยู่ก็ได้!</small></span></div>
      <div class="gs-inforow"><span class="gs-ie">▶️</span><span><b>ตอนนี้เลือกเล่นได้ 5 คน</b><small>แตะตัวละครอื่นเพื่อเลือก แล้วกดเริ่มเลย</small></span></div>`;
    } else $('charInfo').innerHTML = `
      <div class="gs-infohead"><b>${ch.name}</b> <span>${ch.icon} ${ch.role}</span></div>
      <div class="gs-inforow"><span class="gs-ie">${w.e}</span><span><b>อาวุธเริ่มต้น:</b> <span>${w.name}</span><small>${w.desc}</small></span></div>
      <div class="gs-inforow"><span class="gs-ie">✨</span><span><b>ติดตัว:</b> <span>${ch.passive}</span></span></div>
      <div class="gs-inforow"><span class="gs-ie">${ch.special.e}</span><span><b>ท่าพิเศษ:</b> <span>${ch.special.name}</span><small>${ch.special.desc}</small></span></div>`;
    const key = todayKey(), dm = dailyMain(key), db = best.daily && best.daily.date === key ? best.daily : null;
    $('dailyBtn').innerHTML = `<span>🗓️ ท้าประจำวัน ${dayLabel(key)}</span> · <span>${dm.name}</span>${db ? ` · 🏆 ${fmt(db.t)}` : ''}`;
    $('dailyBtn').classList.toggle('hot', /[?&]daily\b/.test(location.search));
    const book = readBook(), all = Object.entries(COMBOS);
    $('comboBook').innerHTML = `<summary><b>📒 สมุดคอมโบ</b> <span class="gs-bookn">${all.filter(([id]) => book.includes(id)).length}/${all.length}</span></summary><div class="gs-book">`
      + all.map(([id, c]) => (book.includes(id)
        ? `<div class="gs-inforow"><span class="gs-ie">${c.e}</span><span><b>${c.name}</b> <em class="gs-bookpair">${itemE(c.a)} + ${itemE(c.b)}</em><small>${c.desc}</small></span></div>`
        : `<div class="gs-inforow locked"><span class="gs-ie">❔</span><span><b>???</b> <em class="gs-bookpair">${itemE(c.a)} + ❔</em><small>ยังไม่ค้นพบ</small></span></div>`)).join('') + '</div>';
    $('bestBox').textContent = best.overall ? tt(`🏆 สถิติรอดนานสุด ${fmt(best.overall.t)} (${CHARACTERS.find((c) => c.id === best.overall.char)?.name || ''})`) : tt('ยังไม่มีสถิติ ลองเอาตัวรอดรอบแรกเลย!');
  }

  function startGame(daily) {
    const key = daily ? todayKey() : null;
    const id = daily ? dailyMain(key).id : chosen;
    track('start', { char: id, daily: !!daily });
    newRun(id, key);
    document.body.classList.add('gs-playing');
    soundToHud(true);
    el.hero.hidden = true; el.select.hidden = true; el.over.hidden = true; el.play.hidden = false;
    el.pause.hidden = true; el.pick.hidden = true; el.rule.hidden = true;
    resize();
    hud();
    acc = 0; last = 0;
    toast(`ลากนิ้วที่ไหนก็ได้เพื่อเดิน · ${S.ch.special.e} กดท่าพิเศษเมื่อเกจเต็ม`, 'news');
    if (key) setTimeout(() => S && toast(`🗓️ ท้าประจำวัน ${dayLabel(key)}: ทุกคนได้ตัวเลือกชุดเดียวกัน`, 'news'), 1500);
    sfx('go');
  }

  function setPaused(p) {
    if (!S || !S.running) return;
    S.paused = p;
    el.pause.hidden = !p;
    if (p) {
      $('pauseBuild').innerHTML = S.weapons.map((w) => `<span>${WEAPONS[w.id].e}<b>${w.evo ? '✨' : w.lv}</b></span>`).join('') + Object.entries(S.passives).map(([id, lv]) => `<span>${PASSIVES[id].e}<b>${lv}</b></span>`).join('') + [...S.combos].map((id) => `<span>${COMBOS[id].e}<b>🔗</b></span>`).join('');
      if (S.rule && S.rule.on) $('pauseRule').textContent = `${HOUSE_RULES[S.rule.id].e} ${tt(HOUSE_RULES[S.rule.id].name)}: ${tt(HOUSE_RULES[S.rule.id].desc)}`;
      else $('pauseRule').textContent = '';
    }
    last = 0;
  }

  function gameOver() {
    if (!S.running) return;
    S.running = false;
    const best = readBest();
    const prev = best[S.ch.id];
    S.record = !prev || S.t > prev.t;
    S.overallRecord = !best.overall || S.t > best.overall.t;
    S.prevBest = prev;
    if (!BOT) {
      if (S.record) best[S.ch.id] = { t: S.t, kills: S.kills };
      if (S.overallRecord) best.overall = { t: S.t, char: S.ch.id };
      if (S.daily) { const db = best.daily && best.daily.date === S.daily ? best.daily : null; S.dailyRecord = !db || S.t > db.t; if (S.dailyRecord) best.daily = { date: S.daily, t: S.t, char: S.ch.id }; }
      writeBest(best);
    }
    track('over', { char: S.ch.id, time: Math.round(S.t), kills: S.kills, level: S.lv, bosses: S.bossKills });
    if (BOT) return;
    sfx('lose');
    setTimeout(() => {
      document.body.classList.remove('gs-playing');
      soundToHud(false);
      el.play.hidden = true; el.over.hidden = false; el.hero.hidden = false;
      $('overTime').textContent = fmt(S.t);
      $('overKills').textContent = S.kills;
      $('overLevel').textContent = S.lv;
      $('overBosses').textContent = S.bossKills;
      $('overBonus').hidden = !S.bonus;
      $('overBonus').textContent = S.bonus ? `🏅 คะแนนโบนัส ${S.bonus.toLocaleString()}` : '';
      $('overRecord').hidden = !(S.daily ? S.dailyRecord : S.record);
      $('overMode').hidden = !S.daily;
      $('overMode').textContent = S.daily ? `🗓️ ท้าประจำวัน ${dayLabel(S.daily)}` : '';
      $('overBuddy').hidden = !S.buddy;
      $('overBuddy').innerHTML = S.buddy ? `<span>🤝 เพื่อนร่วมโต๊ะ:</span> <span>${S.buddy.name}</span>${S.duo ? ` · 💞 <span>${S.duo.name}</span>` : ''}` : '';
      $('overBest').textContent = !S.record && prev ? `สถิติของ${S.ch.name}: ${fmt(prev.t)}` : '';
      $('overBuild').innerHTML = S.weapons.map((w) => `<span title="${WEAPONS[w.id].name}">${WEAPONS[w.id].e}<b>${w.evo ? '✨' : w.lv}</b></span>`).join('') + Object.entries(S.passives).map(([id, lv]) => `<span title="${PASSIVES[id].name}">${PASSIVES[id].e}<b>${lv}</b></span>`).join('') + [...S.combos].map((id) => `<span title="${COMBOS[id].name}">${COMBOS[id].e}<b>🔗</b></span>`).join('');
      const cv = $('overPortrait'), c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); ART.portrait(c, S.ch, cv.width / 2, cv.height - 8, cv.height / 84);
      scrollTo({ top: 0, behavior: 'smooth' });
      renderSelect();
    }, 1100);
  }

  /* ---------- share card ---------- */
  const loadImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const shareText = () => tt(`🎲 แก๊งค์ซ่า ฝ่าบอร์ดเกม!: ${S.ch.name} รอดได้ ${fmt(S.t)} ปราบ ${S.kills} ตัว บอส ${S.bossKills} ตัว`) + (S.bonus ? ` · 🏅 ${S.bonus.toLocaleString()}` : '') + (S.daily ? ` ${tt(`🗓️ ท้าประจำวัน ${dayLabel(S.daily)}`)}` : '') + `\n${tt('มาแข่งกัน')} 👉 ${URL}${S.daily ? '?daily=1' : ''}`;
  function panelBox(c, x, y, w, h, r, fill, shadow = 10) {
    c.fillStyle = '#231f20'; ART.rr(c, x, y + shadow, w, h, r); c.fill();
    c.fillStyle = fill; ART.rr(c, x, y, w, h, r); c.fill();
    c.lineWidth = 7; c.strokeStyle = '#231f20'; c.stroke();
  }
  function fitText(c, s, x, y, maxW, font, size) { let z = size; do { c.font = font.replace('{s}', z); z -= 2; } while (c.measureText(s).width > maxW && z > 20); c.fillText(s, x, y); }
  async function drawCard() {
    const Wc = 1080, Hc = 1350, CX = Wc / 2;
    const cv = document.createElement('canvas'); cv.width = Wc; cv.height = Hc;
    const c = cv.getContext('2d');
    const th = '"Mitr", "Kanit", sans-serif', head = '"Kanit", "Mitr", sans-serif', num = '"Fredoka", "Mitr", sans-serif';
    try { await Promise.all(['800 80px Kanit', '600 48px Mitr', '400 36px Mitr', '700 120px Fredoka'].map((f) => document.fonts.load(f))); } catch { /* system fonts */ }
    const logo = await loadImg('/assets/image/staygo-logo.png');
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, Wc, Hc);
    panelBox(c, 50, 44, Wc - 100, Hc - 110, 56, '#ffffff', 14);
    if (logo) { const lw = 230, lh = lw * (logo.height / logo.width); c.drawImage(logo, CX - lw / 2, 84, lw, lh); }
    // hero: the character standing on a board tile
    c.save(); ART.rr(c, 110, 230, Wc - 220, 340, 34); c.clip();
    const tile = ART.tile(1); c.drawImage(tile.c, 110, 230, Wc - 220, Wc - 220);
    c.restore();
    ART.rr(c, 110, 230, Wc - 220, 340, 34); c.lineWidth = 7; c.strokeStyle = '#231f20'; c.stroke();
    if (S.buddy) ART.portrait(c, S.buddy, CX - 40, 545, 2.7);
    ART.portrait(c, S.ch, CX - 170, 530, 3.6);
    if (S.daily) {
      c.font = `600 34px ${th}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const lbl = tt(`🗓️ ท้าประจำวัน ${dayLabel(S.daily)}`), lw = c.measureText(lbl).width + 50;
      panelBox(c, Wc - 140 - lw, 255, lw, 62, 31, '#ffc21a', 5);
      c.fillStyle = '#231f20'; c.fillText(lbl, Wc - 140 - lw / 2, 287);
    }
    ['pawn', 'die', 'card'].forEach((t, i) => { c.save(); c.translate(CX + 90 + i * 115, 535 - (i % 2) * 45); c.scale(2.8, 2.8); const s = ART.enemy(t, 0); c.drawImage(s.c, -s.ox, -s.oy, s.w, s.h); c.restore(); });
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#231f20';
    fitText(c, tt('แก๊งค์ซ่า ฝ่าบอร์ดเกม!'), CX, 640, Wc - 220, `800 {s}px ${head}`, 88);
    fitText(c, tt(`${S.ch.name} รอดได้`), CX, 722, Wc - 220, `600 {s}px ${th}`, 48);
    c.fillStyle = '#e8202a'; c.font = `700 150px ${num}`; c.fillText(fmt(S.t), CX, 840);
    const sy = 930, sw = 290, sh = 170;
    [[tt('ปราบ'), String(S.kills)], [tt('เลเวล'), String(S.lv)], [tt('บอส'), String(S.bossKills)]].forEach(([label, val], i) => {
      const x = CX - sw * 1.5 - 20 + i * (sw + 20);
      panelBox(c, x, sy, sw, sh, 30, '#fff3d6', 7);
      c.fillStyle = '#6b6461'; c.font = `400 34px ${th}`; c.fillText(label, x + sw / 2, sy + 48);
      c.fillStyle = '#231f20'; fitText(c, val, x + sw / 2, sy + 115, sw - 40, `700 {s}px ${num}`, 72);
    });
    const icons = [...S.weapons.map((w) => WEAPONS[w.id].e), ...Object.keys(S.passives).map((id) => PASSIVES[id].e)];
    c.font = '46px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    icons.forEach((e, i) => c.fillText(e, CX - ((icons.length - 1) * 64) / 2 + i * 64, 1145));
    c.fillStyle = '#231f20'; c.font = `600 36px ${th}`; c.fillText(tt('มาแข่งกันได้ที่'), CX, 1198);
    c.fillStyle = '#1a9bf0'; fitText(c, 'staygoch.com/games/gang-survivors', CX, 1245, Wc - 200, `600 {s}px ${num}`, 40);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }
  const sheet = { el: $('shareSheet'), img: $('shareImg'), go: $('shareGo'), save: $('shareSave'), copy: $('shareCopy'), hint: $('shareHint'), url: '', file: null };
  async function openShare() {
    track('share_open');
    sheet.el.hidden = false; sheet.img.removeAttribute('src'); sheet.file = null; sheet.el.classList.add('loading');
    sheet.copy.textContent = tt('คัดลอกข้อความ 📋');
    if (sheet.url) URL_.revokeObjectURL(sheet.url);
    const blob = await drawCard();
    sheet.url = URL_.createObjectURL(blob);
    // the preview is a data: URL so a long-press can save it even where blob: images can't be saved (in-app browsers)
    sheet.img.src = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(sheet.url); r.readAsDataURL(blob); });
    sheet.save.href = sheet.url; sheet.save.download = `staygo-gang-survivors-${S.ch.id}-${Math.floor(S.t)}s.png`;
    sheet.el.classList.remove('loading');
    sheet.hint.hidden = !IN_APP;
    sheet.file = new File([blob], sheet.save.download, { type: 'image/png' });
    sheet.go.hidden = !canShareFile(sheet.file);
  }
  // Where the page is open decides how the image can leave it:
  // - LINE / Facebook / IG / TikTok and other Android WebViews ignore downloads, so the person long-presses the preview.
  // - iPhone puts downloads in Files, so its share sheet ("Save Image" → Photos) is used instead.
  // - Android Chrome and computers download the file.
  const UA = navigator.userAgent;
  const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|BytedanceWebview|Twitter|MicroMessenger|; wv\)/i.test(UA);
  const IOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const canShareFile = (f) => !IN_APP && !!(navigator.canShare && navigator.canShare({ files: [f] }));
  async function saveImage(e) {
    if (!sheet.file) { e.preventDefault(); return; }
    if (IN_APP) {
      e.preventDefault(); track('share', { share_type: 'save_hint' });
      sheet.hint.hidden = false; sheet.hint.classList.remove('flash'); void sheet.hint.offsetWidth; sheet.hint.classList.add('flash');
      sheet.img.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (IOS && canShareFile(sheet.file)) {
      e.preventDefault(); track('share', { share_type: 'save_ios' });
      try { await navigator.share({ files: [sheet.file] }); } catch { /* closed */ }
      return;
    }
    track('share', { share_type: 'save' }); // the link's own download does the rest
  }
  const URL_ = window.URL;

  /* ---------- loop ---------- */
  let acc = 0, last = 0, hudT = 0;
  // bake the 3D pictures ahead of time, a few milliseconds per frame
  let warmJobs = [], warmFor = '';
  function warm(ms) {
    if (!ART.is3D() || !S) return;
    const key = [S.ch.id, S.buddy && S.buddy.id, DPR * SC].join();
    if (key !== warmFor) { warmFor = key; warmJobs = ART.warmList([S.ch, S.buddy]); }
    const t0 = performance.now();
    while (warmJobs.length && performance.now() - t0 < ms) warmJobs.shift()();
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!S || el.play.hidden) return;
    const dt = last ? Math.min(0.25, (ts - last) / 1000) : 0;
    last = ts;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) { update(STEP); acc -= STEP; n++; }
    if (n === 5) acc = 0;
    warm(4);
    hudT += dt;
    if (hudT > 0.1) { hudT = 0; hud(); }
    render();
  }

  /* ---------- wiring ---------- */
  $('charGrid').addEventListener('click', (e) => {
    if (e.target.closest('[data-soon]')) { soonOpen = true; sfx('notify'); track('soon_tap'); renderSelect(); return; }
    const b = e.target.closest('[data-char]'); if (!b) return; chosen = b.dataset.char; soonOpen = false; sfx('select'); renderSelect();
  });
  $('startBtn').addEventListener('click', () => startGame(false));
  // patch note: opens itself (with a NEW tag) until this device has seen the current one
  const patch = $('patchNote'), PATCH_KEY = 'staygo-gang-patch';
  let patchSeen = null; try { patchSeen = localStorage.getItem(PATCH_KEY); } catch { /* private mode */ }
  if (patchSeen !== patch.dataset.patch) { patch.open = true; patch.classList.add('unseen'); }
  patch.querySelector('summary').addEventListener('click', () => { patch.classList.remove('unseen'); try { localStorage.setItem(PATCH_KEY, patch.dataset.patch); } catch { /* private mode */ } });
  $('dailyBtn').addEventListener('click', () => startGame(true));
  $('againBtn').addEventListener('click', () => startGame(!!(S && S.daily)));
  $('changeBtn').addEventListener('click', () => { el.over.hidden = true; el.select.hidden = false; renderSelect(); scrollTo({ top: 0, behavior: 'smooth' }); });
  el.pick.addEventListener('click', (e) => { if (e.target.closest('[data-dice]')) { rollDice(); return; } const b = e.target.closest('[data-pick]'); if (b) choose(+b.dataset.pick); });
  el.special.addEventListener('click', useSpecial);
  $('pauseBtn').addEventListener('click', () => setPaused(true));
  $('resumeBtn').addEventListener('click', () => setPaused(false));
  $('quitBtn').addEventListener('click', () => { el.pause.hidden = true; S.paused = false; gameOver(); });
  $('shareBtn').addEventListener('click', openShare);
  sheet.go.addEventListener('click', async () => { track('share', { share_type: 'image' }); try { await navigator.share({ files: [sheet.file], text: shareText() }); } catch { /* cancelled */ } });
  sheet.copy.addEventListener('click', async () => { track('share', { share_type: 'text' }); try { await navigator.clipboard.writeText(shareText()); sheet.copy.textContent = tt('คัดลอกแล้ว ✓'); } catch { /* blocked */ } });
  sheet.save.addEventListener('click', saveImage);
  $('shareClose').addEventListener('click', () => { sheet.el.hidden = true; });
  sheet.el.addEventListener('click', (e) => { if (e.target === sheet.el) sheet.el.hidden = true; });
  addEventListener('resize', () => { if (!el.play.hidden) resize(); });
  addEventListener('staygo:lang', () => { renderSelect(); if (S && S.offer) showOffer(S.offer.kind, S.offer.options); if (!sheet.el.hidden && S) openShare(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S && S.running && !S.offer) setPaused(true); });

  // ?debug: fast-forward hooks for balance testing (OpenGame-Bench style headless runs)
  if (/[?&]debug\b/.test(location.search)) {
    window.__gang = {
      state: () => S, config: CONFIG, weapons: WEAPONS, enemies: ENEMIES, bosses: BOSSES,
      start: (id, daily) => { chosen = id || chosen; startGame(!!daily); }, rollDice, joinBuddy, todayKey, dailyMain,
      obstaclesNear: (x, y, r) => { const out = []; eachObs(x - r, y - r, x + r, y + r, (o) => out.push(o)); return out; },
      spawn: (type, dx, dy) => spawnEnemy(type, S.p.x + dx, S.p.y + dy),
      elite: (type = 'pawn', dx = 70, dy = -40) => { const e = spawnEnemy(type, S.p.x + dx, S.p.y + dy); makeElite(e); return e; },
      headless: (id, daily) => { BOT = true; newRun(id, daily); W = 400; H = 760; SC = 0.85; },
      step: (sec) => { for (let t = 0; t < sec && S.running; t += STEP) { update(STEP); if (S.offer && S.botPick) choose(S.botPick(S.offer)); } },
      setTime: (sec) => { S.t = sec; }, choose, useSpecial, specialReady: () => specialReady(), render, hud, bot: (on) => { BOT = on; },
    };
  }
  renderSelect();
  requestAnimationFrame(frame);
  import('/assets/js/fx3d/gang.js').then((m) => {
    ART.use3D(m);
    if (!el.select.hidden) renderSelect();
  }).catch(() => { /* the drawn sprites stay */ });
})();
