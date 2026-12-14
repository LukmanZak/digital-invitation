import * as THREE from 'three';
import { P, mat, goldMat, glow, marbleTexture, plasterPanelTexture, slateRoofTexture } from './materials.js';
import { canvasTexture, rng, cutoutPlane, manager, softDot } from './util.js';
import { instanced, flowerCluster, flowerArch, archPoints } from './flora.js';
import { archWall, stoneMat, slab } from './castle.js';
import { HALL } from './layout.js';
import { CONFIG } from '../config.js';

const { Z0, Z1, W, H: WALL_H, VAULT, DOOR_W, DOOR_SPRING, EXIT_Z, ENTER_Z } = HALL;
const LEN = Z0 - Z1, ZC = (Z0 + Z1) / 2;
const SRGB = THREE.SRGBColorSpace;
const frameLoader = new THREE.TextureLoader(manager);

const picHaloTex = softDot('rgba(255,232,182,.55)', 'rgba(255,232,182,0)');
const picHaloMat = new THREE.SpriteMaterial({
  map: picHaloTex,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
});

/** Museum-grade double-bevel brushed-brass framed photo with warm overhead gallery picture lamp. */
function framedPhoto(item, w, h) {
  const grp = new THREE.Group();
  const gold = goldMat();
  const outer = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, h + 0.34, 0.1), gold);
  outer.position.z = 0.05;
  const innerRim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.22, h + 0.22, 0.13), mat(P.ivory, { roughness: 0.88 }));
  innerRim.position.z = 0.075;
  const goldFillet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, 0.145), gold);
  goldFillet.position.z = 0.085;

  const pw = w - 0.06, ph = h - 0.06;
  const imgMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const img = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), imgMat);
  img.position.z = 0.17;

  const [px, py] = (item.pos || '50% 50%').split(' ').map((v) => parseFloat(v) / 100);
  frameLoader.load(item.img.replace(/\.webp$/, '.s.webp'), (tex) => {
    tex.colorSpace = SRGB;
    tex.anisotropy = 4;
    const fa = tex.image.width / tex.image.height, pa = pw / ph;
    if ((item.fit || 'cover') === 'cover') {
      if (fa > pa) { tex.repeat.x = pa / fa; tex.offset.x = (1 - tex.repeat.x) * px; }
      else { tex.repeat.y = fa / pa; tex.offset.y = (1 - tex.repeat.y) * (1 - py); }
    } else if (fa > pa) img.scale.y = pa / fa; else img.scale.x = fa / pa;
    imgMat.transparent = true;
    imgMat.alphaTest = 0.05;
    imgMat.map = tex;
    imgMat.color.set(0xffffff);
    imgMat.needsUpdate = true;
  });

  // Overhead brass gallery picture light + soft warm light pool
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 6), gold);
  arm.rotation.x = Math.PI / 2; arm.position.set(0, h / 2 + 0.28, 0.14);
  const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, w * 0.54, 8), gold);
  lampBar.rotation.z = Math.PI / 2; lampBar.position.set(0, h / 2 + 0.28, 0.28);
  const glowPool = new THREE.Sprite(picHaloMat);
  glowPool.scale.set(w * 1.15, 0.9, 1);
  glowPool.position.set(0, h / 2 + 0.12, 0.24);

  grp.add(outer, innerRim, goldFillet, img, arm, lampBar, glowPool);
  return grp;
}

