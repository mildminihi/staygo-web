// The cast of แก๊งค์ซ่า ฝ่าบอร์ดเกม! as 3D models, for games/gang-survivors/art.js.
// Everything is measured in the game's world units with the feet at the origin, so a picture from here drops into
// the same box and anchor as the drawn sprite it replaces. Faces stay drawn: art.js puts them on top of the head.
//   paint("enemy", "pawn", f, box, res)  ->  canvas, or null (no WebGL, or no model): draw the old way
import { THREE, INK } from "./core.js";
import { shot, alive } from "./sprites.js";
export { alive };
import { put, ball, cyl, cone, box, cap, ring, lathe, extrude, group, eyes, pl, gold, steel, glass, tex, pip, MODELS } from "./models.js";

const { Vector3: V3 } = THREE;
const TAU = Math.PI * 2;
const UP = new V3(0, 1, 0);
const sin = (f) => Math.sin(f * TAU);
const hop = (f) => Math.abs(Math.sin(f * TAU));

/** A pointed lock of hair (or horn, or flame) from one point to another. */
function tuft(g, color, a, b, w) {
  const d = new V3(...b).sub(new V3(...a)), l = d.length();
  const m = put(g, lathe("tuft", [[0, -0.18], [0.3, -0.12], [0.48, 0.05], [0.5, 0.25], [0.36, 0.55], [0.17, 0.82], [0.03, 0.98], [0, 1]], 20), color, a, [0, 0, 0], [w, l, w]);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
const label = (k, w, h, bg, ink, text, font) =>
  tex("gl" + k, w, h, (x) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.fillStyle = ink;
    x.font = font;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(text, w / 2, h * 0.54);
  });
function brows(g, x, y, z, w, tilt = 0.42) {
  for (const s of [-1, 1]) put(g, box(1, 0.26, 0.26, 0.1), INK, [x * s, y, z], [0, 0, tilt * s], w);
}
const look = (g, x, y, z, r, angry) => {
  eyes(g, x, y, z, r);
  if (angry) brows(g, x * 1.05, y + r * 1.25, z + r * 0.75, r * 2);
};

