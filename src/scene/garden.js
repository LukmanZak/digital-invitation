import * as THREE from 'three';
import { P, mat, goldMat, ironMat, glow } from './materials.js';
import { canvasTexture, rng, softDot } from './util.js';
import { instanced, flowerCluster, flowerArch, trees } from './flora.js';
import { HALL, gardenCurve, journeyLayout } from './layout.js';
import { CONFIG } from '../config.js';

const SERIF = "'Cormorant Garamond', Georgia, serif";
const SANS = "Jost, Roboto, system-ui, sans-serif";
const SW = 1024, SH = 1450;

function wrap(c, text, maxW) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

function drawFit(c, img, x, y, w, h, fit, pos) {
  const [px, py] = (pos || '50% 50%').split(' ').map((v) => parseFloat(v) / 100);
  const ia = img.width / img.height, ba = w / h;
  c.save();
  c.beginPath(); c.roundRect(x, y, w, h, 22); c.clip();
  c.fillStyle = '#f2eadc'; c.fillRect(x, y, w, h);
  if (fit === 'contain') {
    let dw, dh;
    if (ia > ba) { dw = w * 0.9; dh = dw / ia; } else { dh = h * 0.9; dw = dh * ia; }
    c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  } else {
    let sw, sh, sx, sy;
    if (ia > ba) { sh = img.height; sw = sh * ba; sx = (img.width - sw) * px; sy = 0; }
    else { sw = img.width; sh = sw / ba; sx = 0; sy = (img.height - sh) * py; }
    c.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }
  c.restore();
}

