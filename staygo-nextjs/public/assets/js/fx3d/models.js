// Small 3D models shared by the games: board game pieces, ants and towers, the scooter and its town...
//   build("meeple", { f })  ->  THREE.Group, standing on y = 0, facing +z.  f (0..1) is the animation phase.
// Sizes are free: sprites.js and pieces.js scale whatever comes back to fit. Names can carry an argument
// after a colon ("shop:🍜", "snake:#e8202a").
import { THREE, plastic, metal, drawTexture, roundedBox, INK } from "./core.js";

const { Vector2: V2, Vector3: V3 } = THREE;
const TAU = Math.PI * 2;
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

const mats = new Map();
const memo = (k, make) => (mats.has(k) || mats.set(k, make()), mats.get(k));
const pl = (c, o = {}) => (c.isMaterial ? c : memo("p" + c + JSON.stringify(o), () => plastic(c, { roughness: 0.42, clearcoat: 0.5, ...o })));
const gold = () => memo("gold", () => metal("#ffc02e", { roughness: 0.24 }));
const steel = () => memo("steel", () => metal("#c9d2dc", { roughness: 0.22 }));
const glass = (c = "#e6fbff", o = 0.38) => memo("g" + c + o, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.06, transparent: true, opacity: o, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }));
const tex = (k, w, h, draw, o = {}) => memo("t" + k, () => new THREE.MeshPhysicalMaterial({ map: drawTexture(w, h, draw), roughness: 0.45, clearcoat: 0.4, ...o }));
const geos = new Map();
const geo = (k, make) => (geos.has(k) || geos.set(k, make()), geos.get(k));