// ------------------------------------------------------------------ the crew
function crew(g, L, f, walking) {
  const s = walking ? sin(f) : 0, up = walking ? hop(f) * 1.6 : 0;
  const hair = pl(L.hair, { roughness: 0.38, clearcoat: 0.35 });
  const b = group(g, [0, 0, 0], [0, walking ? 0.8 : 0.3, 0]); // side on when walking, so the stride shows
  for (const k of [-1, 1]) {
    const leg = group(b, [4.4 * k, 14, 0], [s * k * 0.75, 0, 0]);
    put(leg, cap(3.2, 7), L.pants, [0, -5, 0]);
    put(leg, ball(), "#2a2630", [0, -11.6, 1.6], [0, 0, 0], [3.9, 2.6, 5.4]);
    put(leg, box(7.4, 1.4, 10.4, 0.6), "#f4efe6", [0, -13.4, 1.6]);
  }
  const t = group(b, [0, up, 0]);
  const torso = lathe("torso", [[0, 0], [8.2, 0.2], [9.8, 2], [10.2, 7], [9.6, 13], [7.6, 17.6], [4.4, 19.6], [0, 20]]);
  put(t, torso, L.shirt, [0, 12.6, 0], [0, 0, 0], [1.04, 1, 0.82]);
  put(t, ring(4.6, 1), L.shirt, [0, 31.4, 0.6], [Math.PI / 2, 0, 0]);
  for (const k of [-1, 1]) {
    const arm = group(t, [9.8 * k, 28.4, 0], [-s * k * 0.95, 0, 0.42 * k]);
    put(arm, cap(3.3, 4.4), L.shirt, [0, -2.4, 0]);
    put(arm, ball(), L.skin, [0, -8.6, 0.6], [0, 0, 0], 3.7);
  }
  // the head does not turn with the body: the drawn face sits square on it
  const h = group(g, [1, 45 + up, 0]);
  put(h, ball(), L.skin, [0, 0, 0], [0, 0, 0], 17);
  for (const k of [-1, 1]) put(h, ball(), L.skin, [17 * k, -1.5, -1], [0, 0, 0], [2.6, 3.8, 2.8]);
  const shell = (r, span, tilt) => put(h, new THREE.SphereGeometry(r, 40, 24, 0, TAU, 0, span), hair, [0, 0.4, -0.3], [-tilt, 0, 0]).userData.own = true;
  const lock = (a, c, w) => tuft(h, hair, a, c, w);
  const style = L.hairStyle;
  if (style === "bowl") {
    shell(19.4, 1.52, 0.5);
    for (let i = -4; i <= 4; i++) lock([i * 3.7, 13.5 - Math.abs(i) * 0.7, 14.4 - Math.abs(i) * 1.5], [i * 4, 6 - (i % 2 ? 0.8 : 0), 18.6 - i * i * 0.62], 7);
  } else if (style === "quiff") {
    shell(18.2, 1.3, 0.62);
    lock([0.6, 14, 12], [1.2, 5.6, 17.6], 5.4); // widow's peak
    for (const [x, y, z, a, c, d, w] of [[-9, 13, 9, -4, 21, 4, 10], [-3, 14, 11, 3, 24, 5, 12], [4, 14, 11, 11, 24, 4, 12], [9, 13, 8, 17, 19, 1, 10], [0, 15, 2, 8, 23, -5, 13]]) lock([x, y, z], [a, c, d], w);
  } else if (style === "side") {
    shell(18.2, 1.42, 0.56);
    for (const [x, y, z, a, c, d, w] of [[-8, 15, 9, 3, 11, 16, 9], [-6, 15, 10, 10, 9, 14.6, 10], [-4, 16, 8, 16.5, 4.6, 9.4, 11], [-8, 14, 9, -16.4, 5, 8.6, 8], [-5, 17, 3, 11, 18.6, 0, 11]]) lock([x, y, z], [a, c, d], w);
  } else if (style === "swept") {
    shell(18.2, 1.42, 0.56);
    for (const [x, y, z, a, c, d, w] of [[-11, 13, 9, -3, 6, 17, 8], [-7, 14, 11, 4, 4.4, 17.6, 8.6], [-1, 14, 12, 11, 3.6, 15.4, 8.6], [5, 14, 10, 17, 4, 9.4, 8.6], [-10, 12, 6, -13, 21, 2, 9], [-4, 15, 5, -4, 24, 2, 10], [3, 15, 5, 7, 23, 1, 10], [9, 13, 4, 16, 18, 0, 9]]) lock([x, y, z], [a, c, d], w);
  } else if (style === "fringe") {
    shell(18.4, 1.42, 0.52);
    for (let i = -4; i <= 4; i++) lock([i * 3.1 + 0.6, 14.5 - Math.abs(i) * 0.8, 12.4 - Math.abs(i) * 1.1], [i * 4 + (i % 2 ? 1.4 : -0.6), i % 2 ? 4.4 : 6.4, 18 - i * i * 0.6], 6.6);
    for (const [x, a, c] of [[-8, -11, 19.6], [-1, -2, 22], [6, 8, 21], [10, 15, 17]]) lock([x, 13, 4], [a, c, 2], 9);
  } else {
    // spiky
    shell(18.2, 1.42, 0.6);
    if (L.acc !== "cap") for (const [x, z, a, c, d] of [[-10, 6, -14, 19, 5], [-5, 6, -7, 24, 4], [1, 7, 1, 27, 4], [7, 6, 9, 24, 3], [11, 4, 16, 17, 2], [0, -4, 0, 24, -8]]) lock([x, 13, z], [a, c, d], 9);
    for (let i = -3; i <= 3; i++) lock([i * 4, 14 - Math.abs(i), 12 - Math.abs(i)], [i * 4.7, 6 + (i % 2) * 1.2, 17 - i * i * 0.8], 7);
  }
  if (L.acc === "cap") {
    put(h, new THREE.SphereGeometry(19, 40, 20, 0, TAU, 0, 1.35), L.accColor, [0, 2.6, -0.4], [-0.3, 0, 0]).userData.own = true;
    put(h, cyl(11, 11, 1.8), L.accColor, [5, 9.4, 15], [0.16, 0, -0.06], [1, 1, 0.8]);
    put(h, ball(), "#ffc21a", [0, 21, -5], [0, 0, 0], 2.2);
  }
  return up;
}

