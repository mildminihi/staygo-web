/* มดบุกโต๊ะ! — a roguelike tower defense on the board game table.
 * Every run rolls a new table: a fresh snack trail from the ant hole to the cake, crates and
 * ⭐ squares in new places, a random starter pair of towers and random wave twists.
 * After each wave you draft one reward (a new tower, a relic, coins or cake), towers come in
 * four schools that power each other up, and every tower upgrades down one of two branches.
 * Runs are seeded, so a link with ?seed=XXXX replays the same table and the same offers.
 *
 * Structure follows OpenGame's tower-defense module (github.com/leigest519/OpenGame):
 * every tunable number lives in the tables below, the map is a grid with a single path, the
 * game runs through a small state machine (pick -> build -> wave -> reward -> build ... ->
 * win | lose), and selfCheck() runs their pre-build consistency checklist on the tables and
 * on every generated map (logged to the console if anything is off).
 */
(() => {
  'use strict';

  /* ---------- config (OpenGame "gameConfig.json") ---------- */
  const CONFIG = {
    cols: 7, rows: 11,
    startGold: 120,
    startLives: 20,
    betweenWaves: 12, // seconds of build time after the reward pick, then the next wave starts by itself
    earlyGoldPerSec: 1, // calling a wave early pays this per second left on the countdown
    sellRefund: 0.7,
    comboWindow: 1.4, // seconds between kills to keep a combo going
    comboGold: 1, // bonus gold per combo step from x3 on
    hpPerWave: 0.11, // enemy HP × (1 + hpPerWave·w + hpPerWave2·w²) × (1 + hpLate·late), w = wave − 1
    hpPerWave2: 0.05, // tuned with ?debug drafting-bot runs: a coverage-placing bot wins ~1 run in 3
    lateFrom: 10,
    hpLate: 0.12,
    speedPerWave: 0.02, // bugs walk this much faster each wave
    goldDecay: 0.04, // each wave, bugs drop this share less gold (never below 35%)
    waveBonus: 5, // gold for clearing a wave: waveBonus + wave × waveBonusStep
    waveBonusStep: 3,
    crateHp: 5,
    crateGold: 15,
    crates: [3, 5], // min, max crates per map
    starSquares: 2, // ⭐ squares per map: a tower there gets +25% damage, +10% range
    modChance: 0.5, // chance a non-boss wave from wave 4 on gets a twist
    rewardGold: [30, 6], // gold reward: a + b × wave
    rewardHeal: 4,
  };
  const BEST_KEY = 'staygo-antraid-best';
  const URL = 'https://www.staygoch.com/games/ant-raid/';
  const COLS = CONFIG.cols, ROWS = CONFIG.rows;

  /* ---------- schools, towers, branches ---------- */
  // synergy: count of your towers on the table from that school
  const SCHOOLS = {
    luck: { e: '🎲', name: 'สายดวง', color: '#ffffff', syn: ['คริ +10%', 'คริแรงขึ้น x1'] },
    frost: { e: '❄️', name: 'สายเย็น', color: '#c9ecff', syn: ['ช้าลงอีก 10%', 'ตัวที่ช้าโดนแรงขึ้น 25%'] },
    fire: { e: '🔥', name: 'สายร้อน', color: '#ffdcb0', syn: ['ไฟไหม้แรงขึ้น 50%', 'ป๊อปคอร์นยิงตัวบินได้'] },
    card: { e: '🃏', name: 'สายไพ่', color: '#ffd3da', syn: ['ระยะ +15%', 'เจาะเกราะ +8'] },
  };
  const SCHOOL_ORDER = ['luck', 'frost', 'fire', 'card'];

  // kind: shot (homing projectile) · lob (lands on a spot, splash) · pulse (hits everything in range)
  // mods: a key ending in X multiplies that stat, any other number adds to it, a boolean sets it
  const TOWERS = {
    dice: {
      e: '🎲', name: 'ลูกเต๋า', school: 'luck', role: 'ยิงรัว แต่เบา', cost: 50,
      base: { kind: 'shot', dmg: 8, range: 2.0, rate: 1.5, speed: 8, crit: 0.1 },
      branches: {
        A: { name: 'เต๋าคู่', desc: 'ยิงทีละหลายลูก', cost: [60, 110], mods: [{ shots: 1, dmgX: 1.1 }, { shots: 1, dmgX: 1.3 }] },
        B: { name: 'หกเด้ง', desc: 'คริบ่อย คริแรง', cost: [60, 120], mods: [{ crit: 0.25, critMul: 1, dmgX: 1.3 }, { crit: 0.2, critMul: 1.5, dmgX: 1.5 }] },
      },
    },
    coin: {
      e: '🪙', name: 'เหรียญเสี่ยงทาย', school: 'luck', role: 'หัวแรง x2 ก้อยเบา x0.5', cost: 60,
      base: { kind: 'shot', dmg: 16, range: 2.2, rate: 1.0, speed: 8, gamble: 2, gold: 1 },
      branches: {
        A: { name: 'เจ้ามือ', desc: 'ปราบแล้วได้เหรียญเพิ่ม', cost: [55, 100], mods: [{ gold: 1, dmgX: 1.3 }, { gold: 2, dmgX: 1.4 }] },
        B: { name: 'ทุ่มหมดหน้าตัก', desc: 'ออกหัวแรงขึ้นมาก', cost: [65, 120], mods: [{ gamble: 1.5, dmgX: 1.2 }, { gamble: 2, dmgX: 1.4 }] },
      },
    },
    ice: {
      e: '🧊', name: 'แก้วน้ำแข็ง', school: 'frost', role: 'ทำให้ช้าลง', cost: 65,
      base: { kind: 'shot', dmg: 3, range: 1.8, rate: 1.0, speed: 6, slow: 0.4, slowTime: 1.6 },
      branches: {
        A: { name: 'แช่แข็ง', desc: 'มีโอกาสแช่แข็งให้หยุดนิ่ง', cost: [60, 110], mods: [{ freeze: 0.15, freezeTime: 0.8, dmgX: 2 }, { freeze: 0.15, freezeTime: 0.5, dmgX: 1.6 }] },
        B: { name: 'ไอเย็น', desc: 'ทำให้ช้าทั้งกลุ่ม', cost: [55, 100], mods: [{ splash: 0.8, slow: 0.08 }, { splash: 0.4, slow: 0.1, rateX: 1.3 }] },
      },
    },
    shaved: {
      e: '🍧', name: 'น้ำแข็งไส', school: 'frost', role: 'เป่าลมเย็นโดนทุกตัวรอบๆ', cost: 85,
      base: { kind: 'pulse', dmg: 9, range: 1.4, rate: 0.75, slow: 0.25, slowTime: 1.0 },
      branches: {
        A: { name: 'พายุหิมะ', desc: 'วงกว้างขึ้น ช้าลงอีก', cost: [60, 110], mods: [{ rangeX: 1.3, slow: 0.1 }, { rangeX: 1.25, slow: 0.1, dmgX: 1.4 }] },
        B: { name: 'หิมะแตก', desc: 'แรงขึ้นมากกับตัวที่ช้าอยู่', cost: [70, 130], mods: [{ dmgX: 2, shatter: 0.4 }, { dmgX: 1.7, shatter: 0.4 }] },
      },
    },
    pop: {
      e: '🍿', name: 'ป๊อปคอร์น', school: 'fire', role: 'ระเบิดทั้งกลุ่ม ยิงตัวบินไม่ได้', cost: 90,
      base: { kind: 'lob', dmg: 30, range: 1.75, rate: 0.6, speed: 4.5, splash: 1.0, ground: true },
      branches: {
        A: { name: 'ถังใหญ่', desc: 'ระเบิดวงกว้างขึ้น', cost: [70, 120], mods: [{ splashX: 1.35, dmgX: 1.3 }, { splashX: 1.25, dmgX: 1.4 }] },
        B: { name: 'คาราเมล', desc: 'เหนียวติดทำให้ช้า', cost: [70, 120], mods: [{ dmgX: 1.4, slow: 0.3, slowTime: 1.5 }, { dmgX: 1.4, slow: 0.15 }] },
      },
    },
    chili: {
      e: '🌶️', name: 'พริกขี้หนู', school: 'fire', role: 'เผาต่อเนื่อง ไม่สนเกราะ', cost: 75,
      base: { kind: 'shot', dmg: 4, range: 2.0, rate: 0.8, speed: 7, burn: 11, burnTime: 3 },
      branches: {
        A: { name: 'เผ็ดนาน', desc: 'ไฟไหม้แรงและนานขึ้น', cost: [60, 110], mods: [{ burnX: 1.7, burnTime: 1.5 }, { burnX: 1.6, burnTime: 1.5 }] },
        B: { name: 'ไฟลาม', desc: 'ตัวที่ไหม้ตาย ไฟลามไปตัวข้างๆ', cost: [65, 120], mods: [{ spread: 1.1, burnX: 1.3 }, { spread: 0.5, burnX: 1.4, rateX: 1.3 }] },
      },
    },
    card: {
      e: '🃏', name: 'ไพ่สไนเปอร์', school: 'card', role: 'ไกล แรง แต่ช้า', cost: 120,
      base: { kind: 'shot', dmg: 58, range: 3.6, rate: 0.4, speed: 12 },
      branches: {
        A: { name: 'เจาะเกราะ', desc: 'ไม่สนเกราะ แรงขึ้น', cost: [80, 140], mods: [{ pierce: 99, dmgX: 1.4 }, { dmgX: 1.7 }] },
        B: { name: 'ไพ่สามใบ', desc: 'ยิงหลายเป้าพร้อมกัน', cost: [90, 150], mods: [{ shots: 1, dmgX: 1.1 }, { shots: 1, dmgX: 1.35 }] },
      },
    },
    knight: {
      e: '♞', name: 'อัศวิน', school: 'card', role: 'กระโดดโดนหลายตัวต่อกัน', cost: 95,
      base: { kind: 'shot', dmg: 18, range: 2.3, rate: 0.8, speed: 9, chain: 2, chainFall: 0.75 },
      branches: {
        A: { name: 'ม้าเร็ว', desc: 'กระโดดได้หลายตัวขึ้น', cost: [65, 115], mods: [{ chain: 2, rateX: 1.2 }, { chain: 2, rateX: 1.2 }] },
        B: { name: 'ม้าหนัก', desc: 'กระโดดแล้วไม่เบาลง', cost: [70, 130], mods: [{ dmgX: 1.7, chainFall: 0.25 }, { dmgX: 1.7 }] },
      },
    },
  };
  const TOWER_ORDER = ['dice', 'coin', 'ice', 'shaved', 'pop', 'chili', 'card', 'knight'];
  const STARTERS = ['dice', 'coin', 'chili', 'knight']; // a starter kit always has one of these (they hit flyers early)
  const STAT_DEFAULTS = { shots: 1, crit: 0, critMul: 2, gamble: 0, gold: 0, slow: 0, slowTime: 0, freeze: 0, freezeTime: 0, splash: 0, burn: 0, burnTime: 0, spread: 0, pierce: 0, chain: 0, chainFall: 0.75, shatter: 0, ground: false };

  /* ---------- relics ---------- */
  const RELICS = {
    salt: { e: '🧂', name: 'เกลือวิเศษ', desc: 'ป้อมทุกตัวแรงขึ้น 15%' },
    clover: { e: '🍀', name: 'ใบโคลเวอร์', desc: 'ป้อมทุกตัวคริ +10%' },
    piggy: { e: '🐷', name: 'กระปุกหมู', desc: 'ปราบแมลงได้เหรียญ +1' },
    fridge: { e: '🥶', name: 'ตู้เย็น', desc: 'ทำให้ช้านานขึ้น 50%' },
    sauce: { e: '🥫', name: 'ซอสเผ็ด', desc: 'ไฟไหม้แรงขึ้น 50%' },
    lens: { e: '🔍', name: 'แว่นขยาย', desc: 'ป้อมทุกตัวระยะ +12%' },
    cracker: { e: '🔨', name: 'ค้อนทุบเกราะ', desc: 'แมลงทุกตัวเกราะ -5' },
    spare: { e: '🍰', name: 'เค้กสำรอง', desc: 'เค้ก +5 ชิ้นทันที' },
    coupon: { e: '🎟️', name: 'คูปองลดราคา', desc: 'สร้างและอัปเกรดถูกลง 15%' },
    sand: { e: '⏳', name: 'นาฬิกาทราย', desc: 'ป้อมทุกตัวยิงเร็วขึ้น 12%' },
    bag: { e: '🎒', name: 'กระเป๋าใบใหญ่', desc: 'ตัวเลือกรางวัลเพิ่มเป็น 4 อย่าง' },
    allowance: { e: '💵', name: 'เบี้ยเลี้ยง', desc: 'จบเวฟได้เหรียญเพิ่ม 20' },
    meeple: { e: '👥', name: 'หมากคู่หู', desc: 'โบนัสสายนับป้อมเพิ่มสายละ 1' },
  };

  /* ---------- bugs + waves ---------- */
  // armor: taken off every hit (a hit always does at least 20%) · fly: popcorn can't hit it
  // hop: leaps `hop` cells along the trail every `hopEvery` s · summon: spawns ants at half HP
  const ENEMIES = {
    ant: { e: '🐜', name: 'มด', hp: 40, speed: 0.85, gold: 5, lives: 1, size: 0.62 },
    bug: { e: '🐞', name: 'เต่าทอง', hp: 14, speed: 1.25, gold: 1, lives: 1, size: 0.48 },
    fly: { e: '🪰', name: 'แมลงวัน', hp: 30, speed: 1.7, gold: 7, lives: 1, size: 0.55, fly: true },
    hopper: { e: '🦗', name: 'จิ้งหรีด', hp: 60, speed: 0.7, gold: 9, lives: 1, size: 0.6, hop: 1.6, hopEvery: 2.6 },
    roach: { e: '🪳', name: 'แมลงสาบ', hp: 220, speed: 0.6, gold: 14, lives: 2, size: 0.8, armor: 12 },
    mouse: { e: '🐭', name: 'หนูตัวแม่', hp: 700, speed: 0.4, gold: 60, lives: 8, size: 1.05, boss: true, armor: 4, summon: 5 },
  };
  const NEWS = {
    bug: '🐞 เต่าทองมาเป็นฝูง! ตัวเล็กแต่เยอะ',
    fly: '🪰 แมลงวันบินได้! ป๊อปคอร์นยิงไม่โดน',
    hopper: '🦗 จิ้งหรีดกระโดดข้ามทาง! วางป้อมให้คลุมทั้งเส้น',
    roach: '🪳 แมลงสาบมีเกราะ 🛡️ ใช้ไพ่ พริก หรือป๊อปคอร์น',
    mouse: '🐭 บอส! หนูตัวแม่มีเกราะ เลือดเหลือครึ่งจะเรียกลูกมด',
  };
  // each group: [enemy, count, ms between spawns] — groups spawn one after another
  const WAVES = [
    [['ant', 6, 1100]],
    [['ant', 10, 850]],
    [['ant', 8, 700], ['fly', 4, 800]],
    [['bug', 14, 320], ['ant', 6, 650]],
    [['ant', 10, 600], ['mouse', 1, 0]],
    [['hopper', 4, 1000], ['fly', 6, 550]],
    [['roach', 3, 1300], ['ant', 10, 500]],
    [['bug', 26, 220], ['fly', 10, 380]],
    [['roach', 5, 950], ['hopper', 6, 650]],
    [['ant', 14, 380], ['fly', 8, 380], ['roach', 3, 800], ['mouse', 1, 0]],
    [['fly', 14, 380], ['roach', 5, 750]],
    [['bug', 36, 180], ['hopper', 10, 450]],
    [['roach', 10, 600], ['fly', 14, 300]],
    [['hopper', 14, 380], ['roach', 8, 550], ['fly', 16, 280]],
    [['bug', 30, 160], ['ant', 18, 280], ['fly', 14, 280], ['roach', 10, 450], ['hopper', 10, 350], ['mouse', 2, 3000]],
  ];
  const BOSS_WAVES = new Set([5, 10, 15]);
  // random twists for a wave
  const MODS = {
    fast: { e: '⚡', name: 'วิ่งไว', desc: 'แมลงเร็วขึ้น 30%', spd: 1.3 },
    armored: { e: '🛡️', name: 'หุ้มเกราะ', desc: 'แมลงทุกตัวเกราะ +6', armor: 6 },
    swarm: { e: '🐜', name: 'ฝูงใหญ่', desc: 'จำนวนเยอะขึ้น 50% แต่เลือดน้อยลง', count: 1.5, hp: 0.7 },
    regen: { e: '💚', name: 'ฟื้นเลือด', desc: 'แมลงฟื้นเลือดเรื่อยๆ', regen: 0.03 },
    tough: { e: '💪', name: 'ตัวโต', desc: 'เลือดมากขึ้น 30% แต่ให้เหรียญเยอะขึ้น', hp: 1.3, gold: 1.4 },
  };

  /* ---------- helpers ---------- */
  const $ = (id) => document.getElementById(id);
  const key = (c, r) => `${c},${r}`;
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const sfx = (n) => { try { if (window.SFX) window.SFX.play(n); } catch { /* no sound */ } };
  const track = (action, extra) => {
    if (typeof window.gtag === 'function') window.gtag('event', 'ant_raid', Object.assign({ game_action: action }, extra || {}));
  };
  const readBest = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY)) || null; } catch { return null; } };
  const writeBest = (b) => { try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch { /* private mode */ } };
  const tt = (s) => (window.STAYGO_I18N ? window.STAYGO_I18N.t(s) : s);
  const starsFor = (lives) => (lives >= 18 ? 3 : lives >= 10 ? 2 : 1);

  // seeded RNG (mulberry32) — one stream each for the map, the waves and the rewards so a seed replays the same run
  function hashSeed(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return h >>> 0; }
  function makeRng(seed, salt) {
    let a = hashSeed(seed + '|' + salt);
    const f = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.int = (n) => Math.floor(f() * n);
    f.pick = (arr) => arr[f.int(arr.length)];
    f.shuffle = (arr) => { const a2 = arr.slice(); for (let i = a2.length - 1; i > 0; i--) { const j = f.int(i + 1); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
    return f;
  }
  const SEED_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newSeed = () => Array.from({ length: 5 }, () => SEED_CHARS[Math.floor(Math.random() * SEED_CHARS.length)]).join('');
  const cleanSeed = (s) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

  /* ---------- map generator ---------- */
  // The trail drops down from the hole, runs sideways, drops again… so trail cells only ever touch
  // their neighbours on the trail (horizontal runs sit at least 2 rows apart).
  function genMap(rng) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const runs = [];
      let r = 1 + rng.int(3);
      while (r <= ROWS - 3) { runs.push(r); r += 2 + rng.int(3); }
      if (runs.length < 3) continue;
      let c = rng.int(COLS);
      const startC = c;
      const cells = [[c, 0]];
      let prevR = 0;
      for (const rr of runs) {
        for (let y = prevR + 1; y <= rr; y++) cells.push([c, y]);
        let nc;
        do { nc = rng.int(COLS); } while (Math.abs(nc - c) < 2);
        const step = Math.sign(nc - c);
        for (let x = c + step; x !== nc + step; x += step) cells.push([x, rr]);
        c = nc; prevR = rr;
      }
      for (let y = prevR + 1; y < ROWS; y++) cells.push([c, y]);
      if (cells.length < 22 || cells.length > 34) continue;

      const grid = Array.from({ length: ROWS }, () => Array(COLS).fill('.'));
      cells.forEach(([x, y], i) => { grid[y][x] = i === 0 ? 'S' : i === cells.length - 1 ? 'E' : 'P'; });
      const onTrail = new Set(cells.map(([x, y]) => key(x, y)));
      const near = (x, y, rad) => { for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (onTrail.has(key(x + dx, y + dy))) return true; return false; };
      const free = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (grid[y][x] === '.') free.push([x, y]);
      const byTrail = rng.shuffle(free.filter(([x, y]) => near(x, y, 1)));
      const far = rng.shuffle(free.filter(([x, y]) => !near(x, y, 1)));
      const decor = {};
      far.slice(0, 2).forEach(([x, y], i) => { grid[y][x] = 'X'; decor[key(x, y)] = ['☕', '📚', '🧃', '🎮'][(startC + i * 3 + x) % 4]; });
      const nCrates = CONFIG.crates[0] + rng.int(CONFIG.crates[1] - CONFIG.crates[0] + 1);
      byTrail.slice(0, nCrates).forEach(([x, y]) => { grid[y][x] = 'C'; });
      const stars = new Set(byTrail.slice(nCrates, nCrates + CONFIG.starSquares).map(([x, y]) => key(x, y)));
      return { map: grid.map((row) => row.join('')), decor, stars };
    }
    throw new Error('map generator gave up');
  }

  function buildTrail(map) {
    const at = (c, r) => (r >= 0 && r < ROWS && c >= 0 && c < COLS ? map[r][c] : null);
    let s = null;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (map[r][c] === 'S') s = [c, r];
    const cells = [s];
    const seen = new Set([key(...s)]);
    for (;;) {
      const [c, r] = cells[cells.length - 1];
      if (at(c, r) === 'E') break;
      const next = [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => [c + dx, r + dy]).filter(([x, y]) => 'PE'.includes(at(x, y)) && !seen.has(key(x, y)));
      if (next.length !== 1) break; // selfCheck reports this
      seen.add(key(...next[0]));
      cells.push(next[0]);
    }
    const pts = [[s[0] + 0.5, s[1] - 0.7], ...cells.map(([c, r]) => [c + 0.5, r + 0.5])];
    const len = [0];
    for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + dist(...pts[i - 1], ...pts[i]));
    return { cells, pts, len, total: len[len.length - 1] };
  }

  /* ---------- OpenGame debug-protocol self check (tables + the generated map) ---------- */
  function selfCheck(map, trail) {
    const errs = [];
    TOWER_ORDER.forEach((t) => {
      const d = TOWERS[t];
      if (!d) { errs.push(`TOWER_ORDER has unknown tower "${t}"`); return; }
      if (!SCHOOLS[d.school]) errs.push(`${t}: unknown school "${d.school}"`);
      if (!['shot', 'lob', 'pulse'].includes(d.base.kind)) errs.push(`${t}: unknown kind "${d.base.kind}"`);
      for (const b of ['A', 'B']) {
        const br = d.branches[b];
        if (!br || br.cost.length !== 2 || br.mods.length !== 2) { errs.push(`${t}: branch ${b} needs 2 costs and 2 mods`); continue; }
        br.mods.forEach((m) => Object.keys(m).forEach((k) => { const base = k.endsWith('X') ? k.slice(0, -1) : k; if (!(base in STAT_DEFAULTS) && !(base in d.base)) errs.push(`${t}.${b}: unknown stat "${k}"`); }));
      }
    });
    STARTERS.forEach((t) => { if (!TOWERS[t]) errs.push(`STARTERS has unknown tower "${t}"`); });
    WAVES.forEach((w, i) => w.forEach(([t, n, ms]) => {
      if (!ENEMIES[t]) errs.push(`wave ${i + 1}: unknown enemy "${t}"`);
      if (!(n > 0) || !(ms >= 0)) errs.push(`wave ${i + 1}: bad group ${t}`);
    }));
    Object.keys(NEWS).forEach((t) => { if (!ENEMIES[t]) errs.push(`NEWS for unknown enemy "${t}"`); });
    if (map) {
      if (map.length !== ROWS || map.some((row) => row.length !== COLS)) errs.push('map has the wrong size');
      const count = (ch) => map.join('').split(ch).length - 1;
      if (count('S') !== 1) errs.push('map needs exactly one S');
      if (count('E') !== 1) errs.push('map needs exactly one E');
      const last = trail.cells[trail.cells.length - 1];
      if (map[last[1]][last[0]] !== 'E') errs.push(`trail breaks or forks at ${last}`);
      if (trail.cells.length - 2 !== count('P')) errs.push('some P cells are not on the single trail');
    }
    if (errs.length) console.error('[ant-raid] self check failed:\n- ' + errs.join('\n- '));
    return errs;
  }
  window.__antRaidCheck = () => selfCheck(G && G.map, G && G.trail);
  selfCheck();

  /* ---------- run setup ---------- */
  let G = null;
  const el = {
    hero: $('hero'), start: $('scrStart'), play: $('scrPlay'), over: $('scrOver'),
    wrap: $('boardWrap'), cv: $('board'), panel: $('panel'), toasts: $('toasts'), pauseLayer: $('pauseLayer'),
    pick: $('pickLayer'), chips: $('chips'),
    lives: $('hudLives'), gold: $('hudGold'), wave: $('hudWave'), waveBtn: $('waveBtn'), speedBtn: $('speedBtn'),
  };
  const ctx = el.cv.getContext('2d');

  function planWaves(rng) {
    return WAVES.map((groups, i) => {
      const n = i + 1;
      const mod = !BOSS_WAVES.has(n) && n >= 4 && rng() < CONFIG.modChance ? rng.pick(Object.keys(MODS)) : null;
      const m = mod ? MODS[mod] : {};
      return { mod, groups: groups.map(([t, c, ms]) => [t, ENEMIES[t].boss ? c : Math.round(c * (m.count || 1)), m.count ? Math.round(ms / m.count) : ms]) };
    });
  }

  function newRun(seed) {
    const rngMap = makeRng(seed, 'map'), rngWave = makeRng(seed, 'waves'), rngReward = makeRng(seed, 'rewards');
    const gen = genMap(rngMap);
    const trail = buildTrail(gen.map);
    const crates = new Map();
    gen.map.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'C') crates.set(key(c, r), CONFIG.crateHp); }));
    G = {
      seed, rngReward, running: true, paused: false, state: 'pick', speed: 1, last: 0,
      map: gen.map, decor: gen.decor, starCells: gen.stars, trail, plan: planWaves(rngWave),
      gold: CONFIG.startGold, lives: CONFIG.startLives, wave: 0, countdown: null,
      towers: new Map(), crates, enemies: [], shots: [], fx: [], texts: [],
      unlocked: [], relics: [], syn: { luck: 0, frost: 0, fire: 0, card: 0 }, rev: 1,
      spawn: null, sel: null, kills: 0, combo: 0, comboT: 0, shake: 0, seen: new Set(), uid: 0, offer: null,
    };
    selfCheck(G.map, G.trail);
  }

  const has = (r) => G.relics.includes(r);
  const priceOf = (cost) => Math.round((cost * (has('coupon') ? 0.85 : 1)) / 5) * 5;
  function recount() {
    const syn = { luck: 0, frost: 0, fire: 0, card: 0 };
    for (const t of G.towers.values()) syn[TOWERS[t.type].school]++;
    if (has('meeple')) for (const k in syn) if (syn[k]) syn[k]++;
    G.syn = syn;
    G.rev++;
    chips();
  }

  /* ---------- tower stats: base -> branch tiers -> ⭐ square -> school synergy -> relics ---------- */
  function spec(t) {
    if (t.cache && t.cacheRev === G.rev) return t.cache;
    const d = TOWERS[t.type];
    const s = Object.assign({}, STAT_DEFAULTS, d.base);
    if (t.branch) {
      d.branches[t.branch].mods.slice(0, t.lvl).forEach((m) => {
        for (const [k, v] of Object.entries(m)) {
          if (k.endsWith('X')) s[k.slice(0, -1)] *= v;
          else if (typeof v === 'number') s[k] += v;
          else s[k] = v;
        }
      });
    }
    if (G.starCells.has(key(t.c, t.r))) { s.dmg *= 1.25; s.range *= 1.1; }
    const syn = G.syn;
    if (d.school === 'luck' && syn.luck >= 2) s.crit += 0.1;
    if (d.school === 'luck' && syn.luck >= 4) s.critMul += 1;
    if (d.school === 'frost' && syn.frost >= 2 && s.slow) s.slow += 0.1;
    if (d.school === 'fire' && syn.fire >= 2 && s.burn) s.burn *= 1.5;
    if (d.school === 'fire' && syn.fire >= 4) s.ground = false;
    if (d.school === 'card' && syn.card >= 2) s.range *= 1.15;
    if (d.school === 'card' && syn.card >= 4) s.pierce += 8;
    if (has('salt')) s.dmg *= 1.15;
    if (has('clover')) s.crit += 0.1;
    if (has('lens')) s.range *= 1.12;
    if (has('sand')) s.rate *= 1.12;
    if (has('fridge')) s.slowTime *= 1.5;
    if (has('sauce')) s.burn *= 1.5;
    s.slow = Math.min(0.75, s.slow);
    s.crit = Math.min(0.9, s.crit);
    t.cache = s; t.cacheRev = G.rev;
    return s;
  }
  const upgradeCost = (t, b) => (t.lvl >= 2 ? 0 : priceOf(TOWERS[t.type].branches[b || t.branch].cost[t.lvl]));
  const refundOf = (t) => Math.floor(t.spent * CONFIG.sellRefund);

  /* ---------- flow ---------- */
  function startGame(seed) {
    const s = cleanSeed(seed) || newSeed();
    track('start', { seeded: !!seed });
    newRun(s);
    el.hero.hidden = true;
    el.start.hidden = true;
    el.over.hidden = true;
    el.play.hidden = false;
    el.pauseLayer.hidden = true;
    resize();
    hud();
    chips();
    panel();
    offerStarter();
    sfx('go');
  }

  function setBuild() {
    G.state = 'build';
    G.countdown = G.wave === 0 ? null : CONFIG.betweenWaves;
    hud();
    panel();
  }

  function startWave() {
    if (!G || G.state !== 'build' || G.wave >= WAVES.length) return;
    if (G.countdown != null && G.countdown > 1) {
      const bonus = Math.floor(G.countdown) * CONFIG.earlyGoldPerSec;
      if (bonus) { G.gold += bonus; toast(`เรียกเวฟก่อนเวลา +${bonus} 🪙`, 'good'); }
    }
    G.wave++;
    const plan = G.plan[G.wave - 1];
    G.mod = plan.mod ? MODS[plan.mod] : null;
    G.spawn = { groups: plan.groups, gi: 0, left: plan.groups[0][1], timer: G.wave === 1 ? 0.6 : 0.2 };
    const fresh = [...new Set(plan.groups.map((g) => g[0]))].filter((t) => !G.seen.has(t));
    fresh.forEach((t) => { G.seen.add(t); if (NEWS[t]) setTimeout(() => G && G.running && toast(NEWS[t], 'news'), 300); });
    toast(tt(`เวฟ ${G.wave}/${WAVES.length} มาแล้ว!`) + (G.mod ? ` ${G.mod.e} ${tt(G.mod.name)}` : ''));
    sfx('alarm');
    G.bossEscaped = 0; // a boss that reaches the cake means no boss reward, just a normal one
    G.state = 'wave';
    hud();
    panel();
  }

  function waveCleared() {
    const bonus = CONFIG.waveBonus + G.wave * CONFIG.waveBonusStep + (has('allowance') ? 20 : 0);
    G.gold += bonus;
    if (G.wave >= WAVES.length) { endGame(true); return; }
    if (G.bossEscaped) toast('😣 หนูตัวแม่หนีไปกินเค้กได้ ไม่ได้รางวัลบอส', 'news');
    else toast(`ผ่านเวฟ ${G.wave}! โบนัส +${bonus} 🪙`, 'good');
    sfx('levelup');
    offerReward();
  }

  /* ---------- drafting ---------- */
  function offerStarter() {
    const rng = G.rngReward;
    const kits = [];
    const firsts = rng.shuffle(STARTERS);
    for (let i = 0; i < 3; i++) {
      const a = firsts[i % firsts.length];
      const others = TOWER_ORDER.filter((t) => TOWERS[t].school !== TOWERS[a].school && TOWERS[t].cost <= CONFIG.startGold);
      let b;
      do { b = rng.pick(others); } while (kits.some((k) => k.includes(a) && k.includes(b)));
      kits.push([a, b]);
    }
    G.offer = { kind: 'starter', options: kits.map((k) => ({ kind: 'kit', towers: k })) };
    showPick();
  }

  function offerReward() {
    const rng = G.rngReward;
    const locked = TOWER_ORDER.filter((t) => !G.unlocked.includes(t));
    const freeRelics = Object.keys(RELICS).filter((r) => !G.relics.includes(r));
    const n = has('bag') ? 4 : 3;
    const opts = [];
    const addRelic = () => { const left = freeRelics.filter((r) => !opts.some((o) => o.relic === r)); if (left.length) opts.push({ kind: 'relic', relic: rng.pick(left) }); };
    const addTower = () => { const left = locked.filter((t) => !opts.some((o) => o.tower === t)); if (left.length) opts.push({ kind: 'tower', tower: rng.pick(left) }); };
    const bossBeaten = BOSS_WAVES.has(G.wave) && !G.bossEscaped;
    if (bossBeaten) {
      for (let i = 0; i < n; i++) addRelic();
    } else {
      addTower();
      addRelic();
      while (opts.length < n) {
        const roll = rng();
        const before = opts.length;
        if (roll < 0.3) addTower();
        else if (roll < 0.6) addRelic();
        else if (roll < 0.85 && !opts.some((o) => o.kind === 'gold')) opts.push({ kind: 'gold', gold: CONFIG.rewardGold[0] + CONFIG.rewardGold[1] * G.wave });
        else if (G.lives < CONFIG.startLives && !opts.some((o) => o.kind === 'heal')) opts.push({ kind: 'heal' });
        if (opts.length === before && roll >= 0.85) opts.push({ kind: 'gold', gold: CONFIG.rewardGold[0] + CONFIG.rewardGold[1] * G.wave });
        if (opts.length > n) opts.length = n;
      }
    }
    if (!opts.length) opts.push({ kind: 'gold', gold: CONFIG.rewardGold[0] + CONFIG.rewardGold[1] * G.wave });
    G.state = 'reward';
    G.offer = { kind: bossBeaten ? 'boss' : 'reward', options: opts };
    G.sel = null;
    hud();
    panel();
    showPick();
  }

  function optionView(o) {
    if (o.kind === 'kit') {
      const [a, b] = o.towers.map((t) => TOWERS[t]);
      return { icon: o.towers.map((t) => towerIcon(t, 46)).join(''), title: `<span>${a.name}</span> + <span>${b.name}</span>`, desc: `<span>${SCHOOLS[a.school].e} ${a.role}</span> · <span>${SCHOOLS[b.school].e} ${b.role}</span>` };
    }
    if (o.kind === 'tower') { const d = TOWERS[o.tower]; return { icon: towerIcon(o.tower, 56), title: `<span>ป้อมใหม่:</span> <span>${d.name}</span>`, desc: `<span>${SCHOOLS[d.school].e} ${SCHOOLS[d.school].name}</span> · <span>${d.role}</span> · 🪙 ${priceOf(d.cost)}` }; }
    if (o.kind === 'relic') { const r = RELICS[o.relic]; return { icon: r.e, title: r.name, desc: r.desc }; }
    if (o.kind === 'gold') return { icon: '💰', title: `เหรียญ +${o.gold}`, desc: 'เอาไปสร้างหรืออัปเกรดป้อม' };
    return { icon: '🍰', title: `ซ่อมเค้ก +${CONFIG.rewardHeal}`, desc: 'เค้กกลับมาบางส่วน' };
  }

  function showPick() {
    const o = G.offer;
    const title = o.kind === 'starter' ? 'เลือกชุดป้อมเริ่มต้น' : o.kind === 'boss' ? '🏆 ชนะบอส! เลือกไอเทม 1 ชิ้น' : 'เลือกรางวัล 1 อย่าง';
    el.pick.innerHTML = `<b class="ar-picktitle">${title}</b>` + o.options.map((op, i) => {
      const v = optionView(op);
      return `<button class="ar-pickcard k-${op.kind}" data-pick="${i}" data-sfx="off"><span class="ar-pickicon">${v.icon}</span><span class="ar-picktext"><b>${v.title}</b><small>${v.desc}</small></span></button>`;
    }).join('');
    el.pick.hidden = false;
  }

  function pick(i) {
    const o = G.offer && G.offer.options[i];
    if (!o) return;
    if (o.kind === 'kit') o.towers.forEach((t) => G.unlocked.push(t));
    else if (o.kind === 'tower') { G.unlocked.push(o.tower); toast(`${tt('ปลดล็อก')} ${TOWERS[o.tower].e} ${tt(TOWERS[o.tower].name)}!`, 'good'); }
    else if (o.kind === 'relic') {
      G.relics.push(o.relic);
      if (o.relic === 'spare') G.lives += 5;
      toast(`${tt('ได้')} ${RELICS[o.relic].e} ${tt(RELICS[o.relic].name)}`, 'good');
    } else if (o.kind === 'gold') G.gold += o.gold;
    else G.lives = Math.min(CONFIG.startLives + 10, G.lives + CONFIG.rewardHeal);
    track('pick', { kind: o.kind, item: o.tower || o.relic || (o.towers && o.towers.join('+')) || o.kind });
    sfx('select');
    G.offer = null;
    el.pick.hidden = true;
    recount();
    if (G.wave === 0) toast('แตะช่องว่างบนโต๊ะเพื่อวางป้อม แล้วกด “ปล่อยมด!”', 'news');
    setBuild();
  }

  /* ---------- actions ---------- */
  function build(type) {
    const s = G.sel;
    if (!s || s.kind !== 'cell' || !G.unlocked.includes(type)) return;
    const cost = priceOf(TOWERS[type].cost);
    if (G.gold < cost) { sfx('wrong'); return; }
    G.gold -= cost;
    const t = { id: ++G.uid, type, c: s.c, r: s.r, x: s.c + 0.5, y: s.r + 0.5, lvl: 0, branch: null, cd: 0.2, spent: cost, aim: -Math.PI / 2, pulse: 0 };
    G.towers.set(key(s.c, s.r), t);
    G.sel = { kind: 'tower', c: s.c, r: s.r };
    puff(t.x, t.y, '#ffffff');
    sfx('place');
    track('build', { tower: type });
    recount();
    panel();
    hud();
  }
  function upgrade(branch) {
    const t = selTower();
    if (!t || t.lvl >= 2) return;
    const b = t.branch || branch;
    if (!b) return;
    const cost = upgradeCost(t, b);
    if (G.gold < cost) { sfx('wrong'); return; }
    G.gold -= cost;
    t.spent += cost;
    t.branch = b;
    t.lvl++;
    t.pulse = 0.4;
    t.cache = null;
    puff(t.x, t.y, '#ffc21a');
    floatText(t.x, t.y - 0.4, `Lv.${t.lvl + 1}!`, '#b45309');
    sfx('levelup');
    panel();
    hud();
  }
  function sell() {
    const t = selTower();
    if (!t) return;
    const back = refundOf(t);
    G.gold += back;
    G.towers.delete(key(t.c, t.r));
    floatText(t.x, t.y, `+${back}`, '#b45309');
    G.sel = null;
    sfx('coin');
    recount();
    panel();
    hud();
  }
  const selTower = () => (G && G.sel && G.sel.kind === 'tower' ? G.towers.get(key(G.sel.c, G.sel.r)) : null);
  const cellAt = (c, r) => (r >= 0 && r < ROWS && c >= 0 && c < COLS ? G.map[r][c] : null);

  function onTap(e) {
    if (!G || !G.running || G.paused || G.offer) return;
    const rect = el.cv.getBoundingClientRect();
    const c = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    const ch = cellAt(c, r);
    if (ch == null) return;
    const k = key(c, r);
    if (G.crates.has(k)) {
      const hp = G.crates.get(k) - 1;
      puff(c + 0.5, r + 0.5, '#c08a4a');
      if (hp <= 0) {
        G.crates.delete(k);
        G.gold += CONFIG.crateGold;
        floatText(c + 0.5, r + 0.5, `+${CONFIG.crateGold}`, '#b45309');
        toast('📦 เก็บกล่องแล้ว! ได้ช่องวางป้อมเพิ่ม', 'good');
        sfx('coin');
        renderBG();
        hud();
      } else { G.crates.set(k, hp); sfx('tap'); }
      return;
    }
    const was = G.sel;
    if (G.towers.has(k)) G.sel = { kind: 'tower', c, r };
    else if (ch === '.' || ch === 'C') G.sel = { kind: 'cell', c, r };
    else G.sel = null;
    if (was && G.sel && was.c === c && was.r === r) G.sel = null;
    if (G.sel) sfx('select');
    panel();
  }

  /* ---------- simulation ---------- */
  function posAt(d) {
    const { pts, len } = G.trail;
    if (d <= 0) return { x: pts[0][0], y: pts[0][1], dx: 0, dy: 1 };
    let i = 1;
    while (i < len.length - 1 && len[i] < d) i++;
    const a = pts[i - 1], b = pts[i];
    const f = Math.min(1, (d - len[i - 1]) / (len[i] - len[i - 1]));
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dx: Math.sign(b[0] - a[0]), dy: Math.sign(b[1] - a[1]) };
  }

  function spawnEnemy(type, d = 0) {
    const def = ENEMIES[type];
    const m = G.mod || {};
    const w = G.wave - 1;
    const late = Math.max(0, G.wave - CONFIG.lateFrom);
    const hp = Math.round(def.hp * (1 + CONFIG.hpPerWave * w + CONFIG.hpPerWave2 * w * w) * (1 + CONFIG.hpLate * late) * (m.hp || 1));
    const spd = def.speed * (1 + CONFIG.speedPerWave * w) * (m.spd || 1);
    const gold = Math.max(1, Math.round(def.gold * Math.max(0.35, 1 - CONFIG.goldDecay * w) * (m.gold || 1)));
    const armor = (def.armor || 0) + (m.armor || 0);
    G.enemies.push({
      id: ++G.uid, type, def, hp, max: hp, d, spd, gold, armor, regen: (m.regen || 0) * hp,
      hopT: def.hopEvery || 0, hopV: 0, slowT: 0, slowF: 0, frozenT: 0, freezeCd: 0, burnT: 0, burnDps: 0, burnSpread: 0,
      flash: 0, flip: false, hx: 0, hy: 1, x: 0, y: 0, wob: Math.random() * 6,
    });
  }

  // one hit from a tower spec: crit / coin flip, armor, frost shatter, then on-hit effects
  function hitWith(en, s, dmg, src) {
    if (en.dead) return;
    if (s.gamble) dmg *= Math.random() < 0.5 ? s.gamble : 0.5;
    let crit = false;
    if (s.crit && Math.random() < s.crit) { dmg *= s.critMul; crit = true; }
    if (en.slowF > 0 || en.frozenT > 0) {
      if (G.syn.frost >= 4) dmg *= 1.25;
      if (s.shatter) dmg *= 1 + s.shatter;
    }
    const armor = Math.max(0, en.armor - (has('cracker') ? 5 : 0) - s.pierce);
    if (armor) dmg = Math.max(dmg * 0.2, dmg - armor);
    if (s.slow) { en.slowF = Math.max(en.slowF, s.slow); en.slowT = Math.max(en.slowT, s.slowTime); }
    // a bug can't be re-frozen until it has walked 1.5 s free, so freeze + regen can never stall a wave
    if (s.freeze && en.frozenT <= 0 && en.freezeCd <= 0 && Math.random() < s.freeze) { en.frozenT = s.freezeTime * (en.def.boss ? 0.4 : 1); en.freezeCd = en.frozenT + 1.5; }
    if (s.burn) { en.burnDps = Math.max(en.burnDps, s.burn); en.burnT = Math.max(en.burnT, s.burnTime); en.burnSpread = Math.max(en.burnSpread, s.spread); }
    if (crit) floatText(en.x, en.y - 0.45, `${Math.round(dmg)}!`, '#e8202a');
    hurt(en, dmg, s.gold);
    if (src) src.dealt = (src.dealt || 0) + dmg;
  }

  function hurt(en, dmg, extraGold = 0) {
    if (en.dead) return;
    en.hp -= dmg;
    en.flash = 0.08;
    if (en.def.summon && !en.summoned && en.hp > 0 && en.hp <= en.max / 2) {
      en.summoned = true;
      for (let i = 0; i < en.def.summon; i++) spawnEnemy('ant', Math.max(0, en.d - 0.3 - i * 0.35));
      toast('🐭 หนูตัวแม่เรียกลูกมดออกมา!', 'news');
      sfx('alarm');
    }
    if (en.hp > 0) return;
    en.dead = true;
    G.kills++;
    let gold = en.gold + extraGold + (has('piggy') ? 1 : 0);
    G.combo = G.comboT > 0 ? G.combo + 1 : 1;
    G.comboT = CONFIG.comboWindow;
    if (G.combo >= 3) {
      gold += (G.combo - 2) * CONFIG.comboGold;
      if (G.combo % 3 === 0 || G.combo >= 8) floatText(en.x, en.y - 0.55, `คอมโบ x${G.combo}!`, '#e8202a');
    }
    G.gold += gold;
    floatText(en.x, en.y, `+${gold}`, '#b45309');
    puff(en.x, en.y, en.def.boss ? '#ffc21a' : '#ffffff', en.def.boss ? 1.6 : 0.7);
    if (en.burnT > 0 && en.burnSpread > 0) {
      for (const o of G.enemies) {
        if (o.dead || o === en || dist(o.x, o.y, en.x, en.y) > en.burnSpread) continue;
        o.burnDps = Math.max(o.burnDps, en.burnDps); o.burnT = Math.max(o.burnT, 2); o.burnSpread = en.burnSpread;
      }
      G.fx.push({ kind: 'ring', x: en.x, y: en.y, r: en.burnSpread, t: 0, T: 0.35, color: '#ff7a1a' });
    }
    sfx(en.def.boss ? 'fanfare' : 'pop');
  }

  function update(dt) {
    if (G.state === 'reward' || G.state === 'pick') return;
    if (G.comboT > 0) G.comboT -= dt;
    if (G.shake > 0) G.shake -= dt;

    if (G.state === 'build' && G.countdown != null) {
      const before = Math.ceil(G.countdown);
      G.countdown -= dt;
      const now = Math.ceil(G.countdown);
      if (now !== before && now <= 3 && now > 0) sfx('tick');
      if (G.countdown <= 0) { G.countdown = null; startWave(); }
    }

    const sp = G.spawn;
    if (G.state === 'wave' && sp && sp.gi < sp.groups.length) {
      sp.timer -= dt;
      while (sp.timer <= 0 && sp.gi < sp.groups.length) {
        const [type, , ms] = sp.groups[sp.gi];
        spawnEnemy(type);
        sp.left--;
        if (sp.left > 0) sp.timer += ms / 1000;
        else { sp.gi++; if (sp.gi < sp.groups.length) { sp.left = sp.groups[sp.gi][1]; sp.timer += 1.0; } }
      }
    }

    for (const en of G.enemies) {
      if (en.dead) continue;
      if (en.slowT > 0) en.slowT -= dt; else en.slowF = 0;
      if (en.flash > 0) en.flash -= dt;
      if (en.regen && en.hp < en.max) en.hp = Math.min(en.max, en.hp + en.regen * dt);
      if (en.burnT > 0) {
        en.burnT -= dt;
        en.hp -= en.burnDps * dt; // fire ignores armor
        if (en.hp <= 0) { hurt(en, 0); continue; }
        if (en.burnT <= 0) { en.burnDps = 0; en.burnSpread = 0; }
      }
      if (en.freezeCd > 0) en.freezeCd -= dt;
      if (en.frozenT > 0) { en.frozenT -= dt; continue; }
      const k = 1 - en.slowF;
      en.d += en.spd * k * dt;
      if (en.def.hop) {
        if (en.hopV > 0) { const step = Math.min(en.hopV, 6 * dt); en.d += step; en.hopV -= step; }
        else if ((en.hopT -= dt * k) <= 0) { en.hopT = en.def.hopEvery; en.hopV = en.def.hop; }
      }
      const p = posAt(en.d);
      en.x = p.x; en.y = p.y;
      if (p.dx) en.flip = p.dx > 0;
      const turn = Math.min(1, dt * 9);
      en.hx += (p.dx - en.hx) * turn; en.hy += (p.dy - en.hy) * turn;
      if (en.d >= G.trail.total) {
        en.dead = true;
        if (en.def.boss) G.bossEscaped++;
        G.lives = Math.max(0, G.lives - en.def.lives);
        G.shake = 0.3;
        floatText(en.x, en.y - 0.3, `-${en.def.lives} 🍰`, '#e8202a');
        sfx('buzz');
        if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* no vibration */ }
        if (G.lives <= 0) { hud(); endGame(false); return; }
      }
    }

    // towers: "first" targeting — the bug furthest along the trail
    for (const t of G.towers.values()) {
      if (t.pulse > 0) t.pulse -= dt;
      t.cd -= dt;
      if (t.cd > 0) continue;
      const s = spec(t);
      const inRange = [];
      for (const en of G.enemies) {
        if (en.dead || en.d <= 0.2 || (en.def.fly && s.ground)) continue;
        if (dist(t.x, t.y, en.x, en.y) <= s.range) inRange.push(en);
      }
      if (!inRange.length) continue;
      t.cd = 1 / s.rate;
      inRange.sort((a, b) => b.d - a.d);
      fire(t, s, inRange);
    }

    for (const sh of G.shots) {
      if (sh.done) continue;
      if (sh.lob) {
        sh.t += dt;
        const f = Math.min(1, sh.t / sh.T);
        sh.x = sh.sx + (sh.tx - sh.sx) * f;
        sh.y = sh.sy + (sh.ty - sh.sy) * f;
        sh.h = Math.sin(f * Math.PI) * 0.5;
        if (f >= 1) { sh.done = true; splash(sh, sh.tx, sh.ty, null); }
        continue;
      }
      const tg = sh.target;
      if (tg.dead) { sh.done = true; continue; }
      const dx = tg.x - sh.x, dy = tg.y - sh.y, d = Math.hypot(dx, dy), step = sh.speed * dt;
      sh.rot += dt * 14;
      if (d <= step + 0.12) {
        sh.done = true;
        if (sh.s.splash) splash(sh, tg.x, tg.y, tg);
        else hitWith(tg, sh.s, sh.dmg, sh.src);
        if (sh.chain > 0) {
          sh.hit.add(tg.id);
          let next = null, nd = 1.7;
          for (const o of G.enemies) { if (o.dead || sh.hit.has(o.id)) continue; const dd = dist(o.x, o.y, tg.x, tg.y); if (dd < nd) { nd = dd; next = o; } }
          if (next) G.shots.push(Object.assign({}, sh, { done: false, x: tg.x, y: tg.y, target: next, dmg: sh.dmg * sh.s.chainFall, chain: sh.chain - 1 }));
        }
      } else { sh.x += (dx / d) * step; sh.y += (dy / d) * step; }
    }

    for (const f of G.fx) f.t += dt;
    for (const x of G.texts) x.t += dt;
    G.enemies = G.enemies.filter((e) => !e.dead);
    G.shots = G.shots.filter((s) => !s.done);
    G.fx = G.fx.filter((f) => f.t < f.T);
    G.texts = G.texts.filter((x) => x.t < 0.9);

    if (G.state === 'wave' && sp && sp.gi >= sp.groups.length && !G.enemies.length) waveCleared();
  }

  function fire(t, s, targets) {
    const d = TOWERS[t.type];
    t.aim = Math.atan2(targets[0].y - t.y, targets[0].x - t.x);
    t.pulse = 0.12;
    t.fired = true;
    if (s.kind === 'pulse') {
      targets.forEach((en) => hitWith(en, s, s.dmg, t));
      G.fx.push({ kind: 'ring', x: t.x, y: t.y, r: s.range, t: 0, T: 0.4, color: '#7dd3fc' });
      return;
    }
    for (let i = 0; i < s.shots; i++) {
      const en = targets[i % targets.length];
      const sh = { type: t.type, s, src: t, x: t.x, y: t.y, sx: t.x, sy: t.y, dmg: s.dmg, speed: s.speed, rot: i * 0.6, h: 0, chain: s.chain, hit: new Set() };
      if (s.kind === 'lob') {
        const T0 = dist(t.x, t.y, en.x, en.y) / s.speed;
        const p = posAt(en.d + en.spd * (1 - en.slowF) * T0);
        sh.lob = true; sh.tx = p.x; sh.ty = p.y; sh.t = 0;
        sh.T = Math.max(0.25, dist(t.x, t.y, p.x, p.y) / s.speed);
      } else sh.target = en;
      G.shots.push(sh);
    }
    if (d.school === 'luck' && Math.random() < 0.3) sfx('dice');
  }

  function splash(sh, x, y, direct) {
    const s = sh.s, rad = s.splash;
    for (const en of G.enemies) {
      if (en.dead || (en.def.fly && s.ground && en !== direct)) continue;
      const d = dist(x, y, en.x, en.y);
      if (d <= rad) hitWith(en, s, sh.dmg * (1 - 0.5 * (d / rad)), sh.src); // full at centre, half at the edge
    }
    G.fx.push({ kind: 'ring', x, y, r: rad, t: 0, T: 0.35, color: s.slow ? '#7dd3fc' : '#ffc21a' });
    puff(x, y, '#fff6d6', 0.6);
  }

  function puff(x, y, color, size = 0.7) { G.fx.push({ kind: 'puff', x, y, r: size, t: 0, T: 0.3, color }); }
  function floatText(x, y, text, color) { G.texts.push({ x, y, text: tt(text), color, t: 0 }); }

  /* ---------- end ---------- */
  function endGame(win) {
    G.running = false;
    G.win = win;
    G.stars = win ? starsFor(G.lives) : 0;
    G.cleared = win ? WAVES.length : G.wave - 1;
    const best = readBest();
    const better = !best || (win && (!best.win || G.stars > best.stars || (G.stars === best.stars && G.lives > best.lives))) || (!win && !best.win && G.cleared > best.cleared);
    G.best = best;
    G.record = better;
    if (better) writeBest({ win, stars: G.stars, lives: G.lives, cleared: G.cleared });
    track('over', { win, wave: G.wave, lives: G.lives, stars: G.stars, seed: G.seed });
    sfx(win ? 'win' : 'lose');
    el.pick.hidden = true;

    setTimeout(() => {
      el.play.hidden = true;
      el.over.hidden = false;
      el.hero.hidden = false;
      $('overTitle').textContent = tt(win ? '🎉 ปกป้องเค้กสำเร็จ!' : '😱 มดกินเค้กหมดแล้ว!');
      $('overStars').textContent = win ? '⭐'.repeat(G.stars) + '☆'.repeat(3 - G.stars) : '';
      $('overStars').hidden = !win;
      $('overWave').textContent = `${G.cleared}/${WAVES.length}`;
      $('overLives').textContent = String(G.lives);
      $('overKills').textContent = String(G.kills);
      $('overRecord').hidden = !G.record;
      $('overBest').textContent = best && !G.record ? bestText(best) : '';
      $('overBuild').textContent = buildSummary();
      $('overSeed').textContent = G.seed;
      scrollTo({ top: 0, behavior: 'smooth' });
      renderBest();
    }, 900);
  }
  const buildSummary = () => {
    const types = [...new Set([...G.towers.values()].map((t) => TOWERS[t.type].e))].join('');
    return (types || '—') + (G.relics.length ? ' · ' + G.relics.map((r) => RELICS[r].e).join('') : '');
  };
  const bestText = (b) => (b.win ? `🏆 สถิติสูงสุด: ผ่านครบ ${'⭐'.repeat(b.stars)} เค้กเหลือ ${b.lives} ชิ้น` : `🏆 สถิติสูงสุด: ผ่าน ${b.cleared} เวฟ`);
  function renderBest() {
    const b = readBest();
    $('bestBox').textContent = tt(b ? bestText(b) : 'ยังไม่มีสถิติ ลองป้องกันเค้กรอบแรกเลย!');
  }

  /* ---------- HUD, chips, panel (DOM) ---------- */
  function hud() {
    if (!G) return;
    el.lives.textContent = G.lives;
    el.gold.textContent = G.gold;
    el.wave.textContent = `${G.wave}/${WAVES.length}`;
    el.lives.parentElement.parentElement.classList.toggle('low', G.lives <= 5);
    const b = el.waveBtn;
    if (G.state === 'build') {
      b.disabled = false;
      if (G.countdown == null) b.textContent = tt('ปล่อยมด! ▶');
      else b.textContent = tt(`เวฟถัดไปใน ${Math.ceil(G.countdown)} · กดเลย +${Math.floor(G.countdown) * CONFIG.earlyGoldPerSec} 🪙`);
    } else if (G.state === 'wave') { b.disabled = true; b.textContent = tt(`เวฟ ${G.wave} กำลังบุก…`); }
    else { b.disabled = true; b.textContent = tt('เลือกก่อนนะ 👆'); }
    el.speedBtn.textContent = G.speed === 2 ? '⏩ x2' : '▶ x1';
    el.speedBtn.classList.toggle('on', G.speed === 2);
    if (G.sel) refreshPanelState();
  }
  let hudTick = 0;

  function chips() {
    if (!G) return;
    const syn = SCHOOL_ORDER.map((k) => {
      const n = G.syn[k], lv = n >= 4 ? 2 : n >= 2 ? 1 : 0;
      return `<button class="ar-chip lv${lv}" data-chip="s:${k}" data-sfx="off">${SCHOOLS[k].e}<b>${n}</b></button>`;
    }).join('');
    const rel = G.relics.map((r) => `<button class="ar-chip relic" data-chip="r:${r}" data-sfx="off">${RELICS[r].e}</button>`).join('');
    el.chips.innerHTML = syn + (rel ? `<span class="ar-chipsep"></span>${rel}` : '');
  }
  function chipInfo(id) {
    const [kind, k] = id.split(':');
    if (kind === 's') {
      const s = SCHOOLS[k], n = G.syn[k];
      toast(`${s.e} ${tt(s.name)} (${n}): ${tt('2 ป้อม')} = ${tt(s.syn[0])} · ${tt('4 ป้อม')} = ${tt(s.syn[1])}`, n >= 2 ? 'good' : '');
    } else toast(`${RELICS[k].e} ${tt(RELICS[k].name)}: ${tt(RELICS[k].desc)}`);
  }

  function nextWaveText() {
    const n = G.state === 'wave' ? G.wave : G.wave + 1;
    const p = G.plan[n - 1];
    if (!p) return '';
    const counts = {};
    p.groups.forEach(([t, c]) => { counts[t] = (counts[t] || 0) + c; });
    const list = Object.entries(counts).map(([t, c]) => `${ENEMIES[t].e}×${c}`).join(' ');
    const mod = p.mod ? ` · <span class="ar-mod">${MODS[p.mod].e} ${MODS[p.mod].name}</span> <span>(${MODS[p.mod].desc})</span>` : '';
    return `<span>${G.state === 'wave' ? 'เวฟนี้:' : 'เวฟถัดไป:'}</span> ${list}${mod}`;
  }

  function statLine(s) {
    const parts = [`⚔️${Math.round(s.dmg)}${s.shots > 1 ? '×' + s.shots : ''}`, `🎯${s.range.toFixed(1)}`, `⚡${s.rate.toFixed(1)}/s`];
    if (s.crit) parts.push(`💥${Math.round(s.crit * 100)}%`);
    if (s.slow) parts.push(`🐌${Math.round(s.slow * 100)}%`);
    if (s.burn) parts.push(`🔥${Math.round(s.burn)}/s`);
    if (s.chain) parts.push(`↪️${s.chain}`);
    if (s.pierce >= 99) parts.push('🗡️');
    return parts.join(' · ');
  }

  function panel() {
    const p = el.panel;
    const s = G && G.sel;
    if (!G) return;
    if (!s) {
      p.innerHTML = `<div class="ar-hint"><b>${nextWaveText()}</b><br><span>👆 แตะช่องว่างเพื่อวางป้อม</span> · <span>แตะป้อมเพื่ออัปเกรด</span> · <span>⭐ = ช่องพลังพิเศษ</span></div>`;
      return;
    }
    if (s.kind === 'cell') {
      const star = G.starCells.has(key(s.c, s.r)) ? '<div class="ar-star">⭐ ช่องพลังพิเศษ: แรง +25% ระยะ +10%</div>' : '';
      p.innerHTML = star + '<div class="ar-build">' + TOWER_ORDER.filter((t) => G.unlocked.includes(t)).map((t) => {
        const d = TOWERS[t];
        return `<button class="ar-tw" data-build="${t}" data-sfx="off"><span class="ar-twe">${towerIcon(t, 34)}</span><b>${d.name}</b><small>${SCHOOLS[d.school].e} ${d.role}</small><i>🪙 ${priceOf(d.cost)}</i></button>`;
      }).join('') + '</div>';
    } else {
      const t = selTower();
      const d = TOWERS[t.type];
      const sp = spec(t);
      const title = t.branch ? `<span>${d.name}</span> · <span>${d.branches[t.branch].name}</span> <span class="ar-lv">Lv.${t.lvl + 1}</span>` : `<span>${d.name}</span> <span class="ar-lv">Lv.1</span>`;
      let ups = '';
      if (t.lvl === 0) {
        ups = ['A', 'B'].map((b) => { const br = d.branches[b]; return `<button class="ar-br" data-up="${b}" data-sfx="off"><b>${br.name}</b><small>${br.desc}</small><i>🪙 ${upgradeCost(t, b)}</i></button>`; }).join('');
      } else if (t.lvl === 1) {
        const br = d.branches[t.branch];
        ups = `<button class="ar-br" data-up="${t.branch}" data-sfx="off"><b><span>${br.name}</span> Lv.3</b><small>${br.desc}</small><i>🪙 ${upgradeCost(t)}</i></button>`;
      } else ups = '<div class="ar-br max">✨ เลเวลสูงสุด</div>';
      p.innerHTML = `<div class="ar-info">
        <span class="ar-twe big">${towerIcon(t.type, 48)}</span>
        <div class="ar-infotext"><b>${title}</b><small>${statLine(sp)}</small></div>
      </div>
      <div class="ar-ups">${ups}<button class="sg-btn small ar-sell" data-act="sell" data-sfx="off">ขาย<br>+${refundOf(t)}</button></div>`;
    }
    refreshPanelState();
  }
  function refreshPanelState() {
    el.panel.querySelectorAll('[data-build]').forEach((b) => { b.disabled = G.gold < priceOf(TOWERS[b.dataset.build].cost); });
    const t = selTower();
    el.panel.querySelectorAll('[data-up]').forEach((b) => { b.disabled = !t || G.gold < upgradeCost(t, b.dataset.up); });
  }

  function toast(text, kind) {
    const t = document.createElement('div');
    t.className = 'ar-toast' + (kind ? ' ' + kind : '');
    t.textContent = tt(text);
    el.toasts.appendChild(t);
    while (el.toasts.children.length > 3) el.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 2800);
  }

  function setPaused(p) {
    if (!G || !G.running) return;
    G.paused = p;
    el.pauseLayer.hidden = !p;
    $('pauseSeed').textContent = G.seed;
    G.last = 0;
  }

  /* ---------- rendering (canvas) ---------- */
  let CS = 40, DPR = 1;
  const bg = document.createElement('canvas');
  const sprites = new Map();
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  function sprite(e, px) {
    px = Math.max(8, Math.round(px));
    const k = e + px;
    let s = sprites.get(k);
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = Math.ceil(px * 1.35);
      const c = s.getContext('2d');
      c.font = `${px}px ${EMOJI_FONT}`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#231f20';
      c.fillText(e, s.width / 2, s.height / 2 + px * 0.06);
      sprites.set(k, s);
    }
    return s;
  }
  // 3D pictures of the same things (assets/js/fx3d/sprites.js); the emoji stay as the fallback
  let S3 = null;
  const MODEL = {
    '🎂': 'cake', '🍰': 'slice', '🍽️': 'plate', '📦': 'crate', '⭐': 'star', '☕': 'coffee', '📚': 'books', '🧃': 'juice', '🎮': 'gamepad',
    '🪙': 'coin', '❄️': 'icecube', '🍿': 'kernel', '🌶️': 't_chili', '🃏': 'card', '♞': 'knight',
  };
  const pic = (name, size, opts) => S3 && S3.bake(name, size * CS, opts);
  const put = (c, p, x, y, k = 1) => c.drawImage(p, x * CS - (p.width * k) / 2, y * CS - (p.height * k) / 2, p.width * k, p.height * k);
  const towerPic = (type, size, yaw = 0) => pic(`tower:${type},${SCHOOLS[TOWERS[type].school].color}`, size, { yaw });
  const towerIcon = (type, px) => {
    const src = S3 && S3.url(`tower:${type},${SCHOOLS[TOWERS[type].school].color}`, px * 2, { yaw: 0.35 });
    return src ? `<img src="${src}" width="${px}" height="${px}" alt="">` : TOWERS[type].e;
  };
  function drawSprite(c, e, x, y, size, flip, rot) {
    // sizes that change every frame share a few ready-made pictures and are scaled to fit
    const want = size * 1.3 * CS, step = Math.ceil(want / 16) * 16;
    const p = MODEL[e] && pic(MODEL[e], step / CS, { yaw: e === '🎂' || e === '🍰' ? 0.4 : 0, view: rot ? 'front' : 'top' });
    if (p) {
      c.save(); c.translate(x * CS, y * CS);
      if (rot) c.rotate(rot);
      c.drawImage(p, -want / 2, -want / 2, want, want);
      c.restore();
      return;
    }
    const s = sprite(e, size * CS);
    c.save();
    c.translate(x * CS, y * CS);
    if (rot) c.rotate(rot);
    if (flip) c.scale(-1, 1);
    c.drawImage(s, -s.width / 2, -s.height / 2);
    c.restore();
  }
  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function resize() {
    if (el.play.hidden) return;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const w = el.wrap.clientWidth;
    el.cv.width = Math.round(w * DPR);
    el.cv.height = Math.round((w * ROWS / COLS) * DPR);
    CS = el.cv.width / COLS;
    sprites.clear();
    renderBG();
  }

  // static layer: playmat, build squares, ⭐ squares, the trail, decorations, crates
  function renderBG() {
    if (!G) return;
    bg.width = el.cv.width; bg.height = el.cv.height;
    const c = bg.getContext('2d');
    c.fillStyle = '#7fc77a'; c.fillRect(0, 0, bg.width, bg.height);
    const pad = CS * 0.07;
    for (let r = 0; r < ROWS; r++) for (let col = 0; col < COLS; col++) {
      const ch = G.map[r][col];
      if (ch === '.' || ch === 'C') {
        const star = G.starCells.has(key(col, r));
        // raised tile: darker side below, light catching the top edge
        c.fillStyle = star ? '#c99a1e' : '#5fa65b';
        rrect(c, col * CS + pad, r * CS + pad + CS * 0.045, CS - pad * 2, CS - pad * 2, CS * 0.16); c.fill();
        const face = c.createLinearGradient(0, r * CS, 0, (r + 1) * CS);
        const [lit, dim] = star ? ['#fff3c2', '#ffdf85'] : (r + col) % 2 ? ['#aee3a7', '#90cf8a'] : ['#b8e9b1', '#9bd794'];
        face.addColorStop(0, lit); face.addColorStop(1, dim);
        c.fillStyle = face;
        rrect(c, col * CS + pad, r * CS + pad, CS - pad * 2, CS - pad * 2, CS * 0.16); c.fill();
        if (star) {
          c.strokeStyle = '#e0a800'; c.lineWidth = CS * 0.05; c.stroke();
          const s = pic('star', 0.34, { view: 'front' }) || sprite('⭐', CS * 0.24);
          c.drawImage(s, (col + 0.82) * CS - s.width / 2, (r + 0.18) * CS - s.height / 2);
        }
      }
    }
    const pts = G.trail.pts;
    c.lineCap = 'round'; c.lineJoin = 'round';
    const trailPath = (dy) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * CS, (y + dy) * CS) : c.moveTo(x * CS, (y + dy) * CS))); };
    c.strokeStyle = 'rgba(60,90,50,.28)'; c.lineWidth = CS * 0.9; trailPath(0.07); c.stroke();
    c.strokeStyle = '#c4a466'; c.lineWidth = CS * 0.86; trailPath(0.035); c.stroke();
    c.strokeStyle = '#e6cf9a'; c.lineWidth = CS * 0.84; trailPath(0); c.stroke();
    c.strokeStyle = '#f5e4b8'; c.lineWidth = CS * 0.74; c.stroke();
    c.setLineDash([CS * 0.06, CS * 0.32]); c.strokeStyle = '#d2ad6b'; c.lineWidth = CS * 0.09; c.stroke();
    c.setLineDash([]);
    const [sx, sy] = pts[1];
    c.fillStyle = '#5a3d2b';
    c.beginPath(); c.ellipse(sx * CS, (sy - 0.18) * CS, CS * 0.34, CS * 0.22, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2c1d14';
    c.beginPath(); c.ellipse(sx * CS, (sy - 0.15) * CS, CS * 0.23, CS * 0.13, 0, 0, Math.PI * 2); c.fill();
    const [ex, ey] = pts[pts.length - 1];
    c.fillStyle = '#ffffff'; c.strokeStyle = '#231f20'; c.lineWidth = CS * 0.05;
    c.beginPath(); c.ellipse(ex * CS, (ey + 0.12) * CS, CS * 0.46, CS * 0.32, 0, 0, Math.PI * 2); c.fill(); c.stroke();
    for (const [k, e] of Object.entries(G.decor)) {
      const [dc, dr] = k.split(',').map(Number);
      const s = (MODEL[e] && pic(MODEL[e], 0.98, { yaw: 0.5 })) || sprite(e, CS * 0.7);
      c.drawImage(s, (dc + 0.5) * CS - s.width / 2, (dr + 0.5) * CS - s.height / 2);
    }
    for (const k of G.crates.keys()) {
      const [cc, cr] = k.split(',').map(Number);
      const s = pic('crate', 0.94, { yaw: 0.35 }) || sprite('📦', CS * 0.66);
      c.drawImage(s, (cc + 0.5) * CS - s.width / 2, (cr + 0.5) * CS - s.height / 2);
    }
  }

  function render() {
    const c = ctx;
    c.save();
    if (G.shake > 0) c.translate((Math.random() - 0.5) * CS * 0.12, (Math.random() - 0.5) * CS * 0.12);
    c.drawImage(bg, 0, 0);
    const pts = G.trail.pts;
    const [ex, ey] = pts[pts.length - 1];
    drawSprite(c, G.lives > CONFIG.startLives / 2 ? '🎂' : G.lives > 0 ? '🍰' : '🍽️', ex, ey - (S3 ? 0.1 : 0.02), S3 ? 0.98 : 0.72);

    for (const [k, hp] of G.crates) {
      if (hp >= CONFIG.crateHp) continue;
      const [cc, cr] = k.split(',').map(Number);
      pips(c, cc + 0.5, cr + 0.86, hp, CONFIG.crateHp, '#c08a4a');
    }

    const sel = G.sel;
    if (sel) {
      c.strokeStyle = '#231f20'; c.lineWidth = CS * 0.06;
      rrect(c, sel.c * CS + CS * 0.05, sel.r * CS + CS * 0.05, CS * 0.9, CS * 0.9, CS * 0.18); c.stroke();
      const t = selTower();
      if (t) {
        c.fillStyle = 'rgba(26,155,240,0.14)'; c.strokeStyle = 'rgba(26,155,240,0.7)'; c.lineWidth = CS * 0.04;
        c.beginPath(); c.arc(t.x * CS, t.y * CS, spec(t).range * CS, 0, Math.PI * 2); c.fill(); c.stroke();
      }
    }

    for (const t of G.towers.values()) {
      const d = TOWERS[t.type];
      const bump = t.pulse > 0 ? 1 + t.pulse * 0.5 : 1;
      const p3 = towerPic(t.type, 1.22, S3 && t.fired ? S3.heading(Math.cos(t.aim), Math.sin(t.aim)) : 0);
      if (p3) {
        c.fillStyle = 'rgba(35,31,32,.22)';
        c.beginPath(); c.ellipse((t.x + 0.05) * CS, (t.y + 0.27) * CS, CS * 0.44, CS * 0.2, 0, 0, Math.PI * 2); c.fill();
        if (t.branch) {
          c.strokeStyle = t.branch === 'A' ? '#1a9bf0' : '#e8202a'; c.lineWidth = CS * 0.07;
          c.beginPath(); c.ellipse(t.x * CS, (t.y + 0.21) * CS, CS * 0.45, CS * 0.29, 0, 0, Math.PI * 2); c.stroke();
        }
        put(c, p3, t.x, t.y - 0.08, bump);
        if (t.lvl) pips(c, t.x, t.y + 0.42, t.lvl + 1, 3, '#ffc21a', true);
        continue;
      }
      c.fillStyle = '#231f20';
      c.beginPath(); c.arc(t.x * CS, (t.y + 0.05) * CS, CS * 0.4, 0, Math.PI * 2); c.fill();
      c.fillStyle = SCHOOLS[d.school].color;
      c.beginPath(); c.arc(t.x * CS, t.y * CS, CS * 0.38, 0, Math.PI * 2); c.fill();
      c.strokeStyle = t.branch ? (t.branch === 'A' ? '#1a9bf0' : '#e8202a') : '#231f20';
      c.lineWidth = CS * (t.branch ? 0.07 : 0.045); c.stroke();
      drawSprite(c, d.e, t.x, t.y - 0.02, 0.5 * bump, false, t.type === 'card' ? t.aim + Math.PI / 2 : 0);
      if (t.lvl) pips(c, t.x, t.y + 0.34, t.lvl + 1, 3, '#ffc21a', true);
    }

    const now = performance.now() / 1000;
    const order = G.enemies.slice().sort((a, b) => a.y - b.y);
    for (const en of order) {
      const size = en.def.size;
      const wob = en.frozenT > 0 ? 0 : Math.sin(now * 12 + en.wob) * 0.04;
      let lift = 0;
      if (en.def.fly) lift = 0.22 + wob;
      else if (en.hopV > 0) lift = Math.sin((1 - en.hopV / en.def.hop) * Math.PI) * 0.45;
      if (lift > 0.05 || S3) {
        c.fillStyle = 'rgba(35,31,32,0.22)';
        c.beginPath(); c.ellipse(en.x * CS, (en.y + size * 0.3) * CS, size * 0.3 * CS, size * 0.1 * CS, 0, 0, Math.PI * 2); c.fill();
      }
      if (en.slowF > 0 || en.frozenT > 0) {
        c.fillStyle = en.frozenT > 0 ? 'rgba(56,189,248,0.75)' : 'rgba(125,211,252,0.55)';
        c.beginPath(); c.ellipse(en.x * CS, (en.y + size * 0.3) * CS, size * 0.45 * CS, size * 0.18 * CS, 0, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = en.flash > 0 ? 0.55 : 1;
      // walks along its own heading; the legs move with the ground it covers and stop when frozen
      const stride = en.def.fly ? now * 14 + en.wob : en.d * 2.6;
      const p3 = S3 && pic(en.type, size * 1.55, { yaw: S3.heading(en.hx, en.hy), f: Math.round((((stride % 1) + 1) % 1) * 8) / 8 % 1 });
      if (p3) put(c, p3, en.x, en.y - lift - size * 0.06);
      else drawSprite(c, en.def.e, en.x, en.y + wob - lift, size, en.flip);
      c.globalAlpha = 1;
      if (en.frozenT > 0) drawSprite(c, '❄️', en.x - size * 0.35, en.y - lift - size * 0.25, 0.24);
      if (en.burnT > 0) drawSprite(c, '🔥', en.x - size * 0.3, en.y - lift + size * 0.15, 0.24 + Math.sin(now * 20) * 0.03);
      if (en.armor) drawSprite(c, '🛡️', en.x + size * 0.38, en.y - lift + size * 0.22, 0.26);
      if (en.regen) drawSprite(c, '💚', en.x + size * 0.38, en.y - lift - size * 0.3, 0.2);
      if (en.hp < en.max) {
        const w = size * 0.8, x = en.x - w / 2, y = en.y - lift - size * 0.62;
        c.fillStyle = '#231f20'; c.fillRect(x * CS - 1, y * CS - 1, w * CS + 2, CS * 0.09 + 2);
        c.fillStyle = en.hp / en.max > 0.35 ? '#2bb673' : '#e8202a';
        c.fillRect(x * CS, y * CS, w * CS * Math.max(0, en.hp / en.max), CS * 0.09);
      }
    }

    const SHOT = { dice: null, coin: '🪙', ice: '❄️', pop: '🍿', chili: '🌶️', card: '🃏', knight: '♞' };
    for (const s of G.shots) {
      if (s.type === 'dice') {
        c.save(); c.translate(s.x * CS, s.y * CS); c.rotate(s.rot);
        c.fillStyle = '#fff'; c.strokeStyle = '#231f20'; c.lineWidth = CS * 0.03;
        rrect(c, -CS * 0.08, -CS * 0.08, CS * 0.16, CS * 0.16, CS * 0.03); c.fill(); c.stroke();
        c.restore();
      } else if (s.lob) drawSprite(c, SHOT[s.type], s.x, s.y - s.h, 0.28 + s.h * 0.3);
      else drawSprite(c, SHOT[s.type] || '•', s.x, s.y, s.type === 'card' ? 0.3 : 0.24, false, s.type === 'card' || s.type === 'coin' ? s.rot : 0);
    }

    for (const f of G.fx) {
      const k = f.t / f.T;
      c.globalAlpha = 1 - k;
      if (f.kind === 'ring') {
        c.strokeStyle = f.color; c.lineWidth = CS * 0.08;
        c.beginPath(); c.arc(f.x * CS, f.y * CS, f.r * CS * (0.4 + 0.6 * k), 0, Math.PI * 2); c.stroke();
      } else {
        c.fillStyle = f.color;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          c.beginPath(); c.arc((f.x + Math.cos(a) * f.r * 0.5 * k) * CS, (f.y + Math.sin(a) * f.r * 0.5 * k) * CS, CS * 0.06 * f.r, 0, Math.PI * 2); c.fill();
        }
      }
      c.globalAlpha = 1;
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${Math.round(CS * 0.3)}px "Fredoka","Mitr",sans-serif`;
    c.lineWidth = CS * 0.07; c.strokeStyle = '#ffffff';
    for (const x of G.texts) {
      c.globalAlpha = 1 - x.t / 0.9;
      const y = (x.y - 0.3 - x.t * 0.6) * CS;
      c.strokeText(x.text, x.x * CS, y);
      c.fillStyle = x.color; c.fillText(x.text, x.x * CS, y);
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function pips(c, x, y, n, max, color, round) {
    const gap = CS * 0.13, x0 = x * CS - ((max - 1) * gap) / 2;
    for (let i = 0; i < max; i++) {
      c.fillStyle = i < n ? color : 'rgba(35,31,32,0.25)';
      c.beginPath(); c.arc(x0 + i * gap, y * CS, CS * (round ? 0.05 : 0.04), 0, Math.PI * 2); c.fill();
      if (round && i < n) { c.strokeStyle = '#231f20'; c.lineWidth = CS * 0.02; c.stroke(); }
    }
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!G || el.play.hidden) return;
    const dt = G.last ? Math.min(0.05, (ts - G.last) / 1000) : 0;
    G.last = ts;
    if (G.running && !G.paused && dt) {
      for (let i = 0; i < G.speed && G.running; i++) update(dt);
      hudTick += dt;
      if (hudTick > 0.2) { hudTick = 0; hud(); if (!G.sel && G.state !== 'reward') panelTick(); }
    }
    render();
  }
  let lastPanel = '';
  function panelTick() { const s = nextWaveText(); if (s !== lastPanel) { lastPanel = s; panel(); } }

  /* ---------- score card image ---------- */
  const loadImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const seedUrl = () => `${URL}?seed=${G.seed}`;
  const shareText = () => (G.win
    ? tt(`🐜 มดบุกโต๊ะ!: ปกป้องเค้กครบ 15 เวฟ ได้ ${G.stars} ดาว เค้กเหลือ ${G.lives} ชิ้น`)
    : tt(`🐜 มดบุกโต๊ะ!: ต้านมดได้ ${G.cleared} เวฟ ก่อนเค้กหมด`)) + `\n${tt('ท้าเล่นแมพเดียวกัน')} 👉 ${seedUrl()}`;

  function panelBox(c, x, y, w, h, r, fill, shadow = 10) {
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
    try { await Promise.all(['800 80px Kanit', '600 48px Mitr', '400 36px Mitr', '700 120px Fredoka'].map((f) => document.fonts.load(f))); } catch { /* system fonts */ }
    const logo = await loadImg('/assets/image/staygo-logo.png');

    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, W, H);
    panelBox(c, 50, 44, W - 100, H - 110, 56, '#ffffff', 14);
    if (logo) { const lw = 230, lh = lw * (logo.height / logo.width); c.drawImage(logo, CX - lw / 2, 84, lw, lh); }

    // the run's own table as the hero picture
    const bh = 290, bw = bh * COLS / ROWS, bx = CX - bw / 2 - 190, by = 230;
    if (el.cv.width) {
      c.fillStyle = '#231f20'; rrect(c, bx, by + 8, bw, bh, 22); c.fill();
      c.save(); rrect(c, bx, by, bw, bh, 22); c.clip(); c.drawImage(bg, bx, by, bw, bh); c.restore();
      rrect(c, bx, by, bw, bh, 22); c.lineWidth = 6; c.strokeStyle = '#231f20'; c.stroke();
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const rx = CX + 120;
    const row = (list, y, size, gap) => { const x0 = rx - ((list.length - 1) * gap) / 2; c.font = `${size}px ${EMOJI_FONT}`; list.forEach((e, i) => c.fillText(e, x0 + i * gap, y)); };
    row([G.win ? '🎂' : '🍽️'], by + 60, 96, 0);
    c.fillStyle = '#231f20'; c.font = `600 38px ${th}`; c.fillText(tt('ป้อม + ไอเทม'), rx, by + 148);
    row([...new Set([...G.towers.values()].map((t) => TOWERS[t.type].e))], by + 205, 48, 66);
    const rel = G.relics.map((r) => RELICS[r].e).slice(0, 14);
    for (let i = 0; i < rel.length; i += 7) row(rel.slice(i, i + 7), by + 258 + (i / 7) * 46, 36, 50);

    c.fillStyle = '#231f20';
    fitText(c, tt('มดบุกโต๊ะ!'), CX, 630, W - 220, `800 {s}px ${head}`, 96);
    fitText(c, tt(G.win ? 'ปกป้องเค้กสำเร็จ!' : 'มดกินเค้กหมดแล้ว!'), CX, 712, W - 220, `600 {s}px ${th}`, 50);

    const sy = 760, sw = 400, sh = 230;
    const left = G.win ? [tt('ได้ดาว'), '⭐'.repeat(G.stars), '#b45309'] : [tt('ผ่านไป'), `${G.cleared}/${WAVES.length}`, '#231f20'];
    const right = [tt('เค้กเหลือ'), `${G.lives} 🍰`, '#e8202a'];
    for (const [k, [label, val, color]] of [[0, left], [1, right]]) {
      const x = k ? CX + 20 : CX - 20 - sw;
      panelBox(c, x, sy, sw, sh, 36, '#fff3d6', 8);
      c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`; c.fillText(label, x + sw / 2, sy + 58);
      c.fillStyle = color; fitText(c, val, x + sw / 2, sy + 148, sw - 50, `700 {s}px ${num}`, 104);
    }

    c.fillStyle = '#6b6461'; c.font = `400 38px ${th}`;
    c.fillText(tt(`ปราบแมลงไป ${G.kills} ตัว · ซีด ${G.seed}`), CX, 1070);
    c.fillStyle = '#231f20'; c.font = `600 40px ${th}`; c.fillText(tt('ท้าเล่นแมพเดียวกัน'), CX, 1170);
    c.fillStyle = '#1a9bf0'; fitText(c, `staygoch.com/games/ant-raid/?seed=${G.seed}`, CX, 1230, W - 180, `600 {s}px ${num}`, 44);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }

  const URL_ = window.URL;
  const sheet = { el: $('shareSheet'), img: $('shareImg'), go: $('shareGo'), save: $('shareSave'), copy: $('shareCopy'), blob: null, url: '', file: null };
  async function openShare() {
    track('share_open');
    sheet.el.hidden = false;
    sheet.img.removeAttribute('src');
    sheet.el.classList.add('loading');
    sheet.copy.textContent = tt('คัดลอกข้อความ 📋');
    if (sheet.url) URL_.revokeObjectURL(sheet.url);
    sheet.blob = await drawCard();
    sheet.url = URL_.createObjectURL(sheet.blob);
    sheet.img.src = sheet.url;
    sheet.save.href = sheet.url;
    sheet.save.download = `staygo-ant-raid-${G.seed}.png`;
    sheet.el.classList.remove('loading');
    sheet.file = new File([sheet.blob], sheet.save.download, { type: 'image/png' });
    sheet.go.hidden = !(navigator.canShare && navigator.canShare({ files: [sheet.file] }));
  }

  /* ---------- wiring ---------- */
  const urlSeed = cleanSeed(new URLSearchParams(location.search).get('seed'));
  if (urlSeed) {
    $('seedBox').hidden = false;
    $('seedBox').textContent = tt(`🎯 ลิงก์นี้เป็นแมพของเพื่อน (ซีด ${urlSeed})`);
    $('startBtn').textContent = tt('เล่นแมพของเพื่อน ▶');
  }
  el.cv.addEventListener('pointerdown', onTap);
  el.panel.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.build) build(b.dataset.build);
    else if (b.dataset.up) upgrade(b.dataset.up);
    else if (b.dataset.act === 'sell') sell();
  });
  el.pick.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) pick(+b.dataset.pick); });
  el.chips.addEventListener('click', (e) => { const b = e.target.closest('[data-chip]'); if (b) chipInfo(b.dataset.chip); });
  el.waveBtn.addEventListener('click', startWave);
  el.speedBtn.addEventListener('click', () => { if (!G) return; G.speed = G.speed === 2 ? 1 : 2; hud(); });
  $('startBtn').addEventListener('click', () => startGame(urlSeed));
  $('againBtn').addEventListener('click', () => startGame());
  $('replayBtn').addEventListener('click', () => startGame(G.seed));
  $('pauseBtn').addEventListener('click', () => setPaused(true));
  $('resumeBtn').addEventListener('click', () => setPaused(false));
  $('quitBtn').addEventListener('click', () => { el.pauseLayer.hidden = true; G.paused = false; endGame(false); });
  $('shareBtn').addEventListener('click', openShare);
  sheet.go.addEventListener('click', async () => { track('share', { share_type: 'image' }); try { await navigator.share({ files: [sheet.file], text: shareText() }); } catch { /* cancelled */ } });
  sheet.copy.addEventListener('click', async () => { track('share', { share_type: 'text' }); try { await navigator.clipboard.writeText(shareText()); sheet.copy.textContent = tt('คัดลอกแล้ว ✓'); } catch { /* blocked */ } });
  sheet.save.addEventListener('click', () => track('share', { share_type: 'save' }));
  $('shareClose').addEventListener('click', () => { sheet.el.hidden = true; });
  sheet.el.addEventListener('click', (e) => { if (e.target === sheet.el) sheet.el.hidden = true; });
  addEventListener('staygo:lang', () => { if (!sheet.el.hidden && G) openShare(); if (G) { panel(); hud(); if (G.offer) showPick(); } renderBest(); });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.el.hidden) { sheet.el.hidden = true; return; }
    if (!G || !G.running) return;
    if (e.key === 'Escape') { if (G.sel) { G.sel = null; panel(); } else setPaused(!G.paused); }
    if (e.key === ' ' && G.state === 'build' && !G.paused) { e.preventDefault(); startWave(); }
  });

  // ?debug: fast-forward hooks for balance testing (OpenGame-Bench style headless runs)
  if (/[?&]debug\b/.test(location.search)) {
    window.__antRaid = {
      state: () => G, config: CONFIG, towers: TOWERS, enemies: ENEMIES, waves: WAVES, relics: RELICS, mods: MODS,
      step: (sec) => { for (let t = 0; t < sec && G.running; t += 1 / 30) update(1 / 30); hud(); },
      select: (c, r) => { G.sel = G.towers.has(key(c, r)) ? { kind: 'tower', c, r } : { kind: 'cell', c, r }; panel(); },
      start: (seed) => startGame(seed), spec, build, upgrade, startWave, render, pick, sell, genMap, makeRng, buildTrail,
    };
  }
  renderBest();
  requestAnimationFrame(frame);
  import('/assets/js/fx3d/sprites.js')
    .then((m) => { if (m.bake('ant', 48)) { S3 = m; if (G) { renderBG(); panel(); if (!el.pick.hidden) showPick(); } } })
    .catch((e) => console.warn('3D pictures unavailable', e));
})();
