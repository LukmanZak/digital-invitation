import * as THREE from 'three';
import { rng } from './util.js';

const VERT = /* glsl */`
uniform float uTime; uniform vec3 uCam; uniform vec3 uBox; uniform float uScale; uniform float uInside; uniform float uMotion;
attribute vec4 aRand; attribute vec3 aColor; attribute float aKind;
varying vec3 vC; varying float vA; varying float vKind; varying float vRot;
void main(){
  vec3 p = position;
  float fall = aKind < 0.5 ? aRand.y * 0.85 : (aKind < 1.5 ? -aRand.y * 0.14 : aRand.y * 0.06);
  p.y -= uTime * fall * uMotion;
  p.x += sin(uTime * 0.52 + aRand.z * 6.28) * (aKind < 0.5 ? 1.3 : 0.55) * uMotion;
  p.z += cos(uTime * 0.44 + aRand.z * 6.28) * (aKind < 0.5 ? 1.3 : 0.55) * uMotion;
  vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = max(-mv.z, 0.1);
  gl_PointSize = clamp(aRand.x * uScale / d, 1.5, 56.0);
  float edge = 1.0 - smoothstep(0.28, 0.5, length(rel / uBox));
  float near = smoothstep(0.7, 2.4, d);
  float shimmer = 0.72 + 0.28 * sin(uTime * 1.8 + aRand.w * 12.0);
  float vis = aKind < 0.5 ? 0.92 : (aKind < 1.5 ? mix(0.35, 1.0, uInside) * shimmer : (1.0 - uInside * 0.65) * shimmer);
  vC = aColor; vKind = aKind; vA = edge * near * vis;
  vRot = aRand.w * 6.28 + uTime * aRand.z * 0.7 * uMotion;
}`;

const FRAG = /* glsl */`
varying vec3 vC; varying float vA; varying float vKind; varying float vRot;
void main(){
  vec2 uv = gl_PointCoord - 0.5;
  float a;
  vec3 col = vC;
  if (vKind < 0.5) {
    float c = cos(vRot), s = sin(vRot);
    vec2 q = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);
    a = 1.0 - smoothstep(0.24, 0.32, length(q * vec2(1.0, 2.1)));
    col *= 0.9 + 0.1 * (q.x * 3.0 + 0.5);
  } else {
    float r = length(uv);
    a = pow(smoothstep(0.5, 0.0, r), 2.1);
  }
  float o = a * vA * (vKind < 0.5 ? 0.85 : 0.78);
  if (o < 0.01) discard;
  gl_FragColor = vec4(col, o);
}`;

/** Delicate ivory/blush petals (kind 0), golden bokeh fireflies/dust motes (kind 1), and sunlit pollen (kind 2). */
export function makeParticles(count) {
  const r = rng(77), box = new THREE.Vector3(34, 20, 34);
  const pos = new Float32Array(count * 3);
  const rand = new Float32Array(count * 4);
  const col = new Float32Array(count * 3);
  const kind = new Float32Array(count);

  const petalCols = [
    new THREE.Color(0xfaf5eb),
    new THREE.Color(0xf1e0d4),
    new THREE.Color(0xebd2c8),
    new THREE.Color(0xe6c79c),
  ];

  for (let i = 0; i < count; i++) {
    pos.set([r() * box.x, r() * box.y, r() * box.z], i * 3);
    const k = r() < 0.36 ? 0 : (r() < 0.65 ? 1 : 2);
    kind[i] = k;
    const c = k === 0
      ? petalCols[Math.floor(r() * petalCols.length)]
      : (k === 1 ? new THREE.Color(0xffe19c) : new THREE.Color(0xfff5dc));
    col.set([c.r, c.g, c.b], i * 3);
    rand.set([
      k === 0 ? 0.14 + r() * 0.11 : (k === 1 ? 0.32 + r() * 0.28 : 0.09 + r() * 0.07),
      0.3 + r() * 0.55,
      r(),
      r(),
    ], i * 4);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));

  const m = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: box },
      uScale: { value: 600 },
      uInside: { value: 0 },
      uMotion: { value: 1 },
    },
  });

  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 10;

  return {
    object: pts,
    update(t, cam, inside) {
      m.uniforms.uTime.value = t;
      m.uniforms.uCam.value.copy(cam.position);
      m.uniforms.uInside.value = inside;
    },
    resize(h, fov) {
      m.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fov) / 2));
    },
    setMotion(v) {
      m.uniforms.uMotion.value = v;
    },
  };
}