// ------------------------------------------------------------------ board-game enemies: f runs 0..1 over one waddle
const ENEMY = {
  pawn(g, f) {
    const p = group(g, [0, hop(f) * 2.4, 0], [0, 0.35, sin(f) * 0.13]);
    put(p, lathe("gpawn", [[0, 0], [11.4, 0], [12, 1.4], [11.4, 3.6], [8.6, 5.4], [5.6, 11], [4.2, 18.4], [6.8, 19.4], [7.2, 20.6], [6.4, 21.8], [0, 22]]), "#f0cd8c");
    put(p, ball(), "#f0cd8c", [0, 28, 0], [0, 0, 0], 8.6);
    look(p, 3.5, 28.6, 7, 2.7, true);
  },
  card(g, f) {
    const face = tex("gcard", 160, 224, (x, w, h) => {
      x.fillStyle = "#fffdf6";
      x.fillRect(0, 0, w, h);
      x.fillStyle = "#e8202a";
      x.textAlign = "center";
      x.font = "64px sans-serif";
      x.fillText("♥", 38, 62);
      x.fillText("♥", w - 38, h - 18);
    });
    const p = group(g, [sin(f) * 2, 1 + hop(f) * 2, 0], [-0.1, 0.42 + sin(f) * 0.25, sin(f) * 0.2]);
    const side = pl("#ffffff");
    put(p, box(20, 28, 2.6, 0.9), [side, side, side, side, face, pl("#1a9bf0")], [0, 15, 0]);
    look(p, 3.8, 15.4, 1.6, 2.6);
  },
  die(g, f) {
    const front = tex("gdie", 128, 128, (x) => {
      x.fillStyle = "#fffaf0";
      x.fillRect(0, 0, 128, 128);
      x.fillStyle = INK;
      for (const a of [30, 64, 98]) { x.beginPath(); x.arc(a, 97, 10.5, 0, TAU); x.fill(); }
    });
    const p = group(g, [0, hop(f) * 3.4, 0], [0, 0.5, sin(f) * 0.16]);
    put(p, box(22, 22, 22, 3.6), [pip(4, "#fffaf0", INK), pip(2, "#fffaf0", INK), pip(1, "#fffaf0", INK), pip(6, "#fffaf0", INK), front, pip(5, "#fffaf0", INK)], [0, 11, 0]);
    look(p, 4.8, 14, 10.6, 3.1, true);
  },
  jigsaw(g, f, color = "#4c97f5", s = 1) {
    const shape = (h) => {
      h.moveTo(-11, 0); h.lineTo(11, 0); h.lineTo(11, 7.4);
      h.absarc(13.4, 11, 4.2, -2.2, 2.2, false);
      h.lineTo(11, 22); h.lineTo(3, 22);
      h.absarc(0, 24.4, 4.2, -0.6, Math.PI + 0.6, false);
      h.lineTo(-11, 22); h.lineTo(-11, 0);
    };
    const p = group(g, [0, 1 + hop(f) * 2.6 * s, 0], [0, 0.42, sin(f) * 0.15]);
    p.scale.setScalar(s);
    put(p, extrude("gjig", shape, 5, 1), color);
    look(p, 4.2, 14, 4, 3);
    put(p, ring(3, 0.65, Math.PI), INK, [0, 8.4, 3.8], [0, 0, Math.PI]);
  },
  piece(g, f) { ENEMY.jigsaw(g, f, "#8fbcff", 0.62); },
  timer(g, f) {
    const p = group(g, [0, 3 + hop(f) * 1.6, 0], [0, 0.32, sin(f) * 0.12]);
    for (const k of [-1, 1]) put(p, cap(1.5, 4), "#7c1219", [6 * k, 0, 0], [0, 0, 0.45 * k]);
    put(p, cyl(12, 12, 9, 48), "#ef3b3b", [0, 12, 0], [Math.PI / 2, 0, 0]);
    put(p, ring(10.4, 1.5), "#ef3b3b", [0, 12, 4.4]);
    put(p, cyl(9.6, 9.6, 1, 48), "#ffffff", [0, 12, 4.4], [Math.PI / 2, 0, 0]);
    put(p, cyl(2, 2, 4), steel(), [0, 25, 0]);
    put(p, cyl(3.8, 3.8, 3), "#ef3b3b", [0, 27.6, 0]);
    put(p, box(1.6, 7, 1, 0.3), "#e8202a", [Math.sin(f * TAU) * 3, 12 + Math.cos(f * TAU) * 3, 5.6], [0, 0, -f * TAU]);
    look(p, 4.2, 10, 5, 2.5, true);
  },
  token(g, f) {
    ["#e8202a", "#1a9bf0", "#ffc21a"].forEach((c, i) => {
      const y = 4.6 + i * (9 + hop(f + 0.12 * i) * 1.1), p = group(g, [sin(f - i * 0.1) * 1.3 * i, y, 0], [0, i * 0.4, sin(f) * 0.03 * i]);
      put(p, cyl(18.6, 18.6, 7.4, 56), c);
      put(p, ring(18.2, 1), c, [0, 3, 0], [Math.PI / 2, 0, 0]);
      for (let k = 0; k < 8; k++) put(p, box(6, 7.6, 1.6, 0.5), "#fffaf0", [Math.sin((k / 8) * TAU) * 18.2, 0, Math.cos((k / 8) * TAU) * 18.2], [0, (k / 8) * TAU, 0]);
      if (i === 2) {
        put(p, ring(12.5, 0.8), "#fffaf0", [0, 3.7, 0], [Math.PI / 2, 0, 0]);
        look(p, 6, 6.6, 9, 4.4, true);
        p.rotation.y = 0.25;
      }
    });
  },
  wizard(g, f) {
    const p = group(g, [0, hop(f) * 2, 0], [0, 0.3, sin(f) * 0.08]);
    put(p, lathe("grobe", [[0, 0], [10.6, 0], [11.4, 1.4], [10.4, 6], [7, 14], [4, 17], [0, 17.4]]), "#7430e0");
    put(p, ball(), "#c9b8ff", [0, 21, 0], [0, 0, 0], 7.6);
    put(p, cyl(11.4, 11.8, 1.8, 40), "#4c1d95", [0, 26, -0.6], [-0.12, 0, 0]);
    put(p, cone(8, 18), "#4c1d95", [0.6, 35, -1.6], [-0.16, 0, -0.14]);
    put(p, ring(7.4, 1.1), gold(), [0, 27.6, -0.8], [Math.PI / 2 - 0.12, 0, 0]);
    look(p, 3.2, 21, 6.2, 2.5, true);
    const st = group(p, [12.4, 11, 4], [0, 0, -0.2 - sin(f) * 0.22]);
    put(st, cyl(1.2, 1.2, 21, 12), "#8a4a1c");
    put(st, ball(), "#7430e0", [-1.4, -1, 0], [0, 0, 0], 2.8);
    const zap = extrude("gzap", (s) => { s.moveTo(1, 9); s.lineTo(-4, 2.6); s.lineTo(-0.6, 3); s.lineTo(-2, -2); s.lineTo(4, 5); s.lineTo(0.8, 4.8); s.lineTo(1, 9); }, 1.2, 0.4);
    put(st, zap, pl("#ffd21f", { emissive: "#ffb000", emissiveIntensity: 0.55 }), [0, 10.5, 0]);
  },
  sheet(g, f) {
    const paper = tex("gsheet", 160, 208, (x, w, h) => {
      x.fillStyle = "#fffaf0";
      x.fillRect(0, 0, w, h);
      x.fillStyle = "#e8202a";
      x.fillRect(22, 0, 3, h);
      x.fillStyle = "#8fc0f5";
      for (let y = 96; y < h; y += 24) x.fillRect(14, y, w - 28, 4);
    });
    const p = group(g, [0, 1 + hop(f) * 2, 0], [-0.08, 0.34, sin(f) * 0.12]);
    const side = pl("#efe6d2");
    put(p, box(22, 28, 2.4, 0.7), [side, side, side, side, paper, side], [0, 15, 0]);
    put(p, box(15, 3.4, 3.8, 1), steel(), [0, 28.4, 0]);
    look(p, 4.3, 21, 1.5, 2.8, true);
    const pen = group(p, [12.6, 12, 4], [0, 0, -0.5 - sin(f * 2) * 0.25]);
    pencil(pen);
  },
};
function pencil(g) {
  put(g, cyl(2, 2, 13, 6), "#ffc21a");
  put(g, cyl(2.1, 2.1, 1.6, 20), steel(), [0, 7, 0]);
  put(g, cyl(1.9, 1.9, 2.6, 20), "#ff8fae", [0, 9, 0]);
  put(g, cone(2, 4.4, 20), "#f5deb3", [0, -8.6, 0], [Math.PI, 0, 0]);
  put(g, cone(0.9, 2, 12), INK, [0, -10, 0], [Math.PI, 0, 0]);
}