function drawSign(c, item, i, img) {
  c.clearRect(0, 0, SW, SH);
  const bg = c.createLinearGradient(0, 0, 0, SH);
  bg.addColorStop(0, '#fdfaf3');
  bg.addColorStop(1, '#f4ecdc');
  c.fillStyle = bg;
  c.beginPath(); c.roundRect(8, 8, SW - 16, SH - 16, 20); c.fill();
  c.strokeStyle = '#c9a24d'; c.lineWidth = 7; c.stroke();
  c.strokeStyle = 'rgba(201,162,77,.4)'; c.lineWidth = 2.5;
  c.beginPath(); c.roundRect(26, 26, SW - 52, SH - 52, 14); c.stroke();

  if (img) drawFit(c, img, 58, 58, SW - 116, 870, item.fit || 'cover', item.pos);
  else { c.fillStyle = '#f2eadc'; c.beginPath(); c.roundRect(58, 58, SW - 116, 870, 22); c.fill(); }

  // Chapter numeral badge
  c.fillStyle = '#2b251f';
  c.beginPath(); c.arc(126, 126, 44, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#dec078'; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#fcf8f0';
  c.font = `600 42px ${SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('0' + (i + 1), 126, 129);

  c.fillStyle = '#2b251f';
  let ts = 82;
  c.font = `italic 600 ${ts}px ${SERIF}`;
  while (c.measureText(item.cap).width > SW - 200 && ts > 46) { ts -= 4; c.font = `italic 600 ${ts}px ${SERIF}`; }
  c.fillText(item.cap, SW / 2, 1020);

  c.fillStyle = '#c9a24d';
  c.fillRect(SW / 2 - 74, 1084, 148, 3.5);

  c.fillStyle = '#4e463d';
  c.font = `400 42px ${SANS}`;
  const lines = wrap(c, item.text || '', SW - 200);
  lines.slice(0, 4).forEach((ln, k) => c.fillText(ln, SW / 2, 1160 + k * 60));
}

function signMesh(item, i) {
  const tex = canvasTexture(SW, SH, (c) => drawSign(c, item, i, null));
  const img = new Image();
  img.onload = () => { drawSign(tex.image.getContext('2d'), item, i, img); tex.needsUpdate = true; };
  img.src = item.img.replace(/\.webp$/, '.s.webp');
  const w = 3.4, h = w * SH / SW;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05 })
  );
}

function titleBanner(text, sub, w, h) {
  const t = canvasTexture(1024, Math.round(1024 * h / w), (c, cw, ch) => {
    c.fillStyle = '#fcf8f0';
    c.beginPath(); c.roundRect(8, 8, cw - 16, ch - 16, 14); c.fill();
    c.strokeStyle = '#c9a24d'; c.lineWidth = 7; c.stroke();
    c.strokeStyle = 'rgba(201,162,77,.42)'; c.lineWidth = 2;
    c.strokeRect(24, 24, cw - 48, ch - 48);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#2b251f';
    c.font = `italic 600 ${ch * 0.45}px ${SERIF}`;
    c.fillText(text, cw / 2, ch * 0.42);
    c.fillStyle = '#8e6b22';
    c.font = `500 ${ch * 0.1}px ${SANS}`;
    c.fillText(sub.toUpperCase().split('').join(' '), cw / 2, ch * 0.78);
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
}

export function buildGarden(q) {
  const g = new THREE.Group();
  const r = rng(123);
  const curve = gardenCurve();
  const L = curve.getLength();
  const J = journeyLayout();
  const walnut = mat(P.woodD, { roughness: 0.62 });
  const stoneLight = mat(P.ivory, { roughness: 0.74 });
  const stoneTrim = mat(P.stoneD, { roughness: 0.78 });
  const gold = goldMat();
  const iron = ironMat();

  const haloTex = softDot('rgba(255,224,158,.88)', 'rgba(255,224,158,0)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lampBulb = glow(0xffe9b5, 1.4);

  /* ---- Travertine Flagstone Winding Path + Carved Stone Edging Curbs ---- */
  const N = 140, halfW = 1.6, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const lx = -t.z, lz = t.x;
    pos.push(p.x + lx * halfW, 0.03, p.z + lz * halfW, p.x - lx * halfW, 0.03, p.z - lz * halfW);
    uv.push(0, u * L / 2, 1, u * L / 2);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  pg.setIndex(idx); pg.computeVertexNormals();

  const pathTex = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#e7dac4'; c.fillRect(0, 0, w, h);
    const rows = 6, rh = h / rows;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (w / 4);
      for (let x = -1; x < 3; x++) {
        c.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '175,154,124'},${0.10 + r() * 0.14})`;
        c.fillRect(off + x * (w / 2) + 3, y * rh + 3, w / 2 - 6, rh - 6);
      }
      c.strokeStyle = 'rgba(130,112,86,.3)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(0, y * rh); c.lineTo(w, y * rh); c.stroke();
    }
  });
  pathTex.wrapS = pathTex.wrapT = THREE.RepeatWrapping;
  const ribbon = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.74 }));
  ribbon.renderOrder = 0; g.add(ribbon);

  // Carved stone curbing stones along both edges of the path (instanced)
  const curbs = [];
  for (let d = 1.2; d < L - 1.2; d += 0.95) {
    const u = d / L, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const rotY = Math.atan2(t.x, t.z);
    for (const s of [-1, 1]) {
      curbs.push({
        p: [p.x - t.z * (halfW + 0.08) * s, 0.07, p.z + t.x * (halfW + 0.08) * s],
        s: [0.18, 0.14, 0.88],
        r: [0, rotY, 0],
      });
    }
  }
  g.add(instanced(new THREE.BoxGeometry(1, 1, 1), stoneTrim, curbs));

  /* ---- Brass-Rimmed Illuminated Stepping Stones ---- */
  const markers = [];
  for (let d = 2.4; d < L - 2.2; d += 1.7) markers.push({ u: d / L, on: false });
  const disc = new THREE.InstancedMesh(new THREE.CircleGeometry(0.26, 16), new THREE.MeshBasicMaterial({ color: 0xffffff }), markers.length);
  const rimItems = [];
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const col = new THREE.Color();
  markers.forEach((m, i) => {
    const p = curve.getPointAt(m.u);
    m4.compose(new THREE.Vector3(p.x, 0.06, p.z), q4, new THREE.Vector3(1, 1, 1));
    disc.setMatrixAt(i, m4);
    disc.setColorAt(i, col.set(0xd7ccb6));
    rimItems.push({ p: [p.x, 0.055, p.z], s: [1, 1, 1], r: [-Math.PI / 2, 0, 0] });
  });
  disc.instanceMatrix.needsUpdate = true;
  disc.instanceColor.needsUpdate = true;
  disc.frustumCulled = false;
  g.add(disc);
  g.add(instanced(new THREE.RingGeometry(0.26, 0.31, 16), gold, rimItems));

  const OFF = new THREE.Color(0xd7ccb6), ON = new THREE.Color(0xe5c16b);
  function setProgress(f) {
    let changed = false;
    markers.forEach((m, i) => {
      const on = m.u <= f;
      if (on !== m.on) { m.on = on; disc.setColorAt(i, on ? ON : OFF); changed = true; }
    });
    if (changed) disc.instanceColor.needsUpdate = true;
  }

  /* ---- Five Architectural Stone-Plinth Story Displays ---- */
  const hotspots = [];
  const brightBlooms = [P.ivory, P.cream, P.blush, P.champagne, P.ivory];
  CONFIG.story.slice(0, 5).forEach((item, i) => {
    const sp = J[i];
    const grp = new THREE.Group();
    grp.position.set(sp.sign[0], 0, sp.sign[2]);
    grp.rotation.y = sp.signRotY;

    const sign = signMesh(item, i);
    const w = 3.4, h = w * SH / SW;
    const cy = 0.95 + h / 2;
    sign.position.set(0, cy, 0.06);
    sign.userData = { kind: 'story', i };
    hotspots.push(sign);

    // Carved stepped travertine stone plinth base
    const plinthLow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.36, 0.85), stoneTrim);
    plinthLow.position.set(0, 0.18, -0.02);
    const plinthMid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.32, 0.56, 0.62), stoneLight);
    plinthMid.position.set(0, 0.64, -0.02);
    // Beveled brushed-brass architectural backing frame
    const frameBack = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.1), gold);
    frameBack.position.set(0, cy, -0.02);
    // Overhead gallery picture light bar + subtle golden glow halo
    const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), gold);
    lampArm.rotation.x = Math.PI / 2; lampArm.position.set(0, cy + h / 2 + 0.2, 0.25);
    const lampBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 8), gold);
    lampBar.rotation.z = Math.PI / 2; lampBar.position.set(0, cy + h / 2 + 0.2, 0.5);
    const lampHalo = new THREE.Sprite(haloMat);
    lampHalo.scale.set(2.8, 1.8, 1);
    lampHalo.position.set(0, cy + h / 2 + 0.05, 0.45);
    grp.add(plinthLow, plinthMid, frameBack, lampArm, lampBar, lampHalo, sign);

    // Bright ivory & blush rose garden planter bed at base of plinth
    const foot = [];
    for (let k = 0; k < 20; k++) foot.push([(r() - 0.5) * 3.8, 0.22 + r() * 0.28, 0.48 + r() * 0.42]);
    grp.add(flowerCluster(foot, { seed: 30 + i, size: 0.14, leafSize: 0.28, bloom: brightBlooms }));
    g.add(grp);
  });

  /* ---- Delicate Rose & Boxwood Borders + Wrought-Iron Coach Lanterns ---- */
  const edge = [];
  for (let d = 1.6; d < L - 1.6; d += 1.05) {
    const u = d / L, p = curve.getPointAt(u), t = curve.getTangentAt(u);
    for (const s of [-1, 1]) {
      const o = 2.08 + r() * 0.42;
      edge.push([p.x - t.z * o * s, 0.24, p.z + t.x * o * s]);
    }
  }
  g.add(flowerCluster(edge, { seed: 71, size: 0.14, leafSize: 0.3, bloom: brightBlooms }));

  for (const u of [0.08, 0.25, 0.415, 0.585, 0.75, 0.92]) {
    const p = curve.getPointAt(u), n = p.clone().sub(new THREE.Vector3(-19, 0, -66)).setY(0).normalize();
    const lp = p.clone().addScaledVector(n, 2.55);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.45, 8), stoneTrim);
    base.position.set(lp.x, 0.225, lp.z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 2.7, 8), iron);
    post.position.set(lp.x, 1.6, lp.z);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.36, 6), lampBulb);
    lamp.position.set(lp.x, 3.12, lp.z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.2, 6), iron);
    cap.position.set(lp.x, 3.4, lp.z);
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(2.2, 2.2, 1);
    halo.position.set(lp.x, 3.12, lp.z);
    g.add(base, post, lamp, cap, halo);
  }

  /* ---- Lush Cypress & Olive Garden Backdrop ---- */
  const spots = [];
  for (let u = 0.1; u < 0.94; u += 0.095) {
    const p = curve.getPointAt(u), n = p.clone().sub(new THREE.Vector3(-19, 0, -66)).setY(0).normalize();
    for (const dist of [10.5, 15.5]) {
      const q2 = p.clone().addScaledVector(n, dist + r() * 3);
      if (q2.x < -14) spots.push([q2.x, q2.z, 1 + r() * 0.48]);
    }
  }
  for (const [x, z] of [[-14.8, -62], [-16.2, -68.5]]) spots.push([x, z, 0.92]);
  g.add(trees(spots, { seed: 88, cypressRatio: 0.45 }));

  /* ---- Grand Botanical Conservatory Pergola at the Garden Entrance ---- */
  const peg = new THREE.Group(); peg.position.set(-11.8, 0, HALL.EXIT_Z);
  for (const sz of [-1, 1]) {
    for (const dx of [-0.65, 0.65]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.42), stoneTrim);
      plinth.position.set(dx, 0.275, sz * 2.25);
      const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 12), stoneLight);
      colMesh.position.set(dx, 2.75, sz * 2.25);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.4), stoneTrim);
      cap.position.set(dx, 4.98, sz * 2.25);
      peg.add(plinth, colMesh, cap);
    }
    const sideBeam = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 0.24), walnut);
    sideBeam.position.set(0, 5.18, sz * 2.25);
    peg.add(sideBeam);
  }
  // Slatted pergola rafters + warm festoon fairy bulbs
  const pegBulbs = [];
  for (let i = -3; i <= 3; i++) {
    const z = i * 0.72;
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.12), walnut);
    rafter.position.set(0, 5.36, z);
    peg.add(rafter);
    pegBulbs.push({ p: [0, 5.18, z], s: 1 });
  }
  peg.add(instanced(new THREE.SphereGeometry(0.065, 6, 4), lampBulb, pegBulbs));

  const banner = titleBanner('Our Journey', 'Kisah Perjalanan Kami', 3.4, 1.25);
  banner.position.set(0.68, 4.18, 0);
  banner.rotation.y = Math.PI / 2;
  peg.add(banner);

  const vine = [];
  for (let k = 0; k < 28; k++) vine.push([(r() - 0.5) * 1.6, 5.45 + (r() - 0.5) * 0.22, (r() - 0.5) * 4.6]);
  peg.add(flowerCluster(vine, { seed: 91, size: 0.14, leafSize: 0.32, bloom: brightBlooms }));
  g.add(peg);

  /* ---- Architectural Trellis Arches Around Both Side Doors (Outside) ---- */
  for (const z of [HALL.EXIT_Z, HALL.ENTER_Z]) {
    const a = flowerArch(2.15, 2.7, { count: q.low ? 22 : 34, seed: 140 + Math.abs(z), metallic: 'gold' });
    a.rotation.y = Math.PI / 2; a.position.set(-HALL.W - 1.0, 0, z); g.add(a);
    for (const sz of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lampBulb);
      lamp.position.set(-HALL.W - 1.05, 3.4, z + sz * 2.6);
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(2.0, 2.0, 1);
      halo.position.copy(lamp.position);
      g.add(lamp, halo);
    }
  }

  return { group: g, hotspots, setProgress, curve };
}
