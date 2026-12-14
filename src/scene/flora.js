import * as THREE from 'three';
import { P, mat, goldMat, ironMat } from './materials.js';
import { rng, softDot } from './util.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

/** Builds one InstancedMesh from a list of {p,s,r,c} placements. */
export function instanced(geo, material, items) {
  const mesh = new THREE.InstancedMesh(geo, material, items.length);
  items.forEach((it, i) => {
    _e.set(it.r?.[0] || 0, it.r?.[1] || 0, it.r?.[2] || 0);
    _q.setFromEuler(_e);
    const s = it.s;
    _s.set(s[0] ?? s, s[1] ?? s, s[2] ?? s);
    _p.set(it.p[0], it.p[1], it.p[2]);
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(i, _m);
    if (it.c != null) mesh.setColorAt(i, _c.set(it.c));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const BLOOM = [P.ivory, P.cream, P.champagne, P.blush, P.ivory, P.peach];
const LEAF = [P.cypress, P.sageD, P.olive, P.sage, P.moss, P.sageL];
const pick = (r, a) => a[Math.floor(r() * a.length)];

let shadowTex = null;
export function groundShadowMat(opacity = 0.28) {
  if (!shadowTex) shadowTex = softDot('rgba(24,19,12,1)', 'rgba(24,19,12,0)');
  return new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
}

/**
 * Realistic botanical foliage & delicate true-to-scale garden roses (NO giant cartoon balloons!).
 * Dense layered olive/eucalyptus leaves form the lush botanical body, accented with small crisp roses.
 */
export function flowerCluster(points, { seed = 3, size = 0.14, leafSize = 0.34, bloom = BLOOM, leaves = true } = {}) {
  const r = rng(seed);
  const g = new THREE.Group();

  // Keep rose heads small & refined (never giant floating balls!)
  const roseScale = Math.min(size * 0.58, 0.13);
  const heads = [];
  points.forEach((p) => {
    // 1-2 delicate small rose buds per anchor point
    const n = r() < 0.55 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const sc = roseScale * (0.65 + r() * 0.65);
      heads.push({
        p: [p[0] + (r() - 0.5) * 0.22, p[1] + (r() - 0.5) * 0.18, p[2] + (r() - 0.5) * 0.22],
        s: [sc, sc * 0.78, sc],
        r: [r() * 3, r() * 6.28, r() * 3],
        c: pick(r, bloom),
      });
    }
  });
  if (heads.length) {
    g.add(instanced(new THREE.DodecahedronGeometry(1, 0), mat(0xffffff, { roughness: 0.68 }), heads));
  }

  if (leaves) {
    const lv = [];
    points.forEach((p) => {
      // 3 overlapping layered olive/eucalyptus foliage tufts per point for lush organic density
      for (let k = 0; k < 3; k++) {
        const ls = leafSize * (0.55 + r() * 0.55);
        lv.push({
          p: [p[0] + (r() - 0.5) * 0.32, p[1] + (r() - 0.5) * 0.26, p[2] + (r() - 0.5) * 0.32],
          s: [ls * 0.44, ls * 0.2, ls * 0.64],
          r: [(r() - 0.5) * 1.1, r() * 6.28, (r() - 0.5) * 1.1],
          c: pick(r, LEAF),
        });
      }
    });
    g.add(instanced(new THREE.DodecahedronGeometry(1, 0), mat(0xffffff, { roughness: 0.85 }), lv));
  }
  return g;
}

export function archPoints(radius, count, { thick = 0.22, seed = 5, base = 0, spread = Math.PI } = {}) {
  const r = rng(seed), out = [];
  for (let i = 0; i < count; i++) {
    const a = (i / (count - 1)) * spread + (r() - 0.5) * 0.04;
    const rr = radius + (r() - 0.5) * thick * 1.5;
    out.push([Math.cos(a) * rr, base + Math.sin(a) * rr, (r() - 0.5) * thick * 1.3]);
  }
  return out;
}

export function lineOfPoints(a, b, count, jitter = 0.16, seed = 9) {
  const r = rng(seed), out = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    out.push([
      a[0] + (b[0] - a[0]) * t + (r() - 0.5) * jitter,
      a[1] + (b[1] - a[1]) * t + (r() - 0.5) * jitter,
      a[2] + (b[2] - a[2]) * t + (r() - 0.5) * jitter,
    ]);
  }
  return out;
}

/**
 * Architectural Wrought-Iron & Brushed-Brass Botanical Arch:
 * Has a real slender structural metal trellis frame entwined with dense fine-leaf olive garlands
 * and delicate small ivory roses (instead of floating cartoon balloon rings!).
 */
export function flowerArch(R, colH, { count = 44, seed = 5, thick = 0.22, bloom, metallic = 'gold' } = {}) {
  const grp = new THREE.Group();
  const frameMat = metallic === 'iron' ? ironMat() : goldMat();

  // Slender structural trellis posts & twin arch ribs
  for (const sx of [-1, 1]) {
    for (const dz of [-0.14, 0.14]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, colH, 8), frameMat);
      post.position.set(sx * R, colH / 2, dz);
      grp.add(post);
    }
  }
  for (const dz of [-0.14, 0.14]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.034, 6, 28, Math.PI), frameMat);
    rib.position.set(0, colH, dz);
    grp.add(rib);
  }

  // Lush fine-scale foliage & delicate garden roses entwined around the trellis
  const pts = [
    ...archPoints(R, count, { base: colH, thick, seed }),
    ...lineOfPoints([-R, 0.4, 0], [-R, colH, 0], Math.round(colH * 3.2), thick * 0.8, seed + 1),
    ...lineOfPoints([R, 0.4, 0], [R, colH, 0], Math.round(colH * 3.2), thick * 0.8, seed + 2),
  ];
  grp.add(flowerCluster(pts, { seed, size: 0.15, leafSize: 0.34, ...(bloom ? { bloom } : {}) }));
  return grp;
}