// ------------------------------------------------------------------ bosses
const teeth = (g, n, w, y, z, up, size = 5) => {
  for (let i = 0; i < n; i++) put(g, cone(size * 0.62, size * 1.5, 4), "#fffdf2", [(-w / 2) + ((i + 0.5) * w) / n, y, z], [up ? 0 : Math.PI, 0, 0]);
};
const BOSS = {
  // open: 0 shut .. 1 wide
  mimic(g, f, open = 0) {
    const p = group(g, [0, 4, -14], [0, 0.16, 0]);
    const blue = pl("#1a8fe6");
    put(p, box(100, 50, 46, 4), blue, [0, 25, 0]);
    put(p, box(82, 26, 2.4, 1), [pl("#ffc21a"), pl("#ffc21a"), pl("#ffc21a"), pl("#ffc21a"), label("bg", 512, 162, "#ffc21a", INK, "BOARD GAME", "900 78px Kanit, sans-serif"), pl("#ffc21a")], [0, 24, 23]);
    put(p, box(92, 3, 38, 1), pl("#4a0d1c", { roughness: 0.8, clearcoat: 0 }), [0, 50, 0]);
    teeth(p, 11, 92, 53, 20, true, 6);
    for (const k of [-1, 1]) put(p, box(13, 8, 13, 2.4), "#0f6fb8", [36 * k, -1 + (f < 0.5) * (k > 0) * 2 + (f >= 0.5) * (k < 0) * 2, 14]);
    if (open > 0.12) {
      const e = group(p, [0, 54 + open * 8, 4]);
      for (const k of [-1, 1]) {
        put(e, ball(), pl("#ffffff"), [17 * k, 0, 0], [0, 0, 0], 8);
        put(e, ball(), pl("#ff2a2a", { emissive: "#c00010", emissiveIntensity: 0.8 }), [17 * k, 0, 4], [0, 0, 0], 5.2);
        put(e, ball(), INK, [17 * k, 0, 7.6], [0, 0, 0], 2.4);
      }
      const tongue = put(p, ball(), "#ff6f8f", [0, 50, 20], [0.3, 0, 0], [13, 3.4, 14 + open * 7]);
      tongue.position.z += open * 5;
    }
    const lid = group(p, [0, 52, -23], [-open * 1.05, 0, 0]);
    put(lid, box(106, 15, 51, 4), "#0f7fcf", [0, 9, 23]);
    put(lid, box(90, 1.6, 36, 0.7), "#ffc21a", [0, 17, 23]);
    teeth(lid, 11, 92, 0, 43, false, 6);
  },
  keeper(g, f) {
    const p = group(g, [0, 2 + hop(f) * 3, 0], [0, 0.34, sin(f) * 0.05]);
    const word = tex("grules", 340, 410, (x, w, h) => {
      x.fillStyle = "#7430e0";
      x.fillRect(0, 0, w, h);
      x.strokeStyle = "#ffc21a";
      x.lineWidth = 9;
      x.strokeRect(20, 20, w - 40, h - 40);
      x.fillStyle = "#ffc21a";
      x.font = "900 74px Kanit, sans-serif";
      x.textAlign = "center";
      x.fillText("RULES", w / 2, h - 62);
    });
    const v = pl("#7430e0"), page = pl("#fef3c7", { roughness: 0.8, clearcoat: 0 });
    put(p, box(62, 74, 16, 1.5), page, [2, 41, 0]);
    put(p, box(68, 82, 4, 1.6), [v, v, v, v, word, v], [0, 41, 9.6]);
    put(p, box(68, 82, 4, 1.6), v, [0, 41, -9.6]);
    put(p, box(5, 82, 23, 2), "#5a1fc0", [-34, 41, 0]);
    look(p, 13, 52, 12, 8.6, true);
    put(p, ring(11.5, 1.5), gold(), [13, 52, 15]);
    const cr = group(p, [0, 83, 0]);
    put(cr, cyl(21, 20, 6, 40), gold(), [0, 2, 0], [0, 0, 0], [1, 1, 0.55]);
    for (let i = -2; i <= 2; i++) {
      put(cr, cone(5.4, 15 - Math.abs(i) * 1.5, 4), gold(), [i * 8.6, 11, 5]);
      put(cr, ball(), i % 2 ? "#1a9bf0" : "#e8202a", [i * 8.6, 19.5 - Math.abs(i) * 0.8, 5], [0, 0, 0], 2.6);
    }
    const hm = group(p, [-43, 38, 10], [0, 0.2, 0.2 + sin(f) * 0.24]);
    put(hm, cyl(3, 3, 38, 16), "#8a4a1c", [0, 0, 0]);
    put(hm, cyl(8, 8, 25, 32), "#b4632a", [0, 20, 0], [0, 0, Math.PI / 2]);
    for (const k of [-1, 1]) put(hm, cyl(8.8, 8.8, 4, 32), gold(), [10 * k, 20, 0], [0, 0, Math.PI / 2]);
  },
  dragon(g, f) {
    const p = group(g, [0, 1 + hop(f) * 1.6, 0], [0, 0.34, 0]);
    const red = pl("#e8202a");
    put(p, box(44, 40, 40, 8), red, [0, 23, 0]);
    put(p, box(33, 15, 16, 6), red, [0, 16, 23]);
    const jaw = group(p, [0, 9, 14], [0.12 + hop(f) * 0.24, 0, 0]);
    put(jaw, box(30, 6, 18, 2.6), "#b81420", [0, -3, 8]);
    teeth(p, 5, 28, 8, 29, false, 4.4);
    for (const k of [-1, 1]) {
      put(p, ball(), "#7c0d16", [7 * k, 20, 30.6], [0, 0, 0], 2);
      tuft(p, "#ffc21a", [14 * k, 41, -3], [22 * k, 60, -9], 11);
      tuft(p, "#ff8a1f", [21 * k, 26, -6], [33 * k, 31, -17], 11);
    }
    for (let i = 0; i < 3; i++) tuft(p, "#ffc21a", [0, 42 - i * 4, 6 - i * 13], [0, 53 - i * 5, -1 - i * 15], 9);
    look(p, 10.5, 33, 18.5, 6.4, true);
  },
  seg(g, f, face = 1) {
    const bg = "#fffaf0", o = [2, 5, face === 6 ? 1 : 6, 1, face, 3];
    put(g, box(32, 32, 32, 5.4), o.map((n) => pip(n, bg, n === 6 ? "#e8202a" : INK)), [0, 17, 0], [0, 0.42, 0]);
  },
};

