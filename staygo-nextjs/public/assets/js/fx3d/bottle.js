// 3D glass bottle lying on the table, seen from straight above so it points exactly where the page says.
//   const b = createBottle(host);  b.place(cx, cy, lengthPx);  b.set(theta, omega);
import { THREE, Stage, metal, drawTexture, INK } from "./core.js";
export { can3D, fontsReady } from "./core.js";

const { Vector2: V2 } = THREE;

export function createBottle(host) {
  const stage = new Stage(host, { fov: 20, shadowSize: 5 });
  const { scene, camera } = stage;
  stage.sun.position.set(-5, 11, -4);
  const H = 24;
  camera.up.set(0, 0, -1);
  camera.position.set(0, H, 0);
  camera.lookAt(0, 0, 0);
  const floor = stage.floor(0.42);
  floor.position.y = -0.62;

  // profile (radius, height): 4 units long in total, neck toward +y
  const body = [[0, -2], [0.42, -2], [0.56, -1.94], [0.6, -1.8], [0.6, 0.35], [0.57, 0.62], [0.44, 0.92], [0.27, 1.16], [0.2, 1.36], [0.185, 1.72]];
  const smoothPts = new THREE.CatmullRomCurve3(body.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "centripetal").getPoints(90).map((p) => new V2(Math.max(0, p.x), p.y));
  const geo = new THREE.LatheGeometry(smoothPts, 72);
  const yaw = new THREE.Group(); // points the neck
  const roll = new THREE.Group(); // lies down and rocks
  roll.rotation.x = -Math.PI / 2;
  yaw.add(roll);
  scene.add(yaw);
  const add = (g, m, y = 0, shadow = false) => {
    const o = new THREE.Mesh(g, m);
    o.position.y = y;
    o.castShadow = shadow;
    roll.add(o);
    return o;
  };
  const drink = new THREE.LatheGeometry([[0, -1.9], [0.5, -1.88], [0.53, -1.75], [0.53, 0.3], [0.45, 0.62], [0, 0.66]].map((p) => new V2(...p)), 48);
  add(drink, new THREE.MeshStandardMaterial({ color: "#0d5c31", roughness: 0.35 }));
  add(geo, new THREE.MeshPhysicalMaterial({ color: "#2fae62", roughness: 0.05, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, depthWrite: false }), 0, true).renderOrder = 2;
  const inkGeo = new THREE.LatheGeometry(smoothPts.map((p) => new V2(p.x + 0.045, p.y * 1.012)), 48);
  add(inkGeo, new THREE.MeshBasicMaterial({ color: "#0b2f1a", side: THREE.BackSide }));
  add(new THREE.CylinderGeometry(0.235, 0.235, 0.3, 40), metal("#ffc94a"), 1.84, true);
  add(new THREE.TorusGeometry(0.225, 0.045, 12, 40), metal("#e0a52c"), 1.66).rotation.x = Math.PI / 2;
  // paper label all the way round, with the name on both sides so one always faces up
  const label = drawTexture(1024, 256, (x, w, h) => {
    x.fillStyle = "#fff9ed";
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#ffc21a";
    x.fillRect(0, 0, w, 26);
    x.fillRect(0, h - 26, w, 26);
    x.fillStyle = INK;
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = "800 74px Kanit, sans-serif";
    for (const c of [w * 0.25, w * 0.75]) x.fillText("STAYGO", c, h / 2 + 4);
  });
  const tag = add(new THREE.CylinderGeometry(0.635, 0.635, 0.95, 64, 1, true), new THREE.MeshPhysicalMaterial({ map: label, roughness: 0.55, clearcoat: 0.25 }), -0.72);
  tag.rotation.y = Math.PI / 2;
  tag.renderOrder = 3;

  let at = [0, 0, 100], rock = 0;
  function place(cx, cy, px) {
    at = [cx, cy, px];
    const unit = (2 * H * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, stage.h); // world units per pixel
    yaw.position.set((cx - stage.w / 2) * unit, 0, (cy - stage.h / 2) * unit);
    yaw.scale.setScalar((px * unit) / 4);
    floor.position.y = -0.62 * yaw.scale.x;
    stage.setShadowSize(px * unit);
    stage.sun.target.position.copy(yaw.position);
    stage.sun.position.set(yaw.position.x - 5, 11, yaw.position.z - 4);
    stage.render();
  }
  stage.onresize = () => place(...at);
  return {
    stage,
    place,
    set(theta, omega = 0) {
      yaw.rotation.y = -theta;
      // it rocks on its round side while it spins
      rock += omega * 0.016;
      roll.rotation.y = Math.sin(rock * 1.7) * Math.min(0.3, Math.abs(omega) * 0.012);
      stage.render();
    },
  };
}
