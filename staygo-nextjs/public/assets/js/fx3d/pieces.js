// The board game pieces of มีเพิลรวมร่าง as real 3D tokens, drawn with an orthographic camera so they sit
// exactly on the game's 2D circles.
//   const p = createPieces(400, 600);  p.draw([{ tier, x, y, r, ang, s, vx }], widthPx)  ->  canvas to draw over the bag
import { THREE, Stage } from "./core.js";
import { puck } from "./models.js";

const U = 0.01; // world units per game unit

export function createPieces(W, H) {
  const stage = new Stage(document.createElement("div"));
  stage.ro.disconnect();
  const { scene, sun, renderer } = stage;
  renderer.setPixelRatio(1);
  const cam = new THREE.OrthographicCamera((-W * U) / 2, (W * U) / 2, (H * U) / 2, (-H * U) / 2, 0.1, 40);
  cam.position.set(0, 0, 15);
  sun.position.set(-4, 7, 11);
  stage.setShadowSize(3.8);
  // soft shadow on the back of the bag
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.22 }));
  wall.position.z = -0.3;
  wall.receiveShadow = true;
  scene.add(wall);

  const pool = new Map(); // tier -> tokens, reused frame to frame
  let width = 0, lost = false;
  stage.canvas.addEventListener("webglcontextlost", () => (lost = true));
  return {
    get lost() { return lost; },
    draw(list, px) {
      if (px !== width) {
        width = px;
        renderer.setSize(px, Math.round((px * H) / W), false);
      }
      const used = new Map();
      for (const b of list) {
        let all = pool.get(b.tier);
        if (!all) pool.set(b.tier, (all = []));
        const n = used.get(b.tier) || 0;
        used.set(b.tier, n + 1);
        let m = all[n];
        if (!m) {
          m = puck(b.tier);
          all.push(m);
          scene.add(m);
        }
        m.visible = true;
        m.position.set((b.x - W / 2) * U, (H / 2 - b.y) * U, 0);
        m.scale.setScalar(Math.max(0.01, b.r * U * b.s));
        // leans into the way it is moving, and rolls with the physics
        const lean = Math.max(-0.35, Math.min(0.35, (b.vx || 0) / 1400));
        m.rotation.set(0, lean, -b.ang, "YXZ");
      }
      for (const [tier, all] of pool) for (let i = used.get(tier) || 0; i < all.length; i++) all[i].visible = false;
      renderer.render(scene, cam);
      return stage.canvas;
    },
  };
}