// ------------------------------------------------------------------ things on the table: footprint radius about 40
const SET = [["#1a8fe6", "#ffc21a"], ["#e8202a", "#fff3d6"], ["#22a865", "#ffc21a"], ["#7d52e8", "#fde68a"]];
const OBST = {
  box(g, f, h) {
    const [c, l] = SET[h], p = group(g, [0, 0, -14], [0, -0.3, 0]);
    const wrap = pl(c), tag = label("ob" + h, 256, 112, l, INK, ["PARTY", "QUEST", "DUEL", "TRIVIA"][h], "900 60px Kanit, sans-serif");
    put(p, box(72, 44, 44, 3), wrap, [0, 22, 0]);
    put(p, box(77, 15, 49, 3), wrap, [0, 47, 0]);
    put(p, box(56, 24, 2, 0.8), [pl(l), pl(l), pl(l), pl(l), tag, pl(l)], [0, 20, 22]);
    put(p, box(56, 2, 32, 0.8), [pl(l), pl(l), tag, pl(l), pl(l), pl(l)], [0, 54.6, 0]);
  },
  dice(g, f, h) {
    const red = h === 1 ? "#e8202a" : INK, m = [2, 5, [1, 1, 3, 2][h], 6, [3, 4, 5, 6][h], 3].map((n) => pip(n, "#fffaf0", red));
    put(g, box(56, 56, 56, 9), m, [0, 28, -14], [0, h % 2 ? 0.5 : -0.42, 0]);
  },
  books(g, f, h) {
    [["#7430e0", "#1a8fe6", "#e8202a"], ["#22a865", "#ffc21a", "#7430e0"], ["#e8202a", "#22a865", "#1a8fe6"], ["#ffc21a", "#7d52e8", "#22a865"]][h].forEach((c, i) => {
      const p = group(g, [i % 2 ? 4 : -3, i * 18, -14], [0, [-0.18, 0.2, -0.34][i], 0]), w = 78 - i * 7, d = 48 - i * 3;
      put(p, box(w - 5, 13, d - 3, 1), pl("#fef3c7", { roughness: 0.85, clearcoat: 0 }), [1.5, 9, 0]);
      for (const y of [1.6, 16.4]) put(p, box(w, 3.2, d, 1.4), c, [0, y, 0]);
      put(p, box(4, 18, d, 1.8), c, [-w / 2 + 1, 9, 0]);
      if (i === 2) put(p, box(26, 0.8, 18, 0.3), "#fff6d8", [2, 18.2, 0]);
    });
  },
  meeple(g, f, h) {
    const p = group(g, [0, 3, -6], [0, 0.4, 0]);
    p.scale.setScalar(56);
    MODELS.meeple(p, { arg: ["#e8202a", "#1a8fe6", "#ffc21a", "#22a865"][h] });
  },
  cards(g, f, h) {
    const back = ["#e8202a", "#1a8fe6", "#22a865", "#7d52e8"][h];
    for (let i = 0; i < 9; i++) put(g, box(46, 4, 62, 1.4), i === 8 ? back : i % 2 ? "#f1e7d2" : "#fffaf0", [((i * 7) % 5) - 2, 2.2 + i * 4.4, -12], [0, -0.3 + (((i * 5) % 4) - 1.5) * 0.05, 0]);
    put(g, box(28, 0.8, 42, 0.3), "#fffaf0", [-1, 39.8, -12], [0, -0.3, 0]);
    const face = tex("gob" + h, 160, 224, (x, w, y) => {
      x.fillStyle = "#fffaf0";
      x.fillRect(0, 0, w, y);
      x.fillStyle = h % 2 ? INK : "#e8202a";
      x.font = "130px sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(["♥", "♠", "♦", "♣"][h], w / 2, y / 2 + 8);
    });
    const s = pl("#ffffff");
    put(g, box(32, 45, 3, 1.2), [s, s, s, s, face, pl(back)], [5, 62, -12], [-0.12, 0.3, -0.22]);
  },
};

