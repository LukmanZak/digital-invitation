import * as THREE from 'three';
import { P, mat, goldMat, ironMat, glow, plankTexture, marbleTexture, limestoneTextures, slateRoofTexture } from './materials.js';
import { canvasTexture, rng, softDot } from './util.js';
import { instanced, flowerCluster, flowerArch, trees } from './flora.js';
import { CONFIG } from '../config.js';

/* ---------- shared architectural stone (albedo + real bump relief) ---------- */
const { albedo: STONE_ALBEDO, bump: STONE_BUMP } = limestoneTextures();
export function stoneMat(rx, ry, tint = 0xffffff) {
  const t = STONE_ALBEDO.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;

  const b = STONE_BUMP.clone();
  b.wrapS = b.wrapT = THREE.RepeatWrapping;
  b.repeat.set(rx, ry);
  b.needsUpdate = true;

  return new THREE.MeshStandardMaterial({
    map: t,
    bumpMap: b,
    bumpScale: 0.045,
    color: tint,
    roughness: 0.84,
    metalness: 0.03,
  });
}
const METRIC = stoneMat(0.22, 0.22);

const SLATE_TEX = slateRoofTexture();
function slateMat(rx = 4, ry = 4) {
  const t = SLATE_TEX.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.58, metalness: 0.16 });
}

function rectShape(w, h) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
  return s;
}
function extrude(shape, depth) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return g;
}
export const slab = (w, h, d) => extrude(rectShape(w, h), d);

/** Wall with an arched opening (rounded top). */
export function archWall(w, h, holeW, spring, depth) {
  const sh = rectShape(w, h), hw = holeW / 2, hole = new THREE.Path();
  hole.moveTo(-hw, 0); hole.lineTo(-hw, spring);
  hole.absarc(0, spring, hw, Math.PI, 0, true);
  hole.lineTo(hw, 0); hole.lineTo(-hw, 0);
  sh.holes.push(hole);
  return extrude(sh, depth);
}

/** Solid arched wooden door leaf (used for the ballroom interior doors). */
function leafGeometry(hw, spring, depth) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(hw, 0); s.lineTo(hw, spring);
  s.absarc(0, spring, hw, 0, Math.PI / 2, false); s.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(-hw, 0, -depth / 2);
  return g;
}

/**
 * Realistic Forged Wrought-Iron & Brushed-Gold Estate Gate Leaf (see-through!).
 * Hinged at x = 0 (outer pier), extends to x = -hw (right leaf) or mirrored (left leaf).
 */
function wroughtIronGateLeaf(hw, spring, iron, gold) {
  const grp = new THREE.Group();
  const topAt = (dx) => spring + Math.sqrt(Math.max(0, hw * hw - (hw - dx) * (hw - dx))) - 0.12;

  // Solid forged-iron lower kickplate with recessed gold trim
  const kick = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.08, 1.05, 0.1), iron);
  kick.position.set(-hw / 2, 0.56, 0);
  const kickBorder = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.34, 0.72, 0.12), gold);
  kickBorder.position.set(-hw / 2, 0.56, 0);
  const kickInner = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.44, 0.62, 0.13), iron);
  kickInner.position.set(-hw / 2, 0.56, 0);
  grp.add(kick, kickBorder, kickInner);

  // Outer hinge stile & inner meeting stile
  const outerH = topAt(0.08);
  const innerH = topAt(hw - 0.06);
  const outerStile = new THREE.Mesh(new THREE.BoxGeometry(0.12, outerH, 0.12), iron);
  outerStile.position.set(-0.06, outerH / 2, 0);
  const innerStile = new THREE.Mesh(new THREE.BoxGeometry(0.11, innerH, 0.12), iron);
  innerStile.position.set(-hw + 0.06, innerH / 2, 0);
  grp.add(outerStile, innerStile);

  // Horizontal forged cross-rails
  for (const ry of [1.1, 2.35, 3.65]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(hw - 0.08, 0.08, 0.1), iron);
    rail.position.set(-hw / 2, ry, 0);
    grp.add(rail);
  }
  // Curved top iron frame following the arch
  const archBar = new THREE.Mesh(new THREE.TorusGeometry(hw - 0.08, 0.055, 6, 20, Math.PI / 2), iron);
  archBar.position.set(-hw, spring, 0);
  grp.add(archBar);

  // Vertical wrought-iron pickets + brushed-gold spear finials
  const nBars = 9;
  for (let i = 1; i < nBars; i++) {
    const dx = (i / nBars) * (hw - 0.16) + 0.08;
    const h = topAt(dx) - 1.05;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, h, 6), iron);
    bar.position.set(-dx, 1.05 + h / 2, 0);
    const spear = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.18, 6), gold);
    spear.position.set(-dx, 1.05 + h + 0.06, 0);
    // Decorative brass ring between middle rails
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 5, 10), gold);
    ring.position.set(-dx, 2.55, 0);
    grp.add(bar, spear, ring);
  }

  // Central split-medallion gold scrollwork accent near the meeting edge
  const halfMed = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.045, 6, 16, Math.PI), gold);
  halfMed.rotation.z = -Math.PI / 2;
  halfMed.position.set(-hw + 0.05, 2.35, 0.02);
  grp.add(halfMed);

  return grp;
}

