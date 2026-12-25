// 3D coin toss:  const c = createCoin(host);  await c.flip(true /* heads */);
import { THREE, Stage, metal, drawTexture, INK, lerp } from "./core.js";
export { can3D, fontsReady } from "./core.js";

export function createCoin(host) {
  const stage = new Stage(host, { fov: 28, shadowSize: 4 });
  const { scene, camera } = stage;
  stage.floor(0.28).position.y = -0.1;
  const face = (draw) =>
    drawTexture(512, 512, (x) => {
      x.fillStyle = "#ffcf4d";
      x.fillRect(0, 0, 512, 512);
      x.lineWidth = 14;
      x.strokeStyle = "#a86f10";
      x.beginPath();
      x.arc(256, 256, 212, 0, 7);
      x.stroke();
      x.lineJoin = "round";
      x.fillStyle = "#fff1b8";
      x.strokeStyle = INK;
      draw(x);
    });
  const crown = face((x) => {
    x.beginPath();
    [[130, 350], [110, 180], [190, 250], [256, 140], [322, 250], [402, 180], [382, 350]].forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.closePath();
    x.fill();
    x.stroke();
  });
  const zero = face((x) => {
    x.lineWidth = 62;
    x.beginPath();
    x.arc(256, 256, 100, 0, 7);
    x.stroke();
    x.lineWidth = 34;
    x.strokeStyle = "#fff1b8";
    x.stroke();
  });
  const coin = new THREE.Group();
  scene.add(coin);
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 80), metal("#eab02f"));
  edge.castShadow = true;
  const ink = new THREE.Mesh(new THREE.CylinderGeometry(1.265, 1.265, 0.26, 64), new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  coin.add(edge, ink);
  for (const [map, s] of [[crown, 1], [zero, -1]]) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), new THREE.MeshStandardMaterial({ map, metalness: 0.35, roughness: 0.3 }));
    m.rotation.x = (-s * Math.PI) / 2;
    m.position.y = s * 0.104;
    coin.add(m);
  }
  const place = () => {
    const d = 2.05 / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect);
    camera.position.set(0, d * 0.86, d * 0.52);
    camera.lookAt(0, 0.5, 0);
  };
  stage.onresize = place;
  place();
  let side = 0; // half turns so far; even = heads up
  return {
    stage,
    async flip(heads) {
      const from = side;
      let to = side + 9;
      if ((to % 2 === 0) !== heads) to++;
      side = to;
      const spin = Math.random() * 0.8 - 0.4;
      await stage.tween(1150, (t) => {
        // one tall arc, then two small bounces, flat on the table
        const a = Math.min(1, t / 0.74);
        coin.position.y = t < 0.74 ? 2.6 * 4 * a * (1 - a) * 0.62 : Math.abs(Math.sin(((t - 0.74) / 0.26) * Math.PI * 2)) * 0.22 * (1 - (t - 0.74) / 0.26);
        coin.rotation.x = lerp(from, to, a) * Math.PI + (t > 0.74 ? Math.sin((t - 0.74) * 60) * 0.12 * (1 - t) * 3.8 : 0);
        coin.rotation.z = spin * Math.sin(a * Math.PI) * 0.7;
        coin.scale.setScalar(1);
      });
      side = to % 2;
      coin.rotation.set(side * Math.PI, 0, 0);
      stage.render();
    },
  };
}