// ------------------------------------------------------------------ weapons and pickups; f is one turn
const facets = (g, c, s, f) => {
  const m = put(g, new THREE.OctahedronGeometry(1), pl(c, { flatShading: true, roughness: 0.12, clearcoat: 1, emissive: c, emissiveIntensity: 0.22 }), [0, 0, 0], [0, f * (TAU / 4) + 0.3, 0], [s * 0.86, s * 1.1, s * 0.86]);
  m.userData.own = true;
};
const PROJ = {
  dice(g, f) { put(g, box(11.6, 11.6, 11.6, 2), [2, 5, 1, 6, 3, 4].map((n) => pip(n, "#fffdf6", INK)), [0, 0, 0], [f * TAU, 0.5, f * TAU]); },
  cards(g) {
    const m = tex("gthrow", 100, 140, (x, w, h) => { x.fillStyle = "#fffdf6"; x.fillRect(0, 0, w, h); x.fillStyle = "#e8202a"; x.font = "84px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("♠", w / 2, h / 2 + 4); });
    const s = pl("#fff");
    put(g, box(10.4, 14.4, 1.6, 0.6), [s, s, s, s, m, pl("#e8202a")], [0, 0, 0], [-0.25, 0.25, 0]);
  },
  coin(g, f) { const p = group(g, [0, 0, 0], [0.1, f * TAU, 0]); p.scale.setScalar(12); const q = group(p, [0, -0.62, 0]); MODELS.coin(q, {}); },
  popcorn(g) { for (const [x, y, z, r] of [[-3, 0, 0, 3.7], [3, 1, 1, 4], [0, 4, 0, 3.7], [0, -3, 1, 3.4], [0, 0.6, 3, 3.2]]) put(g, ball(), "#fff3cf", [x, y, z], [0, 0, 0], r); put(g, ball(), "#f2a72a", [0.6, -1, 5], [0, 0, 0], 2); },
  pencil(g) { pencil(group(g, [0, 0, 0], [0, 0, Math.PI / 2])); },
  knight(g) {
    const p = group(g, [0, 0, 0], [0, -1.1, 0]);
    p.scale.setScalar(21);
    MODELS.knight(p, { arg: "#3d4454" });
  },
  bookOpen(g) {
    const page = tex("gpages", 256, 220, (x, w, h) => {
      x.fillStyle = "#fffaf0";
      x.fillRect(0, 0, w, h);
      x.fillStyle = "#7430e0";
      for (const y of [52, 104, 156]) x.fillRect(28, y, w - 56, 12);
    });
    const s = pl("#efe2c2");
    for (const k of [-1, 1]) {
      const p = group(g, [0, 0, 0], [0.5, -0.24 * k, 0]);
      put(p, box(18, 18, 1.4, 0.5), "#7430e0", [9.2 * k, 0, -1.8]);
      put(p, box(17, 16.4, 2.4, 0.9), [s, s, s, s, page, s], [8.6 * k, 0, 0]);
    }
    const no = group(g, [8.6, 0.6, 5], [0.4, 0, 0]);
    put(no, ring(4.7, 1.1), "#e8202a");
    put(no, box(9, 1.8, 1.4, 0.4), "#e8202a", [0, 0, 0], [0, 0, 0.785]);
  },
  playerBase(g) {
    put(g, cyl(17, 18, 3.2, 56), "#e8940f", [0, 0.6, 0]);
    put(g, cyl(16.4, 17, 1.6, 56), "#ffd431", [0, 2.8, 0]);
    put(g, ring(13.4, 0.7), "#fff5a8", [0, 3.6, 0], [Math.PI / 2, 0, 0]);
  },
  gem1(g, f) { facets(g, "#1a9bf0", 6, f); },
  gem2(g, f) { facets(g, "#22b573", 7, f); },
  gem5(g, f) { facets(g, "#e8202a", 8.6, f); },
  chest(g) {
    const p = group(g, [0, 1, 0], [0, 0.38, 0]);
    put(p, box(30, 14, 20, 1.6), "#a65320", [0, 7, 0]);
    const lid = put(p, cyl(10, 10, 30, 40), "#bf6526", [0, 14, 0], [0, 0, Math.PI / 2], [0.86, 1, 1]);
    lid.castShadow = true;
    for (const x of [-11, 11]) { put(p, box(3.4, 14.4, 21, 0.7), gold(), [x, 7, 0]); put(p, cyl(10.6, 10.6, 3.4, 40), gold(), [x, 14, 0], [0, 0, Math.PI / 2], [0.86, 1, 1]); }
    put(p, box(31, 2, 21, 0.6), gold(), [0, 13.6, 0]);
    put(p, box(7, 8, 3, 1), gold(), [0, 12.4, 10.4]);
    put(p, ball(), INK, [0, 12, 12], [0, 0, 0], 1.3);
  },
  potion(g) {
    put(g, ball(), pl("#e8202a", { roughness: 0.08, clearcoat: 1, emissive: "#8a0010", emissiveIntensity: 0.5 }), [0, 9.4, 0], [0, 0, 0], 8.6);
    put(g, cyl(3.2, 3.6, 6, 28), glass("#ffe9ea", 0.75), [0, 19, 0]);
    put(g, ring(3.4, 0.8), glass("#ffffff", 0.8), [0, 21.6, 0], [Math.PI / 2, 0, 0]);
    put(g, cyl(2.8, 2.4, 4.4, 20), "#a8622c", [0, 23.6, 0]);
    const heart = extrude("gheart", (s) => { s.moveTo(0, -3.4); s.bezierCurveTo(-6.4, 1, -3, 5, 0, 1.8); s.bezierCurveTo(3, 5, 6.4, 1, 0, -3.4); }, 0.8, 0.4);
    put(g, heart, "#ffffff", [0, 9.6, 8.4], [-0.08, 0, 0]);
  },
};

const VIEW = { obst: 0.52, crew: 0.3, enemy: 0.36, boss: 0.36, proj: 0.3 };
const FLAT = new Set(["cards", "pencil", "popcorn", "dice", "coin", "gem1", "gem2", "gem5"]);
const HAIR = new Set(["quiff", "side", "swept", "bowl", "fringe", "spiky"]);
const PARTS = { enemy: ENEMY, boss: BOSS, obst: OBST, proj: PROJ };

/** kind: crew | enemy | boss | obst | proj. arg: a crew member's look, a colour set, a die face, how far a lid is open. */
export function paint(kind, id, f, box, res, arg, walking) {
  const g = new THREE.Group();
  if (kind === "crew") {
    if (!HAIR.has(arg.hairStyle)) return null;
    crew(g, arg, f, walking);
  } else {
    if (!PARTS[kind][id]) return null;
    PARTS[kind][id](g, f, arg);
  }
  const el = kind === "proj" && FLAT.has(id) ? 0 : id === "playerBase" ? 0.34 : VIEW[kind];
  if (kind !== "obst") g.scale.y = 1 / Math.cos(el); // heights stay what the drawn sprite had
  return shot(g, box, res, { el, ink: kind === "proj" ? 1 : kind === "obst" || kind === "boss" ? 1.8 : 1.3 });
}
/** How high the head bobs at f, so the drawn face can follow it. */
export const bob = (f) => hop(f) * 1.6;
