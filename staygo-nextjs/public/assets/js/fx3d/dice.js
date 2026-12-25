// 3D dice. The whole throw is simulated before it is shown (small rigid-body solver: dice corners against
// the table, dice against each other as balls). We then know which face ends up on top, and turn the die's
// numbering by one of its own symmetries so that face carries the result the page already picked.
//
//   const dice = createDice(host);
//   dice.show([{ faces: 6 }, { faces: 20 }]);              dice resting on the table
//   await dice.roll([{ faces: 6, result: 4 }, ...]);       throw them; resolves when they have landed
import { THREE, Stage, plastic, outline, drawTexture, fitFont, INK, clamp01, smooth, easeBack, lerp, can3D, fontsReady } from "./core.js";

const { Vector3: V3, Quaternion: Q } = THREE;
const UP = new V3(0, 1, 0);
const PHI = (1 + Math.sqrt(5)) / 2;
export const MAX_DICE = 30;
export { can3D, fontsReady };

// ---------------------------------------------------------------- shapes
const cyc = (a, b, c) => [[a, b, c], [c, a, b], [b, c, a]];
const signs = (f) => [1, -1].flatMap((s) => [1, -1].flatMap((t) => f(s, t)));
const VERTS = {
  4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: [1, -1].flatMap((x) => signs((y, z) => [[x, y, z]])),
  8: [1, -1].flatMap((s) => cyc(s, 0, 0)),
  10: [[0, 1, 0], [0, -1, 0], ...Array.from({ length: 10 }, (_, i) => [Math.cos((i * Math.PI) / 5), i % 2 ? -0.10557 : 0.10557, Math.sin((i * Math.PI) / 5)])],
  12: [...[1, -1].flatMap((x) => signs((y, z) => [[x, y, z]])), ...signs((s, t) => cyc(0, s / PHI, t * PHI))],
  20: signs((s, t) => cyc(0, s, t * PHI)),
};
const RADIUS = { 4: 1.25, 6: 1.08, 8: 1.12, 10: 1.12, 12: 1.12, 20: 1.18 };
const LABEL = { 4: 0.5, 6: 1.08, 8: 0.74, 10: 0.66, 12: 0.72, 20: 0.52 };
const STYLE = {
  4: ["#22b573", "#fff"], 6: ["#fffdf6", INK], 8: ["#1a9bf0", "#fff"], 10: ["#7b4fd6", "#fff"],
  12: ["#ff8a1f", INK], 20: ["#e8202a", "#fff"], other: ["#ffc21a", INK],
};

const shapes = {};
function shape(k) {
  if (shapes[k]) return shapes[k];
  const R = RADIUS[k];
  const verts = VERTS[k].map((v) => new V3(...v));
  const len = verts[0].length();
  verts.forEach((v) => v.multiplyScalar(R / len));
  // faces: every plane through 3 corners with all the others on one side
  const faces = [];
  const n = new V3(), a = new V3(), b = new V3();
  for (let i = 0; i < verts.length; i++)
    for (let j = i + 1; j < verts.length; j++)
      for (let l = j + 1; l < verts.length; l++) {
        n.crossVectors(a.subVectors(verts[j], verts[i]), b.subVectors(verts[l], verts[i])).normalize();
        if (n.dot(verts[i]) < 0) n.negate();
        const d = n.dot(verts[i]);
        if (d < 0.05 || verts.some((v) => n.dot(v) > d + 1e-3) || faces.some((f) => f.n.dot(n) > 0.999)) continue;
        const idx = verts.map((v, x) => (Math.abs(n.dot(v) - d) < 2e-3 ? x : -1)).filter((x) => x >= 0);
        const c = idx.reduce((s, x) => s.add(verts[x]), new V3()).divideScalar(idx.length);
        const ax = verts[idx[0]].clone().sub(c).normalize();
        const ay = new V3().crossVectors(n, ax);
        const ang = (x) => Math.atan2(a.subVectors(verts[x], c).dot(ay), a.dot(ax));
        idx.sort((p, q) => ang(p) - ang(q));
        faces.push({ n: n.clone(), d, c, idx });
      }
  for (const f of faces) {
    // "up" on a face: a corner, except the cube (an edge) and the d10 (the pole end of the kite)
    const first = k === 10 ? f.idx.find((x) => x < 2) : f.idx[0];
    const top = verts[first].clone();
    if (k === 6) top.add(verts[f.idx[1]]).multiplyScalar(0.5);
    f.up = top.sub(f.c).normalize();
  }
  // numbering: opposite faces add up to k + 1, like real dice (a d4 is read from its top corner instead)
  const value = Array(faces.length).fill(0);
  if (k !== 4) {
    let next = 1;
    faces.forEach((f, i) => {
      if (value[i]) return;
      const o = faces.findIndex((g) => g.n.dot(f.n) < -0.999);
      const flip = next % 2 === 0;
      value[i] = flip ? k + 1 - next : next;
      value[o] = flip ? next : k + 1 - next;
      next++;
    });
  } else faces.forEach((f, i) => (value[i] = verts.findIndex((_, x) => !f.idx.includes(x)) + 1));
  return (shapes[k] = { k, R, verts, faces, value, inner: faces[0].d, geo: k === 6 ? roundedCube(R / Math.sqrt(3)) : flatGeo(verts, faces) });
}
function flatGeo(verts, faces) {
  const pos = [];
  for (const f of faces) for (let i = 1; i < f.idx.length - 1; i++) for (const x of [f.idx[0], f.idx[i], f.idx[i + 1]]) pos.push(...verts[x].toArray());
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function roundedCube(h, r = h * 0.24) {
  const g = new THREE.BoxGeometry(2 * h, 2 * h, 2 * h, 14, 14, 14);
  const p = g.attributes.position, nn = g.attributes.normal;
  const v = new V3(), c = new V3();
  const lim = h - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // spread the segments so the corners get enough of them
    v.set(...v.toArray().map((x) => Math.sign(x) * h * Math.pow(Math.abs(x) / h, 0.7)));
    c.set(...v.toArray().map((x) => Math.max(-lim, Math.min(lim, x))));
    v.sub(c).normalize();
    nn.setXYZ(i, v.x, v.y, v.z);
    c.addScaledVector(v, r);
    p.setXYZ(i, c.x, c.y, c.z);
  }
  return g;
}