/** Warm backlit French arched window with architectural stone surround. */
const winGlassTex = canvasTexture(256, 512, (c, w, h) => {
  const gr = c.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#f4d69c');
  gr.addColorStop(0.55, '#ffe8bc');
  gr.addColorStop(1, '#cfa05c');
  c.fillStyle = gr;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(56,44,30,.65)';
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(w / 2, 0); c.lineTo(w / 2, h);
  c.moveTo(0, h * 0.34); c.lineTo(w, h * 0.34);
  c.moveTo(0, h * 0.67); c.lineTo(w, h * 0.67);
  c.stroke();
});

function archWindow(w, h, y, x, z, face = 1) {
  const s = new THREE.Shape();
  const hw = w / 2, sp = h - hw;
  s.moveTo(-hw, 0); s.lineTo(hw, 0); s.lineTo(hw, sp);
  s.absarc(0, sp, hw, 0, Math.PI, false); s.lineTo(-hw, 0);
  const grp = new THREE.Group();
  const surround = new THREE.Mesh(new THREE.ShapeGeometry(s), mat(P.stoneD));
  surround.scale.set(1.22, 1.07, 1);
  const frame = new THREE.Mesh(new THREE.ShapeGeometry(s), ironMat());
  frame.scale.set(1.06, 1.02, 1); frame.position.z = 0.02;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ map: winGlassTex }));
  glass.position.z = 0.04;
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w * 1.32, 0.24, 0.42), mat(P.stoneD));
  sill.position.set(0, -0.1, 0.12);
  grp.add(surround, frame, glass, sill);
  grp.position.set(x, y, z);
  if (face < 0) grp.rotation.y = Math.PI;
  return grp;
}

