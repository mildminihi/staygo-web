// Turns the models in models.js into small transparent pictures, so 2D canvas and HTML games can use them.
//   bake("ant", 96, { yaw, f, view })  ->  canvas (cached), or null when WebGL is missing: draw the old way then
//   url("home:1", 120)                 ->  data URL of the same picture
//   show(el, "trophy", 120, { spin })  ->  puts it in the page as a canvas, turning or animated if asked
// The picture is taken on demand, once per size, angle and frame. Light always comes from the top left.
import { THREE, Stage, INK } from "./core.js";
import { build } from "./models.js";

const VIEWS = { top: 0.86, high: 1.2, front: 0.3, flat: 0 }; // how far above the model the camera sits, in radians
const FIT = 0.86;
const cache = new Map();
const fits = new Map();
let stage = null, cam = null, dead = false;
const work = document.createElement("canvas");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function setup() {
  if (stage || dead) return !dead;
  try {
    if (!document.createElement("canvas").getContext("webgl2")) throw new Error("no WebGL2");
    stage = new Stage(document.createElement("div"));
    stage.ro.disconnect();
    stage.renderer.setPixelRatio(1);
    stage.canvas.addEventListener("webglcontextlost", () => ((dead = true), (stage = null)));
    stage.sun.position.set(-4, 9, 6);
    stage.setShadowSize(1.6);
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  } catch (e) {
    dead = true;
    console.warn("3D pictures unavailable", e);
  }
  return !dead;
}

// scale and centre so the model fits the picture at any yaw; measured once per name and view
const ROUND = /^(steelball|bumper|bead|cake|t_shaved)/; // same outline at any yaw: the picture radius is exactly the model radius
function fit(key, model, el, turns) {
  if (fits.has(key)) return fits.get(key);
  if (key.startsWith("boom")) return { k: 0.62, c: new THREE.Vector3() }; // grows into its frame
  const b = new THREE.Box3().setFromObject(model), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const r = turns ? Math.max(Math.hypot(s.x, s.z) / 2.25, s.x / 2, s.z / 2) : s.x / 2;
  const h = (s.y / 2) * Math.cos(el) + (turns ? r : s.z / 2) * Math.sin(el);
  const out = { k: FIT / (ROUND.test(key) ? s.x / 2 : Math.max(r, h)), c };
  fits.set(key, out);
  return out;
}

// copies the stage into x with an ink outline: the silhouette, stamped around the picture
function outlined(x, W, H, w) {
  x.imageSmoothingQuality = "high";
  if (w) {
    work.width = W;
    work.height = H;
    const s = work.getContext("2d");
    s.imageSmoothingQuality = "high";
    s.drawImage(stage.canvas, 0, 0, W, H);
    s.globalCompositeOperation = "source-in";
    s.fillStyle = INK;
    s.fillRect(0, 0, W, H);
    for (let i = 0; i < 14; i++) x.drawImage(work, Math.cos((i / 14) * 6.2832) * w, Math.sin((i / 14) * 6.2832) * w);
    // clear the ink behind the picture itself, so glass shows the page and not a dark shape
    x.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 4; i++) x.drawImage(work, 0, 0);
    x.globalCompositeOperation = "source-over";
  }
  x.drawImage(stage.canvas, 0, 0, W, H);
}

export function bake(name, px, { yaw = 0, f = 0, view = "top", ink = 0.022 } = {}) {
  px = Math.max(8, Math.round(px));
  const key = `${name}|${px}|${yaw.toFixed(2)}|${f.toFixed(3)}|${view}`;
  let out = cache.get(key);
  if (out) return out;
  if (!setup()) return null;
  try {
    const ss = px < 260 ? 2 : 1;
    const size = px * ss;
    stage.renderer.setSize(size, size, false);
    const model = build(name, { f });
    const el = VIEWS[view];
    const { k, c } = fit(name + view, model, el, view === "top" || view === "high");
    const turn = new THREE.Group();
    model.position.set(-c.x, -c.y, -c.z);
    turn.add(model);
    turn.rotation.y = yaw;
    turn.scale.setScalar(k);
    stage.scene.add(turn);
    cam.position.set(0, Math.sin(el) * 8, Math.cos(el) * 8);
    cam.lookAt(0, 0, 0);
    stage.renderer.render(stage.scene, cam);
    stage.scene.remove(turn);
    model.traverse((o) => o.userData.own && o.geometry.dispose());

    out = document.createElement("canvas");
    out.width = out.height = px;
    outlined(out.getContext("2d"), px, px, ink ? Math.max(0.7, px * ink) : 0);
  } catch (e) {
    console.warn("3D picture failed", name, e);
    dead = true;
    return null;
  }
  if (cache.size > 1600) cache.clear();
  cache.set(key, out);
  return out;
}

