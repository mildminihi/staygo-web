// 3D prize wheel. The page keeps doing the maths (angle, winner, easing); this only draws that angle.
//   const w = createWheel(host, { logo });
//   w.setSlices(names, colors);  w.update(rotation, { speed, focus });  w.tick();
import { THREE, Stage, metal, plastic, drawTexture, fitFont, INK, lerp, clamp01 } from "./core.js";
export { can3D, fontsReady } from "./core.js";

const TAU = Math.PI * 2;
const R = 3; // radius of the painted face
const BULBS = 24;

export function createWheel(host, { logo } = {}) {
  const stage = new Stage(host, { fov: 28, shadowSize: 6 });
  const { scene, camera } = stage;
  stage.sun.position.set(-4, 7, 12);

  const rig = new THREE.Group();
  rig.rotation.set(-0.16, 0.2, 0);
  scene.add(rig);
  const cast = (m, on = true) => ((m.castShadow = on), (m.receiveShadow = true), m);

  // ---- turning part
  const spin = new THREE.Group();
  rig.add(spin);
  const side = cast(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.34, 96), plastic("#fffaf0")));
  side.rotation.x = Math.PI / 2;
  spin.add(side);
  const faceMat = new THREE.MeshPhysicalMaterial({ roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(R - 0.02, 96), faceMat);
  face.position.z = 0.175;
  face.receiveShadow = true;
  spin.add(face);
  let pegs = null;
  const pegGeo = new THREE.SphereGeometry(0.085, 16, 12);
  const pegMat = metal("#ffe9a8");

  // ---- fixed frame with chasing lights
  const ring = cast(new THREE.Mesh(new THREE.TorusGeometry(R + 0.24, 0.27, 24, 120), plastic("#e8202a")));
  const ringInk = new THREE.Mesh(new THREE.TorusGeometry(R + 0.24, 0.325, 16, 120), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  const trim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.02, 0.06, 12, 120), metal("#ffc94a"));
  trim.position.z = 0.2;
  rig.add(ring, ringInk, trim);
  const bulbMats = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: "#fff3c4", emissive: "#ffcf4a", emissiveIntensity: 0.4, roughness: 0.3 }));
  const bulbGeo = new THREE.SphereGeometry(0.105, 16, 12);
  for (let i = 0; i < BULBS; i++) {
    const a = (i / BULBS) * TAU + TAU / BULBS / 2;
    const b = new THREE.Mesh(bulbGeo, bulbMats[i % 2]);
    b.position.set(Math.sin(a) * (R + 0.26), Math.cos(a) * (R + 0.26), 0.25);
    rig.add(b);
  }

  // ---- hub
  const hub = new THREE.Group();
  rig.add(hub);
  const cap = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.3, 64), metal("#ffc94a")));
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.32;
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.54, 64), new THREE.MeshPhysicalMaterial({ color: "#fff", roughness: 0.35, clearcoat: 0.7 }));
  badge.position.z = 0.475;
  hub.add(cap, badge);
  if (logo) {
    const img = new Image();
    img.onload = () => {
      badge.material.map = drawTexture(256, 256, (x) => {
        x.fillStyle = "#fff";
        x.fillRect(0, 0, 256, 256);
        const k = Math.min(200 / img.width, 200 / img.height);
        x.drawImage(img, 128 - (img.width * k) / 2, 128 - (img.height * k) / 2, img.width * k, img.height * k);
      });
      badge.material.needsUpdate = true;
      stage.render();
    };
    img.src = logo;
  }

  // ---- pointer: hinged at the top, kicked by the pegs
  const pointer = new THREE.Group();
  pointer.position.set(0, R + 0.52, 0.42);
  rig.add(pointer);
  const arrow = (r, z, mat, open) => {
    const g = new THREE.CylinderGeometry(r, 0.02, 1.0 * (r / 0.3), 32, 1, open);
    const m = new THREE.Mesh(g, mat);
    m.position.y = -0.5;
    m.scale.z = 0.5;
    m.position.z = z;
    return m;
  };
  pointer.add(cast(arrow(0.3, 0, plastic("#ffc21a"))), arrow(0.36, 0, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }), true));
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), metal("#fff1c9"));
  pin.position.z = 0.1;
  pointer.add(pin);

  let key = "";
  function setSlices(list, colors) {
    const k = JSON.stringify(list);
    if (k === key) return;
    key = k;
    faceMat.map?.dispose();
    const n = list.length;
    const S = 2048, r = S / 2, s = TAU / n;
    faceMat.map = drawTexture(S, S, (x) => {
      x.fillStyle = "#fff3d6";
      x.fillRect(0, 0, S, S);
      if (!n) return;
      x.translate(r, r);
      // never put the same colour next to itself, including last→first
      const palette = n % colors.length === 1 ? colors.slice(0, -1) : colors;
      const max = Math.max(18, Math.min(r * 0.13, r * s * 0.55));
      x.textBaseline = "middle";
      x.textAlign = "right";
      for (let i = 0; i < n; i++) {
        const a0 = -Math.PI / 2 + i * s;
        const c = palette[i % palette.length];
        x.beginPath();
        x.moveTo(0, 0);
        x.arc(0, 0, r, a0, a0 + s);
        x.closePath();
        x.fillStyle = c;
        x.fill();
        x.strokeStyle = INK;
        x.lineWidth = n > 60 ? 3 : 7;
        x.stroke();
        if (r * s < 16) continue;
        x.save();
        x.rotate(a0 + s / 2);
        x.fillStyle = c === "#ffc21a" || c === "#ff8a1f" ? INK : "#fff";
        const px = fitFont(x, list[i], r * 0.62, max, "Kanit, Mitr, sans-serif", 600);
        let t = list[i];
        // very long names: shrink only so far, then cut
        if (px < max * 0.55) {
          x.font = `600 ${max * 0.55}px Kanit, Mitr, sans-serif`;
          while (t.length > 1 && x.measureText(t + "…").width > r * 0.62) t = t.slice(0, -1);
          t += "…";
        }
        x.fillText(t, r - 78, 0);
        x.restore();
      }
    });
    faceMat.needsUpdate = true;
    if (pegs) spin.remove(pegs), pegs.dispose();
    pegs = null;
    if (n >= 2 && n <= 60) {
      pegs = new THREE.InstancedMesh(pegGeo, pegMat, n);
      const m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) pegs.setMatrixAt(i, m.makeTranslation(Math.sin(i * s) * (R - 0.14), Math.cos(i * s) * (R - 0.14), 0.22));
      pegs.castShadow = true;
      spin.add(pegs);
    }
    stage.render();
  }

  let flap = 0, zoom = 0, zoomTo = 0, lit = 0, active = false;
  function place() {
    const fit = (R + 0.85) / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect);
    camera.position.set(lerp(0, 0.35, zoom), lerp(0.12, 1.9, zoom), lerp(fit, fit * 0.66, zoom));
    camera.lookAt(0, lerp(0.12, 1.75, zoom), 0);
  }
  stage.onresize = place;
  place();

  /** focus 0..1 pushes the camera in on the pointer for the last few slices */
  function update(rotation, { focus = 0 } = {}) {
    spin.rotation.z = -rotation;
    zoomTo = focus;
    if (!stage.fns.size) stage.render();
  }
  function start() {
    if (active) return;
    active = true;
    stage.run((dt) => {
      flap *= Math.exp(-dt * 16);
      pointer.rotation.z = -flap;
      zoom += (zoomTo - zoom) * Math.min(1, dt * 3.2);
      lit += dt * (active ? 9 : 3);
      bulbMats.forEach((m, i) => (m.emissiveIntensity = active ? (Math.floor(lit) % 2 === i ? 2.6 : 0.25) : 0.9));
      rig.rotation.y = lerp(0.2, 0, zoom);
      rig.rotation.x = lerp(-0.16, 0, zoom);
      place();
      if (!active && zoom < 0.002 && flap < 0.002) return (zoom = 0), place(), false;
    });
  }
  return {
    stage, setSlices, update, start,
    refresh: () => (key = ""),
    stop: () => ((active = false), (zoomTo = 0)),
    tick: () => (flap = clamp01(flap + 0.42) * 0.62),
  };
}
