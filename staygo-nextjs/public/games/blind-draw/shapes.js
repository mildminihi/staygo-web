/* ปิดไฟวาด! — the reference pictures, the scoring, and drawing helpers shared by solo and party mode. */
(() => {
  'use strict';

  /* ---------- reference drawings, in a 100 x 100 box ---------- */
  const rad = (d) => (d * Math.PI) / 180;
  const arc = (cx, cy, r, a0, a1, ry = r) => {
    const n = Math.max(8, Math.round(Math.abs(a1 - a0) / 7)), out = [];
    for (let i = 0; i <= n; i++) { const a = rad(a0 + ((a1 - a0) * i) / n); out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]); }
    return out;
  };
  const circle = (cx, cy, r) => arc(cx, cy, r, 0, 360);
  const ellipse = (cx, cy, rx, ry) => arc(cx, cy, rx, 0, 360, ry);
  const line = (x1, y1, x2, y2) => [[x1, y1], [x2, y2]];
  const poly = (pts, closed = true) => (closed ? [...pts, pts[0]] : pts);
  const rect = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  const star = (cx, cy, R, r) => poly(Array.from({ length: 10 }, (_, i) => { const a = rad(-90 + i * 36), k = i % 2 ? r : R; return [cx + Math.cos(a) * k, cy + Math.sin(a) * k]; }));
  const heart = (cx, cy, s) => {
    const out = [];
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      out.push([cx + 16 * Math.sin(t) ** 3 * s, cy - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s]);
    }
    return out;
  };
  const wave = (x, y0, y1, amp) => { const out = []; for (let i = 0; i <= 12; i++) { const y = y0 + ((y1 - y0) * i) / 12; out.push([x + Math.sin(i / 2) * amp, y]); } return out; };
  const meeple = (cx, cy, s) => [
    circle(cx, cy - 0.5 * s, 0.27 * s),
    [[-0.17, -0.27], [-0.72, -0.1], [-0.68, 0.12], [-0.28, 0.12], [-0.52, 0.72], [-0.14, 0.72], [0, 0.4], [0.14, 0.72], [0.52, 0.72], [0.28, 0.12], [0.68, 0.12], [0.72, -0.1], [0.17, -0.27]].map(([x, y]) => [cx + x * s, cy + y * s]),
  ];

  const SHAPES = [
    { id: 'heart', n: 'หัวใจ', lv: 1, s: [heart(50, 50, 2.3)] },
    { id: 'smile', n: 'หน้ายิ้ม', lv: 1, s: [circle(50, 50, 36), circle(37, 40, 4), circle(63, 40, 4), arc(50, 50, 22, 25, 155)] },
    { id: 'star', n: 'ดาว', lv: 1, s: [star(50, 53, 40, 16)] },
    { id: 'sun', n: 'พระอาทิตย์', lv: 1, s: [circle(50, 50, 18), ...Array.from({ length: 8 }, (_, i) => { const a = rad(i * 45); return line(50 + Math.cos(a) * 26, 50 + Math.sin(a) * 26, 50 + Math.cos(a) * 40, 50 + Math.sin(a) * 40); })] },
    // bushy canopy (three bumps) flowing into the trunk, all one outline
    { id: 'tree', n: 'ต้นไม้', lv: 1, s: [[...arc(33, 46, 15, 100, 250), ...arc(50, 32, 19, 200, 340), ...arc(67, 46, 15, 290, 440), [56, 61], [56, 90], [44, 90], [44, 61], [30.4, 60.8]]] },
    { id: 'house', n: 'บ้าน', lv: 2, s: [rect(22, 46, 56, 40), poly([[14, 50], [50, 14], [86, 50]], false), rect(43, 63, 14, 23)] },
    { id: 'fish', n: 'ปลา', lv: 2, s: [ellipse(44, 50, 30, 18), poly([[73, 50], [90, 35], [90, 65]]), circle(30, 45, 3)] },
    { id: 'die', n: 'ลูกเต๋า', lv: 2, s: [rect(18, 18, 64, 64), circle(34, 34, 5), circle(66, 34, 5), circle(50, 50, 5), circle(34, 66, 5), circle(66, 66, 5)] },
    { id: 'mug', n: 'แก้วกาแฟ', lv: 2, s: [rect(22, 38, 42, 46), arc(64, 61, 13, -90, 90), wave(35, 30, 12, 3), wave(50, 30, 12, 3)] },
    { id: 'umbrella', n: 'ร่ม', lv: 2, s: [arc(50, 50, 38, 180, 360), line(12, 50, 88, 50), line(50, 50, 50, 82), arc(43, 82, 7, 0, 180)] },
    { id: 'meeple', n: 'มีเพิล', lv: 2, s: meeple(50, 56, 46) },
    { id: 'cat', n: 'หน้าแมว', lv: 3, s: [circle(50, 56, 30), poly([[27, 42], [28, 14], [45, 29]], false), poly([[55, 29], [72, 14], [73, 42]], false), circle(40, 52, 3), circle(60, 52, 3), line(18, 62, 38, 64), line(18, 70, 38, 68), line(82, 62, 62, 64), line(82, 70, 62, 68)] },
    { id: 'car', n: 'รถยนต์', lv: 3, s: [poly([[10, 62], [10, 50], [28, 47], [38, 33], [64, 33], [76, 47], [90, 50], [90, 62]]), circle(30, 64, 9), circle(70, 64, 9)] },
    { id: 'bike', n: 'จักรยาน', lv: 3, s: [circle(25, 64, 16), circle(75, 64, 16), poly([[25, 64], [42, 40], [66, 40], [75, 64]], false), poly([[42, 40], [52, 64], [66, 40]], false), line(52, 64, 25, 64), line(42, 40, 40, 30), line(34, 30, 46, 30), line(66, 40, 63, 28), line(58, 28, 68, 28)] },
    // added in the second batch
    { id: 'moon', n: 'พระจันทร์เสี้ยว', lv: 1, s: [[...arc(50, 50, 36, 70, 290), ...arc(75, 50, 36.1, 249.4, 110.6)]] },
    { id: 'cloud', n: 'ก้อนเมฆ', lv: 1, s: [[...arc(28, 60, 14, 90, 250), ...arc(46, 45, 18, 200, 330), ...arc(68, 48, 14, 230, 360), ...arc(76, 62, 12, 290, 450), [28, 74]]] },
    { id: 'bolt', n: 'สายฟ้า', lv: 1, s: [poly([[58, 8], [28, 54], [48, 54], [38, 92], [74, 40], [53, 40], [66, 8]])] },
    { id: 'balloon', n: 'ลูกโป่ง', lv: 1, s: [ellipse(50, 36, 24, 28), poly([[46, 68], [54, 68], [50, 64]]), wave(50, 69, 94, 3)] },
    { id: 'icecream', n: 'ไอศกรีม', lv: 1, s: [poly([[30, 48], [50, 92], [70, 48]], false), arc(50, 48, 21, 180, 360), line(29, 48, 71, 48)] },
    { id: 'apple', n: 'แอปเปิ้ล', lv: 1, s: [[...arc(38, 58, 22, 300, 60), ...arc(62, 58, 22, 120, -120)], line(50, 40, 54, 22), poly([[54, 28], [66, 18], [74, 22], [62, 32]])] },
    { id: 'flower', n: 'ดอกไม้', lv: 2, s: [circle(50, 34, 8), ...Array.from({ length: 5 }, (_, i) => { const a = rad(-90 + i * 72); return circle(50 + Math.cos(a) * 16, 34 + Math.sin(a) * 16, 9); }), line(50, 52, 50, 92), poly([[50, 76], [64, 64], [72, 68], [56, 80]])] },
    { id: 'mushroom', n: 'เห็ด', lv: 2, s: [arc(50, 52, 36, 180, 360), line(14, 52, 86, 52), poly([[38, 52], [36, 86], [64, 86], [62, 52]], false), circle(36, 38, 5), circle(60, 30, 6)] },
    { id: 'rocket', n: 'จรวด', lv: 2, s: [poly([[50, 8], [64, 28], [64, 72], [36, 72], [36, 28]]), circle(50, 40, 7), poly([[36, 56], [24, 78], [36, 72]], false), poly([[64, 56], [76, 78], [64, 72]], false), poly([[42, 72], [50, 92], [58, 72]], false)] },
    { id: 'key', n: 'กุญแจ', lv: 2, s: [circle(26, 50, 14), line(40, 50, 90, 50), line(78, 50, 78, 63), line(88, 50, 88, 60)] },
    { id: 'glasses', n: 'แว่นตา', lv: 2, s: [circle(29, 52, 15), circle(71, 52, 15), arc(50, 54, 7, 200, 340), line(14, 50, 6, 40), line(86, 50, 94, 40)] },
    { id: 'card', n: 'ไพ่', lv: 2, s: [rect(26, 12, 48, 76), heart(50, 50, 1.1), heart(34, 22, 0.35), heart(66, 78, 0.35)] },
    { id: 'boat', n: 'เรือใบ', lv: 2, s: [poly([[12, 68], [88, 68], [76, 84], [24, 84]]), line(50, 68, 50, 10), poly([[48, 14], [48, 62], [18, 62]]), poly([[54, 22], [54, 62], [78, 62]])] },
    { id: 'trophy', n: 'ถ้วยรางวัล', lv: 2, s: [line(28, 16, 72, 16), arc(50, 16, 22, 0, 180), arc(28, 26, 9, 90, 270), arc(72, 26, 9, -90, 90), poly([[46, 38], [46, 62], [54, 62], [54, 38]], false), rect(32, 62, 36, 12)] },
    { id: 'butterfly', n: 'ผีเสื้อ', lv: 3, s: [line(50, 30, 50, 78), ellipse(33, 40, 17, 14), ellipse(67, 40, 17, 14), ellipse(36, 64, 13, 11), ellipse(64, 64, 13, 11), line(48, 30, 41, 16), line(52, 30, 59, 16)] },
    { id: 'snail', n: 'หอยทาก', lv: 3, s: [Array.from({ length: 81 }, (_, i) => { const t = (i / 80) * Math.PI * 5, r = 2 + (26 * i) / 80; return [56 + Math.cos(t) * r, 52 + Math.sin(t) * r]; }), line(12, 82, 88, 82), poly([[14, 82], [14, 66], [24, 64], [30, 80]], false), line(16, 66, 12, 52), line(22, 65, 26, 52)] },
    { id: 'guitar', n: 'กีตาร์', lv: 3, s: [[...arc(50, 46, 13, 134.3, 405.7), ...arc(50, 72, 19, 298.5, 601.5)], circle(50, 66, 6), poly([[46, 34], [46, 6], [54, 6], [54, 34]], false), line(42, 84, 58, 84)] },
    { id: 'turtle', n: 'เต่า', lv: 3, s: [arc(48, 62, 30, 180, 360), line(18, 62, 78, 62), circle(85, 57, 7), line(30, 62, 26, 74), line(66, 62, 70, 74), line(18, 62, 10, 66), poly([[36, 62], [42, 44], [54, 44], [60, 62]], false)] },
    { id: 'owl', n: 'นกฮูก', lv: 3, s: [ellipse(50, 58, 28, 34), circle(39, 46, 9), circle(61, 46, 9), circle(39, 46, 2.5), circle(61, 46, 2.5), poly([[46, 56], [54, 56], [50, 64]]), poly([[25, 34], [28, 18], [38, 27]], false), poly([[62, 27], [72, 18], [75, 34]], false)] },
    { id: 'plane', n: 'เครื่องบิน', lv: 3, s: [ellipse(50, 50, 7, 40), poly([[43, 42], [8, 56], [8, 62], [43, 56]], false), poly([[57, 42], [92, 56], [92, 62], [57, 56]], false), poly([[46, 82], [34, 90], [66, 90], [54, 82]], false)] },
  ];
  const LV_NAME = ['', 'ง่าย', 'กลาง', 'ยาก'];

  /* ---------- scoring ---------- */
  // Both drawings are rasterised onto an N x N grid; a chamfer distance transform then says, for every
  // inked cell, how far it is from the other drawing's nearest line.
  const N = 80, CELL = 100 / N, LW = 2;
  let FULL = 1, ZERO = 4;        // units: within FULL of a line = full credit, fading to nothing at ZERO
  let INK_MAX = 1.4;             // more ink than 1.4x the original starts to cost you (no scribbling the whole box)
  const grid = document.createElement('canvas');
  grid.width = grid.height = N;
  const gx = grid.getContext('2d', { willReadFrequently: true });

  function raster(strokes, tf) {
    gx.setTransform(1, 0, 0, 1, 0, 0);
    gx.clearRect(0, 0, N, N);
    gx.setTransform(N / 100, 0, 0, N / 100, 0, 0);
    gx.lineWidth = LW; gx.lineCap = 'round'; gx.lineJoin = 'round'; gx.strokeStyle = '#000'; gx.fillStyle = '#000';
    for (const s of strokes) {
      const pts = tf ? s.map(tf) : s;
      if (pts.length === 1) { gx.beginPath(); gx.arc(pts[0][0], pts[0][1], LW / 2, 0, Math.PI * 2); gx.fill(); continue; }
      gx.beginPath(); gx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) gx.lineTo(pts[i][0], pts[i][1]);
      gx.stroke();
    }
    const d = gx.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] > 60 ? 1 : 0;
    return out;
  }
  // two-pass 3-4 chamfer distance, returned in units
  function distMap(a) {
    const BIG = 1e6, d = new Float32Array(N * N);
    for (let i = 0; i < d.length; i++) d[i] = a[i] ? 0 : BIG;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 3);
      if (y > 0) { v = Math.min(v, d[i - N] + 3); if (x > 0) v = Math.min(v, d[i - N - 1] + 4); if (x < N - 1) v = Math.min(v, d[i - N + 1] + 4); }
      d[i] = v;
    }
    for (let y = N - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) {
      const i = y * N + x; let v = d[i];
      if (x < N - 1) v = Math.min(v, d[i + 1] + 3);
      if (y < N - 1) { v = Math.min(v, d[i + N] + 3); if (x < N - 1) v = Math.min(v, d[i + N + 1] + 4); if (x > 0) v = Math.min(v, d[i + N - 1] + 4); }
      d[i] = v;
    }
    for (let i = 0; i < d.length; i++) d[i] = (d[i] / 3) * CELL;
    return d;
  }
  const credit = (dist) => (dist <= FULL ? 1 : dist >= ZERO ? 0 : 1 - (dist - FULL) / (ZERO - FULL));
  function bbox(strokes) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }
  const inkLength = (strokes, tf) => strokes.reduce((a, s0) => {
    const s = tf ? s0.map(tf) : s0;
    return a + s.slice(1).reduce((b, p, i) => b + Math.hypot(p[0] - s[i][0], p[1] - s[i][1]), 0);
  }, 0);
  const refCache = new Map();
  function refData(shape) {
    let r = refCache.get(shape.id);
    if (!r) {
      const R = raster(shape.s), idx = [];
      R.forEach((v, i) => { if (v) idx.push(i); });
      r = { R, idx, dR: distMap(R), box: bbox(shape.s), len: inkLength(shape.s) };
      refCache.set(shape.id, r);
    }
    return r;
  }

  // Fit the drawing's box onto the reference's box (blind drawings are usually off in size and position,
  // and that's not what we're judging), try a few nudges around it, and keep the best.
  function scoreDrawing(shape, strokes) {
    const ref = refData(shape);
    if (!strokes.length || inkLength(strokes) < 20) return { pct: 0, prec: 0, rec: 0, f1: 0, tf: null, dR: ref.dR };
    const pb = bbox(strokes);
    let sx = ref.box.w / Math.max(pb.w, 4), sy = ref.box.h / Math.max(pb.h, 4);
    const g = Math.sqrt(sx * sy), MAXR = 1.5;
    if (sx / sy > MAXR) { sx = g * Math.sqrt(MAXR); sy = g / Math.sqrt(MAXR); }
    if (sy / sx > MAXR) { sy = g * Math.sqrt(MAXR); sx = g / Math.sqrt(MAXR); }
    let best = null;
    for (const m of [0.9, 1, 1.1]) for (const dx of [-4, 0, 4]) for (const dy of [-4, 0, 4]) {
      const tf = ([x, y]) => [(x - pb.cx) * sx * m + ref.box.cx + dx, (y - pb.cy) * sy * m + ref.box.cy + dy];
      const P = raster(strokes, tf), dP = distMap(P);
      let pn = 0, ps = 0, rs = 0;
      for (let i = 0; i < P.length; i++) if (P[i]) { pn++; ps += credit(ref.dR[i]); }
      for (const i of ref.idx) rs += credit(dP[i]);
      const prec = pn ? ps / pn : 0, rec = ref.idx.length ? rs / ref.idx.length : 0;
      const ink = Math.min(1, (INK_MAX * ref.len) / Math.max(1, inkLength(strokes, tf)));
      const f1 = (prec + rec ? (2 * prec * rec) / (prec + rec) : 0) * ink;
      if (!best || f1 > best.f1) best = { f1, prec, rec, ink, tf, dR: ref.dR };
    }
    best.pct = displayPct(best.f1);
    return best;
  }
  // calibrated on simulated blind drawings: tidy ≈ 85-90%, wobbly ≈ 70%, way off ≈ 40%, wrong picture ≈ 35%, scribbles ≈ 10%
  const displayPct = (f1) => Math.round(100 * Math.min(1, Math.max(0, (f1 - 0.2) / 0.6)));
  const nearRef = (dR, x, y) => {
    const X = Math.floor(x / CELL), Y = Math.floor(y / CELL);
    return X >= 0 && Y >= 0 && X < N && Y < N && dR[Y * N + X] <= FULL + 1.5;
  };

  const RANKS = [[0, 'ปิกัสโซ่ยุคแรก'], [20, 'ศิลปินแนวนามธรรม'], [35, 'พอดูออกถ้าตั้งใจดู'], [50, 'มือนิ่งใช้ได้'], [65, 'ตาที่สาม'], [80, 'เปิดไฟแอบดูหรือเปล่า?!']];
  const rankOf = (p) => RANKS.reduce((a, [min, n]) => (p >= min ? n : a), RANKS[0][1]);

  /* ---------- drawing helpers shared by solo and party ---------- */
  function strokePath(c, strokes, tf) {
    c.beginPath();
    for (const s of strokes) {
      const pts = tf ? s.map(tf) : s;
      if (!pts.length) continue;
      c.moveTo(pts[0][0], pts[0][1]);
      if (pts.length === 1) c.lineTo(pts[0][0] + 0.01, pts[0][1]);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    }
  }
  // draws in 100-unit space: set the canvas transform before calling
  function drawShape(c, shape, color = '#231f20', lw = 2.4) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = color; c.lineWidth = lw;
    strokePath(c, shape.s); c.stroke();
  }
  // your drawing sliding (ease 0 → 1) from where you drew it onto the original, coloured green/red once it lands
  function drawCompare(c, shape, strokes, r, ease = 1, lw = 2.2) {
    c.lineCap = 'round'; c.lineJoin = 'round';
    const cmp = r && r.tf;
    if (cmp) {
      c.globalAlpha = ease;
      c.strokeStyle = 'rgba(26,155,240,0.35)'; c.lineWidth = lw * 2.3;
      strokePath(c, shape.s); c.stroke();
      c.globalAlpha = 1;
    }
    const tf = cmp ? (p) => { const q = r.tf(p); return [p[0] + (q[0] - p[0]) * ease, p[1] + (q[1] - p[1]) * ease]; } : null;
    c.lineWidth = lw;
    for (const s of strokes) {
      const pts = tf ? s.map(tf) : s;
      if (!cmp || ease < 1) { c.strokeStyle = '#231f20'; strokePath(c, [pts]); c.stroke(); continue; }
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[i];
        c.strokeStyle = nearRef(r.dR, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) ? '#16a34a' : '#e8202a';
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] + (i ? 0 : 0.01), b[1]); c.stroke();
      }
    }
  }

  // compact text form for sending a drawing over the network: tenths of a unit, "x,y,x,y|x,y,..."
  function encodeStrokes(strokes, maxPts = 1500) {
    let out = [], total = 0;
    for (const s of strokes) {
      const kept = [];
      for (const p of s) {
        const q = kept[kept.length - 1];
        if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.8) continue;
        kept.push(p);
      }
      if (s.length && kept[kept.length - 1] !== s[s.length - 1]) kept.push(s[s.length - 1]);
      total += kept.length;
      if (total > maxPts) break;
      out.push(kept.map(([x, y]) => `${Math.round(Math.max(-50, Math.min(150, x)) * 10)},${Math.round(Math.max(-50, Math.min(150, y)) * 10)}`).join(','));
    }
    return out.join('|');
  }
  function decodeStrokes(str) {
    if (!str || typeof str !== 'string') return [];
    return str.split('|').map((s) => {
      const n = s.split(',').map(Number), pts = [];
      for (let i = 0; i + 1 < n.length; i += 2) if (Number.isFinite(n[i]) && Number.isFinite(n[i + 1])) pts.push([n[i] / 10, n[i + 1] / 10]);
      return pts;
    }).filter((s) => s.length);
  }

  /** Picks n pictures for a game, easy first: 2 easy, 2 medium, 1 hard for five rounds. */
  function pickSet(n = 5, avoid = []) {
    const plan = n === 5 ? [1, 1, 2, 2, 3] : Array.from({ length: n }, (_, i) => Math.min(3, 1 + Math.floor((i * 3) / n)));
    const used = new Set(), skip = new Set(avoid);
    return plan.map((lv) => {
      let pool = SHAPES.filter((s) => s.lv === lv && !used.has(s.id) && !skip.has(s.id));
      if (!pool.length) pool = SHAPES.filter((s) => s.lv === lv && !used.has(s.id));
      const s = pool[Math.floor(Math.random() * pool.length)];
      used.add(s.id);
      return s.id;
    });
  }
  const shapeById = (id) => SHAPES.find((s) => s.id === id);

  window.BD = {
    SHAPES, LV_NAME, shapeById, pickSet, scoreDrawing, displayPct, rankOf,
    strokePath, drawShape, drawCompare, encodeStrokes, decodeStrokes,
    tune: (f, z, ink) => { FULL = f; ZERO = z; INK_MAX = ink; refCache.clear(); },
  };
})();