/** Adds a mesh: put(parent, geometry, colour or material, [x,y,z], [rx,ry,rz], scale | [sx,sy,sz]) */
function put(g, geometry, mat, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const m = new THREE.Mesh(geometry, Array.isArray(mat) ? mat : pl(mat));
  m.position.set(...p);
  m.rotation.set(...r);
  Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
  m.castShadow = m.receiveShadow = true;
  if (mat.transparent) m.castShadow = false;
  g.add(m);
  return m;
}
const ball = () => geo("ball", () => new THREE.SphereGeometry(1, 28, 20));
const cyl = (a, b, h, n = 36) => geo(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const cone = (r, h, n = 32) => geo(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));
const box = (w, h, d, r = 0.06) => geo(`b${w},${h},${d},${r}`, () => roundedBox(w, h, d, r));
const cap = (r, l) => geo(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 8, 20));
const ring = (r, t, arc = TAU) => geo(`r${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 12, 40, arc));
const lathe = (k, pts, n = 48) => geo("l" + k, () => new THREE.LatheGeometry(pts.map((p) => new V2(...p)), n));
const curve = (pts, n = 40) => new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V3(x, y, 0))).getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
const extrude = (k, draw, depth, bevel = 0.05) =>
  geo("e" + k, () => {
    const s = new THREE.Shape();
    draw(s);
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 20 });
    g.translate(0, 0, -depth / 2);
    return g;
  });
function group(g, p = [0, 0, 0], r = [0, 0, 0]) {
  const c = new THREE.Group();
  c.position.set(...p);
  c.rotation.set(...r);
  g.add(c);
  return c;
}
function eyes(g, x, y, z, r = 0.1, look = 0.55) {
  for (const s of [-1, 1]) {
    put(g, ball(), "#ffffff", [x * s, y, z], [0, 0, 0], r);
    put(g, ball(), "#17131a", [x * s * 0.94, y, z + r * look], [0, 0, 0], r * 0.62);
  }
}
const emojiTex = (e, bg) =>
  tex("em" + e + bg, 128, 128, (x) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, 128, 128);
    x.font = `88px ${EMOJI}`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = INK;
    x.fillText(e, 64, 70);
  });
const stripes = (a, b, n) =>
  tex(`st${a}${b}${n}`, 256, 64, (x, w, h) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = i % 2 ? b : a;
      x.fillRect((i * w) / n, 0, w / n + 1, h);
    }
  });

// ------------------------------------------------------------------ board game pieces
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
const pip = (n, bg, dot) =>
  tex(`pip${n}${bg}${dot}`, 128, 128, (x) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, 128, 128);
    for (const [a, b] of PIPS[n]) {
      x.fillStyle = n === 1 ? "#e8202a" : dot;
      x.beginPath();
      x.arc(64 + a * 32, 64 + b * 32, n === 1 ? 18 : 13, 0, TAU);
      x.fill();
    }
  });
const dieMats = (bg = "#fffdf6", dot = INK) => [3, 4, 1, 6, 5, 2].map((n) => pip(n, bg, dot));

const horse = (s) => {
  s.moveTo(-0.42, 0);
  s.quadraticCurveTo(-0.5, 0.55, -0.28, 0.95);
  s.lineTo(-0.2, 1.32);
  s.lineTo(-0.02, 1.1);
  s.quadraticCurveTo(0.3, 1.04, 0.56, 0.7);
  s.quadraticCurveTo(0.62, 0.5, 0.42, 0.48);
  s.quadraticCurveTo(0.22, 0.6, 0.06, 0.56);
  s.quadraticCurveTo(0.34, 0.3, 0.38, 0);
  s.lineTo(-0.42, 0);
};
const MODELS = {
  meeple(g, { arg = "#e8202a" }) {
    const shape = (s) => {
      s.moveTo(-0.52, 0);
      s.lineTo(-0.16, 0);
      s.quadraticCurveTo(0, 0.42, 0.16, 0);
      s.lineTo(0.52, 0);
      s.quadraticCurveTo(0.44, 0.36, 0.3, 0.62);
      s.quadraticCurveTo(0.72, 0.6, 0.72, 0.78);
      s.quadraticCurveTo(0.7, 0.92, 0.24, 1.0);
      s.absarc(0, 1.2, 0.29, -0.6, Math.PI + 0.6, false);
      s.quadraticCurveTo(-0.7, 0.92, -0.72, 0.78);
      s.quadraticCurveTo(-0.72, 0.6, -0.3, 0.62);
      s.quadraticCurveTo(-0.44, 0.36, -0.52, 0);
    };
    put(g, extrude("meeple", shape, 0.34, 0.07), arg);
  },
  die(g, { arg }) {
    put(g, box(1, 1, 1, 0.16), dieMats(arg), [0, 0.5, 0]);
  },
  coin(g) {
    const c = group(g, [0, 0.62, 0]);
    put(c, cyl(0.6, 0.6, 0.15, 56), gold(), [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) {
      put(c, ring(0.5, 0.045), gold(), [0, 0, 0.08 * s]);
      const star = extrude("star", (sh) => {
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 0.15 : 0.34, a = (i / 10) * TAU + Math.PI / 2;
          i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        }
      }, 0.04, 0.02);
      put(c, star, "#e08a00", [0, 0, 0.07 * s]);
    }
  },
  card(g) {
    const face = tex("card", 256, 356, (x, w, h) => {
      x.fillStyle = "#fffdf6";
      x.fillRect(0, 0, w, h);
      x.fillStyle = "#e8202a";
      x.font = "700 74px Fredoka, Kanit, sans-serif";
      x.textAlign = "center";
      x.fillText("A", 44, 74);
      x.font = "170px sans-serif";
      x.textBaseline = "middle";
      x.fillText("♥", w / 2, h / 2 + 14);
    });
    const back = pl("#1a9bf0");
    const side = pl("#ffffff");
    put(g, box(0.86, 1.2, 0.07, 0.03), [side, side, side, side, face, back], [0.14, 0.62, -0.1], [0, 0, -0.22]);
    put(g, box(0.86, 1.2, 0.07, 0.03), [side, side, side, side, face, back], [-0.1, 0.62, 0.05], [0, 0, 0.12]);
  },
  hourglass(g, { f = 0.5 }) {
    for (const y of [0.06, 1.5]) put(g, cyl(0.52, 0.52, 0.13, 48), "#a8622c", [0, y, 0]);
    for (let i = 0; i < 3; i++) put(g, cyl(0.045, 0.045, 1.4, 12), "#7d451c", [Math.cos((i / 3) * TAU + 0.5) * 0.43, 0.78, Math.sin((i / 3) * TAU + 0.5) * 0.43]);
    // f = how much sand has already run through
    const wall = (y) => 0.05 + 0.31 * Math.pow(Math.sin(Math.min(1, Math.abs(y) / 0.62) * Math.PI * 0.62), 0.9);
    const sand = (from, to, hollow) => {
      if (to - from < 0.02) return;
      const pts = [[0, from]];
      for (let i = 0; i <= 14; i++) {
        const y = from + ((to - from) * i) / 14;
        pts.push([wall(y) * 0.93, y]);
      }
      pts.push([0, to + (hollow ? -0.09 : 0.1)]);
      const m = put(g, new THREE.LatheGeometry(pts.map((p) => new V2(...p)), 32), "#ffb52e", [0, 0.78, 0]);
      m.userData.own = true;
    };
    sand(0.03, 0.03 + 0.5 * Math.pow(1 - f, 0.7), true);
    sand(-0.6, -0.6 + 0.42 * Math.pow(f, 0.7), false);
    if (f > 0.005 && f < 0.995) put(g, cyl(0.018, 0.018, 0.6, 8), "#ffb52e", [0, 0.5, 0]);
    const pts = [];
    for (let i = 0; i <= 40; i++) pts.push([wall(-0.65 + (i / 40) * 1.3), -0.65 + (i / 40) * 1.3]);
    put(g, lathe("hgl", pts), glass(), [0, 0.78, 0]).renderOrder = 2;
  },
  jigsaw(g, { arg = "#7b4fd6" }) {
    const tab = (s, x, y, dx, dy) => {
      // bump of radius .17 sticking out along (dx,dy)
      const a = Math.atan2(dy, dx);
      s.absarc(x + dx * 0.13, y + dy * 0.13, 0.17, a - 2.4, a + 2.4, false);
    };
    const shape = (s) => {
      s.moveTo(-0.5, 0);
      s.lineTo(0.5, 0);
      tab(s, 0.5, 0.5, 1, 0);
      s.lineTo(0.5, 1);
      tab(s, 0, 1, 0, 1);
      s.lineTo(-0.5, 1);
      s.lineTo(-0.5, 0.66);
      s.absarc(-0.4, 0.5, 0.17, 2.4, -2.4, true);
      s.lineTo(-0.5, 0);
    };
    put(g, extrude("jig", shape, 0.2, 0.05), arg);
  },
  pawn(g, { arg = "#e0559b" }) {
    put(g, lathe("pawn", curve([[0, 0], [0.46, 0], [0.47, 0.1], [0.4, 0.2], [0.3, 0.27], [0.19, 0.62], [0.17, 0.82], [0.3, 0.87], [0.29, 0.94], [0.15, 0.99], [0.12, 1.02]], 60)), arg);
    put(g, ball(), arg, [0, 1.2, 0], [0, 0, 0], 0.27);
  },
  knight(g, { arg = "#fff3da" }) {
    put(g, lathe("kbase", [[0, 0], [0.56, 0], [0.57, 0.1], [0.5, 0.18], [0.46, 0.26], [0, 0.27]]), arg);
    put(g, extrude("horse", horse, 0.3, 0.1), arg, [0, 0.24, 0], [0, -Math.PI / 2, 0]);
    for (const s of [-1, 1]) {
      put(g, ball(), INK, [0.25 * s, 1.1, 0.14], [0, 0, 0], 0.075);
      put(g, cone(0.1, 0.3, 16), arg, [0.15 * s, 1.5, -0.2], [-0.15, 0, -0.15 * s]);
    }
    for (let i = 0; i < 5; i++) put(g, ball(), "#c98a3c", [0, 0.56 + i * 0.2, -0.5 + i * 0.055], [0, 0, 0], [0.13, 0.16, 0.13]);
  },
  gem(g, { arg = "#28c4ec" }) {
    const m = memo("gem" + arg, () => new THREE.MeshPhysicalMaterial({ color: arg, roughness: 0.04, clearcoat: 1, flatShading: true, envMapIntensity: 2.2, metalness: 0.15 }));
    put(g, lathe("gem", [[0, 0], [0.76, 0.86], [0.7, 1.0], [0.42, 1.2], [0, 1.2]], 8), m);
  },
  crown(g) {
    put(g, cyl(0.62, 0.56, 0.34, 48), gold(), [0, 0.18, 0]);
    put(g, ring(0.585, 0.05), gold(), [0, 0.04, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + Math.PI / 2;
      const x = Math.cos(a), z = Math.sin(a);
      put(g, cone(0.23, 0.62, 4), gold(), [x * 0.53, 0.6, z * 0.53], [0, -a + Math.PI / 4, 0], [1, 1, 0.8]);
      put(g, ball(), ["#e8202a", "#1a9bf0", "#22b573"][i % 3], [x * 0.55, 0.96, z * 0.55], [0, 0, 0], 0.1);
      put(g, ball(), ["#22b573", "#e8202a", "#1a9bf0"][i % 3], [x * 0.6, 0.2, z * 0.6], [0, 0, 0], 0.08);
    }
    put(g, ball(), "#c4162a", [0, 0.34, 0], [0, 0, 0], [0.5, 0.42, 0.5]);
  },
  trophy(g) {
    put(g, box(0.76, 0.26, 0.76, 0.06), "#5a3420", [0, 0.13, 0]);
    put(g, box(0.4, 0.12, 0.03, 0.01), gold(), [0, 0.13, 0.385]);
    put(g, lathe("cup", curve([[0, 0.26], [0.3, 0.27], [0.28, 0.34], [0.1, 0.44], [0.08, 0.6], [0.14, 0.7], [0.4, 0.86], [0.52, 1.14], [0.55, 1.5]], 60).concat([[0.5, 1.5], [0.46, 1.2], [0, 0.95]])), gold());
    put(g, ring(0.545, 0.035), gold(), [0, 1.5, 0], [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) put(g, ring(0.22, 0.05, Math.PI * 1.25), gold(), [0.56 * s, 1.2, 0], [0, s < 0 ? Math.PI : 0, -Math.PI * 0.62]);
    const star = extrude("tstar", (sh) => {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.1 : 0.22, a = (i / 10) * TAU + Math.PI / 2;
        i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    }, 0.05, 0.02);
    put(g, star, "#e8202a", [0, 1.18, 0.53], [-0.12, 0, 0]);
  },
  staygo(g) {
    const face = (k, w, h, big) =>
      tex("sg" + k, w, h, (x) => {
        x.fillStyle = "#ffc21a";
        x.fillRect(0, 0, w, h);
        x.fillStyle = "#e8202a";
        x.fillRect(0, h * 0.72, w, h * 0.28);
        x.textAlign = "center";
        x.textBaseline = "middle";
        x.font = `800 ${big}px Kanit, sans-serif`;
        x.lineJoin = "round";
        x.lineWidth = big * 0.24;
        x.strokeStyle = INK;
        x.strokeText("STAYGO", w / 2, h * 0.4);
        x.fillStyle = "#ffffff";
        x.fillText("STAYGO", w / 2, h * 0.4);
      });
    const f = face("f", 512, 340, 116), t = face("t", 512, 340, 116), s = face("s", 256, 340, 54);
    put(g, box(1.5, 1, 0.8, 0.05), [s, s, t, pl("#c98d00"), f, f], [0, 0.5, 0]);
  },
  sock(g) {
    const m = stripes("#ffffff", "#7aa7e8", 2);
    put(g, cap(0.27, 0.62), m, [-0.12, 0.78, 0], [0, 0, 0.04]);
    put(g, cap(0.27, 0.42), "#7aa7e8", [0.16, 0.29, 0], [0, 0, Math.PI / 2 - 0.12]);
    put(g, ball(), "#e8202a", [0.42, 0.27, 0], [0, 0, 0], [0.25, 0.27, 0.28]);
    put(g, ring(0.25, 0.08), "#e8202a", [-0.13, 1.26, 0], [Math.PI / 2, 0, 0]);
  },
  rainbow(g) {
    const m = tex("rain", 256, 128, (x, w, h) => {
      ["#ff5a5f", "#ff9a1f", "#ffd21a", "#4ade80", "#38bdf8", "#a78bfa"].forEach((c, i) => {
        x.fillStyle = c;
        x.fillRect(0, (i * h) / 6, w, h / 6 + 1);
      });
    });
    put(g, ball(), m, [0, 0.8, 0], [0.2, 0, 0.5], 0.8);
    put(g, extrude("wstar", (sh) => {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.16 : 0.36, a = (i / 10) * TAU + Math.PI / 2;
        i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    }, 0.08, 0.04), "#ffffff", [0, 0.8, 0.77]);
  },
  star(g) {
    put(g, extrude("bstar", (sh) => {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 0.32 : 0.68, a = (i / 10) * TAU + Math.PI / 2;
        i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    }, 0.16, 0.09), gold(), [0, 0.7, 0]);
  },
  // f = flicker of the fuse
  bomb(g, { f = 0 }) {
    const body = memo("bombbody", () => plastic("#2d2935", { roughness: 0.22, clearcoat: 1 }));
    put(g, ball(), body, [0, 0.95, 0], [0, 0, 0], 0.95);
    const label = tex("bombl", 512, 160, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.font = "800 104px Kanit, sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.lineWidth = 22;
      x.lineJoin = "round";
      x.strokeStyle = "#ffffff";
      x.strokeText("STAYGO", w / 2, h / 2 + 6);
      x.fillStyle = "#e8202a";
      x.fillText("STAYGO", w / 2, h / 2 + 6);
    }, { transparent: true });
    put(g, geo("bombl", () => new THREE.CylinderGeometry(0.965, 0.965, 0.42, 48, 1, true, -0.68, 1.36)), label, [0, 0.95, 0]);
    const top = group(g, [0.36, 1.78, 0], [0, 0, -0.42]);
    put(top, cyl(0.27, 0.29, 0.26, 40), "#6b6478", [0, 0.06, 0]);
    put(top, ring(0.27, 0.035), steel(), [0, 0.19, 0], [Math.PI / 2, 0, 0]);
    const path = geo("fuse", () => new THREE.CatmullRomCurve3([[0, 0.15], [0.02, 0.42], [0.2, 0.58], [0.44, 0.5], [0.58, 0.68]].map(([x, y]) => new V3(x, y, 0))));
    for (let i = 0; i <= 26; i++) {
      const p = path.getPoint(i / 26);
      put(top, ball(), i % 2 ? "#d9b577" : "#b98d4a", [p.x, p.y, 0], [0, 0, 0], 0.06);
    }
    const glow = (c) => memo("glow" + c, () => new THREE.MeshBasicMaterial({ color: c }));
    const sp = group(top, [0.6, 0.74, 0], [0, 0, f * TAU]);
    put(sp, ball(), glow("#fff7c2"), [0, 0, 0], [0, 0, 0], 0.1 + 0.03 * Math.sin(f * TAU * 3));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU, r = 0.17 + 0.09 * Math.sin(f * TAU * 2 + i * 2.3);
      put(sp, cone(0.05, 1, 8), glow(i % 2 ? "#ffb52e" : "#ff6a1f"), [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 0], [0, 0, a - Math.PI / 2], [1, r * 1.3, 1]);
    }
  },
  // f 0..1 = the whole blast
  boom(g, { f = 0 }) {
    const grow = 1 - Math.pow(1 - f, 3);
    const glow = (c) => memo("fire" + c, () => plastic(c, { roughness: 0.9, clearcoat: 0, emissive: c, emissiveIntensity: 0.4 }));
    for (let i = 0; i < 34; i++) {
      const y = 1 - (2 * (i + 0.5)) / 34, a = i * 2.4, q = Math.sqrt(1 - y * y), far = 0.72 + ((i * 7) % 10) * 0.045;
      const r = far * (0.15 + 0.85 * grow), k = (0.2 + 0.3 * Math.sin(Math.min(1, f * 1.5) * Math.PI * 0.75)) * (1 - 0.75 * Math.max(0, f - 0.45));
      const heat = f * 1.5 + ((i * 3) % 7) * 0.05;
      put(g, ball(), heat < 0.35 ? glow("#fff3b0") : heat < 0.6 ? glow("#ffb52e") : heat < 0.9 ? glow("#ff6a1f") : heat < 1.2 ? glow("#b8322a") : "#4a4350", [Math.cos(a) * q * r, y * r, Math.sin(a) * q * r], [0, 0, 0], k);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.2, r = 0.3 + 1.1 * grow;
      put(g, box(0.2, 0.14, 0.12, 0.03), "#2d2935", [Math.cos(a) * r, Math.sin(a) * r * 0.9 - f * f * 0.3, 0.4], [i + f * 6, f * 9, i], 1 - f * 0.6);
    }
  },
  gavel(g, { f = 0 }) {
    // f 0..1 = one swing down and back
    put(g, cyl(0.6, 0.66, 0.2, 48), "#6b3a1c", [0, 0.1, 0]);
    put(g, cyl(0.5, 0.5, 0.05, 48), gold(), [0, 0.21, 0]);
    const up = f < 0.35 ? Math.cos((f / 0.35) * (Math.PI / 2)) : Math.sin(((f - 0.35) / 0.65) * (Math.PI / 2));
    const arm = group(g, [1.25, 0.46, 0], [0, 0, -up * 0.85]);
    put(arm, cyl(0.075, 0.1, 1.2, 20), "#a8622c", [-0.55, 0.0, 0], [0, 0, Math.PI / 2]);
    put(arm, cyl(0.24, 0.24, 0.62, 36), "#8a4b22", [-1.25, 0.02, 0]);
    for (const y of [-0.2, 0.24]) put(arm, cyl(0.265, 0.265, 0.09, 36), gold(), [-1.25, y, 0]);
  },

  // ------------------------------------------------------------------ on the table
  cake(g) {
    put(g, lathe("plate", [[0, 0], [0.5, 0], [0.98, 0.1], [1, 0.14], [0.5, 0.06], [0, 0.06]]), "#ffffff");
    put(g, cyl(0.74, 0.74, 0.34, 48), "#d98a4a", [0, 0.23, 0]);
    put(g, cyl(0.76, 0.76, 0.1, 48), "#fff6e6", [0, 0.4, 0]);
    put(g, cyl(0.74, 0.74, 0.28, 48), "#f7a8c4", [0, 0.58, 0]);
    put(g, cyl(0.77, 0.77, 0.12, 48), "#fff6e6", [0, 0.76, 0]);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      put(g, ball(), "#fff6e6", [Math.cos(a) * 0.74, 0.66 - (i % 2) * 0.07, Math.sin(a) * 0.74], [0, 0, 0], [0.12, 0.17, 0.1]);
      if (i % 2) put(g, cone(0.13, 0.24), "#e8202a", [Math.cos(a) * 0.52, 0.92, Math.sin(a) * 0.52], [Math.PI, 0, 0]);
    }
    for (const [x, z, c] of [[0, 0.16, "#1a9bf0"], [-0.17, -0.1, "#ffc21a"], [0.17, -0.1, "#22b573"]]) {
      put(g, cyl(0.045, 0.045, 0.42, 14), c, [x, 1.0, z]);
      put(g, ball(), memo("flame", () => new THREE.MeshBasicMaterial({ color: "#ffb52e" })), [x, 1.3, z], [0, 0, 0], [0.06, 0.11, 0.06]);
    }
  },
  slice(g) {
    put(g, lathe("plate", [[0, 0], [0.5, 0], [0.98, 0.1], [1, 0.14], [0.5, 0.06], [0, 0.06]]), "#ffffff");
    const wedge = (r) => (s) => {
      s.moveTo(0, 0);
      s.absarc(0, 0, r, -0.5, 0.5, false);
      s.lineTo(0, 0);
    };
    for (const [y, h, c, r] of [[0.1, 0.24, "#d98a4a", 1], [0.38, 0.06, "#fff6e6", 1.02], [0.46, 0.22, "#f7a8c4", 1], [0.72, 0.07, "#fff6e6", 1.03]]) put(g, extrude("w" + h + r, wedge(r), h, 0.02), c, [-0.5, y + h / 2, 0], [-Math.PI / 2, 0, 0]);
    put(g, cone(0.15, 0.26), "#e8202a", [0.2, 0.95, 0], [Math.PI, 0, 0]);
  },
  plate(g) {
    put(g, lathe("plate", [[0, 0], [0.5, 0], [0.98, 0.1], [1, 0.14], [0.5, 0.06], [0, 0.06]]), "#ffffff");
    for (let i = 0; i < 9; i++) put(g, ball(), i % 3 ? "#d98a4a" : "#f7a8c4", [Math.cos(i * 2.4) * 0.09 * i * 0.6, 0.1, Math.sin(i * 2.4) * 0.09 * i * 0.6], [0, 0, 0], 0.05 + (i % 3) * 0.02);
  },
  crate(g) {
    const m = tex("crate", 256, 256, (x) => {
      x.fillStyle = "#c98a4a";
      x.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 4; i++) {
        x.fillStyle = i % 2 ? "#d79a58" : "#c4823f";
        x.fillRect(0, i * 64, 256, 60);
        x.fillStyle = "rgba(80,42,14,.55)";
        x.fillRect(0, i * 64 + 59, 256, 5);
      }
      x.strokeStyle = "#8f5522";
      x.lineWidth = 40;
      x.strokeRect(14, 14, 228, 228);
      x.beginPath();
      x.moveTo(24, 24);
      x.lineTo(232, 232);
      x.stroke();
    });
    put(g, box(1.1, 1, 1.1, 0.05), [m, m, m, m, m, m], [0, 0.5, 0]);
  },
  coffee(g) {
    put(g, lathe("sauc", [[0, 0], [0.5, 0], [0.78, 0.1], [0.5, 0.05], [0, 0.05]]), "#ffffff");
    put(g, lathe("mug", [[0, 0.06], [0.34, 0.06], [0.46, 0.2], [0.5, 0.74], [0.45, 0.74], [0.42, 0.6], [0, 0.6]]), "#e8202a");
    put(g, cyl(0.43, 0.43, 0.02, 40), "#5a2f16", [0, 0.64, 0]);
    put(g, ring(0.19, 0.06), "#e8202a", [0.56, 0.42, 0]);
  },
  books(g) {
    [["#1a9bf0", 0.08], ["#e8202a", -0.12], ["#22b573", 0.2]].forEach(([c, r], i) => {
      const b = group(g, [0, 0.14 + i * 0.27, 0], [0, r, 0]);
      put(b, box(1.3, 0.25, 0.92, 0.04), c);
      put(b, box(1.26, 0.17, 0.9, 0.02), "#fff9ea", [0.05, 0, 0.03]);
    });
  },
  juice(g) {
    put(g, box(0.66, 0.96, 0.5, 0.05), [pl("#22b573"), pl("#22b573"), pl("#ffffff"), pl("#ffffff"), emojiTex("🍊", "#22b573"), pl("#22b573")], [0, 0.48, 0]);
    put(g, cyl(0.045, 0.045, 0.6, 12), "#ffffff", [0.16, 1.16, 0], [0, 0, -0.2]);
  },
  gamepad(g) {
    put(g, box(1.2, 0.3, 0.7, 0.14), "#3a3e4d", [0, 0.24, 0]);
    for (const s of [-1, 1]) put(g, ball(), "#3a3e4d", [0.52 * s, 0.2, 0.26], [0, 0, 0], [0.27, 0.2, 0.36]);
    put(g, box(0.32, 0.06, 0.1, 0.02), "#ffffff", [-0.36, 0.41, -0.04]);
    put(g, box(0.1, 0.06, 0.32, 0.02), "#ffffff", [-0.36, 0.41, -0.04]);
    [["#e8202a", 0.46, -0.04], ["#ffc21a", 0.34, 0.08], ["#22b573", 0.34, -0.16], ["#1a9bf0", 0.22, -0.04]].forEach(([c, x, z]) => put(g, ball(), c, [x, 0.4, z], [0, 0, 0], 0.075));
  },

  // ------------------------------------------------------------------ bugs (f = walk phase)
  ant(g, { f = 0 }) {
    const c = "#8a3b22";
    legs(g, f, 0.26, 0.62, "#5c2412");
    put(g, ball(), c, [0, 0.42, -0.62], [0, 0, 0], [0.38, 0.35, 0.5]);
    put(g, ball(), c, [0, 0.36, 0], [0, 0, 0], [0.22, 0.2, 0.27]);
    put(g, ball(), c, [0, 0.46, 0.5], [0, 0, 0], [0.34, 0.31, 0.32]);
    eyes(g, 0.17, 0.58, 0.72, 0.12);
    antennae(g, 0.14, 0.68, 0.62, f, "#5c2412");
  },
  bug(g, { f = 0 }) {
    legs(g, f, 0.4, 0.5, "#231f20");
    put(g, ball(), "#e8202a", [0, 0.4, -0.08], [0, 0, 0], [0.62, 0.52, 0.7]);
    put(g, box(0.05, 0.05, 1.2, 0.02), INK, [0, 0.9, -0.12], [0.02, 0, 0]);
    for (const [x, y, z] of [[0.33, 0.76, 0.1], [0.36, 0.7, -0.4], [0.52, 0.5, -0.1]]) for (const s of [-1, 1]) put(g, ball(), INK, [x * s, y, z], [0, 0, 0], [0.13, 0.09, 0.13]);
    put(g, ball(), INK, [0, 0.4, 0.55], [0, 0, 0], [0.36, 0.33, 0.28]);
    eyes(g, 0.17, 0.52, 0.76, 0.12);
    antennae(g, 0.12, 0.62, 0.7, f, INK);
  },
  fly(g, { f = 0 }) {
    put(g, ball(), "#4b5a6b", [0, 0.5, -0.45], [0, 0, 0], [0.32, 0.3, 0.46]);
    put(g, ball(), "#64788c", [0, 0.52, 0.08], [0, 0, 0], [0.3, 0.29, 0.32]);
    put(g, ball(), "#64788c", [0, 0.54, 0.45], [0, 0, 0], [0.24, 0.22, 0.2]);
    for (const s of [-1, 1]) {
      put(g, ball(), "#e8202a", [0.2 * s, 0.64, 0.54], [0, 0, 0], [0.18, 0.2, 0.17]);
      put(g, ball(), "#ffffff", [0.17 * s, 0.72, 0.68], [0, 0, 0], 0.045);
      const w = group(g, [0.14 * s, 0.76, 0], [0, 0.35 * s, s * (0.2 + Math.sin(f * TAU) * 0.6)]);
      put(w, ball(), glass("#dff4ff", 0.7), [0.5 * s, 0, -0.18], [0, 0.5 * s, 0], [0.55, 0.03, 0.25]);
    }
    for (const s of [-1, 1]) for (const z of [-0.15, 0.1, 0.32]) put(g, cap(0.03, 0.26), INK, [0.2 * s, 0.24, z], [0, 0, 0.5 * s]);
  },
  hopper(g, { f = 0 }) {
    const c = "#5fae2e";
    legs(g, f, 0.18, 0.4, "#3b7a18", 2);
    put(g, cap(0.24, 0.9), c, [0, 0.44, -0.2], [Math.PI / 2 - 0.12, 0, 0]);
    put(g, cap(0.2, 0.8), "#8ed14a", [0, 0.58, -0.34], [Math.PI / 2 - 0.1, 0, 0]);
    put(g, ball(), c, [0, 0.62, 0.56], [0, 0, 0], [0.26, 0.31, 0.27]);
    eyes(g, 0.19, 0.76, 0.66, 0.13);
    for (const s of [-1, 1]) {
      const k = Math.sin(f * TAU) * 0.12;
      put(g, cap(0.09, 0.62), c, [0.3 * s, 0.66 + k, -0.3], [0.8 + k, 0, 0.12 * s]);
      put(g, cap(0.045, 0.74), "#3b7a18", [0.36 * s, 0.5 + k, -0.72], [-0.5, 0, 0]);
    }
    antennae(g, 0.1, 0.88, 0.62, f, "#3b7a18");
  },
  roach(g, { f = 0 }) {
    legs(g, f, 0.42, 0.7, "#4a2410");
    put(g, ball(), "#8f4a1d", [0, 0.32, -0.2], [0, 0, 0], [0.54, 0.3, 0.92]);
    for (const s of [-1, 1]) put(g, ball(), "#b3632a", [0.2 * s, 0.44, -0.3], [0, 0.07 * s, -0.1 * s], [0.33, 0.24, 0.84]);
    put(g, ball(), "#6d3512", [0, 0.42, 0.44], [0, 0, 0], [0.48, 0.28, 0.32]);
    put(g, ball(), "#8f4a1d", [0, 0.36, 0.76], [0, 0, 0], [0.25, 0.2, 0.18]);
    eyes(g, 0.16, 0.5, 0.86, 0.11);
    antennae(g, 0.12, 0.5, 0.84, f, "#4a2410", 1.5);
  },
  mouse(g, { f = 0 }) {
    const c = "#9aa3b2", k = Math.sin(f * TAU);
    for (const s of [-1, 1]) for (const z of [-0.42, 0.3]) put(g, ball(), "#f5a9b8", [0.32 * s, 0.09, z + k * s * (z > 0 ? 0.13 : -0.13)], [0, 0, 0], [0.13, 0.09, 0.2]);
    put(g, ball(), c, [0, 0.52, -0.2], [0, 0, 0], [0.56, 0.52, 0.76]);
    put(g, ball(), "#c9d0dc", [0, 0.36, -0.08], [0, 0, 0], [0.46, 0.4, 0.66]);
    put(g, ball(), c, [0, 0.66, 0.5], [0, 0, 0], [0.4, 0.37, 0.42]);
    put(g, ball(), "#c9d0dc", [0, 0.58, 0.8], [0, 0, 0], [0.2, 0.16, 0.18]);
    put(g, ball(), "#e8506a", [0, 0.64, 0.98], [0, 0, 0], 0.08);
    for (const s of [-1, 1]) {
      put(g, cyl(0.28, 0.28, 0.08, 32), c, [0.36 * s, 1.04, 0.36], [Math.PI / 2 - 0.25, 0, -0.25 * s]);
      put(g, cyl(0.19, 0.19, 0.09, 32), "#f5a9b8", [0.36 * s, 1.04, 0.38], [Math.PI / 2 - 0.25, 0, -0.25 * s]);
    }
    eyes(g, 0.18, 0.82, 0.8, 0.12);
    for (let i = 0; i < 7; i++) put(g, ball(), "#f5a9b8", [Math.sin(i * 0.7 + f * TAU) * 0.07 * i, 0.3 + i * 0.03, -0.9 - i * 0.11], [0, 0, 0], 0.09 - i * 0.008);
  },

  // ------------------------------------------------------------------ towers
  t_dice: (g) => put(g, box(0.86, 0.86, 0.86, 0.14), dieMats(), [0, 0.5, 0], [0, 0.5, 0]),
  t_coin(g) {
    for (let i = 0; i < 3; i++) put(g, cyl(0.46, 0.46, 0.12, 48), gold(), [0.05 * ((i % 2) * 2 - 1), 0.07 + i * 0.135, 0]);
    const c = group(g, [0, 0.42, 0]);
    MODELS.coin(c, {});
    c.scale.setScalar(0.74);
  },
  t_ice(g) {
    for (const [x, y, z, r] of [[-0.14, 0.34, 0.1, 0.3], [0.16, 0.4, -0.08, 0.9], [-0.02, 0.72, 0.02, 0.5], [0.14, 0.92, 0.12, 1.3]]) put(g, box(0.34, 0.34, 0.34, 0.06), memo("ice", () => plastic("#bdeaff", { roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 })), [x, y, z], [r, r * 0.7, 0]);
    put(g, cyl(0.36, 0.28, 0.5, 36), "#4fc3f7", [0, 0.28, 0]);
    put(g, lathe("cup2", [[0, 0.02], [0.32, 0.02], [0.46, 0.92], [0.42, 0.92], [0.3, 0.08], [0, 0.08]]), glass("#dff6ff", 0.42)).renderOrder = 2;
  },
  t_shaved(g) {
    put(g, lathe("bowl", [[0, 0.02], [0.26, 0], [0.24, 0.08], [0.52, 0.3], [0.56, 0.46], [0.5, 0.46], [0, 0.3]]), "#1a9bf0");
    put(g, lathe("snow", curve([[0.5, 0.4], [0.5, 0.58], [0.36, 0.86], [0.18, 1.08], [0, 1.14]], 20)), "#ffffff");
    put(g, lathe("syr", curve([[0.4, 0.8], [0.35, 0.92], [0.2, 1.1], [0, 1.18]], 20)), "#ff5a8a");
    put(g, ball(), "#e8202a", [0, 1.24, 0], [0, 0, 0], 0.12);
  },
  t_pop(g) {
    put(g, cyl(0.46, 0.34, 0.74, 32), [stripes("#e8202a", "#ffffff", 12), pl("#ffffff"), pl("#ffffff")], [0, 0.38, 0]);
    for (let i = 0; i < 20; i++) {
      const r = i < 11 ? 0.36 : i < 17 ? 0.2 : 0.05, a = i * 2.4;
      put(g, ball(), i % 4 ? "#fff3c9" : "#ffdc7a", [Math.cos(a) * r, 0.8 + (0.4 - r) * 0.7 + (i % 3) * 0.03, Math.sin(a) * r], [0, 0, 0], 0.14 + (i % 3) * 0.015);
    }
  },
  t_chili(g) {
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      put(g, ball(), "#e8202a", [Math.sin(t * 2.6) * 0.16 - 0.05, 0.98 - t * 0.9, Math.cos(t * 2) * 0.05], [0, 0, 0], 0.3 * Math.pow(1 - t, 0.55) + 0.03);
    }
    put(g, ball(), "#22863f", [-0.05, 1.16, 0.03], [0, 0, 0], [0.24, 0.12, 0.24]);
    put(g, cap(0.05, 0.2), "#22863f", [-0.02, 1.34, 0], [0, 0, -0.3]);
    eyes(g, 0.12, 0.92, 0.26, 0.1);
    for (const s of [-1, 1]) put(g, box(0.18, 0.045, 0.05, 0.02), INK, [0.12 * s, 1.05, 0.32], [0, 0, 0.45 * s]);
  },
  t_card: (g) => MODELS.card(g),
  t_knight: (g) => MODELS.knight(g, {}),
  // tower standing on a base in its school's colour: "tower:dice,#ffffff"
  tower(g, { arg }) {
    const [type, color] = arg.split(",");
    put(g, cyl(0.78, 0.86, 0.2, 48), "#4a4350", [0, 0.1, 0]);
    put(g, cyl(0.7, 0.74, 0.16, 48), color, [0, 0.26, 0]);
    const top = group(g, [0, 0.34, 0]);
    MODELS["t_" + type](top, {});
    top.scale.setScalar(type === "chili" ? 1.5 : 1.28);
  },
  kernel(g) {
    for (const [x, y, z] of [[0, 0.3, 0], [0.24, 0.42, 0], [-0.22, 0.44, 0.06], [0.02, 0.58, 0.1], [0.05, 0.36, 0.26]]) put(g, ball(), "#fff3c9", [x, y, z], [0, 0, 0], 0.24);
    put(g, ball(), "#e0a030", [0, 0.24, 0.1], [0, 0, 0], 0.18);
  },
  icecube: (g) => put(g, box(0.8, 0.8, 0.8, 0.12), memo("ice1", () => plastic("#a8e4ff", { roughness: 0.05, clearcoat: 1 })), [0, 0.5, 0], [0.4, 0.6, 0]),

  // ------------------------------------------------------------------ town
  rider(g, { f = 0 }) {
    for (const z of [-0.62, 0.66]) {
      put(g, cyl(0.24, 0.24, 0.16, 32), "#2b2830", [0, 0.24, z], [0, 0, Math.PI / 2]);
      put(g, cyl(0.12, 0.12, 0.18, 20), steel(), [0, 0.24, z], [0, 0, Math.PI / 2]);
    }
    const c = "#1a9bf0";
    put(g, box(0.36, 0.14, 0.8, 0.06), c, [0, 0.32, 0.05]);
    put(g, box(0.4, 0.42, 0.62, 0.14), c, [0, 0.52, -0.46]);
    put(g, box(0.38, 0.1, 0.56, 0.05), "#2b2830", [0, 0.76, -0.36]);
    put(g, box(0.42, 0.62, 0.14, 0.06), c, [0, 0.66, 0.52], [-0.24, 0, 0]);
    put(g, ball(), c, [0, 0.42, 0.68], [0, 0, 0], [0.16, 0.12, 0.3]);
    put(g, cyl(0.04, 0.04, 0.74, 12), "#2b2830", [0, 1.02, 0.42], [0, 0, Math.PI / 2]);
    put(g, ball(), memo("lamp", () => new THREE.MeshBasicMaterial({ color: "#fff2a8" })), [0, 0.94, 0.58], [0, 0, 0], 0.11);
    // delivery box
    const s = emojiTex("⭐", "#ffc21a"), y = pl("#ffc21a");
    put(g, box(0.62, 0.56, 0.54, 0.05), [s, s, y, y, y, s], [0, 1.08, -0.82]);
    // rider
    const lean = Math.sin(f * TAU) * 0.03;
    const r = group(g, [0, 0.8, -0.2], [0.12, 0, lean]);
    put(r, cap(0.21, 0.3), "#e8202a", [0, 0.3, 0]);
    for (const k of [-1, 1]) {
      put(r, cap(0.075, 0.46), "#e8202a", [0.28 * k, 0.34, 0.3], [-1.15, 0, 0.1 * k]);
      put(r, cap(0.1, 0.36), "#2f4fd8", [0.15 * k, -0.02, 0.24], [Math.PI / 2 - 0.1, 0, 0]);
      put(r, cap(0.08, 0.26), "#2f4fd8", [0.16 * k, -0.26, 0.48], [-0.1, 0, 0]);
    }
    put(r, ball(), "#f3bd8e", [0, 0.78, 0.06], [0, 0, 0], 0.24);
    put(r, ball(), "#ffc21a", [0, 0.86, 0.02], [0, 0, 0], [0.3, 0.27, 0.31]);
    put(r, box(0.4, 0.14, 0.1, 0.04), memo("visor", () => plastic("#26313f", { roughness: 0.08 })), [0, 0.82, 0.27]);
  },
  // market stall with the food on its sign: "shop:🍜"
  shop(g, { arg = "🍜" }) {
    put(g, box(1.5, 0.6, 0.8, 0.05), "#d79a58", [0, 0.3, 0]);
    put(g, box(1.6, 0.1, 0.94, 0.04), "#fff3da", [0, 0.63, 0]);
    for (const x of [-0.7, 0.7]) for (const z of [-0.34, 0.36]) put(g, cyl(0.04, 0.04, 1.3, 12), "#8a5328", [x, 0.72, z]);
    for (const x of [-0.45, 0, 0.45]) put(g, ball(), ["#e8202a", "#ffc21a", "#22b573"][Math.round(x * 2 + 1)], [x, 0.76, 0.16], [0, 0, 0], [0.18, 0.13, 0.18]);
    for (let i = 0; i < 6; i++) put(g, box(0.29, 0.07, 1.15, 0.03), i % 2 ? "#ffffff" : "#e8202a", [-0.71 + i * 0.284, 1.42, 0.02], [0.3, 0, 0]);
    put(g, box(0.86, 0.86, 0.1, 0.06), [pl(INK), pl(INK), pl(INK), pl(INK), emojiTex(arg, "#fff8e6"), pl(INK)], [0, 1.98, 0.1], [-0.3, 0, 0]);
  },
  home(g, { arg = "0" }) {
    const n = +arg % 4;
    const [wall, roof, door] = [["#fff3da", "#e8202a", "#1a9bf0"], ["#d6f0ff", "#2f4fd8", "#ffc21a"], ["#ffe0ea", "#7b4fd6", "#22b573"], ["#e9f7da", "#ff8a1f", "#e8202a"]][n];
    const win = memo("win", () => plastic("#8fd6ff", { roughness: 0.08 }));
    if (n === 2) {
      put(g, box(1.2, 1.9, 1.0, 0.05), wall, [0, 0.95, 0]);
      put(g, box(1.3, 0.14, 1.1, 0.04), roof, [0, 1.94, 0]);
      for (const y of [0.85, 1.45]) for (const x of [-0.33, 0.33]) put(g, box(0.34, 0.34, 0.06, 0.03), win, [x, y, 0.5]);
      put(g, box(0.36, 0.5, 0.06, 0.03), door, [0, 0.26, 0.51]);
      return;
    }
    put(g, box(1.4, 0.9, 1.1, 0.05), wall, [0, 0.45, 0]);
    put(g, extrude("roof", (s) => { s.moveTo(-0.92, 0); s.lineTo(0.92, 0); s.lineTo(0, 0.74); s.lineTo(-0.92, 0); }, 1.25, 0.04), roof, [0, 0.9, 0]);
    put(g, box(0.22, 0.5, 0.22, 0.03), "#b5643a", [0.42, 1.5, -0.2]);
    put(g, box(0.36, 0.58, 0.06, 0.03), door, [-0.28, 0.3, 0.55]);
    put(g, ball(), gold(), [-0.17, 0.3, 0.6], [0, 0, 0], 0.035);
    put(g, box(0.4, 0.36, 0.06, 0.03), win, [0.36, 0.5, 0.55]);
    for (const x of [-0.6, 0.62]) put(g, ball(), "#3fae4b", [x, 0.14, 0.62], [0, 0, 0], [0.2, 0.19, 0.16]);
  },
  car(g, { arg = "#e8202a" }) {
    put(g, box(0.86, 0.34, 1.7, 0.12), arg, [0, 0.36, 0]);
    put(g, box(0.72, 0.34, 0.86, 0.13), memo("cwin", () => plastic("#26313f", { roughness: 0.08 })), [0, 0.64, -0.08]);
    put(g, box(0.7, 0.08, 0.62, 0.04), arg, [0, 0.83, -0.08]);
    for (const x of [-0.4, 0.4]) {
      for (const z of [-0.52, 0.52]) put(g, cyl(0.19, 0.19, 0.14, 24), "#2b2830", [x, 0.2, z], [0, 0, Math.PI / 2]);
      put(g, ball(), "#fff2a8", [x * 0.68, 0.4, 0.84], [0, 0, 0], [0.1, 0.08, 0.05]);
      put(g, ball(), "#8f1218", [x * 0.68, 0.4, -0.84], [0, 0, 0], [0.1, 0.07, 0.05]);
    }
  },
  dog(g, { f = 0 }) {
    const c = "#d99a52", d = "#8a5328", k = Math.sin(f * TAU);
    for (const s of [-1, 1]) for (const z of [-0.4, 0.34]) put(g, cap(0.1, 0.26), c, [0.2 * s, 0.22, z], [k * 0.2 * s * (z > 0 ? 1 : -1), 0, 0]);
    put(g, cap(0.28, 0.6), c, [0, 0.58, -0.04], [Math.PI / 2, 0, 0]);
    put(g, ball(), c, [0, 0.94, 0.56], [0, 0, 0], [0.33, 0.31, 0.3]);
    put(g, ball(), "#fff3da", [0, 0.84, 0.82], [0, 0, 0], [0.19, 0.15, 0.2]);
    put(g, ball(), INK, [0, 0.92, 1.0], [0, 0, 0], [0.09, 0.07, 0.06]);
    put(g, box(0.1, 0.03, 0.16, 0.012), "#ff6b81", [0, 0.72, 0.96], [0.3, 0, 0]);
    for (const s of [-1, 1]) put(g, ball(), d, [0.31 * s, 0.96, 0.5], [0, 0, 0.3 * s], [0.1, 0.26, 0.16]);
    eyes(g, 0.14, 1.04, 0.79, 0.075);
    put(g, cap(0.07, 0.4), c, [k * 0.14, 0.92, -0.58], [-0.5, 0, k * -0.6]);
    put(g, ring(0.25, 0.05), "#e8202a", [0, 0.76, 0.4], [0.5, 0, 0]);
  },
  barrier(g) {
    const m = tex("barr", 256, 64, (x) => {
      x.fillStyle = "#ffffff";
      x.fillRect(0, 0, 256, 64);
      x.fillStyle = "#e8202a";
      for (let i = -1; i < 6; i++) {
        x.beginPath();
        x.moveTo(i * 64, 64);
        x.lineTo(i * 64 + 32, 64);
        x.lineTo(i * 64 + 64, 0);
        x.lineTo(i * 64 + 32, 0);
        x.fill();
      }
    });
    const w = pl("#ffffff");
    for (const s of [-1, 1]) {
      put(g, box(0.12, 1.0, 0.1, 0.03), "#ff8a1f", [0.56 * s, 0.5, 0.16], [-0.3, 0, 0]);
      put(g, box(0.12, 1.0, 0.1, 0.03), "#ff8a1f", [0.56 * s, 0.5, -0.16], [0.3, 0, 0]);
      put(g, ball(), memo("warn", () => new THREE.MeshBasicMaterial({ color: "#ffb52e" })), [0.56 * s, 1.12, 0], [0, 0, 0], 0.13);
    }
    for (const [y, z] of [[0.78, 0.13], [0.42, 0.24]]) put(g, box(1.5, 0.28, 0.09, 0.03), [w, w, w, w, m, m], [0, y, z], [-0.3, 0, 0]);
  },
  bolt(g) {
    put(g, cyl(0.5, 0.5, 0.26, 6), steel(), [0, 0.16, 0]);
    put(g, cyl(0.32, 0.36, 0.14, 32), steel(), [0, 0.34, 0]);
    put(g, box(0.5, 0.06, 0.1, 0.02), "#4a4f5a", [0, 0.41, 0], [0, 0.5, 0]);
  },
  kid(g, { f = 0 }) {
    const k = Math.sin(f * TAU);
    for (const s of [-1, 1]) {
      put(g, cap(0.12, 0.26), "#2f4fd8", [0.15 * s, 0.32, k * 0.12 * s], [-k * 0.6 * s, 0, 0]);
      put(g, ball(), "#ffffff", [0.15 * s, 0.1, 0.06 + k * 0.24 * s], [0, 0, 0], [0.13, 0.09, 0.2]);
      put(g, cap(0.09, 0.3), "#ffc21a", [0.38 * s, 0.76, -k * 0.1 * s], [k * 0.7 * s, 0, 0.35 * s]);
    }
    put(g, cap(0.27, 0.26), "#ffc21a", [0, 0.76, 0]);
    put(g, ball(), "#f3bd8e", [0, 1.38, 0], [0, 0, 0], 0.4);
    put(g, ball(), "#3a2418", [0, 1.5, -0.06], [-0.2, 0, 0], [0.43, 0.36, 0.42]);
    put(g, ball(), "#3a2418", [0.1, 1.68, 0.2], [0, 0, 0.4], [0.28, 0.13, 0.2]);
    eyes(g, 0.15, 1.36, 0.36, 0.07);
    put(g, box(0.42, 0.44, 0.2, 0.06), "#e8202a", [0, 0.8, -0.32]);
    // shopping basket
    put(g, box(0.36, 0.22, 0.28, 0.05), "#22b573", [0.54, 0.5, 0.12]);
    put(g, ring(0.15, 0.025, Math.PI), "#167a4c", [0.54, 0.6, 0.12]);
  },
  // snake head for Ouroboros: "snake:#e8202a"
  snake(g, { arg = "#22b573" }) {
    put(g, ball(), arg, [0, 0.4, -0.3], [0, 0, 0], [0.44, 0.36, 0.55]);
    put(g, ball(), arg, [0, 0.46, 0.2], [0, 0, 0], [0.56, 0.38, 0.56]);
    put(g, ball(), "#fff3da", [0, 0.3, 0.32], [0, 0, 0], [0.48, 0.22, 0.48]);
    eyes(g, 0.28, 0.74, 0.36, 0.17);
    put(g, box(0.07, 0.03, 0.4, 0.012), "#e8202a", [0, 0.32, 0.9]);
    for (const s of [-1, 1]) put(g, box(0.05, 0.03, 0.2, 0.012), "#e8202a", [0.06 * s, 0.32, 1.12], [0, 0.6 * s, 0]);
    for (const s of [-1, 1]) put(g, ball(), INK, [0.11 * s, 0.5, 0.74], [0, 0, 0], 0.035);
  },
  bead: (g, { arg = "#22b573" }) => put(g, ball(), arg, [0, 0.5, 0], [0, 0, 0], [0.5, 0.42, 0.5]),

  // ------------------------------------------------------------------ pinball
  steelball: (g) => put(g, ball(), memo("chrome", () => metal("#e3e9ef", { roughness: 0.08, metalness: 1 })), [0, 1, 0]),
  bumper(g, { arg = "#1a9bf0" }) {
    put(g, cyl(0.98, 1, 0.26, 56), "#ffffff", [0, 0.13, 0]);
    put(g, ring(0.93, 0.08), steel(), [0, 0.3, 0], [Math.PI / 2, 0, 0]);
    put(g, lathe("bcap", curve([[0.8, 0.26], [0.84, 0.5], [0.76, 0.66], [0.45, 0.82], [0, 0.88]], 40)), arg);
    put(g, ring(0.56, 0.035), "#ffffff", [0, 0.8, 0], [Math.PI / 2, 0, 0]);
  },
};
function legs(g, f, x, len, c, pairs = 3) {
  for (let i = 0; i < pairs; i++) for (const s of [-1, 1]) {
    const swing = Math.sin(f * TAU + (i % 2 ? Math.PI : 0) + (s > 0 ? Math.PI : 0));
    const l = group(g, [x * 0.5 * s, 0.32, 0.26 - i * 0.26], [0, (0.5 - i * 0.5 + swing * 0.3) * -s, 0]);
    put(l, cap(0.05, len * 0.6), c, [len * 0.42 * s, 0.1, 0], [0, 0, Math.PI / 2 + 0.45 * s]);
    put(l, cap(0.04, len * 0.62), c, [len * 0.84 * s, -0.02, 0], [0, 0, 0.42 * s]);
  }
}
function antennae(g, x, y, z, f, c, k = 1) {
  for (const s of [-1, 1]) {
    const w = Math.sin(f * TAU + s) * 0.12;
    put(g, cap(0.028, 0.42 * k), c, [(x + 0.09) * s, y + 0.18 * k, z + 0.14 * k], [0.6, 0, -0.45 * s + w]);
    put(g, ball(), c, [(x + 0.19 * k) * s, y + 0.38 * k, z + 0.28 * k], [0, 0, 0], 0.05);
  }
}

// ------------------------------------------------------------------ meeple-merge pucks: "piece:3"
export const PIECES = {
  0: ["meeple:#e8202a", "#ff8a8d"], 1: ["die", "#8ec5ff"], 2: ["coin", "#ffd3a1"], 3: ["card", "#7bdc9a"], 4: ["hourglass", "#ffb877"],
  5: ["jigsaw:#6d4fe0", "#c3b8ff"], 6: ["pawn:#e0559b", "#ffc4de"], 7: ["gem", "#b2f1fb"], 8: ["crown", "#9d7bf0"], 9: ["trophy", "#ff7a5c"], 10: ["staygo", "#1a9bf0"],
  "-1": ["rainbow", "#ffffff"], "-2": ["sock", "#c4d4e8"],
};
/** A chunky round token of radius 1 lying in the x/y plane with the piece standing out of it, facing +z. */
export function puck(tier) {
  const [name, color] = PIECES[tier];
  const g = new THREE.Group();
  const rim = lathe("puck", [[0, -0.16], [0.9, -0.16], [0.97, -0.1], [0.985, 0.06], [0.95, 0.15], [0.86, 0.16], [0.82, 0.07], [0, 0.07]], 64);
  put(g, rim, color, [0, 0, 0], [Math.PI / 2, 0, 0]);
  put(g, geo("puckink", () => new THREE.CylinderGeometry(1.0, 1.0, 0.2, 64)), memo("inkb", () => new THREE.MeshBasicMaterial({ color: INK })), [0, 0, -0.14], [Math.PI / 2, 0, 0]).castShadow = false;
  const m = build(name, { f: 0.45 });
  const b = new THREE.Box3().setFromObject(m), size = b.getSize(new V3()), mid = b.getCenter(new V3());
  const s = 1.5 / Math.hypot(size.x, size.y);
  const hold = new THREE.Group();
  m.position.sub(mid);
  hold.add(m);
  hold.scale.set(s, s, s * Math.min(1, 0.9 / (size.z * s)));
  hold.position.z = 0.08 + Math.min(0.45, (size.z * s) / 2);
  hold.rotation.set(tier === 1 || tier === 10 ? 0.42 : 0.16, tier === 1 ? -0.55 : tier === 10 ? -0.4 : -0.2, 0);
  g.add(hold);
  return g;
}
MODELS.piece = (g, { arg }) => g.add(puck(arg));

export function build(name, opts = {}) {
  const i = name.indexOf(":");
  const key = i < 0 ? name : name.slice(0, i);
  const g = new THREE.Group();
  MODELS[key](g, { ...opts, ...(i < 0 ? {} : { arg: name.slice(i + 1) }) });
  return g;
}
export const names = () => Object.keys(MODELS);

// building blocks for models that live in their own file (gang.js)
export { put, ball, cyl, cone, box, cap, ring, lathe, extrude, group, eyes, pl, gold, steel, glass, tex, geo, pip, MODELS };