/**
 * Realistic Mediterranean Estate Trees:
 * Multi-tiered organic Tuscan cypresses & natural branching olive trees with layered foliage
 * and grounded contact shadows — still batched into just 4 InstancedMeshes for 60fps on mobile!
 */
export function trees(spots, { seed = 21, cypressRatio = 0.45 } = {}) {
  const r = rng(seed), g = new THREE.Group();
  const trunks = [], crowns = [], accents = [], shadows = [];

  spots.forEach(([x, z, sc = 1]) => {
    const s = sc * (0.85 + r() * 0.42);
    const isCypress = r() < cypressRatio;

    if (isCypress) {
      // Multi-tiered organic Tuscan cypress (5 overlapping irregular spire tufts)
      trunks.push({ p: [x, 0.65 * s, z], s: [0.7 * s, 0.65 * s, 0.7 * s], c: P.woodD });
      const baseCol = pick(r, [P.cypress, P.sageD, 0x2f3e2a]);
      const tiers = [
        [1.7, 0.78, 1.05, -0.02],
        [2.7, 0.68, 1.05, 0.0],
        [3.65, 0.56, 1.0, 0.02],
        [4.5, 0.42, 0.9, 0.04],
        [5.2, 0.25, 0.75, 0.06],
      ];
      tiers.forEach(([ty, rx, ry, dl], idx) => {
        const col = new THREE.Color(baseCol).offsetHSL(0, 0, dl).getHex();
        const target = idx < 2 ? crowns : accents;
        target.push({
          p: [x + (r() - 0.5) * 0.1 * s, ty * s, z + (r() - 0.5) * 0.1 * s],
          s: [rx * s, ry * s, rx * s],
          r: [(r() - 0.5) * 0.15, r() * 6.28, (r() - 0.5) * 0.15],
          c: col,
        });
      });
      shadows.push({ p: [x, 0.025, z], s: [2.4 * s, 2.4 * s, 1], r: [-Math.PI / 2, 0, 0] });
    } else {
      // Natural branching Mediterranean olive / ivory-blossom tree (5 airy canopy clusters)
      const blossom = r() < 0.16;
      const baseCol = blossom ? pick(r, [P.ivory, P.champagne]) : pick(r, [P.olive, P.sage, P.sageD, P.moss]);
      const hiCol = new THREE.Color(baseCol).offsetHSL(0, -0.02, 0.06).getHex();
      const loCol = new THREE.Color(baseCol).offsetHSL(0, 0.01, -0.05).getHex();

      trunks.push({ p: [x, 1.25 * s, z], s: [0.9 * s, 1.2 * s, 0.9 * s], r: [(r() - 0.5) * 0.08, r() * 6, (r() - 0.5) * 0.08], c: P.wood });
      // Branching lower & upper foliage puffs
      crowns.push(
        { p: [x, 3.05 * s, z], s: [1.55 * s, 0.95 * s, 1.55 * s], r: [0, r() * 6, 0], c: baseCol },
        { p: [x + 0.85 * s, 2.75 * s, z + 0.45 * s], s: [1.05 * s, 0.72 * s, 1.05 * s], r: [0, r() * 6, 0], c: loCol }
      );
      accents.push(
        { p: [x - 0.8 * s, 2.95 * s, z - 0.45 * s], s: [1.1 * s, 0.75 * s, 1.1 * s], r: [0, r() * 6, 0], c: baseCol },
        { p: [x + 0.35 * s, 3.7 * s, z - 0.3 * s], s: [1.05 * s, 0.72 * s, 1.05 * s], r: [0, r() * 6, 0], c: hiCol },
        { p: [x - 0.3 * s, 3.55 * s, z + 0.55 * s], s: [0.9 * s, 0.65 * s, 0.9 * s], r: [0, r() * 6, 0], c: hiCol }
      );
      shadows.push({ p: [x, 0.025, z], s: [4.6 * s, 4.6 * s, 1], r: [-Math.PI / 2, 0, 0] });
    }
  });

  if (trunks.length) g.add(instanced(new THREE.CylinderGeometry(0.12, 0.22, 2.2, 8), mat(0xffffff, { roughness: 0.92 }), trunks));
  if (crowns.length) g.add(instanced(new THREE.DodecahedronGeometry(1, 1), mat(0xffffff, { roughness: 0.86 }), crowns));
  if (accents.length) g.add(instanced(new THREE.DodecahedronGeometry(1, 1), mat(0xffffff, { roughness: 0.84 }), accents));
  if (shadows.length) g.add(instanced(new THREE.PlaneGeometry(1, 1), groundShadowMat(0.26), shadows));
  return g;
}

/** Manicured boxwood hedge rows with beveled stone planters (instanced). */
export function hedges(segments, { seed = 14 } = {}) {
  const r = rng(seed);
  const items = [];
  segments.forEach(([x, z, w, h, d]) => {
    items.push({ p: [x, h / 2, z], s: [w, h, d], c: pick(r, [P.cypress, P.sageD, P.olive]) });
  });
  return instanced(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff, { roughness: 0.9 }), items);
}

/** Wild flowers dotted on the meadow. */
export function meadowFlowers(count, area, { seed = 33, avoid } = {}) {
  const r = rng(seed), pts = [];
  while (pts.length < count) {
    const x = area.x0 + r() * (area.x1 - area.x0);
    const z = area.z0 + r() * (area.z1 - area.z0);
    if (avoid && avoid(x, z)) continue;
    pts.push([x, 0.2, z]);
  }
  return flowerCluster(pts, { seed, size: 0.14, leafSize: 0.32 });
}
