// 3D fist and sticks for the short straw tool. The page keeps its own (now invisible) sticks and hand and
// animates them with CSS as before; every frame this copies where they are. Touch, timing and layout
// therefore stay in one place, and the names and finger marks still sit exactly on the sticks.
//   const v = createStraws(stageEl, { rig, hand });
//   v.setSticks(sticks);  v.setGeo(geo);  v.start();  v.stop();
//
// Nothing here may hint at a stick's length before the pull: the fist is solid, and the wood grain is
// laid out from the tip down, so every stick looks the same above the fingers.
import { THREE, Stage, plastic, drawTexture } from "./core.js";
export { can3D } from "./core.js";

const { Vector3: V3, Vector2: V2 } = THREE;
const U = 0.01; // world units per CSS pixel
const R = 10; // stick radius, in the page's k units
const BAND = 34;

/** Tube along a curve whose radius follows rad(0..1); closed where the radius reaches 0. */
function sweep(points, rad, ref, flat = 1, rings = 48, seg = 24) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new V3(...p)), false, "centripetal");
  const pos = [], idx = [];
  const side = new V3(), up = new V3(), p = new V3();
  for (let i = 0; i <= rings; i++) {
    // more rings near the ends, where the caps curve
    const t = 0.5 - Math.cos((i / rings) * Math.PI) / 2;
    const c = curve.getPointAt(t), tan = curve.getTangentAt(t), r = rad(t);
    side.crossVectors(tan, ref).normalize();
    up.crossVectors(side, tan);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      p.copy(c).addScaledVector(side, Math.cos(a) * r * flat).addScaledVector(up, Math.sin(a) * r);
      pos.push(p.x, p.y, p.z);
      if (i < rings && j < seg) {
        const q = i * (seg + 1) + j;
        idx.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
/** Radius profile of a finger: r in the middle, rounded over the last `cap` of each end, thicker at the joints. */
const finger = (r, cap, joints = []) => (t) => {
  const e = Math.min(t, 1 - t) / cap;
  const round = e < 1 ? Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e))) : 1;
  return r * round * (1 + joints.reduce((s, j) => s + 0.07 * Math.exp(-(((t - j) / 0.06) ** 2)), 0));
};

function roundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 24, 24, 14);
  const p = g.attributes.position, n = g.attributes.normal;
  const lim = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new V3(), c = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(...v.toArray().map((x, k) => Math.max(-lim[k], Math.min(lim[k], x))));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    c.addScaledVector(v, r);
    p.setXYZ(i, c.x, c.y, c.z);
  }
  return g;
}