/** Which solid stands in for an N-sided die, and what is written on its faces. */
function solidFor(N) {
  for (const k of [6, 4, 8, 10, 12, 20]) if (k === N) return k;
  if (N < 6 && 6 % N === 0) return 6;
  if (N === 5) return 10;
  return 20; // d100 and custom dice: a d20 body carrying numbers from 1..N
}

// ---------------------------------------------------------------- labels
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const labelMats = new Map();
function labelMat(text, color, pips) {
  const key = `${text}|${color}|${pips}`;
  if (labelMats.has(key)) return labelMats.get(key);
  const map = drawTexture(128, 128, (x) => {
    x.fillStyle = color;
    if (pips) {
      if (text === 1) x.fillStyle = "#e8202a";
      for (const p of PIPS[text]) {
        x.beginPath();
        x.arc(64 + ((p % 3) - 1) * 37, 64 + (Math.floor(p / 3) - 1) * 37, text === 1 ? 21 : 14, 0, 7);
        x.fill();
      }
      return;
    }
    x.textAlign = "center";
    x.textBaseline = "alphabetic";
    const px = fitFont(x, String(text), 116, 104, "Fredoka, Kanit, sans-serif", 700);
    x.fillText(text, 64, 64 + px * 0.35);
    if (text === 6 || text === 9) x.fillRect(42, 64 + px * 0.42, 44, 8); // tell 6 and 9 apart
  });
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  labelMats.set(key, m);
  if (labelMats.size > 400) {
    const [k0, m0] = labelMats.entries().next().value;
    m0.map.dispose();
    m0.dispose();
    labelMats.delete(k0);
  }
  return m;
}
const plane = new THREE.PlaneGeometry(1, 1);
const bodyMats = {};

const basis = (n, up) => new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3().crossVectors(up, n), up, n));
const frame = (f) => basis(f.n, f.up);

