import * as THREE from 'three';
import { canvasTexture, rng } from './util.js';

/**
 * Realistic architectural material palette:
 * Warm Roman travertine & limestone, Calacatta marble, antique brushed brass,
 * forged wrought iron, espresso walnut, charcoal slate, and deep natural botanical greens.
 */
export const P = {
  ivory: 0xf9f4ea,
  cream: 0xf2e9d8,
  stone: 0xe6dac4,
  stoneD: 0xcab99c,
  stoneDark: 0xa89578,
  travertine: 0xdfd0b7,

  gold: 0xc9a24d,
  goldBright: 0xdec078,
  goldDark: 0x8f6b24,
  wood: 0x5c412d,
  woodD: 0x3c291b,
  iron: 0x262523,
  bronze: 0x473d32,

  slate: 0x434a4f,
  slateD: 0x31373b,

  // Deep natural Mediterranean foliage (realistic, never pastel cartoon green)
  sage: 0x4a5d42,
  sageL: 0x67795b,
  sageD: 0x34442d,
  olive: 0x47553b,
  cypress: 0x293825,
  moss: 0x566447,

  // Delicate realistic floral accents
  blush: 0xe8cbc5,
  rose: 0xd4a49c,
  roseD: 0xb27d75,
  peach: 0xedd7c2,
  champagne: 0xe5d3b8,
  silk: 0xf5ede0,
  velvet: 0xd5c2ae,
  white: 0xffffff,
};

const cache = new Map();

/** Cached PBR Standard material (smooth shading, envMap-ready, mobile-friendly). */
export function mat(color, o = {}) {
  const key = color + '|' + JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.78,
    metalness: 0.04,
    ...o,
  });
  cache.set(key, m);
  return m;
}

export function goldMat(o = {}) {
  return mat(P.gold, { metalness: 0.85, roughness: 0.25, envMapIntensity: 1.4, ...o });
}

export function ironMat(o = {}) {
  return mat(P.iron, { metalness: 0.72, roughness: 0.38, envMapIntensity: 1.1, ...o });
}

export const glow = (color, intensity = 1) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    fog: false,
  });

/** Lightweight procedural golden-hour studio environment map via PMREMGenerator. */
export function createEnvMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 16, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        top: { value: new THREE.Color(0x7c98b6) },
        mid: { value: new THREE.Color(0xf0d5b5) },
        low: { value: new THREE.Color(0xb8a48b) },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform vec3 top, mid, low; varying vec3 vP;
        void main(){
          float h = vP.y;
          vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.72, h)) : mix(mid, low, smoothstep(0.0, 0.5, -h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
  );
  envScene.add(dome);

  const key = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d2).multiplyScalar(3.4), side: THREE.DoubleSide })
  );
  key.position.set(-8, 8, -10);
  key.lookAt(0, 0, 0);
  envScene.add(key);

  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff7ea).multiplyScalar(1.3), side: THREE.DoubleSide })
  );
  fill.position.set(10, 4, 8);
  fill.lookAt(0, 0, 0);
  envScene.add(fill);

  const rt = pmrem.fromScene(envScene, 0.04);
  dome.geometry.dispose(); dome.material.dispose();
  key.geometry.dispose(); key.material.dispose();
  fill.geometry.dispose(); fill.material.dispose();
  pmrem.dispose();
  return rt.texture;
}

