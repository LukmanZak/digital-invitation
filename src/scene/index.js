import * as THREE from 'three';
import { CSS3DRenderer } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { createEnvMap } from './materials.js';
import { FOG, buildWorld } from './world.js';
import { buildCastle } from './castle.js';
import { buildHall } from './hall.js';
import { makeParticles } from './particles.js';
import { createBoards } from './boards.js';
import { buildGarden } from './garden.js';
import { HALL } from './layout.js';
import { STOPS, BOARDS, idx } from './stops.js';
import { smoothstep, lerp } from './util.js';

const I_BISM = idx('bism');
const I_GREET = idx('greet');
const I_DOOR = idx('door');
const I_EXIT = idx('exit');
const I_REENTER = idx('reenter');

/** 1 inside the hall, 0 outside, smooth across the doors. */
function insideness(p) {
  const m = 1.5, dx = Math.max(Math.abs(p.x) - (HALL.W - m), 0);
  const dz = p.z > HALL.Z0 - m ? p.z - (HALL.Z0 - m) : (p.z < HALL.Z1 + m ? (HALL.Z1 + m) - p.z : 0);
  return 1 - smoothstep(0, 5, Math.hypot(dx, dz));
}

export function createScene(canvas, quality, hooks = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !quality.mobile,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(quality.dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Cinematic filmic tone mapping for realistic golden-hour highlights & rich shadows
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  // HTML layer rendered behind the canvas with the same camera
  const css = new CSS3DRenderer();
  css.domElement.id = 'css3d';
  canvas.parentElement.insertBefore(css.domElement, canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 32, 195);
  // Lightweight procedural golden-hour studio environment map (realistic marble & brass reflections)
  scene.environment = createEnvMap(renderer);

  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 800);

  // Golden-hour outdoor / warm candlelit indoor lighting rig
  const hemi = new THREE.HemisphereLight(0xfff4e2, 0xb8a384, 1.45);
  const sun = new THREE.DirectionalLight(0xffdca8, 2.3);
  sun.position.set(-45, 42, -90);
  const fill = new THREE.DirectionalLight(0xdce6f2, 0.55);
  fill.position.set(40, 30, 60);
  scene.add(hemi, sun, fill);

  const world = buildWorld(quality);
  const castle = buildCastle(quality);
  const hall = buildHall(quality);
  const particles = makeParticles(quality.particles);
  const garden = buildGarden(quality);
  const boards = createBoards({ onEnter: hooks.onBoardEnter, onLeave: hooks.onBoardLeave });
  scene.add(world.group, castle.group, hall.group, garden.group, boards.glGroup, particles.object);
  const hotspots = [...hall.hotspots, ...garden.hotspots];

  const N = STOPS.length - 1;
  let posCurve = null, lookCurve = null, curveSig = '';
  let rest = [];

  const FILL = 0.94;
  function framing() {
    const tn = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return STOPS.map((st) => {
      const id = st.boards && st.boards[0];
      const it = id && boards.items.find((b) => b.id === id);
      if (!it) return { pos: st.pos, look: st.look };
      const d = BOARDS[id], c = d.pos;
      const dist = Math.max(3.2, (d.w / 2 / FILL) / (tn * camera.aspect), (it.h / 2 / FILL) / tn);
      return {
        pos: [c[0] + Math.sin(d.rotY) * dist, c[1], c[2] + Math.cos(d.rotY) * dist],
        look: [c[0], c[1], c[2]],
      };
    });
  }

  function rebuildCurves(force) {
    const sig = camera.aspect.toFixed(3) + '|' + camera.fov + '|' + boards.items.map((b) => b.h.toFixed(2)).join(',');
    if (!force && sig === curveSig) return;
    curveSig = sig;
    rest = framing();
    posCurve = new THREE.CatmullRomCurve3(rest.map((r) => new THREE.Vector3(...r.pos)), false, 'centripetal');
    lookCurve = new THREE.CatmullRomCurve3(rest.map((r) => new THREE.Vector3(...r.look)), false, 'centripetal');
  }

  const interiorFog = new THREE.Color(0xefe1ca);
  const outdoorHemi = new THREE.Color(0xfff4e2);
  const indoorHemi = new THREE.Color(0xffe1b5);
  const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();
  const state = { s: 0, inside: 0, gate: 0, door: 0, w: 1, h: 1 };
  let motion = 1;

  function setSize(w, h) {
    state.w = w; state.h = h;
    renderer.setSize(w, h, false);
    css.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 0.75 ? 66 : (w / h < 1.2 ? 58 : 52);
    camera.updateProjectionMatrix();
    particles.resize(h * quality.dpr, camera.fov);
  }

  setSize(window.innerWidth, window.innerHeight);
  boards.measure();
  css.render(boards.cssScene, camera);
  boards.relayout();
  boards.items.forEach((it) => { it.css.visible = false; });
  rebuildCurves(true);

  function render(s, t) {
    state.s = s;
    rebuildCurves();
    const u = Math.min(1, Math.max(0, s / N));
    posCurve.getPoint(u, tmpP);
    lookCurve.getPoint(u, tmpL);

    // Subtle cinematic handheld drift on scenic stops; damped to 0 when reading a board so text stays rock-steady
    const maxBoardW = boards.items.reduce((m, b) => Math.max(m, b.weight), 0);
    const sway = motion * (1 - smoothstep(0.05, 0.45, maxBoardW));
    if (sway > 0.001) {
      tmpP.x += Math.sin(t * 0.45) * 0.14 * sway;
      tmpP.y += Math.cos(t * 0.35) * 0.07 * sway;
    }

    camera.position.copy(tmpP);
    camera.lookAt(tmpL);
    camera.updateMatrixWorld();

    state.inside = insideness(tmpP);
    hall.interior.visible = tmpP.z < -18 || state.door > 0.02;
    state.gate = smoothstep(I_BISM + 0.1, I_BISM + 0.9, s);
    state.door = smoothstep(I_GREET + 0.3, I_DOOR, s);

    const k = state.inside;
    hemi.intensity = lerp(1.45, 1.55, k);
    hemi.color.copy(outdoorHemi).lerp(indoorHemi, k);
    sun.intensity = lerp(2.3, 0.28, k);
    fill.intensity = lerp(0.55, 0.18, k);
    renderer.toneMappingExposure = lerp(1.06, 1.12, k);
    scene.fog.color.copy(FOG).lerp(interiorFog, k);
    scene.fog.near = lerp(34, 20, k);
    scene.fog.far = lerp(200, 105, k);

    world.update(t, camera);
    castle.update(t, state.gate, state.door);
    hall.update(t, k);
    particles.update(t, camera, k);
    boards.update(s, camera.position);
    garden.setProgress(smoothstep(I_EXIT + 0.4, I_REENTER - 0.6, s));

    renderer.render(scene, camera);
    css.render(boards.cssScene, camera);
  }

  /* Tapping a framed photo in 3D */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -(((clientY - r.top) / r.height) * 2 - 1));
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hotspots, false).find((h) => {
      let o = h.object;
      while (o) { if (!o.visible) return false; o = o.parent; }
      return true;
    });
    return hit && hit.distance < 22 ? hit.object.userData : null;
  }

  function checkVisibility() {
    scene.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(), report = [];
    const solid = [];
    scene.traverse((o) => {
      if (o.isMesh && !o.isSprite && o.renderOrder >= 0 && o.material && o.material.fog !== false && !(o.parent === boards.glGroup)) solid.push(o);
    });
    const skip = new Set(); boards.glGroup.traverse((o) => skip.add(o));
    const blockers = solid.filter((o) => !skip.has(o));
    const test = (label, from, targets, ignore) => {
      const blocked = [];
      targets.forEach((t, k) => {
        const dir = t.clone().sub(from), dist = dir.length();
        rc.set(from, dir.normalize()); rc.far = dist - 0.25;
        const hit = rc.intersectObjects(blockers, false).find((h) => !(ignore && ignore(h.object)));
        if (hit) blocked.push({ point: ['centre', 'tl', 'tr', 'bl', 'br'][k], at: hit.point.toArray().map((v) => +v.toFixed(1)), by: hit.object.geometry.type + (hit.object.isInstancedMesh ? '[inst]' : ''), dist: +hit.distance.toFixed(1) });
      });
      report.push({ id: label, ok: !blocked.length, blocked });
    };
    STOPS.forEach((st) => (st.boards || []).forEach((id) => {
      const it = boards.items.find((b) => b.id === id); if (!it) return;
      const d = BOARDS[id], w = d.w, h = it.h, c = new THREE.Vector3(...d.pos);
      const right = new THREE.Vector3(Math.cos(d.rotY), 0, -Math.sin(d.rotY));
      const pts = [c.clone()];
      for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) pts.push(c.clone().addScaledVector(right, sx * w * 0.45).add(new THREE.Vector3(0, sy * h * 0.45, 0)));
      test('board:' + id, new THREE.Vector3(...rest[STOPS.indexOf(st)].pos), pts, (o) => o.userData && o.userData.allow);
    }));
    hotspots.filter((hs) => hs.userData.kind === 'story').forEach((hs) => {
      const st = STOPS.find((x) => x.journey === hs.userData.i); if (!st) return;
      const c = hs.getWorldPosition(new THREE.Vector3());
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(hs.getWorldQuaternion(new THREE.Quaternion())), h = 3.4 * 1450 / 1024;
      const pts = [c.clone()];
      for (const [sx, sy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) pts.push(c.clone().addScaledVector(right, sx * 1.5).add(new THREE.Vector3(0, sy * h * 0.45, 0)));
      test('sign:' + hs.userData.i, new THREE.Vector3(...st.pos), pts, (o) => o === hs || o.parent === hs.parent);
    });
    return report;
  }

  function checkCameraPath(samples = 400) {
    const bad = [], p = new THREE.Vector3(), W = HALL.W;
    for (let i = 0; i <= samples; i++) {
      posCurve.getPoint(i / samples, p);
      const inLeftWall = p.x < -(W - 0.1) && p.x > -(W + 0.95) && p.z < HALL.Z0 && p.z > HALL.Z1;
      const inRightWall = Math.abs(p.x) > W - 0.1 && Math.abs(p.x) < W + 0.95 && p.x > 0 && p.z < HALL.Z0 && p.z > HALL.Z1;
      const atDoor = [HALL.EXIT_Z, HALL.ENTER_Z].some((z) => Math.abs(p.z - z) < HALL.DOOR_W / 2 - 0.15);
      if ((inLeftWall && !atDoor) || inRightWall) bad.push({ u: +(i / samples).toFixed(3), p: p.toArray().map((v) => +v.toFixed(1)) });
      if (p.y < 1.2 || p.y > 9) bad.push({ u: +(i / samples).toFixed(3), p: p.toArray().map((v) => +v.toFixed(1)), why: 'height' });
    }
    return bad;
  }

  function insideProfile(samples = 200) {
    const p = new THREE.Vector3(), out = [];
    for (let i = 0; i <= samples; i++) { posCurve.getPoint(i / samples, p); out.push(+insideness(p).toFixed(2)); }
    return out;
  }

  return {
    renderer, camera, state, render, setSize, pick, boards, scene, hotspots, checkVisibility, checkCameraPath, insideProfile,
    setMotion(v) { motion = v; particles.setMotion(v); },
    dispose() { renderer.dispose(); },
  };
}
