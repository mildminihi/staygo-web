/* แก๊งค์ซ่า ฝ่าบอร์ดเกม! — vector art.
 * Every character, enemy, boss, projectile and floor tile is drawn with canvas paths, then
 * pre-rendered once per screen resolution into a sprite cache (plus a white "hit flash" copy).
 * Sprites are anchored at the feet: draw(ctx, sprite, x, y) puts the feet at (x, y).
 * Real art can replace a character later: set GS.ART_OVERRIDES[id] = 'art/<id>.png'.
 */
window.GS = window.GS || {};
(function (GS) {
  'use strict';

  const INK = '#231f20';
  GS.ART_OVERRIDES = GS.ART_OVERRIDES || {};
  let RES = 2;
  const cache = new Map();
  const images = {};

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function fillStroke(c, fill, lw = 2) { c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
  function ellipse(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
  function shadow(c, rx, ry = rx * 0.3) { c.fillStyle = 'rgba(35,31,32,0.18)'; ellipse(c, 0, 0, rx, ry); c.fill(); }
  // googly eyes looking right
  function eyes(c, x1, x2, y, r, angry) {
    for (const x of [x1, x2]) {
      c.fillStyle = '#fff'; circle(c, x, y, r); c.fill(); c.lineWidth = 1.4; c.strokeStyle = INK; c.stroke();
      c.fillStyle = INK; circle(c, x + r * 0.35, y + r * 0.1, r * 0.48); c.fill();
    }
    if (angry) {
      c.strokeStyle = INK; c.lineWidth = 1.8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x1 - r, y - r * 1.5); c.lineTo(x1 + r * 0.8, y - r * 0.9); c.stroke();
      c.beginPath(); c.moveTo(x2 + r, y - r * 1.5); c.lineTo(x2 - r * 0.8, y - r * 0.9); c.stroke();
    }
  }

  /* ---------- the crew ---------- */
  function drawCharacter(c, look, frame) {
    const step = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    shadow(c, 14, 4);
    // legs + shoes
    c.lineWidth = 2; c.strokeStyle = INK;
    for (const [x, s] of [[-7, step], [1, -step]]) {
      rr(c, x, -16 - Math.max(0, s) * 2, 6, 13, 3); fillStroke(c, look.pants);
      ellipse(c, x + 3.5 + s * 1.5, -2.5, 4.5, 2.6); fillStroke(c, INK, 1);
    }
    // arms
    for (const [x, s] of [[-12.5, -step], [12.5, step]]) { circle(c, x, -23 + s * 1.5, 4.2); fillStroke(c, look.skin, 1.6); }
    // body
    rr(c, -11, -33, 22, 20, 7); fillStroke(c, look.shirt);
    c.fillStyle = 'rgba(255,255,255,0.25)'; rr(c, -8, -30, 6, 10, 3); c.fill();
    // back hair
    const H = look.hair;
    if (look.hairStyle === 'long') { rr(c, -19, -60, 38, 34, 14); fillStroke(c, H); }
    if (look.hairStyle === 'bob') { rr(c, -20, -60, 40, 26, 12); fillStroke(c, H); }
    // head
    circle(c, 1, -45, 17); fillStroke(c, look.skin);
    // hair cap
    c.save();
    circle(c, 1, -45, 18.2); c.clip();
    c.fillStyle = H;
    c.beginPath(); c.ellipse(1, -62, 21, 11, 0, 0, Math.PI * 2); c.fill();
    // bangs
    c.beginPath();
    if (look.hairStyle === 'spiky' || look.hairStyle === 'short') {
      c.moveTo(-18, -48); c.lineTo(-13, -52); c.lineTo(-8, -56); c.lineTo(-2, -52); c.lineTo(4, -56); c.lineTo(10, -52); c.lineTo(20, -49); c.lineTo(20, -64); c.lineTo(-18, -64);
    } else if (look.hairStyle === 'bob' || look.hairStyle === 'long') {
      c.moveTo(-18, -44); c.quadraticCurveTo(-7, -50, 3, -56); c.quadraticCurveTo(12, -51, 20, -44); c.lineTo(20, -64); c.lineTo(-18, -64);
    } else if (look.hairStyle === 'fringe') {
      // messy bangs down to the brows
      c.moveTo(-18, -46); c.lineTo(-14, -50.5); c.lineTo(-10, -48.5); c.lineTo(-5, -51.5); c.lineTo(0, -48.5); c.lineTo(5, -51.5); c.lineTo(10, -48.5); c.lineTo(15, -51); c.lineTo(20, -46.5); c.lineTo(20, -64); c.lineTo(-18, -64);
    } else if (look.hairStyle === 'swept') {
      // messy fringe falling diagonally across the forehead
      c.moveTo(-18, -51); c.quadraticCurveTo(-6, -53, 4, -48); c.lineTo(8, -45); c.lineTo(11, -49); c.lineTo(15, -46); c.lineTo(20, -50); c.lineTo(20, -64); c.lineTo(-18, -64);
    } else if (look.hairStyle === 'side') {
      // side part, fringe brushed to one side
      c.moveTo(-18, -50); c.quadraticCurveTo(-9, -55, 2, -55); c.quadraticCurveTo(13, -52, 20, -46); c.lineTo(20, -64); c.lineTo(-18, -64);
    } else if (look.hairStyle === 'quiff') {
      // high hairline, everything pushed up
      // widow's peak: two arcs meeting in a point mid-forehead, like the top of a heart
      c.moveTo(-18, -50); c.quadraticCurveTo(-11, -58.5, -3, -56.5); c.quadraticCurveTo(0.8, -54, 2.2, -47);
      c.quadraticCurveTo(3.6, -54, 7.5, -56.5); c.quadraticCurveTo(15.5, -58.5, 20, -50); c.lineTo(20, -64); c.lineTo(-18, -64);
    } else if (look.hairStyle !== 'bowl') {
      c.moveTo(-18, -48); c.quadraticCurveTo(1, -55, 20, -48); c.lineTo(20, -64); c.lineTo(-18, -64);
    }
    c.fill();
    c.restore();
    circle(c, 1, -45, 17); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
    // top-of-head extras
    if (look.hairStyle === 'spiky') {
      c.beginPath(); c.moveTo(-14, -56); c.lineTo(-10, -68); c.lineTo(-4, -60); c.lineTo(1, -71); c.lineTo(6, -60); c.lineTo(12, -67); c.lineTo(15, -55); c.closePath(); fillStroke(c, H, 1.8);
    }
    if (look.hairStyle === 'curly') {
      for (const [x, y] of [[-13, -56], [-6, -62], [2, -64], [10, -61], [16, -54]]) { circle(c, x, y, 6); fillStroke(c, H, 1.6); }
    }
    if (look.hairStyle === 'bun') { circle(c, 1, -65, 6.5); fillStroke(c, H, 1.6); }
    if (look.hairStyle === 'bowl') {
      // thick mushroom cut: a dome over the head with heavy straight bangs to the brows
      c.beginPath(); c.moveTo(-18.6, -44); c.lineTo(-18.6, -48); c.arc(1, -48, 19.6, Math.PI, 0); c.lineTo(20.6, -44);
      c.lineTo(17.5, -44); c.lineTo(16.5, -51); c.lineTo(12, -52.5); c.lineTo(8, -51.5); c.lineTo(3, -52.5); c.lineTo(-2, -51.5); c.lineTo(-7, -52.5); c.lineTo(-12, -51.5); c.lineTo(-15, -51); c.lineTo(-15.8, -44); c.closePath();
      fillStroke(c, H, 1.8);
    }
    if (look.hairStyle === 'quiff') {
      c.beginPath(); c.moveTo(-12, -59); c.quadraticCurveTo(-5, -68, 7, -67); c.quadraticCurveTo(17, -66, 17, -57); c.quadraticCurveTo(5, -62, -12, -59); c.closePath(); fillStroke(c, H, 1.6);
    }
    if (look.hairStyle === 'fringe') {
      c.beginPath(); c.moveTo(-14, -58); c.quadraticCurveTo(-11, -64, -6, -61); c.quadraticCurveTo(-1, -66, 4, -61); c.quadraticCurveTo(10, -65, 15, -57); c.quadraticCurveTo(1, -61, -14, -58); c.closePath(); fillStroke(c, H, 1.5);
    }
    if (look.hairStyle === 'swept') {
      c.beginPath(); c.moveTo(-15, -57); c.lineTo(-12, -66); c.lineTo(-7, -61); c.lineTo(-2, -68); c.lineTo(3, -62); c.lineTo(9, -67); c.lineTo(13, -60); c.lineTo(17, -57); c.quadraticCurveTo(1, -64, -15, -57); c.closePath(); fillStroke(c, H, 1.6);
    }
    // face (looking a little to the right)
    if (look.brows === 'thick') {
      c.strokeStyle = look.hair; c.lineWidth = 2.6; c.lineCap = 'round';
      for (const x of [-4, 8]) { c.beginPath(); c.moveTo(x - 3.6, -48.6); c.lineTo(x + 3.4, -49.4); c.stroke(); }
    }
    c.fillStyle = INK;
    if (look.eyes === 'narrow') {
      for (const x of [-4, 8]) { ellipse(c, x, -43, 3, 1.5); c.fill(); }
    } else if (look.eyes === 'sleepy') {
      for (const x of [-4, 8]) { ellipse(c, x, -42.5, 2.8, 2.6); c.fill(); }
      c.fillStyle = look.skin; for (const x of [-4, 8]) c.fillRect(x - 3.4, -46, 6.8, 2.6);
      c.strokeStyle = INK; c.lineWidth = 1.5; for (const x of [-4, 8]) { c.beginPath(); c.moveTo(x - 3.4, -43.4); c.lineTo(x + 3.4, -43.4); c.stroke(); }
    } else {
      for (const x of [-4, 8]) { ellipse(c, x, -43, 2.8, 3.7); c.fill(); }
      c.fillStyle = '#fff'; for (const x of [-3.1, 8.9]) { circle(c, x, -44.6, 1.1); c.fill(); }
    }
    c.fillStyle = 'rgba(255,120,140,0.45)'; for (const x of [-9, 13]) { ellipse(c, x, -38, 3, 1.8); c.fill(); }
    c.strokeStyle = INK; c.lineWidth = 1.6; c.lineCap = 'round';
    c.beginPath(); c.arc(2.5, -38.5, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    // accessory
    const A = look.accColor;
    if (look.acc === 'glasses') {
      c.lineWidth = 1.7; c.strokeStyle = A;
      circle(c, -4, -43, 4.6); c.stroke(); circle(c, 8, -43, 4.6); c.stroke();
      c.beginPath(); c.moveTo(0.6, -43); c.lineTo(3.4, -43); c.stroke();
    } else if (look.acc === 'headband' || look.acc === 'band') {
      c.save(); circle(c, 1, -45, 18.4); c.clip();
      c.fillStyle = A; c.fillRect(-20, -57, 42, 5); c.restore();
    } else if (look.acc === 'cap') {
      c.beginPath(); c.arc(1, -50, 17.5, Math.PI, 0); c.closePath(); fillStroke(c, A);
      rr(c, 6, -53, 20, 5, 2.5); fillStroke(c, A, 1.6);
      c.fillStyle = '#ffc21a'; circle(c, 1, -61, 2.5); c.fill();
    } else if (look.acc === 'tinted') {
      // round glasses with tinted lenses
      c.fillStyle = 'rgba(124,92,180,0.55)';
      for (const x of [-4, 8]) { circle(c, x, -43.4, 4); c.fill(); }
      c.lineWidth = 1.7; c.strokeStyle = A;
      for (const x of [-4, 8]) { circle(c, x, -43.4, 4); c.stroke(); }
      c.beginPath(); c.moveTo(0.8, -43.5); c.lineTo(3.2, -43.5); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.55)'; for (const x of [-6, 6]) { c.beginPath(); c.ellipse(x, -45, 1.4, 0.9, -0.5, 0, Math.PI * 2); c.fill(); }
    } else if (look.acc === 'shadesUp') {
      c.fillStyle = '#2b2b33'; c.strokeStyle = INK; c.lineWidth = 1.4;
      for (const x of [-5, 8]) { rr(c, x - 5, -64, 10, 6, 3); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(0, -61.5); c.lineTo(3, -61.5); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.5)'; for (const x of [-7, 6]) c.fillRect(x, -63, 3, 1.5);
    } else if (look.acc === 'clip') {
      c.fillStyle = A;
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; circle(c, 12 + Math.cos(a) * 3, -56 + Math.sin(a) * 3, 2.4); c.fill(); }
      c.fillStyle = '#ffc21a'; circle(c, 12, -56, 1.8); c.fill();
    }
    if (look.beard === 'goatee' || look.beard === 'mustache') {
      c.fillStyle = look.hair;
      c.beginPath(); c.moveTo(-2.8, -38.5); c.quadraticCurveTo(2.5, -42.2, 7.8, -38.5); c.quadraticCurveTo(2.5, -38.9, -2.8, -38.5); c.fill();
      if (look.beard === 'goatee') { c.beginPath(); c.moveTo(-0.5, -32.6); c.quadraticCurveTo(2.5, -29.2, 5.5, -32.6); c.quadraticCurveTo(2.5, -31.6, -0.5, -32.6); c.fill(); }
    }
  }

  /* ---------- board-game enemies ---------- */
  const ENEMY_DRAW = {
    pawn(c, f) {
      shadow(c, 12, 3.5);
      const b = f ? -1.5 : 0;
      c.save(); c.translate(0, b);
      ellipse(c, 0, -3, 12, 4.5); fillStroke(c, '#e9c98f');
      c.beginPath(); c.moveTo(-9, -4); c.quadraticCurveTo(-5, -14, -4, -20); c.lineTo(4, -20); c.quadraticCurveTo(5, -14, 9, -4); c.closePath(); fillStroke(c, '#f3dba8');
      ellipse(c, 0, -20, 7, 2.6); fillStroke(c, '#e9c98f', 1.6);
      circle(c, 0, -28, 8.5); fillStroke(c, '#f3dba8');
      eyes(c, -3, 3.5, -29, 2.6, true);
      c.restore();
    },
    card(c, f) {
      shadow(c, 10, 3);
      c.save(); c.translate(0, -16); c.rotate(f ? 0.16 : -0.16);
      rr(c, -10, -14, 20, 28, 3); fillStroke(c, '#ffffff');
      c.fillStyle = '#e8202a'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('♥', -5, -8); c.fillText('♥', 5, 9);
      eyes(c, -3.5, 3.5, 0, 2.4, false);
      c.restore();
    },
    die(c, f) {
      shadow(c, 13, 3.5);
      c.save(); c.translate(0, -14); c.rotate(f ? 0.08 : -0.08);
      rr(c, -12, -12, 24, 24, 6); fillStroke(c, '#ffffff');
      eyes(c, -5, 5, -3, 3, true);
      c.fillStyle = INK; for (const [x, y] of [[-6, 6], [0, 6], [6, 6]]) { circle(c, x, y, 1.8); c.fill(); }
      c.restore();
    },
    jigsaw(c, f, color = '#60a5fa', s = 1) {
      shadow(c, 13 * s, 3.5 * s);
      c.save(); c.translate(0, -14 * s + (f ? -1.5 : 0)); c.scale(s, s);
      c.beginPath();
      c.moveTo(-11, -11); c.lineTo(-3, -11); c.arc(0, -13, 4, Math.PI * 0.8, Math.PI * 0.2, false); c.lineTo(11, -11);
      c.lineTo(11, -3); c.arc(13, 0, 4, Math.PI * 1.3, Math.PI * 0.7, false); c.lineTo(11, 11);
      c.lineTo(-11, 11); c.closePath();
      fillStroke(c, color);
      eyes(c, -4, 4, -2, 2.8, false);
      c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 4, 3, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
      c.restore();
    },
    piece(c, f) { ENEMY_DRAW.jigsaw(c, f, '#a5c8fd', 0.62); },
    timer(c, f) {
      shadow(c, 12, 3.5);
      c.save(); c.translate(0, -15 + (f ? -1 : 0));
      rr(c, -3, -17, 6, 5, 1.5); fillStroke(c, '#ef4444', 1.5);
      circle(c, 0, 0, 12); fillStroke(c, '#ef4444');
      circle(c, 0, 0, 9); fillStroke(c, '#ffffff', 1.5);
      c.strokeStyle = INK; c.lineWidth = 1.8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -6); c.moveTo(0, 0); c.lineTo(f ? 5 : 4, f ? 2 : -3); c.stroke();
      eyes(c, -4.5, 4.5, 3, 2, true);
      c.restore();
    },
    token(c, f) {
      shadow(c, 20, 6);
      c.save(); c.translate(0, f ? -1 : 0);
      const cols = ['#e8202a', '#1a9bf0', '#ffc21a'];
      cols.forEach((col, i) => {
        const y = -6 - i * 9;
        c.beginPath(); c.ellipse(0, y, 19, 7, 0, 0, Math.PI); c.lineTo(-19, y - 5); c.ellipse(0, y - 5, 19, 7, 0, Math.PI, 0, true); c.closePath();
        fillStroke(c, col);
        ellipse(c, 0, y - 5, 19, 7); fillStroke(c, col);
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.setLineDash([4, 4]); c.lineWidth = 1.5; ellipse(c, 0, y - 5, 14, 4.8); c.stroke(); c.setLineDash([]);
      });
      eyes(c, -6, 6, -32, 4, true);
      c.restore();
    },
    wizard(c, f) {
      shadow(c, 12, 3.5);
      c.save(); c.translate(0, f ? -1.5 : 0);
      // a purple meeple in a pointy hat, holding a lightning staff
      c.beginPath(); c.moveTo(-11, -2); c.quadraticCurveTo(-12, -14, -6, -16); c.lineTo(6, -16); c.quadraticCurveTo(12, -14, 11, -2); c.closePath(); fillStroke(c, '#7c3aed');
      circle(c, 0, -21, 7.5); fillStroke(c, '#c4b5fd');
      c.beginPath(); c.moveTo(-11, -25); c.lineTo(11, -25); c.lineTo(3, -44); c.closePath(); fillStroke(c, '#4c1d95');
      c.fillStyle = '#facc15'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', 2, -32);
      eyes(c, -3, 3.5, -21, 2.4, true);
      c.save(); c.translate(12, -12); c.rotate(f ? -0.5 : -0.25);
      rr(c, -1.5, -14, 3, 18, 1.5); fillStroke(c, '#92400e', 1.2);
      c.fillStyle = '#facc15'; c.beginPath(); c.moveTo(0, -21); c.lineTo(3.5, -15); c.lineTo(0.5, -16); c.lineTo(1.5, -10); c.lineTo(-3, -17); c.lineTo(0, -16); c.closePath(); c.fill();
      c.restore();
      c.restore();
    },
    sheet(c, f) {
      shadow(c, 12, 3.5);
      c.save(); c.translate(0, -16 + (f ? -1 : 0));
      c.beginPath(); c.moveTo(-11, -14); c.lineTo(6, -14); c.lineTo(11, -9); c.lineTo(11, 14); c.lineTo(-11, 14); c.closePath(); fillStroke(c, '#fffaf0');
      c.strokeStyle = '#93c5fd'; c.lineWidth = 1; for (let y = -6; y < 13; y += 4) { c.beginPath(); c.moveTo(-8, y); c.lineTo(8, y); c.stroke(); }
      eyes(c, -4, 4, -6, 2.6, true);
      c.save(); c.translate(12, 2); c.rotate(f ? -0.6 : -0.3); drawPencil(c); c.restore();
      c.restore();
    },
  };
  function drawPencil(c) {
    rr(c, -2, -10, 4, 16, 1); fillStroke(c, '#ffc21a', 1.2);
    c.fillStyle = '#ff9fb7'; c.fillRect(-2, -12, 4, 3);
    c.beginPath(); c.moveTo(-2, 6); c.lineTo(2, 6); c.lineTo(0, 10); c.closePath(); fillStroke(c, '#f5deb3', 1);
  }

  /* ---------- bosses ---------- */
  const BOSS_DRAW = {
    mimic(c, f) {
      shadow(c, 54, 12);
      rr(c, -50, -62, 100, 58, 8); fillStroke(c, '#1a9bf0', 3);
      c.fillStyle = '#ffc21a'; rr(c, -40, -48, 80, 30, 6); c.fill();
      c.fillStyle = INK; c.font = '900 13px "Kanit", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('BOARD GAME', 0, -33);
      // mouth gap + eyes + teeth under the lid
      c.fillStyle = '#1b1220'; c.fillRect(-48, -70, 96, 10);
      c.fillStyle = '#ff3b3b'; for (const x of [-18, 18]) { ellipse(c, x, -66, 6, 3.4); c.fill(); }
      c.fillStyle = '#fff'; for (let x = -44; x < 44; x += 8) { c.beginPath(); c.moveTo(x, -60); c.lineTo(x + 4, -65); c.lineTo(x + 8, -60); c.fill(); }
      for (const x of [-34, 34]) { rr(c, x - 6, -8, 12, 8 + (f ? 2 : 0), 3); fillStroke(c, '#1a9bf0', 2); }
    },
    mimicLid(c) {
      rr(c, 0, -14, 106, 14, 5); fillStroke(c, '#0f7fcf', 3);
      c.fillStyle = '#fff'; for (let x = 7; x < 99; x += 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 4, 5); c.lineTo(x + 8, 0); c.fill(); }
    },
    keeper(c, f) {
      shadow(c, 42, 10);
      c.save(); c.translate(0, f ? -2 : 0);
      rr(c, -34, -84, 68, 82, 6); fillStroke(c, '#7c3aed', 3);
      c.fillStyle = '#fef3c7'; c.fillRect(30, -80, 6, 74); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(30, -80, 6, 74);
      c.fillStyle = '#ffc21a'; c.font = '900 13px "Kanit", sans-serif'; c.textAlign = 'center'; c.fillText('RULES', 0, -16);
      eyes(c, -12, 12, -52, 8, true);
      c.lineWidth = 2.5; c.strokeStyle = '#ffc21a'; circle(c, 12, -52, 11); c.stroke();
      c.beginPath(); c.moveTo(-22, -84); c.lineTo(-16, -102); c.lineTo(-8, -90); c.lineTo(0, -106); c.lineTo(8, -90); c.lineTo(16, -102); c.lineTo(22, -84); c.closePath(); fillStroke(c, '#ffc21a', 2.5);
      c.save(); c.translate(-44, -40); c.rotate(f ? -0.5 : -0.2);
      rr(c, -3, -4, 6, 34, 2); fillStroke(c, '#92400e', 2); rr(c, -12, -16, 24, 14, 4); fillStroke(c, '#b45309', 2);
      c.restore();
      c.restore();
    },
    dragonHead(c, f) {
      shadow(c, 24, 6);
      c.save(); c.translate(0, -22);
      c.beginPath(); c.moveTo(-14, -18); c.lineTo(-20, -34); c.lineTo(-6, -22); c.closePath(); fillStroke(c, '#ffc21a', 2);
      c.beginPath(); c.moveTo(14, -18); c.lineTo(20, -34); c.lineTo(6, -22); c.closePath(); fillStroke(c, '#ffc21a', 2);
      rr(c, -22, -22, 44, 44, 10); fillStroke(c, '#e8202a', 3);
      eyes(c, -9, 9, -6, 6, true);
      c.fillStyle = '#1b1220'; rr(c, -14, 6, 28, 10, 4); c.fill();
      c.fillStyle = '#fff'; for (let x = -12; x < 12; x += 6) { c.beginPath(); c.moveTo(x, 6); c.lineTo(x + 3, f ? 12 : 10); c.lineTo(x + 6, 6); c.fill(); }
      c.restore();
    },
  };
  function drawDragonSegment(c, face) {
    shadow(c, 18, 5);
    c.save(); c.translate(0, -18);
    rr(c, -17, -17, 34, 34, 8); fillStroke(c, '#ffffff', 2.5);
    const P = { 1: [[0, 0]], 2: [[-7, -7], [7, 7]], 3: [[-7, -7], [0, 0], [7, 7]], 4: [[-7, -7], [7, -7], [-7, 7], [7, 7]], 5: [[-7, -7], [7, -7], [0, 0], [-7, 7], [7, 7]], 6: [[-7, -8], [7, -8], [-7, 0], [7, 0], [-7, 8], [7, 8]] };
    c.fillStyle = face === 6 ? '#e8202a' : INK;
    for (const [x, y] of P[face]) { circle(c, x, y, 3.2); c.fill(); }
    c.restore();
  }

  /* ---------- table obstacles ---------- */
  const OB_COL = [['#1a9bf0', '#ffc21a'], ['#e8202a', '#fff3d6'], ['#2bb673', '#ffc21a'], ['#8b5cf6', '#fde68a']];
  const OBST_DRAW = {
    box(c, h) {
      const [main, label] = OB_COL[h];
      shadow(c, 44, 17);
      rr(c, -42, -58, 84, 54, 7); fillStroke(c, main, 3);
      rr(c, -45, -66, 90, 14, 5); fillStroke(c, main, 3);
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(-40, -64, 80, 4);
      rr(c, -30, -46, 60, 26, 5); fillStroke(c, label, 2);
      c.fillStyle = INK; c.font = '900 11px "Kanit", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(['PARTY', 'QUEST', 'DUEL', 'TRIVIA'][h], 0, -33);
    },
    dice(c, h) {
      shadow(c, 40, 15);
      c.save(); c.rotate(h % 2 ? 0.08 : -0.06);
      rr(c, -36, -74, 72, 72, 14); fillStroke(c, '#fffaf0', 3);
      c.fillStyle = 'rgba(35,31,32,0.08)'; rr(c, -36, -18, 72, 16, 8); c.fill();
      const pip = (x, y) => { c.fillStyle = h === 1 ? '#e8202a' : INK; circle(c, x, y, 6.5); c.fill(); };
      [[-18, -56], [18, -56], [0, -38], [-18, -20], [18, -20]].slice(0, 3 + h).forEach(([x, y]) => pip(x, y));
      c.restore();
    },
    books(c, h) {
      shadow(c, 42, 16);
      const cols = [['#7c3aed', '#1a9bf0', '#e8202a'], ['#2bb673', '#ffc21a', '#7c3aed'], ['#e8202a', '#2bb673', '#1a9bf0'], ['#ffc21a', '#8b5cf6', '#2bb673']][h];
      cols.forEach((col, i) => {
        const y = -14 - i * 20, w = 82 - i * 8, off = (i % 2 ? 5 : -4);
        rr(c, -w / 2 + off, y - 18, w, 20, 4); fillStroke(c, col, 2.5);
        c.fillStyle = '#fef3c7'; c.fillRect(-w / 2 + off + 4, y - 14, w - 8, 4);
        c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(-w / 2 + off + 8, y - 6, 18, 3);
      });
    },
    meeple(c, h) {
      const col = ['#e8202a', '#1a9bf0', '#ffc21a', '#2bb673'][h];
      shadow(c, 38, 14);
      c.beginPath();
      c.moveTo(-34, -2); c.lineTo(-16, -34); c.lineTo(-36, -44); c.quadraticCurveTo(-40, -58, -26, -60); c.lineTo(-12, -58);
      c.quadraticCurveTo(-20, -86, 0, -90); c.quadraticCurveTo(20, -86, 12, -58); c.lineTo(26, -60); c.quadraticCurveTo(40, -58, 36, -44); c.lineTo(16, -34); c.lineTo(34, -2); c.closePath();
      fillStroke(c, col, 3);
      c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.ellipse(-6, -76, 6, 9, -0.3, 0, Math.PI * 2); c.fill();
    },
    cards(c, h) {
      shadow(c, 38, 14);
      for (let i = 5; i >= 0; i--) { rr(c, -30 + i * 1.2, -20 - i * 7, 60, 22, 4); fillStroke(c, i ? '#fffaf0' : ['#e8202a', '#1a9bf0', '#2bb673', '#8b5cf6'][h], 2); }
      c.save(); c.translate(6, -70); c.rotate(-0.25);
      rr(c, -16, -22, 32, 44, 4); fillStroke(c, '#fffaf0', 2.2);
      c.fillStyle = h % 2 ? INK : '#e8202a'; c.font = 'bold 20px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(['♥', '♠', '♦', '♣'][h], 0, 1);
      c.restore();
    },
  };

  /* ---------- weapons + pickups ---------- */
  const PROJ_DRAW = {
    dice(c) { rr(c, -6, -6, 12, 12, 3); fillStroke(c, '#fff', 1.6); c.fillStyle = INK; for (const [x, y] of [[-2.6, -2.6], [2.6, 2.6], [0, 0]]) { circle(c, x, y, 1.3); c.fill(); } },
    cards(c) { rr(c, -5, -7, 10, 14, 2); fillStroke(c, '#fff', 1.4); c.fillStyle = '#e8202a'; c.font = 'bold 7px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('♠', 0, 0.5); },
    books(c) { rr(c, -9, -7, 18, 14, 2); fillStroke(c, '#7c3aed', 1.6); c.fillStyle = '#fef3c7'; c.fillRect(-7, -5, 3, 10); c.fillStyle = '#ffc21a'; c.fillRect(-1, -3, 7, 2); },
    coin(c) { circle(c, 0, 0, 7); fillStroke(c, '#ffc21a', 1.6); c.fillStyle = '#b45309'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('★', 0, 0.5); },
    popcorn(c) { c.fillStyle = '#fff8e1'; for (const [x, y, r] of [[-3, 0, 4], [3, -1, 4.2], [0, -4, 3.8], [0, 3, 3.5]]) { circle(c, x, y, r); c.fill(); } c.strokeStyle = INK; c.lineWidth = 1.2; circle(c, 0, 0, 6.5); c.stroke(); c.fillStyle = '#ffc21a'; circle(c, 1, 1, 1.6); c.fill(); },
    pencil(c) { c.rotate(Math.PI / 2); drawPencil(c); },
    knight(c) {
      shadow(c, 13, 3.5);
      c.beginPath();
      c.moveTo(-11, 0); c.lineTo(11, 0); c.lineTo(9, -5); c.lineTo(6, -6); c.lineTo(7, -16); c.quadraticCurveTo(10, -28, 0, -34);
      c.lineTo(-2, -38); c.lineTo(-4, -33); c.quadraticCurveTo(-14, -28, -13, -20); c.lineTo(-6, -19); c.lineTo(-7, -6); c.lineTo(-9, -5); c.closePath();
      fillStroke(c, '#3a3f4b', 2);
      c.fillStyle = '#fff'; circle(c, -3, -27, 2.4); c.fill(); c.fillStyle = INK; circle(c, -2.4, -27, 1.2); c.fill();
    },
    bookOpen(c) {
      c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(-8, -12, -17, -9); c.lineTo(-17, 7); c.quadraticCurveTo(-8, 4, 0, 8); c.closePath(); fillStroke(c, '#fffaf0', 1.6);
      c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(8, -12, 17, -9); c.lineTo(17, 7); c.quadraticCurveTo(8, 4, 0, 8); c.closePath(); fillStroke(c, '#fffaf0', 1.6);
      c.strokeStyle = '#7c3aed'; c.lineWidth = 1.2;
      for (const y of [-5, -1, 3]) { c.beginPath(); c.moveTo(-14, y); c.lineTo(-3, y + 1); c.moveTo(3, y + 1); c.lineTo(14, y); c.stroke(); }
      c.strokeStyle = '#e8202a'; c.lineWidth = 2.2; c.beginPath(); c.arc(8.5, -1, 4.5, 0, Math.PI * 2); c.moveTo(5.3, 2.2); c.lineTo(11.7, -4.2); c.stroke();
    },
    gem1(c) { gem(c, '#1a9bf0', 5); }, gem2(c) { gem(c, '#2bb673', 6); }, gem5(c) { gem(c, '#e8202a', 7.5); },
    chest(c) {
      shadow(c, 18, 5);
      rr(c, -16, -22, 32, 20, 3); fillStroke(c, '#b45309', 2);
      c.beginPath(); c.moveTo(-16, -22); c.quadraticCurveTo(0, -36, 16, -22); c.closePath(); fillStroke(c, '#d97706', 2);
      rr(c, -3, -20, 6, 8, 1.5); fillStroke(c, '#ffc21a', 1.5);
    },
    potion(c) {
      shadow(c, 10, 3);
      // a round red bottle with a cork and a heart
      c.beginPath(); c.arc(0, -10, 8.5, 0, Math.PI * 2); fillStroke(c, '#e8202a', 1.8);
      rr(c, -3.5, -24, 7, 7, 1.5); fillStroke(c, '#fde7e7', 1.6);
      rr(c, -3, -28, 6, 4, 1); fillStroke(c, '#b45309', 1.4);
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -6); c.bezierCurveTo(-6, -10, -3, -15, 0, -12); c.bezierCurveTo(3, -15, 6, -10, 0, -6); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.ellipse(-4, -13, 1.6, 3, -0.5, 0, Math.PI * 2); c.fill();
    },
    decoy(c) { c.globalAlpha = 0.85; drawCharacter(c, { skin: '#e5e7eb', hair: '#9ca3af', hairStyle: 'spiky', shirt: '#d1d5db', pants: '#9ca3af', acc: 'cap', accColor: '#6b7280' }, 0); },
  };
  function gem(c, color, s) {
    c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.8, 0); c.lineTo(0, s); c.lineTo(-s * 0.8, 0); c.closePath();
    fillStroke(c, color, 1.3);
    c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.moveTo(0, -s * 0.7); c.lineTo(s * 0.35, -s * 0.1); c.lineTo(0, 0); c.closePath(); c.fill();
  }

  /* ---------- sprite cache ---------- */
  // box: [width, height, anchorX, anchorY] in world units
  function makeSprite(key, box, drawFn) {
    const k = key + '@' + RES;
    let s = cache.get(k);
    if (s) return s;
    const [w, h, ox, oy] = box;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w * RES); cv.height = Math.ceil(h * RES);
    const c = cv.getContext('2d');
    c.scale(RES, RES); c.translate(ox, oy);
    c.lineJoin = 'round'; c.lineCap = 'round';
    drawFn(c);
    const fl = document.createElement('canvas');
    fl.width = cv.width; fl.height = cv.height;
    const f = fl.getContext('2d');
    f.drawImage(cv, 0, 0); f.globalCompositeOperation = 'source-atop'; f.fillStyle = '#ffffff'; f.fillRect(0, 0, fl.width, fl.height);
    s = { c: cv, flash: fl, w, h, ox, oy };
    cache.set(k, s);
    return s;
  }

  GS.ART = {
    setRes(r) { r = Math.max(1, Math.min(3, Math.round(r * 4) / 4)); if (r !== RES) { RES = r; cache.clear(); } },
    rr, INK,
    // table obstacles, footprint radius 40 (scaled per obstacle); hue picks one of 4 colour sets
    obstacle(kind, hue = 0) { return makeSprite('ob:' + kind + hue, [110, 150, 55, 130], (c) => OBST_DRAW[kind](c, hue)); },
    character(ch, frame) {
      const img = images[ch.id];
      if (img && img.complete && img.naturalWidth) {
        return makeSprite('img:' + ch.id + frame, [64, 80, 32, 74], (c) => { shadow(c, 14, 4); c.drawImage(img, -30, -78 + (frame === 1 ? -1.5 : 0), 60, 76); });
      }
      return makeSprite('ch:' + ch.id + frame, [60, 80, 30, 74], (c) => drawCharacter(c, ch.look, frame));
    },
    enemy(type, frame) { return makeSprite('en:' + type + frame, [52, 56, 26, 50], (c) => ENEMY_DRAW[type](c, frame)); },
    boss(id, frame) {
      if (id === 'mimic') return makeSprite('b:mimic' + frame, [120, 92, 60, 82], (c) => BOSS_DRAW.mimic(c, frame));
      if (id === 'mimicLid') return makeSprite('b:lid2', [112, 26, 3, 18], (c) => BOSS_DRAW.mimicLid(c)); // anchored at the hinge
      if (id === 'keeper') return makeSprite('b:keeper' + frame, [120, 124, 64, 114], (c) => BOSS_DRAW.keeper(c, frame));
      return makeSprite('b:dragon' + frame, [64, 80, 32, 72], (c) => BOSS_DRAW.dragonHead(c, frame));
    },
    segment(face) { return makeSprite('seg' + face, [44, 48, 22, 44], (c) => drawDragonSegment(c, face)); },
    proj(kind) { return makeSprite('p:' + kind, kind === 'knight' || kind === 'chest' ? [40, 48, 20, 44] : kind === 'potion' ? [24, 34, 12, 31] : kind === 'decoy' ? [60, 80, 30, 74] : kind === 'bookOpen' ? [40, 30, 20, 15] : [24, 24, 12, 12], (c) => PROJ_DRAW[kind](c)); },
    has: (kind) => !!PROJ_DRAW[kind],
    enemyTypes: () => Object.keys(ENEMY_DRAW),
    draw(c, s, x, y, scale = 1, flip = false, flash = false, rot = 0) {
      const img = flash ? s.flash : s.c;
      if (!flip && !rot && scale === 1) { c.drawImage(img, x - s.ox, y - s.oy, s.w, s.h); return; }
      c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(flip ? -scale : scale, scale);
      c.drawImage(img, -s.ox, -s.oy, s.w, s.h); c.restore();
    },
    // a big portrait for menus and the share card, drawn straight onto the target canvas
    portrait(c, ch, x, y, scale) {
      c.save(); c.translate(x, y); c.scale(scale, scale); c.lineJoin = 'round'; c.lineCap = 'round';
      const img = images[ch.id];
      if (img && img.complete && img.naturalWidth) { shadow(c, 14, 4); c.drawImage(img, -30, -78, 60, 76); } else drawCharacter(c, ch.look, 0);
      c.restore();
    },
    loadOverrides(chars) {
      chars.forEach((ch) => {
        const src = GS.ART_OVERRIDES[ch.id];
        if (!src) return;
        const im = new Image();
        im.onload = () => cache.clear();
        im.src = src;
        images[ch.id] = im;
      });
    },
    // floor tile: a giant board game table, 4 variants
    tile(variant) {
      return makeSprite('tile' + variant, [384, 384, 0, 0], (c) => {
        let seed = variant * 9301 + 49297;
        const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { c.fillStyle = (x + y) % 2 ? '#86cd80' : '#91d48a'; c.fillRect(x * 64, y * 64, 64, 64); }
        c.strokeStyle = 'rgba(35,31,32,0.08)'; c.lineWidth = 2;
        for (let i = 0; i <= 6; i++) { c.beginPath(); c.moveTo(i * 64, 0); c.lineTo(i * 64, 384); c.stroke(); c.beginPath(); c.moveTo(0, i * 64); c.lineTo(384, i * 64); c.stroke(); }
        // printed board marks
        for (let i = 0; i < 3; i++) {
          const x = 32 + Math.floor(rnd() * 6) * 64, y = 32 + Math.floor(rnd() * 6) * 64, k = rnd();
          c.save(); c.translate(x, y); c.globalAlpha = 0.22; c.fillStyle = INK; c.strokeStyle = INK; c.lineWidth = 3;
          if (k < 0.33) { c.beginPath(); for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2 - Math.PI / 2, r = j % 2 ? 9 : 20; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fill(); }
          else if (k < 0.66) { c.beginPath(); c.moveTo(-18, 0); c.lineTo(10, 0); c.moveTo(2, -9); c.lineTo(14, 0); c.lineTo(2, 9); c.stroke(); }
          else { circle(c, 0, 0, 16); c.stroke(); c.font = 'bold 18px "Fredoka", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(1 + Math.floor(rnd() * 9)), 0, 1); }
          c.restore();
        }
        // things lying on the table
        const props = Math.floor(rnd() * 3);
        for (let i = 0; i < props; i++) {
          const x = 40 + rnd() * 300, y = 40 + rnd() * 300, rot = rnd() * 6.28, k = rnd();
          c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = 0.38;
          if (k < 0.4) { rr(c, -22, -30, 44, 60, 5); fillStroke(c, '#fffaf0'); c.fillStyle = k < 0.2 ? '#e8202a' : INK; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k < 0.2 ? '♦' : '♣', 0, 2); }
          else if (k < 0.7) { rr(c, -20, -20, 40, 40, 9); fillStroke(c, '#fffaf0'); c.fillStyle = INK; for (const [px, py] of [[-9, -9], [9, -9], [0, 0], [-9, 9], [9, 9]]) { circle(c, px, py, 3.4); c.fill(); } }
          else { c.beginPath(); c.arc(0, -10, 7, 0, Math.PI * 2); c.moveTo(-12, 12); c.quadraticCurveTo(-12, -4, 0, -4); c.quadraticCurveTo(12, -4, 12, 12); c.closePath(); fillStroke(c, ['#e8202a', '#1a9bf0', '#ffc21a', '#8b5cf6'][Math.floor(rnd() * 4)]); }
          c.restore();
        }
      });
    },
  };
})(window.GS);
