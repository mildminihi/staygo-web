/* แก๊งค์ซ่า ฝ่าบอร์ดเกม! — every tunable number in one place (OpenGame-style gameConfig).
 * World units are logical pixels; time is seconds unless a name says otherwise.
 * Mods: a key ending in X multiplies that stat, any other number adds to it.
 */
window.GS = window.GS || {};
(function (GS) {
  'use strict';

  GS.CONFIG = {
    player: { r: 14, speed: 150, hp: 120, regen: 0.2, iframes: 0.6, magnet: 70, pickup: 20, crit: 0.05, critMul: 2, dodge: 0, xp: 1 },
    xpNeed: (lv) => Math.round(9 + lv * 6 + lv * lv * 0.45), // xp to go from lv to lv+1
    // solid things lying on the table: the player and normal enemies can't walk through (bosses can)
    obstacles: { chunk: 384, clear: 200, kinds: ['box', 'dice', 'books', 'meeple', 'cards'], r: [26, 50], squash: 1.6 },
    enemyCap: 600,
    surgeEvery: 300, // every 5 minutes the spawn rate doubles again (×2 at 5:00, ×4 at 10:00, …)
    maxRate: 40, // spawns per second never go above this
    maxedPoints: 100, // once every weapon and passive is maxed, each level-up gives this × level in bonus points
    gemCap: 260,
    spawnPad: 70, // spawn this far outside the view
    hpRamp: [0.1, 0.008], // enemy HP × (1 + a·min + b·min²) — bigger crowds, each one a bit softer
    speedRamp: [0.015, 1.6], // enemy speed × min(cap, 1 + a·min)
    dmgRamp: 0.05, // enemy contact damage × (1 + a·min)
    lateRate: [6.5, 0.6, 16], // after the scripted 10 minutes: spawns/s = a + b·(min − 10), capped at c
    bossEvery: 600,
    bossEnrage: 90, // seconds before a boss gets angry
    bossSpawnMul: 0.35, // normal spawns while a boss is up
    bossLapMul: 1.8, // boss HP × this per 30-minute lap
    rules: { first: 75, every: 90, warn: 3, dur: 30, keeperEvery: 15, xpPerRisk: 0.25, surviveHeal: 0.15 }, // a random rule flips in every 90 s; riskier = more XP
    buddy: { share: 0.5, every: 30, power: 0.5 }, // the table buddy gives half their passive and casts a half-power special every 30 s
    // rainbow elites: one every so often (70 s at first, down to 40 s by minute 20, ±20%), never during a boss
    elite: { first: 60, every: [70, 40], rampMin: 20, hp: 14, dmg: 2, speed: 1.12, size: 1.4, xpLevels: 1 },
    potion: { every: 120, heal: 0.4, near: [130, 230] }, // a healing bottle drops somewhere near you every 2 minutes
    specialKills: 70, // kills to charge the first special
    specialGrowth: 0.6, // each use needs this much more (70, 112, 154, …)
    specialCooldown: 20, // and at least this many seconds between uses
    maxWeapons: 5,
    maxPassives: 4,
    maxLevel: 5,
    missions: { first: 40, gap: 55 }, // a mini mission every so often (never during a boss); clear it for a reward pick
    comboLv: 3, // both items need this level before their combo can be picked
  };

  // Looks: all guys. Glasses = นาย · shirts: มายด์ yellow, จูนเนอร์ green, นน blue, หยก red, นาย purple. hair: short | spiky | curly | bun | long | bob | bowl | quiff | swept | side | fringe · eyes: (round) | narrow | sleepy · beard: goatee | mustache · acc: glasses | tinted | shadesUp | cap | headband | none
  GS.CHARACTERS = [
    {
      id: 'mild', name: 'มายด์', role: 'สายจับเวลา', icon: '⏳',
      look: { skin: '#f0c49a', hair: '#16110e', hairStyle: 'quiff', eyes: 'narrow', shirt: '#ffc21a', pants: '#3b4a6b', acc: 'none', accColor: '#231f20' },
      stats: { speedX: 1.15 }, passive: 'เดินเร็วขึ้น 15%',
      weapon: 'hourglass',
      special: { id: 'timesup', e: '⏰', name: 'หมดเวลา!', desc: 'กดกริ่งหมดเวลา ศัตรูทั้งจอแข็งค้าง 4 วิ และโดนแรงขึ้น' },
    },
    {
      id: 'junior', name: 'จูนเนอร์', role: 'สายอ่านกฎ', icon: '📖',
      look: { skin: '#e6b48a', hair: '#14100d', hairStyle: 'side', shirt: '#2bb673', pants: '#2b2b33', acc: 'shadesUp', accColor: '#231f20' },
      stats: { xpX: 1.12 }, passive: 'ได้ XP มากขึ้น 12%',
      weapon: 'books',
      special: { id: 'newrule', e: '📢', name: 'อ่านกฎใหม่!', desc: 'ผลักทุกตัวกระเด็น แล้วทุกอย่างช้าลง 4 วิ' },
    },
    {
      id: 'non', name: 'นน', role: 'สายบลัฟ', icon: '🃏',
      look: { skin: '#f2cfae', hair: '#1a1411', hairStyle: 'swept', shirt: '#1a9bf0', pants: '#2f3542', acc: 'none', accColor: '#231f20' },
      stats: { dodge: 0.15 }, passive: 'หลบการโจมตีได้ 15%',
      weapon: 'cards',
      special: { id: 'pokerface', e: '😐', name: 'หน้าตาย', desc: 'ทิ้งตัวปลอมไว้ล่อศัตรู 5 วิ แล้วระเบิดตูม' },
    },
    {
      id: 'yok', name: 'หยก', role: 'สายดวง', icon: '🎲',
      look: { skin: '#d8a47c', hair: '#151110', hairStyle: 'bowl', eyes: 'sleepy', brows: 'thick', beard: 'goatee', shirt: '#e8202a', pants: '#40362f', acc: 'none', accColor: '#231f20' },
      stats: { crit: 0.1 }, passive: 'คริติคอล +10%',
      weapon: 'dice',
      special: { id: 'fate', e: '🎲', name: 'ทอยชี้ชะตา', desc: 'ทอยเต๋า 1 ลูก ออกหน้าไหนได้พลังนั้น ถ้าออก 6 ได้ทุกอย่าง' },
    },
    {
      id: 'nai', name: 'นาย', role: 'สายบุก', icon: '💥',
      look: { skin: '#eec39b', hair: '#15110f', hairStyle: 'fringe', beard: 'mustache', shirt: '#8b5cf6', pants: '#26303d', acc: 'tinted', accColor: '#6b4a2b' },
      stats: { hpX: 1.3 }, passive: 'เลือดมากขึ้น 30%',
      weapon: 'buzzer',
      special: { id: 'flip', e: '💥', name: 'คว่ำโต๊ะ!', desc: 'คว่ำโต๊ะเกิดคลื่นยักษ์ ทุกตัวรอบๆ กระเด็นและโดนแรงมาก' },
    },
  ];

  // kind: bounce | fan | rulezone | pulse | stomp | coin | cone | scatter (cone spread = half-angle in radians, ≥ π means all around)
  GS.WEAPONS = {
    dice: {
      e: '🎲', name: 'ลูกเต๋าเด้ง', desc: 'ปาเต๋าเด้งจากตัวนึงไปอีกตัว', kind: 'bounce',
      base: { dmg: 9, cd: 1.1, count: 1, speed: 330, bounce: 1 },
      lv: [{ count: 1 }, { dmgX: 1.3 }, { bounce: 2 }, { count: 1, dmgX: 1.25 }],
      evo: { name: 'เต๋าหกหน้า', desc: 'ปาเต๋าทีละกำมือ เด้งไม่หยุด', mods: { count: 2, bounce: 3, dmgX: 1.5 } },
    },
    cards: {
      e: '🃏', name: 'ไพ่บิน', desc: 'ปาไพ่เป็นพัดไปข้างหน้า ทะลุได้', kind: 'fan',
      base: { dmg: 12, cd: 1.25, count: 3, speed: 400, pierce: 2, spread: 0.45, life: 0.7 },
      lv: [{ count: 1 }, { pierce: 1, dmgX: 1.25 }, { count: 2 }, { dmgX: 1.3, cdX: 0.85 }],
      evo: { name: 'ไพ่ทั้งสำรับ', desc: 'สาดไพ่รอบตัว 360 องศา', mods: { count: 8, spread: 6.28, pierce: 3, dmgX: 1.3 } },
    },
    books: {
      e: '📖', name: 'เปิดหน้ากฎ', desc: 'กางคู่มือกฎลงพื้น ศัตรูในวงเดินช้าลงและโดนตี', kind: 'rulezone',
      base: { dmg: 22, cd: 2.1, count: 2, radius: 68, slow: 0.42, dur: 1.5, reach: 300 },
      lv: [{ count: 1 }, { dmgX: 1.25, radius: 8 }, { dur: 0.3, cdX: 0.9 }, { count: 1, dmgX: 1.25 }],
      evo: { name: 'สารานุกรมกฎ', desc: 'กางทีละหลายเล่ม วงใหญ่ ช้านานขึ้น', mods: { count: 1, radius: 16, dur: 0.5, slow: 0.1, dmgX: 1.35 } },
    },
    hourglass: {
      e: '⏳', name: 'ข้ามตา', desc: 'พลิกนาฬิกาทราย ศัตรูรอบตัวโดนข้ามตา หยุดนิ่งเป็นจังหวะ', kind: 'pulse',
      base: { dmg: 26, tick: 1.8, radius: 90, stun: 0.7 },
      lv: [{ radius: 14 }, { dmgX: 1.35 }, { stun: 0.25, tickX: 0.88 }, { radius: 16, dmgX: 1.35 }],
      evo: { name: 'หยุดเวลา', desc: 'วงใหญ่ขึ้นมาก หยุดนิ่งนานขึ้น', mods: { radius: 40, stun: 0.6, dmgX: 1.5 } },
    },
    knight: {
      e: '♞', name: 'อัศวินกระโดด', desc: 'อัศวินกระโดดตัว L ไปทับศัตรู', kind: 'stomp',
      base: { dmg: 26, cd: 1.7, count: 1, radius: 56, reach: 260 },
      lv: [{ dmgX: 1.3 }, { count: 1 }, { radius: 12, cdX: 0.88 }, { count: 1, dmgX: 1.25 }],
      evo: { name: 'ทัพม้า', desc: 'อัศวินทั้งกองทัพกระโดดพร้อมกัน', mods: { count: 3, radius: 16, dmgX: 1.3 } },
    },
    coin: {
      e: '🪙', name: 'เหรียญเสี่ยงทาย', desc: 'โยนเหรียญ ออกหัวระเบิดตูม', kind: 'coin',
      base: { dmg: 12, cd: 0.9, count: 1, speed: 360, boom: 0.5, boomR: 52 },
      lv: [{ count: 1 }, { dmgX: 1.3 }, { boom: 0.15, boomR: 10 }, { count: 1, cdX: 0.85 }],
      evo: { name: 'แจ็คพอต', desc: 'ออกหัวทุกครั้ง ระเบิดใหญ่', mods: { boom: 1, boomR: 26, dmgX: 1.4, count: 1 } },
    },
    buzzer: {
      e: '🔔', name: 'กริ่งตบ', desc: 'ตบกริ่งส่งคลื่นเสียงพุ่งไปข้างหน้า ศัตรูกระเด็น', kind: 'cone',
      base: { dmg: 24, cd: 1.8, radius: 170, push: 110, rings: 1, spread: 0.6 },
      lv: [{ dmgX: 1.3 }, { radius: 30 }, { cdX: 0.85, spread: 0.15 }, { dmgX: 1.35, rings: 1 }],
      evo: { name: 'กริ่งสะท้านโลก', desc: 'คลื่นเสียงรอบทิศ ไกลขึ้น', mods: { spread: 2.6, radius: 40, dmgX: 1.3 } },
    },
    popcorn: {
      e: '🍿', name: 'ป๊อปคอร์นแตก', desc: 'ป๊อปคอร์นกระเด็นไปแตกรอบๆ', kind: 'scatter',
      base: { dmg: 14, cd: 1.8, count: 4, radius: 40, reach: 220 },
      lv: [{ count: 2 }, { dmgX: 1.3 }, { radius: 10, count: 1 }, { dmgX: 1.3, cdX: 0.85 }],
      evo: { name: 'โรงหนัง', desc: 'ป๊อปคอร์นถล่มทั้งจอ', mods: { count: 6, radius: 12, dmgX: 1.3 } },
    },
  };

  // combos: once both items reach Lv.comboLv, a combo card can show up in level-ups and boss chests
  // ids are weapon or passive ids; the effect itself lives in game.js (look for combo('<id>'))
  GS.COMBOS = {
    lucky: { a: 'dice', b: 'crit', e: '🍀', name: 'เต๋านำโชค', desc: 'ลูกเต๋าที่ติดคริจะระเบิดตูมรอบตัวที่โดน' },
    tailwind: { a: 'cards', b: 'speed', e: '🌪️', name: 'ไพ่ตามลม', desc: 'ปาไพ่ไปด้านหลังพร้อมกันอีกชุด' },
    library: { a: 'books', b: 'area', e: '📚', name: 'ห้องสมุดกฎ', desc: 'ตอนกางหน้ากฎ ศัตรูในวงยืนนิ่ง 0.8 วิ' },
    rewind: { a: 'hourglass', b: 'cooldown', e: '🔁', name: 'นาฬิกาเดินย้อน', desc: 'พลิกนาฬิกาซ้ำอีกรอบ วงใหญ่กว่าเดิม' },
    goldrush: { a: 'coin', b: 'magnet', e: '💰', name: 'เหรียญดูดทรัพย์', desc: 'ระเบิดเหรียญดูดแต้มรอบๆ เข้าหาตัวเรา' },
    lifebell: { a: 'buzzer', b: 'hp', e: '💗', name: 'กริ่งเติมพลัง', desc: 'ศัตรูทุกตัวที่โดนคลื่นกริ่ง ฟื้นเลือดให้เรา 1' },
    quake: { a: 'knight', b: 'area', e: '🌋', name: 'ม้าศึกสะเทือนโต๊ะ', desc: 'อัศวินลงพื้นแล้วเกิดคลื่นกระแทกวงกว้าง' },
    butter: { a: 'popcorn', b: 'cooldown', e: '🧈', name: 'ป๊อปคอร์นเนยเยิ้ม', desc: 'ป๊อปคอร์นที่แตกทิ้งเนยลื่น ศัตรูเดินช้า 2 วิ' },
    casino: { a: 'dice', b: 'coin', e: '🎰', name: 'คาสิโนแตก', desc: 'ทุก 7 วิ ลูกเต๋ายักษ์ตกถล่มรอบตัว' },
    rulebell: { a: 'books', b: 'buzzer', e: '🤫', name: 'ห้ามส่งเสียง!', desc: 'คลื่นกริ่งทิ้งหน้ากฎไว้ที่ปลายคลื่น' },
  };

  // mini missions: n = a + b·minutes for the counted ones, t = seconds to finish
  GS.MISSIONS = {
    kills: { e: '⚔️', name: 'ล่าให้ไว', t: 20, n: [35, 14] },
    gems: { e: '💎', name: 'เก็บแต้มรัวๆ', t: 20, n: [25, 9] },
    nohit: { e: '🛡️', name: 'ไม่โดนสักที', t: 15 },
    move: { e: '🏃', name: 'ห้ามหยุดเดิน', t: 20, still: 1 },
  };

  // labels for the numbers shown on level-up cards; fmt: int | sec | pct (0.4 → 40%) | x (×3); hide: not worth showing
  GS.STAT_LABELS = {
    dmg: ['ดาเมจ', 'int'], count: ['จำนวน', 'x'], cd: ['คูลดาวน์', 'sec'], tick: ['จังหวะ', 'sec'], bounce: ['เด้ง', 'int'], pierce: ['ทะลุ', 'int'],
    radius: ['วง', 'int'], slow: ['ทำให้ช้า', 'pct'], dur: ['นาน', 'sec'], stun: ['หยุดนิ่ง', 'sec'], boom: ['โอกาสระเบิด', 'pct'], boomR: ['วงระเบิด', 'int'],
    push: ['แรงผลัก', 'int'], rings: ['คลื่น', 'x'], spread: ['มุมกว้าง', 'deg'], reach: ['ระยะ', 'int'], speed: ['ความเร็ว', 'int', 'hide'], life: ['', 'sec', 'hide'],
    maxHp: ['เลือดสูงสุด', 'int'], pspeed: ['เดินเร็ว', 'int'], magnet: ['ระยะดูดแต้ม', 'int'], crit: ['คริ', 'pct'], cdX: ['คูลดาวน์อาวุธ', 'pctx'], areaX: ['วงอาวุธ', 'pctx'],
  };

  GS.PASSIVES = {
    hp: { e: '🧃', name: 'น้ำหวานเติมพลัง', desc: 'เลือดสูงสุด +20%', mods: { hpX: 0.2 } },
    speed: { e: '👟', name: 'รองเท้าวิ่ง', desc: 'เดินเร็วขึ้น 8%', mods: { speedX: 0.08 } },
    magnet: { e: '🧲', name: 'แม่เหล็ก', desc: 'ดูดแต้มได้ไกลขึ้น 30%', mods: { magnetX: 0.3 } },
    crit: { e: '🍀', name: 'ใบโคลเวอร์', desc: 'คริติคอล +6%', mods: { crit: 0.06 } },
    cooldown: { e: '⏱️', name: 'นาฬิกาจับเวลา', desc: 'อาวุธพร้อมเร็วขึ้น 7%', mods: { cdX: -0.07 } },
    area: { e: '📏', name: 'ไม้บรรทัด', desc: 'ระยะและวงอาวุธ +10%', mods: { areaX: 0.1 } },
  };

  // ai: chase | dash | zigzag | split | bomb | ranged | caster
  GS.ENEMIES = {
    pawn: { name: 'เบี้ยเดินแถว', hp: 16, speed: 62, dmg: 6, r: 12, xp: 1, ai: 'chase' },
    card: { name: 'ไพ่บินได้', hp: 13, speed: 100, dmg: 5, r: 11, xp: 1, ai: 'zigzag' },
    die: { name: 'ลูกเต๋ากลิ้ง', hp: 22, speed: 45, dmg: 9, r: 13, xp: 2, ai: 'dash', dashSpeed: 230, dashEvery: 2.5, dashFor: 0.5 },
    jigsaw: { name: 'จิ๊กซอว์', hp: 30, speed: 50, dmg: 8, r: 14, xp: 2, ai: 'split', splitInto: 'piece', splitCount: 2 },
    piece: { name: 'เศษจิ๊กซอว์', hp: 9, speed: 78, dmg: 4, r: 8, xp: 1, ai: 'chase' },
    timer: { name: 'นาฬิกาจับเวลา', hp: 18, speed: 62, dmg: 0, r: 12, xp: 2, ai: 'bomb', fuseAt: 70, fuse: 1.2, boomR: 72, boomDmg: 14 },
    token: { name: 'กองโทเค็น', hp: 90, speed: 35, dmg: 12, r: 20, xp: 8, ai: 'chase', heavy: true },
    wizard: { name: 'หมากพ่อมด', hp: 34, speed: 45, dmg: 6, r: 13, xp: 4, ai: 'caster', keep: 250, castEvery: 3.4, warn: 0.9, boltR: 44, boltDmg: 18 },
    sheet: { name: 'สมุดจดแต้ม', hp: 25, speed: 50, dmg: 6, r: 13, xp: 3, ai: 'ranged', keep: 210, shootEvery: 2.2, shotSpeed: 180, shotDmg: 6 },
  };

  // the first 10 minutes, one entry per minute (rate glides from one minute to the next); afterwards the last 4 minutes' mixes loop
  GS.TIMELINE = [
    { rate: 2.0, mix: { pawn: 0.8, card: 0.2 } },
    { rate: 2.6, mix: { pawn: 0.6, card: 0.2, die: 0.2 }, event: 'swarm' },
    { rate: 3.2, mix: { pawn: 0.5, card: 0.2, die: 0.15, jigsaw: 0.15 }, event: 'ring' },
    { rate: 3.7, mix: { pawn: 0.45, card: 0.15, die: 0.15, jigsaw: 0.15, timer: 0.1, wizard: 0.03 } },
    { rate: 4.1, mix: { pawn: 0.42, card: 0.15, die: 0.15, jigsaw: 0.12, timer: 0.1, sheet: 0.06, wizard: 0.035 } },
    { rate: 4.4, mix: { pawn: 0.4, card: 0.15, die: 0.15, jigsaw: 0.1, timer: 0.1, sheet: 0.1, wizard: 0.04 }, event: 'ring' },
    { rate: 4.7, mix: { pawn: 0.35, card: 0.15, die: 0.12, jigsaw: 0.12, timer: 0.1, sheet: 0.08, token: 0.08, wizard: 0.04 } },
    { rate: 5.3, mix: { pawn: 0.3, card: 0.2, die: 0.12, jigsaw: 0.12, timer: 0.1, sheet: 0.08, token: 0.08, wizard: 0.04 } },
    { rate: 5.9, mix: { pawn: 0.3, card: 0.15, die: 0.12, jigsaw: 0.12, timer: 0.12, sheet: 0.1, token: 0.09, wizard: 0.04 }, event: 'swarm' },
    { rate: 6.5, mix: { pawn: 0.28, card: 0.15, die: 0.12, jigsaw: 0.12, timer: 0.12, sheet: 0.1, token: 0.11, wizard: 0.04 } },
  ];

  GS.HOUSE_RULES = {
    mirror: { e: '🔄', name: 'กฎกลับหัว', desc: 'บังคับกลับด้าน ซ้ายเป็นขวา บนเป็นล่าง', risk: 3 },
    nostand: { e: '🚶', name: 'ห้ามยืนนิ่ง', desc: 'ยืนเฉยๆ จะโดนหักเลือด', risk: 2 },
    double: { e: '✌️', name: 'ดับเบิ้ล', desc: 'ศัตรูมาเป็นสองเท่า แต่ XP ก็สองเท่า', risk: 1 },
    tiny: { e: '🤏', name: 'ตัวจิ๋ว', desc: 'ทุกคนตัวเล็กลง หลบง่ายขึ้น', risk: 0 },
    shy: { e: '🙈', name: 'แต้มขี้อาย', desc: 'แต้มวิ่งหนี ต้องไล่เก็บเอง', risk: 1 },
    critonly: { e: '💥', name: 'คริเท่านั้น', desc: 'ตีปกติแทบไม่เข้า แต่คริบ่อยขึ้นมาก', risk: 2 },
    dark: { e: '🌑', name: 'ปิดไฟ', desc: 'มืดทั้งห้อง เห็นแค่รอบตัว', risk: 3 },
    speedy: { e: '💨', name: 'เร่งสปีด', desc: 'ทุกอย่างเร็วขึ้น รวมถึงเราด้วย', risk: 2 },
  };

  // table buddies: any pair works; these pairs also get a named combo (first draft, edit freely)
  GS.DUOS = [
    { pair: ['mild', 'yok'], name: 'จับจังหวะเสี่ยงดวง', desc: 'คริ +5% อาวุธพร้อมเร็วขึ้น 5%', mods: { crit: 0.05, cdX: -0.05 } },
    { pair: ['junior', 'non'], name: 'กฎกับบลัฟ', desc: 'หลบ +5% XP +5%', mods: { dodge: 0.05, xpX: 0.05 } },
    { pair: ['mild', 'nai'], name: 'บุกไวไม่รอใคร', desc: 'เดินเร็ว +8% เลือด +10%', mods: { speedX: 0.08, hpX: 0.1 } },
    { pair: ['non', 'yok'], name: 'หน้าตายใจดวง', desc: 'คริ +5% หลบ +5%', mods: { crit: 0.05, dodge: 0.05 } },
    { pair: ['junior', 'nai'], name: 'อ่านกฎแล้วลุย', desc: 'ระยะอาวุธ +10% เลือด +10%', mods: { areaX: 0.1, hpX: 0.1 } },
  ];

  GS.BOSSES = [
    { id: 'mimic', name: 'กล่องเกมกินคน', hp: 2900, speed: 46, dmg: 24, r: 46, xp: 60 },
    { id: 'keeper', name: 'ผู้คุมกฎ', hp: 4200, speed: 66, dmg: 21, r: 40, xp: 80 },
    { id: 'dragon', name: 'มังกรลูกเต๋า', hp: 5200, speed: 102, dmg: 21, r: 22, xp: 100, segments: 8 },
  ];

  GS.FATE = [
    { e: '⚀', name: 'ฟื้นเลือด 35%' },
    { e: '⚁', name: 'ฝนลูกเต๋าถล่ม' },
    { e: '⚂', name: 'ดูดแต้มทั้งจอ' },
    { e: '⚃', name: 'อมตะ 3 วิ' },
    { e: '⚄', name: 'ระเบิดทั้งจอ' },
    { e: '⚅', name: 'แจ็คพอต! ได้ทุกอย่าง' },
  ];
})(window.GS);
