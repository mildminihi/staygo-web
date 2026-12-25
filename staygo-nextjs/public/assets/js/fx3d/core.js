// Shared 3D stage for the tools and games (three.js). Everything here is presentation only:
// each page picks its result first (crypto random) and the 3D scene is told what to land on.
//
// Pages load these modules with a dynamic import, so three.js is only downloaded where it is used,
// and keep their old animation as the fallback when can3D() is false (no WebGL, or reduced motion).
//
// three.min.js is three@0.188.0 trimmed to the classes used here. To rebuild it: list the exports in
// an entry file and run  esbuild entry.js --bundle --minify --format=esm --outfile=three.min.js
import * as THREE from "./three.min.js";

export const INK = "#231f20";
export const COLORS = ["#ffc21a", "#1a9bf0", "#e8202a", "#22b573", "#7b4fd6", "#ff8a1f", "#e0559b", "#2f4fd8"];
export const sfx = (n) => window.SFX?.play(n);
export const clamp01 = (t) => Math.min(1, Math.max(0, t));
export const smooth = (t) => ((t = clamp01(t)), t * t * (3 - 2 * t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeBack = (t) => ((t = clamp01(t) - 1), 1 + 2.4 * t * t * t + 1.4 * t * t);

let ok = null;
export function can3D() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (ok === null) {
    try {
      const gl = document.createElement("canvas").getContext("webgl2");
      ok = !!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      ok = false;
    }
  }
  return ok;
}

/** A transparent canvas filling `host`, with lights and soft shadows. It only draws while something moves. */
export class Stage {
  constructor(host, { fov = 32, shadowSize = 8 } = {}) {
    this.host = host;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const r = (this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = r.domElement;
    this.canvas.setAttribute("aria-hidden", "true");
    this.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
    host.prepend(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#e9d9bd", 1.1));
    const sun = (this.sun = new THREE.DirectionalLight("#fff6e4", 2.4));
    sun.position.set(-5, 12, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    this.setShadowSize(shadowSize);
    this.scene.add(sun, sun.target);
    this.#environment();
    this.fns = new Set();
    this.raf = 0;
    this.onresize = null;
    this.w = this.h = 0;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
  }
  setShadowSize(s) {
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -s;
    c.right = c.top = s;
    c.near = 0.5;
    c.far = 60;
    c.updateProjectionMatrix();
  }
  // a few bright panels to reflect, so plastic, glass and gold look like it
  #environment() {
    const env = new THREE.Scene();
    env.background = new THREE.Color("#b9b2a6");
    const panel = (x, y, z, w, h, power) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    panel(0, 9, 0, 9, 9, 3.2);
    panel(-9, 3, 4, 5, 9, 2.6);
    panel(9, 2, -3, 3, 8, 1.6);
    panel(0, 2, 10, 10, 2, 1.8);
    const gen = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = gen.fromScene(env, 0.03).texture;
    this.scene.environmentIntensity = 0.55;
    gen.dispose();
  }
  floor(opacity = 0.28) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity, color: INK }));
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }
  resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h || (w === this.w && h === this.h)) return;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.onresize?.();
    this.render();
  }
  render() {
    if (this.w && this.h) this.renderer.render(this.scene, this.camera);
  }
  /** Calls fn(dt, now) every frame until it returns false. Returns a function that stops it. */
  run(fn) {
    this.fns.add(fn);
    if (!this.raf) {
      let last = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        for (const f of [...this.fns]) if (f(dt, now) === false) this.fns.delete(f);
        this.render();
        this.raf = this.fns.size ? requestAnimationFrame(loop) : 0;
      };
      this.raf = requestAnimationFrame(loop);
    }
    return () => this.fns.delete(fn);
  }
  /** Runs fn(0..1) over ms. A timer finishes it if frames stop (background tab), so a draw never hangs. */
  tween(ms, fn) {
    return new Promise((done) => {
      const t0 = performance.now();
      let over = false;
      const end = () => {
        if (over) return;
        over = true;
        clearTimeout(guard);
        stop();
        fn(1);
        this.render();
        done();
      };
      const guard = setTimeout(end, ms + 700);
      const stop = this.run((_, now) => {
        const t = clamp01((now - t0) / ms);
        if (t >= 1) return end(), false;
        fn(t);
      });
    });
  }
  dispose() {
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    this.fns.clear();
    this.renderer.dispose();
    this.canvas.remove();
  }
}

export const plastic = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18, ...o });
export const metal = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.28, ...o });

const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
/** Ink outline in the STAYGO style: the same shape, slightly bigger, drawn inside out. */
export function outline(geometry, scale = 1.05) {
  const m = new THREE.Mesh(geometry, inkMat);
  m.scale.setScalar(scale);
  return m;
}

/** Box with rounded edges; keeps the UVs and one material group per side. */
export function roundedBox(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 24, 24, 14);
  const p = g.attributes.position, n = g.attributes.normal;
  const lim = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new THREE.Vector3(), c = new THREE.Vector3();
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

/** Texture from a 2D drawing. draw(ctx, w, h) */
export function drawTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Biggest font (px) up to `max` that fits text in `width`; leaves ctx.font set. */
export function fitFont(ctx, text, width, max, family = "Kanit, Mitr, sans-serif", weight = 700) {
  ctx.font = `${weight} ${max}px ${family}`;
  const w = ctx.measureText(text).width;
  const px = w > width ? Math.max(10, (max * width) / w) : max;
  ctx.font = `${weight} ${px}px ${family}`;
  return px;
}
export { THREE };

/** The fonts drawn onto dice, balls and the wheel. Wait for this before drawing them. */
export const fontsReady = () =>
  Promise.race([
    Promise.all([document.fonts.load("700 40px Fredoka", "0123"), document.fonts.load("700 40px Kanit", "กA"), document.fonts.load("600 40px Kanit", "กA")]).catch(() => {}),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