/** Refined ivory & brushed-gold museum caption plaque under each frame. */
function caption(text, w, h) {
  const t = canvasTexture(512, Math.round(512 * h / w), (c, cw, ch) => {
    c.fillStyle = 'rgba(252,248,240,.96)';
    c.beginPath(); c.roundRect(4, 4, cw - 8, ch - 8, 8); c.fill();
    c.strokeStyle = '#c9a24d'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#2b251f'; c.textAlign = 'center'; c.textBaseline = 'middle';
    let size = ch * 0.44;
    c.font = `italic 600 ${size}px 'Cormorant Garamond', Georgia, serif`;
    while (c.measureText(text).width > cw - 36 && size > 14) {
      size -= 2;
      c.font = `italic 600 ${size}px 'Cormorant Garamond', Georgia, serif`;
    }
    c.fillText(text, cw / 2, ch / 2 + 2);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

/** Editorial serif gallery crest title plate on the wall. */
function titlePlate(text, sub, w, h) {
  const t = canvasTexture(1024, Math.round(1024 * h / w), (c, cw, ch) => {
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#2b251f';
    c.font = `italic 600 ${ch * 0.52}px 'Cormorant Garamond', Georgia, serif`;
    c.fillText(text, cw / 2, ch * 0.4);
    c.strokeStyle = '#c9a24d'; c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(cw * 0.34, ch * 0.72); c.lineTo(cw * 0.66, ch * 0.72); c.stroke();
    c.fillStyle = '#8e6b22';
    c.font = `500 ${ch * 0.13}px Jost, Roboto, sans-serif`;
    c.fillText(sub.toUpperCase().split('').join(' '), cw / 2, ch * 0.88);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

/** Softly pleated champagne silk drapery. */
function curtain(w, h, color, seed) {
  const g = new THREE.PlaneGeometry(w, h, 24, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 4.4 + seed) * 0.15 * (0.35 + 0.65 * (y / h + 0.5)));
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide }));
}

function wallShape(len, h, doorsX) {
  const s = new THREE.Shape(), hw = DOOR_W / 2;
  s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, h); s.lineTo(0, h); s.lineTo(0, 0);
  doorsX.forEach((x) => {
    const hole = new THREE.Path();
    hole.moveTo(x - hw, 0); hole.lineTo(x - hw, DOOR_SPRING);
    hole.absarc(x, DOOR_SPRING, hw, Math.PI, 0, true);
    hole.lineTo(x + hw, 0); hole.lineTo(x - hw, 0);
    s.holes.push(hole);
  });
  return s;
}

/** Volumetric golden sunbeam texture. */
function sunbeamTexture() {
  return canvasTexture(128, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(255,232,185,0.0)');
    gr.addColorStop(0.22, 'rgba(255,232,185,0.22)');
    gr.addColorStop(0.65, 'rgba(255,224,168,0.12)');
    gr.addColorStop(1, 'rgba(255,224,168,0.0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in';
    const hx = c.createLinearGradient(0, 0, w, 0);
    hx.addColorStop(0, 'rgba(0,0,0,0)');
    hx.addColorStop(0.35, 'rgba(0,0,0,1)');
    hx.addColorStop(0.65, 'rgba(0,0,0,1)');
    hx.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = hx;
    c.fillRect(0, 0, w, h);
  }, { srgb: false });
}

export function buildHall(q) {
  const g = new THREE.Group();
  const r = rng(99);
  const gold = goldMat();
  const cream = mat(P.ivory, { roughness: 0.72 });
  const stone = mat(P.stone, { roughness: 0.76 });
  const lights = [];

  /* ---- Polished Calacatta Marble Floor ---- */
  const floorTex = marbleTexture();
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(4.5, LEN / 4);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 2, LEN),
    new THREE.MeshStandardMaterial({ map: floorTex, color: 0xfaf3e6, roughness: 0.24, metalness: 0.08, envMapIntensity: 1.2 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.02, ZC);
  g.add(floor);

  /* ---- Venetian Plaster Boiserie Walls & Dado ---- */
  const wt = plasterPanelTexture();
  wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
  wt.repeat.set(LEN / 5.5, 1.5);
  const wallMat = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.76, metalness: 0.03 });

  const wtm = plasterPanelTexture();
  wtm.wrapS = wtm.wrapT = THREE.RepeatWrapping;
  wtm.repeat.set(0.18, 0.16);
  const wallMatM = new THREE.MeshStandardMaterial({ map: wtm, roughness: 0.76, metalness: 0.03 });

  const dadoMat = mat(P.stoneD, { roughness: 0.68 });
  const hw = DOOR_W / 2, doorsX = [Z0 - EXIT_Z, Z0 - ENTER_Z];

  // Right wall
  {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(LEN, WALL_H), wallMat);
    wall.rotation.y = -Math.PI / 2; wall.position.set(W, WALL_H / 2, ZC); g.add(wall);
    const dado = new THREE.Mesh(new THREE.PlaneGeometry(LEN, 1.45), dadoMat);
    dado.rotation.y = -Math.PI / 2; dado.position.set(W - 0.02, 0.725, ZC); g.add(dado);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, LEN), gold);
    rail.position.set(W - 0.06, 1.48, ZC); g.add(rail);
  }
  // Left wall with two arched garden doors
  {
    const shape = wallShape(LEN, WALL_H, doorsX);
    const wall = new THREE.Mesh(new THREE.ShapeGeometry(shape), wallMatM);
    wall.rotation.y = Math.PI / 2; wall.position.set(-W, 0, Z0); g.add(wall);
    const spans = []; let from = 0;
    doorsX.forEach((x) => { spans.push([from, x - hw]); from = x + hw; });
    spans.push([from, LEN]);
    spans.forEach(([a, b]) => {
      const len = b - a, zc = Z0 - (a + b) / 2;
      const dado = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.45), dadoMat);
      dado.rotation.y = Math.PI / 2; dado.position.set(-W + 0.02, 0.725, zc); g.add(dado);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, len), gold);
      rail.position.set(-W + 0.06, 1.48, zc); g.add(rail);
    });
    [EXIT_Z, ENTER_Z].forEach((z) => {
      for (const xx of [-W + 0.05, -W - 0.88]) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(hw + 0.08, 0.095, 8, 22, Math.PI), gold);
        arch.rotation.y = Math.PI / 2; arch.position.set(xx, DOOR_SPRING, z); g.add(arch);
        for (const sz of [-1, 1]) {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, DOOR_SPRING, 0.14), gold);
          jamb.position.set(xx, DOOR_SPRING / 2, z + sz * (hw + 0.08)); g.add(jamb);
        }
      }
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, DOOR_W + 0.3), mat(P.stoneD));
      sill.position.set(-W - 0.4, 0.03, z); g.add(sill);
    });
  }

  // Outer shell (seen from the garden)
  const shell = new THREE.Group();
  {
    const outer = new THREE.Mesh(new THREE.ExtrudeGeometry(wallShape(LEN, WALL_H, doorsX), { depth: 0.8, bevelEnabled: false }), stoneMat(0.22, 0.22));
    outer.rotation.y = Math.PI / 2; outer.position.set(-W - 0.85, 0, Z0); shell.add(outer);
    const right = new THREE.Mesh(slab(LEN, WALL_H, 0.8), stoneMat(0.22, 0.22));
    right.rotation.y = Math.PI / 2; right.position.set(W + 0.45, 0, ZC); shell.add(right);
    const back = new THREE.Mesh(slab(W * 2 + 1.7, WALL_H + W * VAULT, 0.8), stoneMat(0.22, 0.22));
    back.position.set(0, 0, Z1 - 0.45); shell.add(back);
    const roofTex = slateRoofTexture(); roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping; roofTex.repeat.set(6, 16);
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(W + 0.95, W + 0.95, LEN + 0.2, 28, 1, true, Math.PI / 2, Math.PI),
      new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.62, metalness: 0.14 })
    );
    roof.scale.z = VAULT; roof.rotation.x = Math.PI / 2; roof.position.set(0, WALL_H, ZC); shell.add(roof);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, LEN + 0.6, 8), gold);
    ridge.rotation.x = Math.PI / 2; ridge.position.set(0, WALL_H + (W + 0.95) * VAULT, ZC); shell.add(ridge);
  }

  const vault = new THREE.Mesh(
    new THREE.CylinderGeometry(W, W, LEN, 28, 1, true, Math.PI / 2, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.82, side: THREE.BackSide })
  );
  vault.scale.z = VAULT; vault.rotation.x = Math.PI / 2; vault.position.set(0, WALL_H, ZC); g.add(vault);
  const endWall = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, WALL_H + W * VAULT + 0.2), wallMat);
  endWall.position.set(0, (WALL_H + W * VAULT) / 2, Z1); g.add(endWall);

  /* ---- Architectural Ribs, Classical Columns, & Champagne Silk Drapery ---- */
  const ribZ = [];
  for (let z = -36; z >= Z1 + 4; z -= 6) ribZ.push(z);
  const ribGeo = new THREE.TorusGeometry(W - 0.15, 0.18, 8, 28, Math.PI);
  const pillarGeo = new THREE.CylinderGeometry(0.4, 0.46, WALL_H, 16);
  const capGeo = new THREE.BoxGeometry(1.22, 0.34, 1.22);
  const baseGeo = new THREE.BoxGeometry(1.18, 0.5, 1.18);

  ribZ.forEach((z) => {
    const rib = new THREE.Mesh(ribGeo, gold);
    rib.scale.y = VAULT; rib.position.set(0, WALL_H, z); g.add(rib);
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, stone); p.position.set(sx * (W - 0.5), WALL_H / 2, z);
      const cap = new THREE.Mesh(capGeo, gold); cap.position.set(sx * (W - 0.5), WALL_H - 0.1, z);
      const base = new THREE.Mesh(baseGeo, stone); base.position.set(sx * (W - 0.5), 0.25, z);
      g.add(p, cap, base);
    }
  });

  const curtainCols = [P.silk, P.velvet];
  for (let i = 0; i < ribZ.length - 1; i++) {
    const zc = (ribZ[i] + ribZ[i + 1]) / 2;
    for (const sx of [-1, 1]) {
      if (sx < 0 && (Math.abs(zc - EXIT_Z) < 0.5 || Math.abs(zc - ENTER_Z) < 0.5)) continue;
      if (sx > 0 && (Math.abs(zc - (-93)) < 1 || Math.abs(zc - (-99)) < 1)) continue; // keep True Sight gallery wall crisp & architectural
      const c = curtain(4.9, 8.4, curtainCols[(i + (sx > 0 ? 1 : 0)) % 2], i);
      c.rotation.y = -sx * Math.PI / 2; c.position.set(sx * (W - 0.18), 5.6, zc); g.add(c);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 14), gold);
      tie.position.set(sx * (W - 0.3), 3.2, ribZ[i] - 0.5); tie.rotation.y = Math.PI / 2; g.add(tie);
    }
  }

  /* ---- Volumetric Golden Sunbeams ---- */
  if (!q.low) {
    const beamMat = new THREE.MeshBasicMaterial({
      map: sunbeamTexture(),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    for (const z of [-44, -64, -84, -104]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 16), beamMat);
      beam.position.set(-1.5, 6.2, z);
      beam.rotation.set(0, 0.15, -0.42);
      beam.renderOrder = 4;
      g.add(beam);
    }
  }

  /* ---- Redesigned Museum-Grade "True Sight" Gallery Wall (Right Wall) ---- */
  // Architectural recessed linen gallery panels with brass trim in both gallery bays (-93, -99)
  for (const bayZ of [-93, -99]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 7.6), mat(0xf6efe1, { roughness: 0.85 }));
    panel.rotation.y = -Math.PI / 2;
    panel.position.set(W - 0.12, 5.4, bayZ);
    const trimTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 5.2), gold);
    trimTop.position.set(W - 0.14, 9.2, bayZ);
    const trimBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 5.2), gold);
    trimBot.position.set(W - 0.14, 1.62, bayZ);
    g.add(panel, trimTop, trimBot);
  }

  const hotspots = [];
  const ROW_Y = [5.85, 2.55];
  const hang = (item, kind, i, w, h, x, y, z, rotY) => {
    const f = framedPhoto(item, w, h);
    f.position.set(x, y, z); f.rotation.y = rotY; g.add(f);
    const hit = f.children[0]; hit.userData = { kind, i }; hotspots.push(hit);
    const plate = caption(item.cap, w, 0.44);
    plate.position.set(x, y - h / 2 - 0.36, z); plate.rotation.y = rotY; g.add(plate);
  };
  const gal = CONFIG.gallery.slice(0, 8);
  gal.forEach((s, i) => {
    const bayZ = [-93, -99][Math.floor(i / 4)], off = (i % 4) < 2 ? -1.2 : 1.2;
    hang(s, 'photo', i, 1.88, 2.34, W - 0.34, ROW_Y[i % 2], bayZ + off, -Math.PI / 2);
  });
  const t1 = titlePlate('True Sight', 'Galeri Momen', 4.4, 1.3);
  t1.position.set(W - 0.32, 8.42, -93); t1.rotation.y = -Math.PI / 2; g.add(t1);
  const t2 = titlePlate('Cherished', 'Kenangan Indah', 4.4, 1.3);
  t2.position.set(W - 0.32, 8.42, -99); t2.rotation.y = -Math.PI / 2; g.add(t2);

  /* ---- Champagne Silk Aisle Runner & Scattered Petals ---- */
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3.4, LEN - 1), mat(P.silk, { roughness: 0.65 }));
  carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.04, ZC); g.add(carpet);
  for (const sx of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.14, LEN - 1), gold);
    b.rotation.x = -Math.PI / 2; b.position.set(sx * 1.58, 0.05, ZC); g.add(b);
  }
  const petals = [];
  for (let i = 0; i < (q.low ? 120 : 220); i++) {
    petals.push({
      p: [(r() - 0.5) * 5.2, 0.06, Z0 - 2 - r() * (LEN - 8)],
      s: [0.09 + r() * 0.05, 1, 0.06 + r() * 0.04],
      r: [-Math.PI / 2, 0, r() * 6.3],
      c: [P.ivory, P.champagne, P.blush, P.rose][Math.floor(r() * 4)],
    });
  }
  g.add(instanced(new THREE.CircleGeometry(1, 7), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), petals));

  /* ---- Architectural Brass Trellis Arches Over the Aisle ---- */
  for (const z of [-42, -54, -66, -78, -90, -102]) {
    const a = flowerArch(3.15, 3.75, { count: q.low ? 26 : 38, seed: 70 + z, metallic: 'gold' });
    a.position.set(0, 0, z); g.add(a);
  }

  /* ---- Chiavari-Inspired Guest Chairs (Instanced) + Aisle Posies ---- */
  const seats = [], backs = [], posies = [];
  for (let row = 0; row < 7; row++) {
    for (const sx of [-1, 1]) {
      for (let c = 0; c < 4; c++) {
        const x = sx * (2.7 + c * 0.78), z = -37.5 - row * 1.6;
        seats.push({ p: [x, 0.5, z], s: [0.5, 0.08, 0.48], c: P.ivory });
        backs.push({ p: [x, 0.96, z - 0.22], s: [0.48, 0.82, 0.05], c: P.champagne });
        if (c === 0) posies.push([sx * 2.35, 0.95, z - 0.25]);
      }
    }
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: 0.5 }), seats));
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), gold, backs));
  g.add(flowerCluster(posies, { seed: 4, size: 0.14, leafSize: 0.28 }));

  /* ---- Grand Crystal & Brushed-Brass Chandeliers + Warm Fairy Strands ---- */
  const flame = glow(0xffe9b5, 1.5);
  const candle = mat(P.ivory, { roughness: 0.4 });
  const crystal = mat(0xffffff, { roughness: 0.1, metalness: 0.3, envMapIntensity: 1.8 });
  const chandHaloTex = softDot('rgba(255,226,162,.75)', 'rgba(255,226,162,0)');
  const chandHaloMat = new THREE.SpriteMaterial({
    map: chandHaloTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const chand = (z) => {
    const c = new THREE.Group(); c.position.set(0, 11.4, z);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.6, 6), gold);
    chain.position.y = 2.3; c.add(chain);
    for (const [rad, h] of [[1.75, 0], [1.05, 0.55], [0.45, 1.0]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.06, 8, 28), gold);
      ring.rotation.x = Math.PI / 2; ring.position.y = h; c.add(ring);
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), candle);
      cd.position.set(Math.cos(a) * 1.75, 0.2, Math.sin(a) * 1.75);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), flame);
      fl.position.set(cd.position.x, 0.45, cd.position.z);
      const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), crystal);
      drop.position.set(Math.cos(a) * 1.75, -0.18, Math.sin(a) * 1.75);
      c.add(cd, fl, drop);
    }
    const halo = new THREE.Sprite(chandHaloMat);
    halo.scale.set(6.8, 4.6, 1);
    halo.position.set(0, 0.25, 0);
    c.add(halo);

    if (!q.mobile) {
      const pl = new THREE.PointLight(0xffdfb0, 0, 32, 1.5);
      pl.position.y = -0.5; c.add(pl); lights.push(pl);
    }
    return c;
  };
  [-48, -70, -92, -112].forEach((z) => g.add(chand(z)));

  const bulbs = [];
  const strand = (a, b, n, sag) => {
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      bulbs.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t], s: 1 });
    }
  };
  ribZ.forEach((z, i) => { if (!q.low || i % 2 === 0) strand([-W + 0.7, 9.4, z - 0.3], [W - 0.7, 9.4, z - 0.3], q.low ? 14 : 22, 1.6); });
  for (const sx of [-1, 1]) {
    for (let i = 0; i < ribZ.length - 1; i++) strand([sx * (W - 0.7), 9.6, ribZ[i] - 0.4], [sx * (W - 0.7), 9.6, ribZ[i + 1] - 0.4], 9, 0.9);
  }
  g.add(instanced(new THREE.SphereGeometry(0.068, 6, 4), flame, bulbs));

  /* ---- Refined Gift Table ---- */
  const table = new THREE.Group(); table.position.set(-4.4, 0, -51);
  const cloth = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.65, 0.95, 20), mat(P.silk, { roughness: 0.72 }));
  cloth.position.y = 0.48;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.06, 20), mat(P.ivory, { roughness: 0.3 }));
  top.position.y = 0.97;
  const runner = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.02, 20), mat(P.champagne, { roughness: 0.5 }));
  runner.position.y = 1.01;
  table.add(cloth, top, runner);
  const tp = [];
  for (let i = 0; i < 24; i++) { const a = r() * 6.28, rr = r() * 0.5, hh = 1.18 + r() * 0.45; tp.push([Math.cos(a) * rr, hh, Math.sin(a) * rr]); }
  table.add(flowerCluster(tp, { seed: 14, size: 0.14, leafSize: 0.24, bloom: [P.ivory, P.cream, P.blush, P.champagne] }));
  for (const [x, z, col] of [[0.95, 0.2, P.ivory], [-0.9, 0.5, P.champagne], [0.5, -0.9, P.gold]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.24), mat(col, { roughness: 0.45 }));
    b.position.set(x, 1.07, z); b.rotation.y = x; table.add(b);
  }
  const gb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.4), mat(P.ivory, { roughness: 0.5 }));
  gb.position.set(-0.4, 1.2, -0.85);
  const rib1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.07), gold); rib1.position.copy(gb.position);
  const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.36, 0.42), gold); rib2.position.copy(gb.position);
  table.add(gb, rib1, rib2);
  g.add(table);
  table.traverse((o) => { o.userData.allow = true; });

  /* ============================================================================
     GRAND CLASSICAL TRI-ARCH BALLROOM PELAMINAN (CLEAN LUXURY — ZERO GREEN BLOBS!)
     ============================================================================ */
  const stage = new THREE.Group(); stage.position.z = Z1;

  // Tiered Calacatta marble dais with warm golden cove-light strip
  const plat = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.62, 7.2), mat(P.ivory, { roughness: 0.26, metalness: 0.06 }));
  plat.position.set(0, 0.31, 3.6);
  const step = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 1.25), mat(P.stoneD, { roughness: 0.3 }));
  step.position.set(0, 0.15, 7.5);
  const cove = new THREE.Mesh(new THREE.BoxGeometry(15.0, 0.06, 0.08), flame);
  cove.position.set(0, 0.05, 7.22);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 4.8), mat(P.champagne, { roughness: 0.72 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.63, 3.4);
  const rugTrim = new THREE.Mesh(new THREE.RingGeometry(4.6, 4.72, 4), gold);
  stage.add(plat, step, cove, rug);

  // Grand Classical Tri-Arch Limestone & Ivory Colonnade Backdrop
  const back = new THREE.Mesh(archWall(14.8, 10.6, 7.0, 3.9, 0.48), mat(P.ivory, { roughness: 0.72, side: THREE.DoubleSide }));
  back.position.set(0, 0.62, 0.65);
  const entablature = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.52, 0.85), mat(P.stoneD, { roughness: 0.72 }));
  entablature.position.set(0, 11.2, 0.75);
  const entabGold = new THREE.Mesh(new THREE.BoxGeometry(15.5, 0.1, 0.9), gold);
  entabGold.position.set(0, 10.92, 0.75);
  const backTrim = new THREE.Mesh(new THREE.TorusGeometry(3.56, 0.11, 8, 32, Math.PI), gold);
  backTrim.position.set(0, 4.52, 0.9);
  stage.add(back, entablature, entabGold, backTrim);

  // 4 Fluted Roman-Marble Columns with Brushed-Brass Capitals flanking the central & side arches
  for (const cx of [-6.8, -3.95, 3.95, 6.8]) {
    const colBase = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.45, 0.92), mat(P.stoneD));
    colBase.position.set(cx, 0.84, 1.05);
    const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.37, 9.7, 16), cream);
    colShaft.position.set(cx, 5.9, 1.05);
    const colCap = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.95), gold);
    colCap.position.set(cx, 10.8, 1.05);
    stage.add(colBase, colShaft, colCap);
  }

  // Symmetrical Arched Side Niches with Golden Trim, Glowing Wall Sconces & Shimmering Fairy-Light Curtains
  const curtainLights = [];
  for (const sx of [-1, 1]) {
    const nx = sx * 5.38;
    const nicheArch = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.065, 6, 22, Math.PI), gold);
    nicheArch.position.set(nx, 6.6, 0.92);
    const nichePanel = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 7.6), mat(0xf5ecdc, { roughness: 0.8 }));
    nichePanel.position.set(nx, 4.4, 0.91);
    const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.36, 8), flame);
    sconce.position.set(nx, 5.4, 1.05);
    const sconceBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.16, 8), gold);
    sconceBase.position.set(nx, 5.15, 1.05);
    const sconceHalo = new THREE.Sprite(chandHaloMat);
    sconceHalo.scale.set(3.2, 3.2, 1);
    sconceHalo.position.set(nx, 5.45, 1.08);
    stage.add(nicheArch, nichePanel, sconce, sconceBase, sconceHalo);

    // Shimmering vertical fairy-light strands inside each side niche
    for (let c = -2; c <= 2; c++) {
      for (let y = 1.4; y <= 7.2; y += 0.65) {
        curtainLights.push({ p: [nx + c * 0.42, y, 0.96], s: 0.65 });
      }
    }
  }
  // Soft fairy-light curtain behind the central silk backdrop too
  for (let x = -3.1; x <= 3.1; x += 0.52) {
    for (let y = 2.0; y <= 7.6; y += 0.72) {
      curtainLights.push({ p: [x, y, 0.24], s: 0.6 });
    }
  }
  stage.add(instanced(new THREE.SphereGeometry(0.055, 6, 4), flame, curtainLights));

  // Champagne-ivory silk drapery behind the focal arch
  const drape = curtain(7.2, 9, P.silk, 2);
  drape.position.set(0, 5.1, 0.16);
  stage.add(drape);

  // Couple focal illustration framed cleanly inside the central arch
  const couple = cutoutPlane('/asset/new/cutout/couple_arch.webp', 4.0, 5.3, { y: 0.95 });
  couple.position.set(0, 0.62, 0.42);
  stage.add(couple);

  // Delicate, bright ivory & blush rose floral crest ONLY along the upper curve of the central brass arch
  const stageRosePalette = [P.ivory, P.white, P.cream, P.blush, P.champagne, P.ivory];
  const archFrame = new THREE.Mesh(new THREE.TorusGeometry(3.72, 0.05, 8, 32, Math.PI), gold);
  archFrame.position.set(0, 4.35, 1.02);
  stage.add(archFrame);
  const crestPts = archPoints(3.72, q.low ? 32 : 48, { base: 4.35, thick: 0.18, seed: 91, spread: Math.PI * 0.82 })
    .map(([x, y, z]) => [x, y + 0.18, z + 1.06]);
  stage.add(flowerCluster(crestPts, { seed: 91, size: 0.17, leafSize: 0.22, bloom: stageRosePalette, leaves: true }));

  // Crisp burnished-gold calligraphic couple monogram above the stage
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 1.4),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: canvasTexture(1024, 224, (c, w, h) => {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#967022';
        c.shadowColor = 'rgba(255,246,220,.95)'; c.shadowBlur = 14;
        c.font = `italic 600 ${h * 0.62}px 'Cormorant Garamond', Georgia, serif`;
        c.fillText(`${CONFIG.bride}  &  ${CONFIG.groom}`, w / 2, h / 2 + 4);
      }),
    })
  );
  sign.position.set(0, 9.65, 0.95);
  stage.add(sign);

  // Two tall fluted marble pedestals topped with pure ivory & blush rose bouquets (no dark green blobs)
  for (const sx of [-1, 1]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 1.25, 16), cream);
    ped.position.set(sx * 5.2, 1.24, 5.4);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 6, 16), gold);
    ring.rotation.x = Math.PI / 2; ring.position.set(sx * 5.2, 1.85, 5.4);
    stage.add(ped, ring);
    const pf = [];
    for (let i = 0; i < 34; i++) {
      const u = r() * 6.28, v = Math.acos(r() * 2 - 1), rr = 0.35 + r() * 0.28;
      pf.push([sx * 5.2 + Math.sin(v) * Math.cos(u) * rr, 2.2 + Math.cos(v) * rr * 0.85, 5.4 + Math.sin(v) * Math.sin(u) * rr]);
    }
    stage.add(flowerCluster(pf, { seed: 110 + sx, size: 0.16, leafSize: 0.18, bloom: stageRosePalette, leaves: false }));
  }

  // Sculpted champagne-velvet bridal loveseat with brushed-brass trim
  const loveseat = new THREE.Group();
  loveseat.position.set(0, 0.62, 2.55);
  const velvet = mat(P.velvet, { roughness: 0.82 });
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.44, 1.0), velvet);
  cushion.position.set(0, 0.34, 0);
  const backShape = new THREE.Shape();
  backShape.moveTo(-1.55, 0);
  backShape.lineTo(1.55, 0);
  backShape.absarc(0, 0, 1.55, 0, Math.PI, false);
  const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 0.22, bevelEnabled: false });
  backGeo.translate(0, 0, -0.11);
  const backRest = new THREE.Mesh(backGeo, velvet);
  backRest.scale.set(1, 0.52, 1);
  backRest.position.set(0, 0.42, -0.42);
  const backRim = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.055, 8, 28, Math.PI), gold);
  backRim.scale.set(1, 0.54, 1);
  backRim.position.set(0, 0.42, -0.42);
  const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.1, 1.06), gold);
  baseTrim.position.set(0, 0.1, 0);
  loveseat.add(cushion, backRest, backRim, baseTrim);
  stage.add(loveseat);

  g.add(stage);

  // Separate outer shell from interior for performance culling
  const interior = new THREE.Group();
  [...g.children].forEach((ch) => interior.add(ch));
  g.add(shell, interior);

  return {
    group: g,
    interior,
    hotspots,
    lights,
    update(t, inside) {
      lights.forEach((l, i) => {
        l.intensity = inside * (10 + Math.sin(t * 2.1 + i * 2) * 0.7);
      });
    },
  };
}
