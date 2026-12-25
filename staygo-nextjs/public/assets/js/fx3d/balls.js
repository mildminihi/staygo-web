// A glass globe full of balls: bingo balls, or capsules with a slip of paper inside.
//   const m = createBallMachine(host, { kind: "bingo" | "capsule" });
//   m.fill(count, colorOf);
//   await m.draw({ color });              stir, then one ball rolls out and waits
//   await m.open({ label, small });       bingo: turns to show its number · capsule: pops open
import { THREE, Stage, metal, plastic, drawTexture, fitFont, INK, COLORS, clamp01, smooth, easeOut, easeBack, lerp, sfx } from "./core.js";
export { can3D, fontsReady } from "./core.js";

const { Vector3: V3 } = THREE;
const RG = 2.1; // globe radius
const CY = 1.5; // globe centre height
const MAXB = 30;

export function createBallMachine(host, { kind = "capsule" } = {}) {
  const stage = new Stage(host, { fov: 30, shadowSize: 6 });
  const { scene, camera } = stage;
  stage.sun.position.set(-5, 10, 9);
  const rb = kind === "bingo" ? 0.4 : 0.42;
  const add = (geo, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const inkBack = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

  // ---- machine
  const floor = stage.floor(0.24);
  floor.position.y = -2.7;
  const machine = new THREE.Group();
  scene.add(machine);
  const red = plastic("#e8202a"), gold = metal("#ffc94a");
  const baseGeo = new THREE.CylinderGeometry(1.35, 1.85, 1.7, 64);
  add(baseGeo, red, 0, -1.55, 0, machine);
  const ink = add(baseGeo, inkBack, 0, -1.55, 0, machine);
  ink.scale.set(1.035, 1.04, 1.035);
  ink.castShadow = false;
  add(new THREE.CylinderGeometry(1.95, 2.0, 0.24, 64), plastic("#b9121b"), 0, -2.52, 0, machine);
  add(new THREE.TorusGeometry(1.36, 0.13, 20, 64), gold, 0, -0.66, 0, machine).rotation.x = Math.PI / 2;
  const mouth = add(new THREE.CylinderGeometry(0.58, 0.58, 0.3, 48), new THREE.MeshBasicMaterial({ color: "#3a1013" }), 0, -1.65, 1.5, machine);
  mouth.rotation.x = Math.PI / 2 - 0.29;
  const lip = add(new THREE.TorusGeometry(0.6, 0.09, 16, 48), gold, 0, -1.62, 1.68, machine);
  lip.rotation.x = -0.29;
  const glass = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.04, transparent: true, opacity: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.2, depthWrite: false });
  const globe = add(new THREE.SphereGeometry(RG + 0.05, 64, 48), glass, 0, CY, 0, machine);
  globe.castShadow = false;
  globe.renderOrder = 5;
  const edge = add(new THREE.SphereGeometry(RG + 0.12, 64, 48), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, transparent: true, opacity: 0.16, depthWrite: false }), 0, CY, 0, machine);
  edge.castShadow = false;
  add(new THREE.SphereGeometry(0.24, 32, 24), gold, 0, CY + RG + 0.2, 0, machine);

  // ---- balls
  const geo = new THREE.SphereGeometry(rb, 32, 24);
  const top = new THREE.SphereGeometry(rb, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const bottom = new THREE.SphereGeometry(rb, 32, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const mats = {};
  const matOf = (c) => (mats[c] ||= plastic(c, { side: kind === "capsule" ? THREE.DoubleSide : 0 }));
  const milk = plastic("#fffdf6", { side: THREE.DoubleSide });
  const belt = new THREE.TorusGeometry(rb * 1.005, rb * 0.035, 8, 40);
  const inkMat = new THREE.MeshBasicMaterial({ color: INK });

  function makeBall(color, { front } = {}) {
    const g = new THREE.Group();
    g.userData.color = color;
    if (kind === "capsule") {
      const lid = new THREE.Group(), cup = new THREE.Mesh(bottom, milk), t = new THREE.Mesh(top, matOf(color));
      t.castShadow = cup.castShadow = true;
      const b = new THREE.Mesh(belt, inkMat);
      b.rotation.x = Math.PI / 2;
      lid.add(t);
      g.add(lid, cup, b);
      Object.assign(g.userData, { lid, cup, belt: b });
    } else {
      const m = new THREE.Mesh(geo, matOf(color));
      m.castShadow = true;
      g.add(m);
      // white number discs on two sides, like a real bingo ball
      for (const s of [1, -1]) {
        const spot = new THREE.Mesh(spotGeo(), new THREE.MeshStandardMaterial({ map: s === 1 ? front || blank() : blank(), roughness: 0.4 }));
        if (s === -1) spot.rotation.y = Math.PI;
        g.add(spot);
        if (s === 1) g.userData.front = spot;
      }
    }
    return g;
  }
  let spotG = null, blankT = null;
  // a cap of the sphere, bulging toward +z, with a flat (planar) texture on it
  function spotGeo() {
    if (spotG) return spotG;
    spotG = new THREE.SphereGeometry(rb * 1.006, 32, 12, 0, Math.PI * 2, 0, 0.86);
    spotG.rotateX(Math.PI / 2);
    const p = spotG.attributes.position, uv = spotG.attributes.uv, w = rb * Math.sin(0.86) * 2.02;
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / w, 0.5 + p.getY(i) / w);
    return spotG;
  }
  const spotTex = (small, label) =>
    drawTexture(256, 256, (x) => {
      x.fillStyle = "#fffdf6";
      x.fillRect(0, 0, 256, 256);
      x.strokeStyle = INK;
      x.lineWidth = 9;
      x.beginPath();
      x.arc(128, 128, 118, 0, 7);
      x.stroke();
      x.fillStyle = INK;
      x.textAlign = "center";
      if (small) {
        x.font = "700 54px Fredoka, Kanit, sans-serif";
        x.fillText(small, 128, 76);
      }
      const px = fitFont(x, String(label), 190, small ? 134 : 170, "Fredoka, Kanit, sans-serif");
      x.fillText(label, 128, (small ? 146 : 128) + px * 0.36);
    });
  const blank = () => (blankT ||= spotTex("", "?"));

  let balls = [];
  function fill(count, colorOf = (i) => COLORS[i % COLORS.length]) {
    for (const b of balls) scene.remove(b.g);
    balls = Array.from({ length: Math.min(MAXB, count) }, (_, i) => {
      const g = makeBall(colorOf(i));
      const p = new V3(Math.random() - 0.5, Math.random() - 0.6, Math.random() - 0.5).multiplyScalar(RG);
      g.quaternion.random();
      scene.add(g);
      return { g, p, v: new V3(), ax: new V3().randomDirection() };
    });
    for (let i = 0; i < 260; i++) physics(1 / 90, 0);
    sync();
    stage.render();
  }

  const d = new V3(), f = new V3();
  let stir = 0, clock = 0;
  function physics(dt, power) {
    clock += dt;
    const lim = RG - rb - 0.02;
    for (const b of balls) {
      b.v.y -= 16 * dt;
      if (power) {
        // an air jet from below plus a swirl
        const jet = Math.exp(-(b.p.x * b.p.x + b.p.z * b.p.z) * 0.9) * (b.p.y < 0.8 ? 1 : 0.2);
        f.set(-b.p.z * 9 + Math.sin(clock * 7 + b.ax.x * 9) * 12, 13 + jet * 46, b.p.x * 9 + Math.cos(clock * 6 + b.ax.y * 9) * 12);
        b.v.addScaledVector(f, dt * power);
      }
      b.v.multiplyScalar(1 - dt * (power ? 0.7 : 1.8));
      b.p.addScaledVector(b.v, dt);
      const L = b.p.length();
      if (L > lim) {
        d.copy(b.p).divideScalar(L);
        const vn = b.v.dot(d);
        if (vn > 0) b.v.addScaledVector(d, -vn * (vn > 1 ? 1.5 : 1));
        b.p.copy(d.multiplyScalar(lim));
      }
    }
    for (let it = 0; it < 2; it++)
      for (let i = 0; i < balls.length; i++)
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], b = balls[j];
          d.subVectors(b.p, a.p);
          const L = d.length();
          if (L >= rb * 2 || L < 1e-5) continue;
          d.divideScalar(L);
          const vn = f.subVectors(b.v, a.v).dot(d);
          if (vn < 0 && it === 0) {
            const k = vn < -1 ? 0.85 : 0.5;
            a.v.addScaledVector(d, vn * k);
            b.v.addScaledVector(d, -vn * k);
          }
          a.p.addScaledVector(d, (L - rb * 2) * 0.5);
          b.p.addScaledVector(d, (rb * 2 - L) * 0.5);
        }
  }
  function sync(dt = 0) {
    for (const b of balls) {
      b.g.position.set(b.p.x, b.p.y + CY, b.p.z);
      if (dt) b.g.rotateOnWorldAxis(b.ax, b.v.length() * dt * 1.6);
    }
  }

  // ---- camera: whole machine, then close on the ball that came out
  let near = 0;
  const lookA = new V3(0, 0.55, 0), look = new V3();
  const SHOW = new V3(0, -1.55, 4.1); // where the drawn ball stops
  function place() {
    const need = Math.max(3.85, 2.6 / Math.max(0.2, camera.aspect));
    const dist = need / Math.tan((camera.fov * Math.PI) / 360);
    look.copy(lookA).lerp(SHOW, near);
    camera.position.set(0, lerp(1.9, SHOW.y + 0.75, near), lerp(dist, SHOW.z + 4.6 / Math.min(1, camera.aspect), near));
    camera.lookAt(look);
  }
  stage.onresize = place;
  place();

  let out = null; // the drawn ball
  let paper = null;
  let token = 0;
  const zoom = (to, ms) => {
    const from = near;
    return stage.tween(ms, (t) => ((near = lerp(from, to, smooth(t))), place()));
  };
  function dropOut() {
    if (out) scene.remove(out);
    if (paper) scene.remove(paper), paper.material.map.dispose();
    out = paper = null;
  }
  function reset() {
    token++;
    dropOut();
    near = 0;
    place();
    stage.render();
  }

  async function draw({ color = COLORS[0], stirMs = 2100 } = {}) {
    reset();
    const my = token;
    stir = 1;
    let shake = 0, sound = 0;
    stage.run((dt) => {
      if (my !== token) return false;
      for (let i = 0; i < 2; i++) physics(dt / 2, stir);
      sync(dt);
      shake += dt * 38;
      machine.rotation.z = Math.sin(shake) * 0.012 * stir;
      if (stir && (sound += dt) > 0.11) (sound = 0), sfx("spin");
      if (!stir && balls.every((b) => b.v.lengthSq() < 0.05)) return (machine.rotation.z = 0), false;
    });
    await stage.tween(stirMs, () => {});
    if (my !== token) return;
    stir = 0;
    out = makeBall(color);
    scene.add(out);
    sfx("whoosh");
    const from = new V3(0, -1.65, 1.35), mid = new V3(0, -2.7 + rb, 2.7);
    const floorY = -2.7 + rb;
    zoom(1, 1250);
    let hit = 0;
    await stage.tween(1250, (t) => {
      if (my !== token) return;
      if (t < 0.3) out.position.lerpVectors(from, mid, t / 0.3).setY(lerp(from.y, floorY, (t / 0.3) ** 2));
      else {
        const u = (t - 0.3) / 0.7;
        out.position.set(0, floorY + Math.abs(Math.sin(u * Math.PI * 2)) * 0.55 * (1 - u) ** 1.5 + smooth(u) * (SHOW.y - floorY), lerp(mid.z, SHOW.z, easeOut(u)));
        const h = u > 0.48 ? 2 : 1;
        if (h > hit) (hit = h), sfx("bounce");
      }
      out.rotation.set(lerp(-Math.PI * 4, 0, easeOut(t)), 0, 0);
    });
    if (my !== token) return;
    // hovers and wobbles until someone opens it
    let c = 0;
    const waiting = out;
    stage.run((dt) => {
      if (out !== waiting || waiting.userData.opening) return false;
      c += dt;
      waiting.position.y = SHOW.y + Math.sin(c * 2.6) * 0.06;
      waiting.rotation.z = Math.sin(c * 9) * 0.1 * Math.max(0, Math.sin(c * 1.9));
    });
  }

  async function open({ label, small = "", ms } = {}) {
    if (!out) return;
    const my = token, b = out;
    b.userData.opening = true;
    if (kind === "bingo") {
      const spot = b.userData.front;
      let swapped = false;
      await stage.tween(ms || 750, (t) => {
        if (my !== token) return;
        b.rotation.set(0, Math.PI * 4 * easeOut(t), 0);
        if (t > 0.25 && !swapped) (swapped = true), (spot.material.map = spotTex(small, label)), (spot.material.needsUpdate = true);
        b.scale.setScalar(1 + 0.45 * easeBack(t));
        b.position.y = lerp(b.position.y, SHOW.y, t);
      });
      return;
    }
    const { lid, cup, belt: ring } = b.userData;
    paper = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 1, 24, 1),
      new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        roughness: 0.8,
        map: drawTexture(1024, 445, (x, w, h) => {
          x.fillStyle = "#fffdf3";
          x.fillRect(0, 0, w, h);
          x.strokeStyle = b.userData.color;
          x.lineWidth = 26;
          x.strokeRect(26, 26, w - 52, h - 52);
          x.fillStyle = INK;
          x.textAlign = "center";
          const px = fitFont(x, String(label), w - 150, 210);
          x.fillText(label, w / 2, h / 2 + px * 0.33);
        }),
      }),
    );
    paper.castShadow = true;
    paper.visible = false;
    scene.add(paper);
    const base = paper.geometry.attributes.position.clone();
    const curl = (u) => {
      // rolled into a tube at 0, flat at 1
      const p = paper.geometry.attributes.position;
      const k = (1 - u) * 5.2;
      for (let i = 0; i < p.count; i++) {
        const x = base.getX(i);
        if (k < 0.02) p.setXYZ(i, x, base.getY(i), 0);
        else p.setXYZ(i, Math.sin(x * k) / k, base.getY(i), (1 - Math.cos(x * k)) / k);
      }
      p.needsUpdate = true;
      paper.geometry.computeVertexNormals();
    };
    let popped = false;
    await stage.tween(ms || 1300, (t) => {
      if (my !== token) return;
      const shake = clamp01(t / 0.25);
      if (t < 0.25) {
        b.rotation.z = Math.sin(shake * 34) * 0.16 * shake;
        b.scale.setScalar(1 + shake * 0.14);
        return;
      }
      if (!popped) (popped = true), sfx("pop"), (paper.visible = true), (ring.visible = false), (b.rotation.z = 0);
      const u = (t - 0.25) / 0.75, e = easeOut(u);
      lid.position.set(e * 0.5, e * 0.78, -e * 0.3);
      lid.rotation.z = -e * 2.3;
      cup.position.set(-e * 0.25, -e * 0.62, -e * 0.3);
      cup.rotation.z = e * 0.4;
      paper.position.set(0, SHOW.y + 0.02 * e, SHOW.z + 0.7 * e);
      paper.rotation.z = (1 - e) * 1.2 - 0.03;
      paper.scale.setScalar(lerp(0.15, 0.66, easeBack(clamp01(u * 1.15))));
      curl(smooth(clamp01((u - 0.15) / 0.7)));
    });
  }

  return { stage, fill, draw, open, reset, dispose: () => stage.dispose() };
}