/** False without WebGL, or once it has been lost. */
export const alive = () => setup();

/**
 * One picture of a ready-made model measured in the page's own units: box = [width, height, anchorX, anchorY],
 * the same layout as a hand-drawn sprite, with the model's origin (its feet) landing on the anchor.
 */
export function shot(model, [w, h, ox, oy], res, { el = 0.3, yaw = 0, ink = 1.5 } = {}) {
  if (!setup()) return null;
  try {
    const W = Math.ceil(w * res), H = Math.ceil(h * res), ss = Math.max(W, H) < 420 ? 2 : 1;
    stage.renderer.setSize(W * ss, H * ss, false);
    const k = 2 / Math.max(w, h), foot = -h * 0.42 * k;
    const g = new THREE.Group();
    g.add(model);
    g.rotation.y = yaw;
    g.scale.setScalar(k);
    g.position.y = foot;
    stage.scene.add(g);
    Object.assign(cam, { left: -ox * k, right: (w - ox) * k, top: oy * k, bottom: (oy - h) * k });
    cam.updateProjectionMatrix();
    cam.position.set(0, foot + Math.sin(el) * 8, Math.cos(el) * 8);
    cam.lookAt(0, foot, 0);
    stage.renderer.render(stage.scene, cam);
    stage.scene.remove(g);
    Object.assign(cam, { left: -1, right: 1, top: 1, bottom: -1 });
    cam.updateProjectionMatrix();
    model.traverse((o) => o.userData.own && o.geometry.dispose());
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    outlined(out.getContext("2d"), W, H, ink * res);
    return out;
  } catch (e) {
    console.warn("3D picture failed", e);
    dead = true;
    return null;
  }
}

/** Heading in the picture (screen dx, dy) to the nearest of n yaw angles. */
export const heading = (dx, dy, n = 16) => (Math.round((Math.atan2(dx, dy) / (Math.PI * 2)) * n) / n) * Math.PI * 2;

const urls = new Map();
export function url(name, px, opts) {
  const c = bake(name, px, opts);
  if (!c) return null;
  if (!urls.has(c)) urls.set(c, c.toDataURL());
  return urls.get(c);
}

/**
 * Puts the picture inside `host` (replacing its text). spin: seconds per turn; loop: seconds per animation cycle;
 * once: plays the animation a single time. Stops by itself when the element leaves the page.
 */
export function show(host, name, px, { spin = 0, loop = 0, once = 0, ...opts } = {}) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const first = bake(name, px * dpr, opts);
  if (!first) return false;
  const c = document.createElement("canvas");
  c.width = c.height = first.width;
  c.style.cssText = `width:${px}px;height:${px}px;display:block;margin:auto`;
  c.setAttribute("aria-hidden", "true");
  const x = c.getContext("2d");
  x.drawImage(first, 0, 0);
  host.replaceChildren(c);
  if ((!spin && !loop && !once) || reduced.matches) return true;
  const t0 = performance.now();
  let last = "";
  const tick = (now) => {
    if (!c.isConnected) return;
    const s = (now - t0) / 1000;
    const o = { ...opts };
    if (spin) o.yaw = (opts.yaw || 0) + (Math.round(((s / spin) % 1) * 40) / 40) * Math.PI * 2;
    if (loop) o.f = Math.round(((s / loop) % 1) * 16) / 16;
    if (once) o.f = Math.round(Math.min(1, s / once) * 20) / 20;
    const k = o.yaw + "," + o.f;
    if (k !== last && c.offsetParent !== null) {
      last = k;
      const p = bake(name, px * dpr, o);
      if (p) {
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(p, 0, 0);
      }
    }
    if (!once || s < once) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return true;
}