function buildDie(N, result) {
  const k = solidFor(N);
  const s = shape(k);
  const [body, ink] = STYLE[N] && k === N ? STYLE[N] : STYLE.other;
  const root = new THREE.Group(); // moved by the animation
  const inner = new THREE.Group(); // turned by a symmetry so the right number is on top
  root.add(inner);
  const mesh = new THREE.Mesh(s.geo, (bodyMats[body + k] ||= plastic(body, { flatShading: k !== 6 })));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  inner.add(mesh, outline(s.geo, k === 6 ? 1.055 : 1.05));
  // the face that shows the result, in the solid's own numbering
  const even = s.faces.length % N === 0;
  const target = result ? (even ? s.value.findIndex((v) => ((v - 1) % N) + 1 === result) : Math.floor(Math.random() * k)) : Math.floor(Math.random() * k);
  const put = (text, pos, q, size) => {
    const l = new THREE.Mesh(plane, labelMat(text, ink, N === 6));
    l.name = String(text);
    l.position.copy(pos);
    l.quaternion.copy(q);
    l.scale.setScalar(size);
    inner.add(l);
  };
  s.faces.forEach((f, i) => {
    const lift = f.n.clone().multiplyScalar(0.008);
    if (k === 4) {
      for (const x of f.idx) {
        const up = s.verts[x].clone().sub(f.c);
        put(x + 1, f.c.clone().addScaledVector(up, 0.46).add(lift), basis(f.n, up.normalize()), LABEL[4]);
      }
      return;
    }
    const v = even ? ((s.value[i] - 1) % N) + 1 : i === target && result ? result : 1 + Math.floor(Math.random() * N);
    put(v, f.c.clone().add(lift), frame(f), LABEL[k] * (N > 99 ? 1.15 : 1));
  });
  return { N, k, s, root, inner, target };
}

// ---------------------------------------------------------------- physics
const G = 42;
const STEP = 1 / 120;
const rand = (a, b) => a + Math.random() * (b - a);

function simulate(dice, W, D, side) {
  const bodies = dice.map(({ s }, i) => ({
    s,
    p: new V3(-side * (W + 1.5 + Math.floor(i / 4) * 2.4), 2 + (i % 2) * 1.6 + rand(0, 0.6), ((i % 4) - Math.min(3, dice.length - 1) / 2) * Math.min(2.4, D / 2) + rand(-0.3, 0.3)),
    v: new V3(side * (W * 1.5 + 7 + Math.floor(i / 4) * 3 + rand(0, 5)), rand(-3, 2), rand(-5, 5)),
    q: new Q().random(),
    w: new V3(rand(-14, 14), rand(-10, 10), -side * rand(8, 22)),
    still: 0,
    rec: [],
  }));
  const hits = [];
  const r = new V3(), vel = new V3(), t = new V3(), imp = new V3(), dq = new Q(), d = new V3();
  const wall = (b, axis, lim, sign, time) => {
    if ((b.p[axis] - sign * lim) * sign <= 0 || b.v[axis] * sign <= 0) return;
    if (Math.abs(b.v[axis]) > 4) hits.push([time, Math.abs(b.v[axis]) * 0.5]);
    b.v[axis] *= -0.45;
  };
  let steps = 0;
  const max = 420;
  for (; steps < max; steps++) {
    const time = steps * STEP;
    for (const b of bodies) {
      b.v.y -= G * STEP;
      b.v.multiplyScalar(0.9985);
      b.w.multiplyScalar(0.996);
      const invI = 1 / (0.25 * b.s.R * b.s.R);
      let deep = 0, hard = 0;
      const pts = [];
      for (const v of b.s.verts) {
        r.copy(v).applyQuaternion(b.q);
        const y = r.y + b.p.y;
        if (y < 0.004) pts.push(r.clone()), (deep = Math.min(deep, y));
      }
      for (let it = 0; it < 5 && pts.length; it++)
        for (const c of pts) {
          vel.crossVectors(b.w, c).add(b.v);
          const vn = vel.y;
          if (vn >= 0) continue;
          if (it === 0) hard = Math.max(hard, -vn);
          const e = vn < -2.2 ? 0.34 : 0;
          const kn = 1 + (c.x * c.x + c.z * c.z) * invI;
          const jn = (-(1 + e) * vn) / kn;
          t.set(vel.x, 0, vel.z);
          const vt = t.length();
          const jt = vt > 1e-5 ? Math.min(0.42 * jn, vt / (1 + c.lengthSq() * invI)) : 0;
          imp.set(0, jn, 0);
          if (jt) imp.addScaledVector(t, -jt / vt);
          b.v.add(imp);
          b.w.addScaledVector(r.crossVectors(c, imp), invI);
        }
      if (hard > 2.5) hits.push([time, hard]);
      if (deep < 0) b.p.y -= deep * 0.7;
      if (pts.length > 2 && b.v.lengthSq() < 0.6 && b.w.lengthSq() < 1.2) {
        b.v.multiplyScalar(0.9);
        b.w.multiplyScalar(0.88);
        b.still++;
      } else b.still = 0;
      wall(b, "x", W - b.s.R, side, time);
      if (b.p.x * side > -(W - b.s.R)) wall(b, "x", W - b.s.R, -side, time);
      wall(b, "z", D - b.s.R, 1, time);
      wall(b, "z", D - b.s.R, -1, time);
    }
    for (let i = 0; i < bodies.length; i++)
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        const gap = a.s.R + b.s.R + 0.06;
        d.subVectors(b.p, a.p);
        const L = d.length();
        if (L >= gap || L < 1e-4) continue;
        d.divideScalar(L);
        const vn = t.subVectors(b.v, a.v).dot(d);
        if (vn < 0) {
          if (vn < -3) hits.push([time, -vn * 0.7]);
          a.v.addScaledVector(d, vn * 0.7);
          b.v.addScaledVector(d, -vn * 0.7);
        }
        // dice slide off each other instead of stacking
        d.y *= 0.3;
        a.p.addScaledVector(d, (L - gap) * 0.25);
        b.p.addScaledVector(d, (gap - L) * 0.25);
        a.still = b.still = 0;
      }
    for (const b of bodies) {
      b.p.addScaledVector(b.v, STEP);
      const w = b.w.length();
      if (w > 1e-5) b.q.premultiply(dq.setFromAxisAngle(t.copy(b.w).divideScalar(w), w * STEP)).normalize();
      b.rec.push(b.p.x, b.p.y, b.p.z, b.q.x, b.q.y, b.q.z, b.q.w);
    }
    if (bodies.every((b) => b.still > 10)) break;
  }
  // which face is down, and is it really lying flat?
  let bad = 0;
  for (const b of bodies) {
    let best = -2;
    b.s.faces.forEach((f, i) => {
      const y = -r.copy(f.n).applyQuaternion(b.q).y;
      if (y > best) (best = y), (b.down = i);
    });
    if (best < 0.992) bad++;
    if (Math.abs(b.p.x) > W || Math.abs(b.p.z) > D) bad += 2;
  }
  return { bodies, steps: Math.min(steps + 1, max), hits, bad };
}