/** Carved espresso-walnut timber with recessed paneling & brass studs. */
export function plankTexture(base = '#4c3524') {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const r = rng(7);
    const n = 6, pw = w / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '255,232,200' : '20,12,6'},${0.04 + r() * 0.06})`;
      g.fillRect(i * pw, 0, pw, h);
      for (let k = 0; k < 30; k++) {
        g.fillStyle = `rgba(${r() < 0.4 ? '210,175,135' : '18,10,5'},${0.04 + r() * 0.09})`;
        g.fillRect(i * pw + r() * pw, r() * h, 1 + r() * 1.5, 40 + r() * 140);
      }
      g.fillStyle = 'rgba(15,8,4,.52)';
      g.fillRect(i * pw, 0, 2.5, h);
      g.fillStyle = 'rgba(255,235,205,.08)';
      g.fillRect(i * pw + 2.5, 0, 1.5, h);
    }
    for (const ry of [h * 0.24, h * 0.74]) {
      g.fillStyle = 'rgba(22,14,8,.58)';
      g.fillRect(0, ry, w, 12);
      for (let i = 0; i < n; i++) {
        const cx = i * pw + pw / 2, cy = ry + 6;
        const grd = g.createRadialGradient(cx - 1.5, cy - 1.5, 0.5, cx, cy, 4.5);
        grd.addColorStop(0, '#f2d998');
        grd.addColorStop(0.6, '#c49b42');
        grd.addColorStop(1, '#5e4414');
        g.fillStyle = grd;
        g.beginPath(); g.arc(cx, cy, 4.2, 0, Math.PI * 2); g.fill();
      }
    }
  });
}

/** Realistic Calacatta cream-gold polished marble tile texture. */
export function marbleTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#f6f0e4');
    bg.addColorStop(0.5, '#f0e7d6');
    bg.addColorStop(1, '#f4ecde');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const r = rng(11);
    for (let i = 0; i < 24; i++) {
      const cx = r() * w, cy = r() * h, rad = 40 + r() * 110;
      const gr = g.createRadialGradient(cx, cy, 4, cx, cy, rad);
      gr.addColorStop(0, `rgba(204,185,156,${0.06 + r() * 0.06})`);
      gr.addColorStop(1, 'rgba(204,185,156,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 38; i++) {
      const goldVein = r() < 0.28;
      g.strokeStyle = goldVein
        ? `rgba(196,158,86,${0.08 + r() * 0.09})`
        : `rgba(155,138,116,${0.06 + r() * 0.09})`;
      g.lineWidth = 0.8 + r() * 2.2;
      g.beginPath();
      const x0 = r() * w, y0 = r() * h;
      g.moveTo(x0, y0);
      g.bezierCurveTo(
        x0 + (r() - 0.3) * 180, y0 + (r() - 0.3) * 180,
        x0 + (r() - 0.2) * 260, y0 + (r() - 0.2) * 260,
        x0 + (r() - 0.1) * 320, y0 + (r() - 0.1) * 320
      );
      g.stroke();
    }
    g.strokeStyle = 'rgba(165,148,122,.36)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, w - 2, h - 2);
    g.beginPath();
    g.moveTo(w / 2, 0); g.lineTo(w / 2, h);
    g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.stroke();
  });
}

/** Realistic European travertine / ashlar limestone masonry texture + matching bump map. */
export function limestoneTextures() {
  const albedo = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#e6dac4';
    g.fillRect(0, 0, w, h);
    const r = rng(3);
    const rows = 8, rh = h / rows;

    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '255,250,240' : '140,120,92'},${0.04 + r() * 0.06})`;
      g.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
    }

    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (w / 8);
      for (let x = -1; x < 5; x++) {
        const bx = off + x * (w / 4);
        const by = y * rh;
        const shade = r();
        g.fillStyle = shade < 0.33
          ? `rgba(255,250,238,${0.16 + r() * 0.12})`
          : (shade < 0.66 ? `rgba(182,162,130,${0.12 + r() * 0.12})` : `rgba(216,200,174,${0.12 + r() * 0.10})`);
        g.fillRect(bx + 2, by + 2, w / 4 - 4, rh - 4);
        g.fillStyle = 'rgba(255,252,245,.26)';
        g.fillRect(bx + 2, by + 2, w / 4 - 4, 2);
        g.fillStyle = 'rgba(105,88,64,.22)';
        g.fillRect(bx + 2, by + rh - 3, w / 4 - 4, 2);
      }
    }

    g.strokeStyle = 'rgba(122,104,78,.42)';
    g.lineWidth = 2.5;
    for (let y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, y * rh); g.lineTo(w, y * rh); g.stroke(); }
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (w / 8);
      for (let x = 0; x < 5; x++) {
        g.beginPath(); g.moveTo(off + x * (w / 4), y * rh); g.lineTo(off + x * (w / 4), (y + 1) * rh); g.stroke();
      }
    }
  });

  const bump = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#c8c8c8';
    g.fillRect(0, 0, w, h);
    const r = rng(3);
    const rows = 8, rh = h / rows;
    for (let i = 0; i < 600; i++) {
      const v = 175 + Math.floor(r() * 55);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(r() * w, r() * h, 2 + r() * 8, 1 + r() * 3);
    }
    g.strokeStyle = '#383838';
    g.lineWidth = 4;
    for (let y = 0; y <= rows; y++) { g.beginPath(); g.moveTo(0, y * rh); g.lineTo(w, y * rh); g.stroke(); }
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (w / 8);
      for (let x = 0; x < 5; x++) {
        g.beginPath(); g.moveTo(off + x * (w / 4), y * rh); g.lineTo(off + x * (w / 4), (y + 1) * rh); g.stroke();
      }
    }
  }, { srgb: false });

  return { albedo, bump };
}

/** Classical Venetian plaster + recessed boiserie panel molding texture. */
export function plasterPanelTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#f5eee0');
    bg.addColorStop(0.5, '#efe5d2');
    bg.addColorStop(1, '#e8dbc4');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const r = rng(19);
    for (let i = 0; i < 140; i++) {
      const cx = r() * w, cy = r() * h, rad = 18 + r() * 55;
      const gr = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
      gr.addColorStop(0, `rgba(${r() < 0.5 ? '255,252,246' : '188,168,138'},${0.035 + r() * 0.045})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    for (let i = 0; i < 2; i++) {
      const px = i * (w / 2) + 26, py = 34, pw = w / 2 - 52, ph = h - 68;
      g.strokeStyle = 'rgba(135,116,88,.38)';
      g.lineWidth = 4;
      g.strokeRect(px, py, pw, ph);
      g.strokeStyle = 'rgba(255,252,246,.75)';
      g.lineWidth = 2;
      g.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
      g.strokeStyle = 'rgba(201,162,77,.4)';
      g.lineWidth = 1.5;
      g.strokeRect(px + 14, py + 14, pw - 28, ph - 28);
    }
  });
}

/** Realistic dark slate roof tile texture. */
export function slateRoofTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#42494e';
    g.fillRect(0, 0, w, h);
    const r = rng(41);
    const rows = 10, rh = h / rows, cols = 6, cw = w / cols;
    for (let y = 0; y < rows; y++) {
      const off = (y % 2) * (cw / 2);
      for (let x = -1; x <= cols; x++) {
        const bx = off + x * cw, by = y * rh;
        g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '12,15,18'},${0.04 + r() * 0.07})`;
        g.fillRect(bx + 1, by + 1, cw - 2, rh - 2);
        g.fillStyle = 'rgba(12,15,18,.48)';
        g.fillRect(bx, by + rh - 2, cw, 2);
      }
    }
  });
}
