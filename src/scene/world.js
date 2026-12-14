import * as THREE from 'three';
import { P, mat, goldMat, ironMat, glow } from './materials.js';
import { canvasTexture, rng, softDot } from './util.js';
import { trees, meadowFlowers, flowerCluster, hedges } from './flora.js';
import { inGarden } from './layout.js';

export const FOG = new THREE.Color(0xebd9c5);

export function buildWorld(q) {
  const g = new THREE.Group();
  const r = rng(5);

  /* Cinematic golden-hour atmospheric sky dome with solar Mie glow */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x6b8aa8) },
      mid: { value: new THREE.Color(0xdcc7b6) },
      low: { value: new THREE.Color(0xf4d3b0) },
      sunDir: { value: new THREE.Vector3(-0.24, 0.18, -0.95).normalize() },
    },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 top, mid, low, sunDir;
      varying vec3 vP;
      void main(){
        float h = clamp(vP.y, 0.0, 1.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.24, h));
        c = mix(c, top, smoothstep(0.20, 0.85, h));
        float sd = max(dot(vP, sunDir), 0.0);
        c += vec3(1.0, 0.86, 0.62) * pow(sd, 9.0) * 0.34;
        c += vec3(1.0, 0.95, 0.82) * pow(sd, 96.0) * 0.55;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(440, 20, 12), skyMat);
  sky.renderOrder = -10;
  g.add(sky);

  /* Soft golden-hour backlit clouds */
  const cloudTex = softDot('rgba(255,244,228,.75)', 'rgba(255,244,228,0)');
  const clouds = [];
  const nC = q.low ? 8 : 16;
  for (let i = 0; i < nC; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.36 + r() * 0.24,
      depthWrite: false,
      fog: false,
    }));
    const w = 70 + r() * 90;
    s.scale.set(w, w * 0.24, 1);
    s.position.set((r() - 0.5) * 540, 48 + r() * 44, 120 - r() * 480);
    clouds.push(s);
    g.add(s);
  }

  /* Lush Mediterranean meadow lawn with subtle tonal grass texture */
  const gt = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#7c8b68';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1200; i++) {
      const a = r();
      c.fillStyle = a < 0.45
        ? 'rgba(92,108,74,.20)'
        : (a < 0.82 ? 'rgba(156,166,126,.16)' : 'rgba(225,210,175,.10)');
      c.beginPath();
      c.arc(r() * w, r() * h, 4 + r() * 20, 0, Math.PI * 2);
      c.fill();
    }
  });
  gt.wrapS = gt.wrapT = THREE.RepeatWrapping;
  gt.repeat.set(38, 38);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(720, 720),
    new THREE.MeshStandardMaterial({ map: gt, roughness: 0.94, metalness: 0.0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.02, -120);
  g.add(ground);

  /* Travertine flagstone approach boulevard with stone curbing */
  const pathTex = canvasTexture(256, 512, (c, w, h) => {
    c.fillStyle = '#e4d6be';
    c.fillRect(0, 0, w, h);
    const rows = 12, rh = h / rows;
    for (let y = 0; y < rows; y++) {
      const cols = 3, cw = (w - 28) / cols;
      const off = (y % 2) * (cw * 0.35);
      for (let x = -1; x <= cols; x++) {
        c.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '180,158,125'},${0.10 + r() * 0.14})`;
        c.fillRect(14 + off + x * cw + 2, y * rh + 2, cw - 4, rh - 4);
      }
      c.strokeStyle = 'rgba(135,116,90,.28)';
      c.lineWidth = 2;
      c.beginPath(); c.moveTo(14, y * rh); c.lineTo(w - 14, y * rh); c.stroke();
    }
    // travertine edge curbs
    c.fillStyle = '#d3c2a5';
    c.fillRect(0, 0, 14, h);
    c.fillRect(w - 14, 0, 14, h);
    c.fillStyle = 'rgba(95,78,56,.35)';
    c.fillRect(14, 0, 2, h);
    c.fillRect(w - 16, 0, 2, h);
  });
  pathTex.wrapS = pathTex.wrapT = THREE.RepeatWrapping;
  pathTex.repeat.set(1, 18);
  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 120),
    new THREE.MeshStandardMaterial({ map: pathTex, roughness: 0.72, metalness: 0.04 })
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.015, 60);
  g.add(path);

  /* Distant rolling Tuscan hills with atmospheric haze (safely outside the entire estate radius) */
  const hills = new THREE.Group();
  const hillCols = [0x8c9b7f, 0x99a68b, 0x7e8e75, 0xa8b097, 0x869480];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const d = 265 + r() * 75;
    const h = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      mat(hillCols[i % hillCols.length], { roughness: 0.96 })
    );
    const sc = 46 + r() * 36;
    h.scale.set(sc * 1.45, sc * (0.34 + r() * 0.22), sc * 0.95);
    h.position.set(Math.sin(a) * d, -1.5, -30 + Math.cos(a) * d);
    hills.add(h);
  }
  g.add(hills);

  /* Tuscan Cypress & Olive avenues lining the boulevard + distant estate groves */
  const spots = [];
  for (let z = 68; z > 6; z -= 5.8) {
    const clearWof = z > 32 && z < 52; // keep left-side viewing corridor to The Wedding Of board 100% clear on all viewports
    if (!clearWof) spots.push([-8.8 - r() * 1.0, z + r() * 1.4, 1.0 + r() * 0.28]);
    spots.push([8.8 + r() * 1.0, z + r() * 1.4, 1.0 + r() * 0.28]);
    if (!q.low || z % 2 > 1) {
      spots.push(
        [-16 - r() * 14, z + r() * 3, 1.15 + r() * 0.5],
        [15 + r() * 15, z + r() * 3, 1.15 + r() * 0.5]
      );
    }
  }
  for (let i = 0; i < (q.low ? 16 : 32); i++) {
    const t = [(r() < 0.5 ? -1 : 1) * (32 + r() * 62), 62 - r() * 165, 1.3 + r() * 0.85];
    if (!inGarden(t[0], t[1])) spots.push(t);
  }
  g.add(trees(spots, { seed: 21, cypressRatio: 0.42 }));

  /* Low manicured boxwood hedges + warm architectural brass estate bollards along the avenue */
  const hedgeSegs = [];
  for (let z = 68; z > 10; z -= 8) {
    // keep left side near z = 36 clear for the "The Wedding Of" board
    for (const sx of [-1, 1]) {
      if (sx < 0 && z > 30 && z < 44) continue;
      hedgeSegs.push([sx * 4.5, z, 0.85, 0.72, 6.2]);
    }
  }
  g.add(hedges(hedgeSegs, { seed: 18 }));

  const haloTex = softDot('rgba(255,222,155,.85)', 'rgba(255,222,155,0)');
  const haloMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const bollardPole = ironMat();
  const bollardCap = goldMat();
  const bollardGlow = glow(0xffe7b3, 1.3);
  for (let z = 66; z > 8; z -= 10) {
    for (const sx of [-1, 1]) {
      if (sx < 0 && z > 31 && z < 43) continue;
      const x = sx * 3.6;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 1.15, 8), bollardPole);
      p.position.set(x, 0.575, z);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.22, 8), bollardGlow);
      bulb.position.set(x, 1.24, z);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 8), bollardCap);
      cap.position.set(x, 1.4, z);
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(1.5, 1.5, 1);
      halo.position.set(x, 1.25, z);
      g.add(p, bulb, cap, halo);
    }
  }

  /* Lush white & champagne rose borders hugging the approach path */
  g.add(meadowFlowers(q.low ? 140 : 280, { x0: -26, x1: 26, z0: 4, z1: 72 }, { avoid: (x) => Math.abs(x) < 4.2 }));
  const bed = [];
  for (let z = 70; z > 6; z -= 1.5) {
    for (const sx of [-1, 1]) {
      if (sx < 0 && z > 32 && z < 41) continue;
      bed.push([sx * (3.9 + r() * 0.6), 0.34, z + r() * 0.6]);
    }
  }
  g.add(flowerCluster(bed, { seed: 8, size: 0.24, leafSize: 0.52 }));

  return {
    group: g,
    sky,
    update(t, cam) {
      sky.position.copy(cam.position);
      clouds.forEach((c, i) => {
        c.position.x += 0.0035 * (1 + (i % 3));
        if (c.position.x > 290) c.position.x = -290;
      });
    },
  };
}