// ---------------------------------------------------------------- scene
export function createDice(host, { tilt = 0.42, sound = true, minDepth = 2.35 } = {}) {
  const stage = new Stage(host, { fov: 30 });
  stage.floor(0.26);
  let dice = [];
  let W = 5, D = 3;
  let token = 0;

  function frameTable(n) {
    const asp = Math.max(0.6, stage.w / Math.max(1, stage.h));
    D = Math.max(minDepth, Math.sqrt((n * 11) / (4 * asp)));
    W = D * asp;
    if (W < 2.4) (W = 2.4), (D = W / asp);
    const cam = stage.camera;
    const dist = (D * 1.12) / Math.tan((cam.fov * Math.PI) / 360) + 1;
    const a = tilt;
    cam.position.set(0, Math.cos(a) * dist, Math.sin(a) * dist);
    cam.lookAt(0, 0.2, 0);
    stage.setShadowSize(Math.max(W, D) + 3);
  }
  function clear() {
    token++;
    for (const d of dice) stage.scene.remove(d.root);
    dice = [];
    stage.render();
  }
  // rest pose with the wanted face up and its number upright
  function restQuat(d, yaw) {
    const f = d.s.faces[d.target];
    const n = d.k === 4 ? f.n.clone().negate() : f.n;
    const q = new Q().setFromUnitVectors(n, UP);
    const up = f.up.clone().applyQuaternion(q);
    return new Q().setFromAxisAngle(UP, yawTo(up) + yaw).multiply(q);
  }
  function yawTo(up) {
    // rotating (x, z) by yaw y about +Y: angle atan2(x, z) grows by y; we want it to be π
    return Math.PI - Math.atan2(up.x, up.z);
  }

  function show(list) {
    clear();
    const my = token;
    frameTable(list.length);
    const cols = Math.max(1, Math.min(list.length, Math.round(Math.sqrt(list.length * (W / D)))));
    const rows = Math.ceil(list.length / cols);
    dice = list.map(({ faces, result }, i) => {
      const d = buildDie(faces, result);
      const inRow = Math.floor(i / cols) === rows - 1 ? list.length - cols * (rows - 1) : cols;
      const gx = Math.min(2.7, (2 * W) / cols), gz = Math.min(2.7, (2 * D) / rows);
      d.root.position.set(((i % cols) - (inRow - 1) / 2) * gx, d.s.inner, (Math.floor(i / cols) - (rows - 1) / 2) * gz);
      d.root.quaternion.copy(restQuat(d, rand(-0.2, 0.2)));
      stage.scene.add(d.root);
      return d;
    });
    const last = dice[dice.length - 1];
    if (last) {
      const y = last.s.inner;
      stage.tween(380, (t) => {
        if (my !== token) return;
        last.root.scale.setScalar(Math.max(0.01, easeBack(t)));
        last.root.position.y = y + (1 - smooth(t)) * 1.4;
      });
    }
  }

  function roll(list) {
    clear();
    const my = token;
    frameTable(list.length);
    dice = list.map(({ faces, result }) => buildDie(faces, result));
    const side = Math.random() < 0.5 ? 1 : -1;
    let sim = null;
    for (let i = 0; i < 14; i++) {
      const s = simulate(dice, W, D, side);
      if (!sim || s.bad < sim.bad) sim = s;
      if (!sim.bad) break;
    }
    // slide the whole throw toward the middle of the tray while it is still tumbling
    const drift = ["x", "z"].map((ax, i) => {
      const lim = i ? D : W, at = sim.bodies.map((b) => b.p[ax]);
      const lo = Math.min(...at.map((v, j) => v - sim.bodies[j].s.R)), hi = Math.max(...at.map((v, j) => v + sim.bodies[j].s.R));
      return Math.max(-lim - Math.min(lo, 0), Math.min(lim - Math.max(hi, 0), (-(lo + hi) / 2) * 0.85));
    });
    const dur = Math.min(2.3, Math.max(1.1, sim.steps * STEP));
    const r = new V3();
    dice.forEach((d, i) => {
      const b = (d.b = sim.bodies[i]);
      const faces = d.s.faces;
      // the face that should end up visible (d4: its bottom face, which names the top corner)
      const upFace = d.k === 4 ? b.down : faces.findIndex((f) => f.n.dot(faces[b.down].n) < -0.999);
      const from = frame(faces[d.target]);
      d.inner.quaternion.copy(frame(faces[upFace]).multiply(from.invert()));
      // exact flat pose to settle into
      r.copy(faces[b.down].n).applyQuaternion(b.q);
      d.fix = new Q().setFromUnitVectors(r, UP.clone().negate());
      r.copy(faces[upFace].up).applyQuaternion(b.q).applyQuaternion(d.fix);
      let yaw = yawTo(r) + rand(-0.22, 0.22);
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      d.yaw = d.k === 4 ? 0 : yaw;
      stage.scene.add(d.root);
    });
    const qa = new Q(), qb = new Q(), one = new Q();
    let hit = 0, lastHit = -1;
    sim.hits.sort((a, b) => a[0] - b[0]);
    const pose = (t) => {
      if (my !== token) return;
      const f = t * (sim.steps - 1);
      const i0 = Math.floor(f), i1 = Math.min(sim.steps - 1, i0 + 1), k = f - i0;
      const settle = smooth((t - 0.72) / 0.28);
      const turn = smooth(t / 0.75);
      for (const d of dice) {
        const a = d.b.rec, x = i0 * 7, y = i1 * 7;
        d.root.position.set(lerp(a[x], a[y], k), lerp(a[x + 1], a[y + 1], k), lerp(a[x + 2], a[y + 2], k));
        d.root.position.x += drift[0] * turn;
        d.root.position.z += drift[1] * turn;
        d.root.position.y = lerp(d.root.position.y, d.s.inner, settle);
        qa.set(a[x + 3], a[x + 4], a[x + 5], a[x + 6]).slerp(qb.set(a[y + 3], a[y + 4], a[y + 5], a[y + 6]), k);
        qa.premultiply(qb.copy(one).slerp(d.fix, settle));
        // spinning about the vertical axis never changes how a die touches the table, so this turn is free
        d.root.quaternion.copy(qa).premultiply(qb.setFromAxisAngle(UP, d.yaw * turn));
      }
      const now = f * STEP;
      while (hit < sim.hits.length && sim.hits[hit][0] <= now) {
        const [ht, power] = sim.hits[hit++];
        if (sound && ht - lastHit > 0.045 && t < 1) {
          lastHit = ht;
          window.SFX?.tone(150 + Math.random() * 90 + power * 6, 45, "triangle", clamp01(power / 22) * 0.35);
        }
      }
    };
    pose(0);
    return stage.tween(dur * 1000, pose);
  }

  stage.onresize = () => frameTable(Math.max(1, dice.length));
  frameTable(1);
  return { show, roll, clear, stage, dispose: () => (clear(), stage.dispose()) };
}