// ---------------------------------------------------------------- hand (k units, y up, origin = where the sticks fan from)
function buildHand() {
  const hand = new THREE.Group();
  const skin = plastic("#f3bd8e", { roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const line = new THREE.MeshBasicMaterial({ color: "#6b3a1f", side: THREE.BackSide });
  const nailMat = plastic("#ffdcc8", { roughness: 0.3 });
  const add = (geo, mat, parent, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = shadow;
    parent.add(m);
    return m;
  };
  // outline: the same sweep, a little fatter
  const swept = (parent, pts, rad, ref, flat) => {
    add(sweep(pts, rad, ref, flat), skin, parent);
    add(sweep(pts, (t) => rad(t) + (rad(t) > 0 ? 3.2 : 0), ref, flat), line, parent, false);
  };
  const box = (w, h, d, r, x, y, z) => {
    add(roundedBox(w, h, d, r), skin, hand).position.set(x, y, z);
    add(roundedBox(w + 7, h + 7, d + 7, r + 3.5), line, hand, false).position.set(x, y, z);
  };
  // solid palm: the bottoms of the sticks are inside it
  box(222, 246, 104, 46, -4, 44, -18);

  const fingers = [[134, 27, 88], [82, 27.5, 92], [30, 27, 86], [-21, 25, 74]].map(([y, r, tip]) => {
    const g = new THREE.Group();
    g.position.set(-104, y, -10);
    hand.add(g);
    // from the knuckle at the side, round the front, to the fingertip
    swept(g, [[4, 0, -34], [-14, 0, 6], [12, 0, 42], [90, 0, 53], [tip + 96, 0, 46], [tip + 118, 0, 34]], finger(r, 0.09, [0.3, 0.68]), Y);
    const nail = add(new THREE.SphereGeometry(1, 24, 16), nailMat, g);
    nail.scale.set(13, r * 0.56, 5);
    nail.position.set(tip + 96, 1, 46 + r * 0.9);
    nail.rotation.y = 0.35;
    return g;
  });
  const thumb = new THREE.Group();
  thumb.position.set(-100, 10, 0);
  hand.add(thumb);
  swept(thumb, [[2, -44, 0], [-6, 6, 44], [18, 56, 76], [66, 92, 84], [112, 106, 80]], finger(28, 0.12, [0.52]), Z);
  const nail = add(new THREE.SphereGeometry(1, 24, 16), nailMat, thumb);
  nail.scale.set(17, 14, 6);
  nail.position.set(93, 101, 106);
  nail.rotation.set(0, 0.15, 0.32);

  // wrist and a STAYGO blue sleeve with a yellow cuff
  const lathe = (pts, mat) => {
    const m = add(new THREE.LatheGeometry(pts.map((p) => new V2(...p)), 56), mat, hand);
    m.scale.z = 0.78;
    m.position.z = -18;
    return m;
  };
  lathe([[62, -330], [60, -130], [66, -90], [78, -50]], skin);
  lathe([[65.5, -330], [63.5, -130], [69.5, -90], [81.5, -50]], line).castShadow = false;
  const cuff = [[70, -122], [84, -120], [89, -126], [89, -160], [84, -166]];
  lathe([...cuff].reverse(), plastic("#ffc21a"));
  lathe([[108, -1500], [96, -420], [80, -162]], plastic("#1a9bf0", { roughness: 0.6, clearcoat: 0.15 }));
  lathe([[112, -1500], [100, -420], [92, -168], [92, -124], [85, -117], [70, -119]], new THREE.MeshBasicMaterial({ color: "#231f20", side: THREE.BackSide })).castShadow = false;
  return { hand, fingers, thumb };
}

// ---------------------------------------------------------------- sticks
let grain = null;
const wood = () =>
  (grain ||= drawTexture(256, 1024, (x, w, h) => {
    x.fillStyle = "#e9c48a";
    x.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const at = Math.random() * w;
      x.strokeStyle = `rgba(${Math.random() < 0.6 ? "150,92,40" : "255,236,196"},${0.08 + Math.random() * 0.2})`;
      x.lineWidth = 1 + Math.random() * 3;
      x.beginPath();
      x.moveTo(at, 0);
      x.bezierCurveTo(at + 9, h * 0.3, at - 9, h * 0.6, at + 4, h);
      x.stroke();
    }
  }));

function buildStick(len) {
  const root = new THREE.Group(); // where the page's stick is: bottom end, angle
  const spin = new THREE.Group(); // turns on its own axis as it slides
  root.add(spin);
  const cap = (r, top) => Array.from({ length: 9 }, (_, i) => new V2(r * Math.cos((i / 8) * (Math.PI / 2)), top - r * 0.7 + r * 0.7 * Math.sin((i / 8) * (Math.PI / 2))));
  const body = (r, from, to) => new THREE.LatheGeometry([new V2(0, from), new V2(r - 1.5, from), new V2(r, from + 1.5), ...cap(r, to)], 28);
  const geo = body(R, 0, len);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setY(i, 1 - (len - p.getY(i)) / 400); // measured from the tip, see top of file
  const mat = plastic("#ffffff", { map: wood(), roughness: 0.6, clearcoat: 0.3 });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  const ink = new THREE.Mesh(body(R + 1.8, -1.8, len + 1.8), new THREE.MeshBasicMaterial({ color: "#4a2a12", side: THREE.BackSide }));
  const bandMat = plastic("#ffffff");
  const band = new THREE.Mesh(body(R + 1.2, -BAND, 1.2), bandMat);
  band.position.y = len;
  band.castShadow = true;
  spin.add(m, ink, band);
  return { root, spin, mat, band, bandMat, grow: 0, y: 0, turn: 0, own: [geo, ink.geometry, band.geometry, mat, ink.material, bandMat] };
}

export function createStraws(host, { rig, hand: handEl }) {
  const stage = new Stage(host, { fov: 20 });
  const { scene, camera } = stage;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.3 }));
  wall.position.z = -2.2;
  wall.receiveShadow = true;
  scene.add(wall);
  const rigG = new THREE.Group(); // origin at the page's --cx, --cy
  const handG = new THREE.Group();
  const { hand, fingers, thumb } = buildHand();
  handG.add(hand);
  rigG.add(handG);
  scene.add(rigG);

  let list = [];
  let geo = null, raf = 0, last = 0, seen = "", open = 0;

  stage.onresize = () => {
    camera.position.set(0, 0, (stage.h * U) / 2 / Math.tan((camera.fov * Math.PI) / 360));
    camera.lookAt(0, 0, 0);
    stage.sun.position.set(-5, 8, 13);
    stage.setShadowSize((Math.max(stage.w, stage.h) * U) / 2 + 1);
    seen = "";
  };
  stage.w = 0;
  stage.resize();

  const matrix = (el) => {
    const t = getComputedStyle(el).transform;
    return t === "none" ? new DOMMatrix() : new DOMMatrix(t);
  };
  // copy the page's 2D transform (y down) onto a group (y up)
  const angle = (m) => -Math.atan2(m.b, m.a);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!geo || !stage.w) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const { cx, cy, k } = geo;
    const rm = matrix(rig), hm = matrix(handEl), sm = list.map((s) => matrix(s.el));
    const released = handEl.classList.contains("release") || handEl.classList.contains("gone");
    const tense = host.classList.contains("tense"), done = host.classList.contains("done");
    // draw only when something is different from the last frame
    const key = [rm, hm, ...sm].join() + list.map((s) => s.el.className).join() + released + [cx, cy, k];
    const settling = Math.abs(open - (released ? 1 : 0)) > 0.002 || list.some((s) => s.busy);
    if (key === seen && !settling && !tense && !done) return;
    seen = key;

    rigG.position.set((cx - stage.w / 2 + rm.e) * U, (stage.h / 2 - cy - rm.f) * U, 0);
    rigG.rotation.z = angle(rm);
    handG.position.set(hm.e * U, -hm.f * U, 0);
    handG.scale.setScalar(k * U * hm.a);

    // the fist squeezes before the pull and springs open after it
    open += ((released ? 1 : 0) - open) * Math.min(1, dt * 14);
    const squeeze = tense ? (Math.sin(now / 45) * 0.5 + 0.5) * 0.035 : 0;
    fingers.forEach((f, i) => (f.rotation.y = -open * (0.5 + i * 0.07) + squeeze));
    thumb.rotation.set(-open * 0.3, -open * 0.45 + squeeze, open * 0.28);

    list.forEach((s, i) => {
      const { v, el } = s, m = sm[i];
      v.root.position.set((m.e - cx) * U, (cy - m.f) * U, 0);
      v.root.rotation.z = angle(m);
      v.root.scale.setScalar(k * U);
      const y = Math.hypot(m.e - cx, m.f - cy) / k;
      const speed = released && dt ? Math.min(1, Math.abs(y - v.y) / dt / 900) : 0;
      if (released) v.turn += (y - v.y) * 0.02;
      v.y = y;
      v.spin.rotation.y = v.turn;
      v.spin.rotation.x += (speed * 0.22 - v.spin.rotation.x) * Math.min(1, dt * 10); // tips swing toward you
      const c = el.classList;
      const want = c.contains("colored") || c.contains("held") || c.contains("claimed") ? 1 : 0;
      v.grow += (want - v.grow) * Math.min(1, dt * 16);
      if (Math.abs(want - v.grow) < 0.004) v.grow = want;
      s.busy = v.grow !== want || Math.abs(v.spin.rotation.x) > 0.002;
      if (want) v.bandMat.color.set(el.style.getPropertyValue("--c"));
      v.band.visible = v.grow > 0.01;
      v.band.scale.set(1, Math.max(0.01, v.grow), 1);
      const short = done && c.contains("short"), long = done && c.contains("long");
      v.mat.emissive.set(short ? "#ff2a1a" : "#000000");
      v.mat.emissiveIntensity = short ? 0.3 + 0.25 * Math.sin(now / 150) : 0;
      v.mat.color.set(long ? "#a89f94" : "#ffffff");
      if (short) v.spin.rotation.y = v.turn + now / 700;
    });
    stage.render();
  }

  return {
    stage,
    setGeo: (g) => (geo = g),
    setSticks(sticks) {
      for (const s of list) {
        rigG.remove(s.v.root);
        for (const x of s.v.own) x.dispose();
      }
      list = sticks.map((s) => {
        const v = buildStick(s.len);
        rigG.add(v.root);
        return { el: s.el, v, busy: true };
      });
      open = 0;
      seen = "";
    },
    start() {
      stage.resize();
      cancelAnimationFrame(raf);
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop: () => cancelAnimationFrame(raf),
  };
}