function plaque(w, h, draw) {
  const t = canvasTexture(1024, Math.round(1024 * h / w), draw);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

/* ---------- Grand Classical European Estate Gate, Courtyard & Villa Facade ---------- */
export function buildCastle(q) {
  const g = new THREE.Group();
  const r = rng(12);
  const gold = goldMat();
  const iron = ironMat();
  const stoneTrim = mat(P.stoneD, { roughness: 0.76 });
  const stoneLight = mat(P.ivory, { roughness: 0.72 });
  const roofMat = slateMat(5, 3);

  const woodTex2 = plankTexture('#4e3624');
  woodTex2.wrapS = woodTex2.wrapT = THREE.RepeatWrapping;
  woodTex2.repeat.set(0.4, 0.22);
  const woodMat2 = new THREE.MeshStandardMaterial({ map: woodTex2, roughness: 0.6, metalness: 0.08, side: THREE.DoubleSide });

  const haloTex = softDot('rgba(255,224,158,.9)', 'rgba(255,224,158,0)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lampBulb = glow(0xffe9b5, 1.4);

  /** Classical square limestone pier with plinth, recessed panel, molded cornice & optional finial urn. */
  const stonePier = (x, z, w, h, withUrn = true) => {
    const p = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 1.18, 0.9, w * 1.18), stoneTrim);
    plinth.position.y = 0.45;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), stoneMat(1, Math.max(1, Math.round(h / 2.2))));
    shaft.position.y = h / 2;
    const cap1 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.16, 0.28, w * 1.16), stoneTrim);
    cap1.position.y = h + 0.14;
    const cap2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.28, 0.24, w * 1.28), stoneLight);
    cap2.position.y = h + 0.4;
    p.add(plinth, shaft, cap1, cap2);

    if (withUrn) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.26, w * 0.34, 0.35, 12), stoneTrim);
      base.position.y = h + 0.68;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42, w * 0.22, 0.65, 14), stoneLight);
      bowl.position.y = h + 1.15;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(w * 0.42, 0.055, 6, 16), gold);
      rim.rotation.x = Math.PI / 2; rim.position.y = h + 1.48;
      p.add(base, bowl, rim);
      // Overflowing miniature olive & white-rose arrangement in the urn
      const uf = [];
      for (let i = 0; i < 14; i++) {
        const a = r() * 6.28, rad = r() * (w * 0.36);
        uf.push([Math.cos(a) * rad, h + 1.58 + r() * 0.35, Math.sin(a) * rad]);
      }
      p.add(flowerCluster(uf, { seed: Math.round(Math.abs(x * 7 + z)), size: 0.12, leafSize: 0.28 }));
    }
    p.position.set(x, 0, z);
    return p;
  };

  /** Classical square corner pavilion (replaces cartoon medieval cone towers). */
  const pavilion = (x, z, w, h, roofH) => {
    const t = new THREE.Group();
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 1.08, 1.5, w * 1.08), stoneTrim);
    plinth.position.y = 0.75;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), stoneMat(Math.round(w * 0.6), Math.round(h / 3.5)));
    body.position.y = h / 2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05, 0.35, w * 1.05), stoneTrim);
    band.position.y = h * 0.54;
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w * 1.14, 0.65, w * 1.14), stoneTrim);
    cornice.position.y = h - 0.1;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, roofH, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = h + roofH / 2 + 0.22;
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), gold);
    fin.position.y = h + roofH + 0.3;
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.3, 6), gold);
    spire.position.y = h + roofH + 0.9;
    t.add(plinth, body, band, cornice, roof, fin, spire);

    // Tall arched French window on front face
    t.add(archWindow(w * 0.36, h * 0.32, h * 0.56, 0, w / 2 + 0.04));
    t.add(archWindow(w * 0.36, h * 0.26, h * 0.16, 0, w / 2 + 0.04));
    t.position.set(x, 0, z);
    return t;
  };

  /** Classical balustrade cornice along wall tops. */
  const balustrade = (x0, x1, y, z, axis = 'x', d = 2.4) => {
    const grp = new THREE.Group();
    const len = Math.abs(x1 - x0), mid = (x0 + x1) / 2;
    const ledge = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'x' ? len : d + 0.32, 0.26, axis === 'x' ? d + 0.32 : len),
      stoneTrim
    );
    ledge.position.set(axis === 'x' ? mid : z, y + 0.13, axis === 'x' ? z : mid);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'x' ? len : 0.24, 0.16, axis === 'x' ? 0.24 : len),
      stoneLight
    );
    rail.position.set(axis === 'x' ? mid : z, y + 0.92, axis === 'x' ? z : mid);
    grp.add(ledge, rail);

    const items = [], n = Math.floor(len / 0.85);
    for (let i = 0; i <= n; i++) {
      const t = x0 + (x1 - x0) * (i / n);
      items.push({
        p: axis === 'x' ? [t, y + 0.56, z] : [z, y + 0.56, t],
        s: [0.14, 0.62, 0.14],
      });
    }
    grp.add(instanced(new THREE.CylinderGeometry(0.6, 0.8, 1, 8), stoneTrim, items));
    return grp;
  };

  /* ===== GRAND NEO-PALLADIAN ESTATE GATEHOUSE (z = 0) ===== */
  // Central triumphal limestone archway (cleaner, refined proportions)
  const gateArch = new THREE.Mesh(archWall(12.2, 10.6, 8.0, 4.0, 2.2), METRIC);
  g.add(gateArch);

  // Classical entablature cornice + stepped pediment crown over the gate
  const entab = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.55, 2.75), stoneTrim);
  entab.position.set(0, 10.85, 0);
  const corniceTop = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.34, 3.05), stoneLight);
  corniceTop.position.set(0, 11.28, 0);
  const attic = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.35, 2.1), METRIC);
  attic.position.set(0, 12.1, 0);
  const atticCap = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.28, 2.45), stoneTrim);
  atticCap.position.set(0, 12.9, 0);
  g.add(entab, corniceTop, attic, atticCap);

  // Fluted architectural pilasters + grand piers flanking the gate opening
  for (const sx of [-1, 1]) {
    g.add(stonePier(sx * 6.5, 0, 2.3, 10.8, true));

    // Coach lantern mounted on the front face of each main pier
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.55), iron);
    bracket.position.set(sx * 5.2, 4.8, 1.35);
    const lBox = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 6), lampBulb);
    lBox.position.set(sx * 5.2, 5.05, 1.58);
    const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 6), iron);
    lCap.position.set(sx * 5.2, 5.38, 1.58);
    const lHalo = new THREE.Sprite(haloMat);
    lHalo.scale.set(2.8, 2.8, 1);
    lHalo.position.set(sx * 5.2, 5.05, 1.58);
    g.add(bracket, lBox, lCap, lHalo);

    // Low limestone perimeter wall + see-through forged wrought-iron estate fence (replaces ugly medieval fortress walls!)
    const lowWall = new THREE.Mesh(slab(20, 1.85, 0.85), METRIC);
    lowWall.position.set(sx * 17.5, 0, 0);
    const wallCap = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.2, 1.05), stoneTrim);
    wallCap.position.set(sx * 17.5, 1.92, 0);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(20, 0.08, 0.08), iron);
    topRail.position.set(sx * 17.5, 4.15, 0);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(20, 0.07, 0.08), iron);
    midRail.position.set(sx * 17.5, 2.45, 0);
    g.add(lowWall, wallCap, topRail, midRail);

    // Fence pickets (instanced)
    const pickets = [], tips = [];
    for (let x = 8.4; x <= 26.8; x += 0.42) {
      pickets.push({ p: [sx * x, 3.15, 0], s: [1, 1, 1] });
      tips.push({ p: [sx * x, 4.35, 0], s: [1, 1, 1] });
    }
    g.add(instanced(new THREE.CylinderGeometry(0.022, 0.022, 2.35, 5), iron, pickets));
    g.add(instanced(new THREE.ConeGeometry(0.048, 0.18, 5), gold, tips));

    // Secondary estate piers along the perimeter fence
    g.add(stonePier(sx * 14.5, 0, 1.25, 4.2, true));
    g.add(stonePier(sx * 22.0, 0, 1.25, 4.2, true));
    g.add(stonePier(sx * 27.6, 0, 1.6, 4.8, true));
  }

  // Moulded stone & brushed-brass arch surround + keystone
  const trim = new THREE.Mesh(new THREE.TorusGeometry(4.06, 0.12, 8, 32, Math.PI), gold);
  trim.position.set(0, 4, 1.14);
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.36), stoneLight);
  keystone.position.set(0, 8.2, 1.14);
  g.add(trim, keystone);

  // See-through forged wrought-iron & brushed-brass estate gates (swing smoothly inward!)
  const gateR = new THREE.Group(), gateL = new THREE.Group();
  const leafR = wroughtIronGateLeaf(4.0, 4.0, iron, gold);
  gateR.add(leafR);
  gateR.position.set(4.0, 0, 0);
  const leafL = wroughtIronGateLeaf(4.0, 4.0, iron, gold);
  leafL.scale.x = -1;
  gateL.add(leafL);
  gateL.position.set(-4.0, 0, 0);
  g.add(gateR, gateL);

  // Refined engraved limestone & gold estate plaque in the gate entablature
  const nm = plaque(8.4, 1.75, (c, w, h) => {
    c.fillStyle = 'rgba(250,245,235,.96)';
    c.beginPath(); c.roundRect(8, 8, w - 16, h - 16, 10); c.fill();
    c.strokeStyle = '#c9a24d'; c.lineWidth = 6; c.stroke();
    c.strokeStyle = 'rgba(201,162,77,.4)'; c.lineWidth = 2;
    c.strokeRect(20, 20, w - 40, h - 40);
    c.fillStyle = '#2d2620'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `600 ${Math.round(h * 0.44)}px 'Cormorant Garamond', Georgia, serif`;
    c.fillText(`${CONFIG.bride}  &  ${CONFIG.groom}`, w / 2, h / 2 + 2);
  });
  nm.position.set(0, 12.1, 1.08);
  g.add(nm);

  // Subtle delicate climbing olive & ivory-rose garlands hugging the gate stone piers (never blocking the arch!)
  const vinePts = [];
  for (const sx of [-1, 1]) {
    for (let y = 0.5; y < 8.5; y += 0.45) {
      vinePts.push([sx * (4.45 + Math.sin(y * 1.4) * 0.16), y, 1.25]);
    }
  }
  g.add(flowerCluster(vinePts, { seed: 21, size: 0.14, leafSize: 0.34 }));

  /* ===== COURTYARD TERRACE (z 0 .. -32) ===== */
  const cyFloorTex = marbleTexture();
  cyFloorTex.wrapS = cyFloorTex.wrapT = THREE.RepeatWrapping;
  cyFloorTex.repeat.set(11, 8);
  const cyFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 32),
    new THREE.MeshStandardMaterial({ map: cyFloorTex, color: 0xf6efe0, roughness: 0.32, metalness: 0.06 })
  );
  cyFloor.rotation.x = -Math.PI / 2;
  cyFloor.position.set(0, 0.015, -16);
  g.add(cyFloor);

  // Champagne-ivory silk aisle runner with gold borders
  const aisle = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 32), mat(P.silk, { roughness: 0.65 }));
  aisle.rotation.x = -Math.PI / 2;
  aisle.position.set(0, 0.03, -16);
  g.add(aisle);
  for (const sx of [-1, 1]) {
    const border = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 32), gold);
    border.rotation.x = -Math.PI / 2;
    border.position.set(sx * 1.92, 0.036, -16);
    g.add(border);
  }

  for (const sx of [-1, 1]) {
    const wall = new THREE.Mesh(slab(32, 6.2, 1.8), METRIC);
    wall.rotation.y = Math.PI / 2;
    wall.position.set(sx * 22, 0, -16);
    g.add(wall);
    g.add(balustrade(-1, -31, 6.2, sx * 22, 'z', 1.8));
  }

  /* ===== GRAND CLASSICAL VILLA BALLROOM FACADE (z = -32) ===== */
  const facade = new THREE.Mesh(archWall(44, 17.5, 7, 5, 2.4), METRIC);
  facade.position.z = -32;
  g.add(facade);
  g.add(balustrade(-18.5, 18.5, 17.5, -32, 'x', 2.4));

  // Classical square corner pavilions with hipped slate roofs
  for (const sx of [-1, 1]) {
    g.add(pavilion(sx * 22, -32, 6.4, 19.2, 4.8));
    for (const wx of [8.6, 14.8]) g.add(archWindow(2.1, 5.4, 4.0, sx * wx, -30.76));
    // Fluted stone pilasters framing the grand entrance
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 11.2, 16), stoneLight);
    pil.position.set(sx * 4.6, 5.6, -30.65);
    const pCap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 1.2), stoneTrim);
    pCap.position.set(sx * 4.6, 11.2, -30.65);
    g.add(pil, pCap);
  }

  const trim2 = new THREE.Mesh(new THREE.TorusGeometry(3.62, 0.14, 8, 28, Math.PI), gold);
  trim2.position.set(0, 5, -30.74);
  g.add(trim2);

  // Champagne-gold monogram medallion above the ballroom entrance
  const med = new THREE.Mesh(
    new THREE.CircleGeometry(2.0, 32),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(512, 512, (c, w, h) => {
        c.fillStyle = '#faf5eb';
        c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 8, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#c9a24d'; c.lineWidth = 12; c.stroke();
        c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 32, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#2d2620'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `600 ${h * 0.25}px 'Cormorant Garamond', Georgia, serif`;
        c.fillText(`${CONFIG.bride[0]}  &  ${CONFIG.groom[0]}`, w / 2, h * 0.43);
        c.fillStyle = '#8f6b24';
        c.font = `500 ${h * 0.068}px Jost, Roboto, sans-serif`;
        c.fillText('29 · 05 · 2027', w / 2, h * 0.66);
      }),
    })
  );
  med.position.set(0, 12.8, -30.72);
  g.add(med);

  // Carved walnut arched ballroom doors
  const dleaf = leafGeometry(3.5, 5, 0.35);
  const doorR = new THREE.Group(), doorL = new THREE.Group();
  doorR.add(new THREE.Mesh(dleaf, woodMat2));
  doorR.position.set(3.5, 0, -31.9);
  const dl = new THREE.Mesh(dleaf, woodMat2);
  dl.scale.x = -1;
  doorL.add(dl);
  doorL.position.set(-3.5, 0, -31.9);
  g.add(doorR, doorL);

  const da = flowerArch(3.95, 5, { count: q.low ? 28 : 44, seed: 61, metallic: 'gold' });
  da.position.set(0, 0, -30.6);
  g.add(da);

  /* ===== COURTYARD DECOR: Classical Iron Lamp Posts, Warm Festoon Lights, Botanical Trellis Arches ===== */
  const postAt = (x, z) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 4.1, 8), iron);
    post.position.set(x, 2.05, z);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.1, 0.16, 8), gold);
    collar.position.set(x, 4.12, z);
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.38, 6), lampBulb);
    lan.position.set(x, 4.38, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.22, 6), iron);
    cap.position.set(x, 4.68, z);
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(2.4, 2.4, 1);
    halo.position.set(x, 4.38, z);
    g.add(post, collar, lan, cap, halo);
  };

  const festoonBulbs = [];
  for (const z of [-5, -30]) {
    postAt(-3.6, z);
    postAt(3.6, z);
    for (let i = 1; i < 14; i++) {
      const t = i / 14, x = -3.6 + 7.2 * t;
      festoonBulbs.push({ p: [x, 4.25 - Math.sin(t * Math.PI) * 0.48, z], s: 1 });
    }
  }
  for (const z of [-11, -17, -23]) postAt(3.6, z);
  g.add(instanced(new THREE.SphereGeometry(0.07, 8, 6), lampBulb, festoonBulbs));

  for (const z of [-8, -27]) {
    const a = flowerArch(3.55, 3.65, { count: q.low ? 26 : 38, seed: 40 + z, metallic: 'iron' });
    a.position.set(0, 0, z);
    g.add(a);
  }

  const spots = [];
  for (const sx of [-1, 1]) {
    for (const z of [-6, -12, -18, -24, -29]) spots.push([sx * (11.5 + r() * 5), z, 0.92 + r() * 0.28]);
  }
  g.add(trees(spots, { seed: 52, cypressRatio: 0.48 }));

  const beds = [];
  for (const sx of [-1, 1]) {
    for (let z = -3; z > -30; z -= 1.2) {
      if (sx < 0 && z < -8 && z > -24) continue;
      beds.push([sx * (6 + r() * 0.5), 0.24, z + r() * 0.4], [sx * (7 + r() * 0.5), 0.22, z + r() * 0.4]);
    }
  }
  g.add(flowerCluster(beds, { seed: 17, size: 0.14, leafSize: 0.34 }));

  return {
    group: g,
    update(_t, gateOpen, doorOpen) {
      gateR.rotation.y = -gateOpen * 1.72;
      gateL.rotation.y = gateOpen * 1.72;
      doorR.rotation.y = -doorOpen * 1.72;
      doorL.rotation.y = doorOpen * 1.72;
    },
  };
}
