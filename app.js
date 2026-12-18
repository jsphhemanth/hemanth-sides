// Two live 3D scenes rendered locally with three.js (r160, MIT).
// Professional: a solid matte-shaded machined flanged shaft with stepped bore, hex bolts,
// counter-rotating collar, orthographic end-view, and a 3D red logistics route curving in depth
// with moving serial-tagged packets.
// Personal: a tilted physical Chladni acoustic plate flexing in real-time standing waves,
// driven by a moving bow along its edge, with 9,000 sand grains jumping and locking into nodal patterns.
import * as THREE from './vendor/three.module.min.js';

const INK = 0x1d1b18;
const PENCIL = 0x6f6a60;
const RED = 0x9e2b25;
const AMBER = 0xa4441f;
const PAPER = 0xefe9dc;
const PLASTER = 0xe3dac8;
const PLASTER_DARK = 0xcbbda5;
const BRASS = 0xd6c7ab;

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.getElementById('stage');

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
} catch (e) {
  renderer = null;
}
if (!renderer) {
  document.body.classList.add('no-webgl');
} else {
  start(renderer);
}

function start(renderer) {
  const DPR_CAP = 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.setClearColor(PAPER, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scenes = { professional: buildProfessional(), personal: buildPersonal() };
  let view = document.body.dataset.view || 'professional';
  let blend = view === 'personal' ? 1 : 0;
  let target = blend;

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  let W = 1, H = 1;
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
    renderer.setSize(W, H, false);
    for (const k in scenes) scenes[k].resize(W, H);
  }
  window.addEventListener('resize', resize);
  resize();

  window.addEventListener('viewchange', (e) => {
    view = e.detail;
    target = view === 'personal' ? 1 : 0;
    if (reduced.matches) blend = target;
  });

  let clock = 0;
  let last = performance.now();
  let frames = 0;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    const slow = reduced.matches ? 0.14 : 1;
    clock += dt * slow;
    blend += (target - blend) * (1 - Math.pow(0.0015, dt));
    if (Math.abs(target - blend) < 0.002) blend = target;

    pointer.x += (pointer.tx - pointer.x) * 0.055;
    pointer.y += (pointer.ty - pointer.y) * 0.055;
    const scroll = window.scrollY / Math.max(1, H);

    const order = blend < 0.5 ? ['professional', 'personal'] : ['personal', 'professional'];
    renderer.autoClear = false;
    renderer.clear(true, true, true);

    let first = true;
    for (const k of order) {
      const vis = k === 'personal' ? blend : 1 - blend;
      if (vis <= 0.002) continue;
      if (!first) renderer.clearDepth();
      const s = scenes[k];
      s.update(clock, pointer, scroll, reduced.matches);
      s.fade(vis);
      renderer.render(s.scene, s.camera);
      first = false;
    }

    frames++;
    window.__frames = frames;
    requestAnimationFrame(frame);
  }

  window.__frames = 0;
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
}

// ---------- shared helpers ----------
function lineMat(color, opacity = 1) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity });
}
function segments(points, mat) {
  const g = new THREE.BufferGeometry().setFromPoints(points);
  return new THREE.LineSegments(g, mat);
}
function polyline(points, mat, closed = false) {
  const g = new THREE.BufferGeometry().setFromPoints(points);
  return closed ? new THREE.LineLoop(g, mat) : new THREE.Line(g, mat);
}
function circlePts(r, n = 128, cx = 0, cy = 0, cz = 0) {
  const p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    p.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz));
  }
  return p;
}
function addStudioLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfdf9f0, 0x8f8574, 1.35);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff7e6, 1.65);
  key.position.set(6, 9, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfd6de, 0.75);
  rim.position.set(-7, -3, 5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xe5d3bc, 0.45);
  fill.position.set(2, -7, 4);
  scene.add(fill);
}
function makeFader(scene) {
  const mats = [];
  const seen = new Set();
  scene.traverse((o) => {
    if (!o.material) return;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (seen.has(m)) continue;
      seen.add(m);
      if (m.userData.base === undefined) m.userData.base = m.opacity;
      mats.push(m);
    }
  });
  return (v) => {
    for (const m of mats) {
      const targetOp = m.userData.base * v;
      m.opacity = targetOp;
      if (v < 0.995) m.transparent = true;
      else if (m.userData.solid) m.transparent = false;
    }
  };
}

// ================================================================
// PROFESSIONAL: machined flanged shaft (the known) + 3D red route
// curving in depth with serial-tagged packets (the unknown)
// ================================================================
function buildProfessional() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.15, 11.4);
  addStudioLights(scene);

  const ink = lineMat(INK, 0.92);
  const inkMid = lineMat(INK, 0.52);
  const pencil = lineMat(PENCIL, 0.48);
  const redLine = lineMat(RED, 0.94);
  const redSoft = lineMat(RED, 0.52);

  const plasterMat = new THREE.MeshStandardMaterial({
    color: PLASTER, roughness: 0.82, metalness: 0.08,
    polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5
  });
  plasterMat.userData.solid = true;

  const collarMat = new THREE.MeshStandardMaterial({
    color: PLASTER_DARK, roughness: 0.68, metalness: 0.18,
    polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 1.5
  });
  collarMat.userData.solid = true;

  const boltMat = new THREE.MeshStandardMaterial({
    color: 0x3a3630, roughness: 0.55, metalness: 0.35
  });
  boltMat.userData.solid = true;

  const redSolidMat = new THREE.MeshStandardMaterial({
    color: RED, roughness: 0.48, metalness: 0.12
  });
  redSolidMat.userData.solid = true;

  const cardMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2e7, roughness: 0.85, metalness: 0.04,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  });
  cardMat.userData.solid = true;

  const rig = new THREE.Group();
  scene.add(rig);

  // --- 1. Main machined flanged shaft with stepped hollow bore ---
  const assembly = new THREE.Group();
  assembly.position.set(-0.25, 0.15, 0);
  rig.add(assembly);

  const shaft = new THREE.Group();
  assembly.add(shaft);

  // Lathe profile with hollow stepped bore (inner radius 0.34 at top, 0.28 at bottom)
  const profile = [
    [0.28, -1.92], [0.64, -1.92], [0.68, -1.86], [0.68, -1.24],
    [0.84, -1.20], [0.84, -0.60], [0.74, -0.50], [0.74, -0.24],
    [1.62, -0.24], [1.66, -0.18], [1.66, 0.16], [1.60, 0.22],
    [0.98, 0.22], [0.98, 0.72], [0.88, 0.78], [0.88, 1.44],
    [0.78, 1.54], [0.78, 1.92], [0.36, 1.92], [0.36, 1.35],
    [0.28, 1.25], [0.28, -1.92]
  ].map(([r, y]) => new THREE.Vector2(r, y));

  const latheGeo = new THREE.LatheGeometry(profile, 64);
  const shaftMesh = new THREE.Mesh(latheGeo, plasterMat);
  shaft.add(shaftMesh);

  const shaftEdges = new THREE.LineSegments(new THREE.EdgesGeometry(latheGeo, 20), ink.clone());
  shaft.add(shaftEdges);

  // Crisp meridian drafting lines on the shaft exterior so rotation reads clearly
  const mer = [];
  const MER = 12;
  for (let k = 0; k < MER; k++) {
    const a = (k / MER) * Math.PI * 2;
    for (let q = 1; q < 18; q++) {
      const r1 = profile[q].x, y1 = profile[q].y;
      const r2 = profile[q + 1].x, y2 = profile[q + 1].y;
      mer.push(
        new THREE.Vector3(Math.cos(a) * r1, y1, Math.sin(a) * r1),
        new THREE.Vector3(Math.cos(a) * r2, y2, Math.sin(a) * r2)
      );
    }
  }
  shaft.add(segments(mer, lineMat(INK, 0.28)));

  // 6 physical 3D hex bolts + washers on the flange pitch circle (r = 1.32)
  const hexGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.14, 6);
  const hexEdgeGeo = new THREE.EdgesGeometry(hexGeo, 15);
  const washerGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.035, 24);
  const nutGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.11, 6);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const bx = Math.cos(a) * 1.32;
    const bz = Math.sin(a) * 1.32;
    const boltGrp = new THREE.Group();
    boltGrp.position.set(bx, 0, bz);
    boltGrp.rotation.y = a;

    const washer = new THREE.Mesh(washerGeo, collarMat);
    washer.position.y = 0.238;
    boltGrp.add(washer);

    const head = new THREE.Mesh(hexGeo, boltMat);
    head.position.y = 0.31;
    boltGrp.add(head);
    const headEdges = new THREE.LineSegments(hexEdgeGeo, lineMat(PAPER, 0.38));
    headEdges.position.y = 0.31;
    boltGrp.add(headEdges);

    const nut = new THREE.Mesh(nutGeo, boltMat);
    nut.position.y = -0.295;
    boltGrp.add(nut);

    shaft.add(boltGrp);
  }

  // --- 2. Counter-rotating concentric bearing collar around upper shoulder ---
  const collar = new THREE.Group();
  collar.position.y = 1.06;
  assembly.add(collar);

  const collarProfile = [
    [0.98, -0.22], [1.24, -0.22], [1.28, -0.17], [1.28, 0.17],
    [1.24, 0.22], [0.98, 0.22], [0.98, -0.22]
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const collarGeo = new THREE.LatheGeometry(collarProfile, 48);
  collar.add(new THREE.Mesh(collarGeo, collarMat));
  collar.add(new THREE.LineSegments(new THREE.EdgesGeometry(collarGeo, 18), ink.clone()));

  // Machined grip lugs / splines around the collar
  const lugGeo = new THREE.BoxGeometry(0.11, 0.36, 0.12);
  const lugEdgeGeo = new THREE.EdgesGeometry(lugGeo, 15);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, plasterMat);
    lug.position.set(Math.cos(a) * 1.29, 0, Math.sin(a) * 1.29);
    lug.rotation.y = -a;
    collar.add(lug);
    const le = new THREE.LineSegments(lugEdgeGeo, inkMid.clone());
    le.position.copy(lug.position);
    le.rotation.copy(lug.rotation);
    collar.add(le);
  }

  // --- 3. Lower graduated indexing ring turning slowly ---
  const indexRing = new THREE.Group();
  indexRing.position.y = -1.52;
  assembly.add(indexRing);
  const irPts = circlePts(0.96, 96);
  const irLoop = polyline(irPts, inkMid.clone(), true);
  irLoop.rotation.x = Math.PI / 2;
  indexRing.add(irLoop);
  const ticks = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rIn = i % 3 === 0 ? 0.84 : 0.90;
    ticks.push(
      new THREE.Vector3(Math.cos(a) * rIn, 0, Math.sin(a) * rIn),
      new THREE.Vector3(Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02)
    );
  }
  indexRing.add(segments(ticks, redSoft.clone()));

  // Axis centreline (long dash, short dash) in marking red
  const cl = [];
  let cy = -2.65;
  while (cy < 2.65) {
    cl.push(new THREE.Vector3(0, cy, 0), new THREE.Vector3(0, Math.min(cy + 0.40, 2.65), 0));
    cy += 0.54;
    if (cy < 2.65) cl.push(new THREE.Vector3(0, cy - 0.08, 0), new THREE.Vector3(0, cy - 0.01, 0));
  }
  assembly.add(segments(cl, redLine.clone()));

  // --- 4. Orthographic end-view (bolt circle & pitch circle) + projection lines ---
  const endView = new THREE.Group();
  endView.position.set(-2.45, -1.45, -0.85);
  endView.scale.setScalar(0.56);
  rig.add(endView);
  endView.add(polyline(circlePts(1.66, 96), ink.clone(), true));
  endView.add(polyline(circlePts(0.98, 72), inkMid.clone(), true));
  endView.add(polyline(circlePts(0.36, 48), inkMid.clone(), true));
  endView.add(polyline(circlePts(1.32, 96), redSoft.clone(), true));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    endView.add(polyline(circlePts(0.14, 28, Math.cos(a) * 1.32, Math.sin(a) * 1.32), ink.clone(), true));
  }
  endView.add(segments([
    new THREE.Vector3(-1.95, 0, 0), new THREE.Vector3(1.95, 0, 0),
    new THREE.Vector3(0, -1.95, 0), new THREE.Vector3(0, 1.95, 0)
  ], redSoft.clone()));

  // Technical projection & dimension lines around the assembly
  const projPts = [
    new THREE.Vector3(-1.6, -1.45, -0.85), new THREE.Vector3(-0.25, -1.45, 0),
    new THREE.Vector3(-1.9, -2.30, 0), new THREE.Vector3(1.4, -2.30, 0),
    new THREE.Vector3(-1.9, -1.90, 0), new THREE.Vector3(-1.9, -2.48, 0),
    new THREE.Vector3(1.4, -1.90, 0), new THREE.Vector3(1.4, -2.48, 0),
    new THREE.Vector3(-1.9, -2.30, 0), new THREE.Vector3(-1.70, -2.23, 0),
    new THREE.Vector3(-1.9, -2.30, 0), new THREE.Vector3(-1.70, -2.37, 0),
    new THREE.Vector3(1.4, -2.30, 0), new THREE.Vector3(1.20, -2.23, 0),
    new THREE.Vector3(1.4, -2.30, 0), new THREE.Vector3(1.20, -2.37, 0)
  ];
  rig.add(segments(projPts, pencil.clone()));

  // Animated caliper tick sliding along the bottom dimension line
  const caliper = segments([
    new THREE.Vector3(0, -2.18, 0.02), new THREE.Vector3(0, -2.42, 0.02),
    new THREE.Vector3(-0.08, -2.30, 0.02), new THREE.Vector3(0.08, -2.30, 0.02)
  ], redLine.clone());
  rig.add(caliper);

  // --- 5. Bolder 3D red logistics route curving in depth around the shaft ---
  const routePts = [
    new THREE.Vector3(-1.85, -1.05, 1.15),
    new THREE.Vector3(-0.45, -0.82, 1.85),
    new THREE.Vector3(1.25, -0.15, 1.45),
    new THREE.Vector3(2.15, 0.65, 0.15),
    new THREE.Vector3(1.35, 1.38, -1.35),
    new THREE.Vector3(-0.55, 1.65, -1.65),
    new THREE.Vector3(-2.15, 0.95, -0.55),
    new THREE.Vector3(-1.60, 0.15, 1.45),
    new THREE.Vector3(0.85, 0.48, 1.95),
    new THREE.Vector3(2.75, 1.25, 0.65),
    new THREE.Vector3(3.85, 0.55, -0.45)
  ];
  const route = new THREE.CatmullRomCurve3(routePts, false, 'catmullrom', 0.45);
  const TUBE_SEGS = 280;
  const RADIAL_SEGS = 8;
  const tubeGeo = new THREE.TubeGeometry(route, TUBE_SEGS, 0.032, RADIAL_SEGS, false);
  const tubeMesh = new THREE.Mesh(tubeGeo, redSolidMat);
  rig.add(tubeMesh);

  // Companion faint rail line slightly offset for drafting depth
  const railPts = route.getPoints(260).map((p) => new THREE.Vector3(p.x, p.y - 0.14, p.z));
  const railGeo = new THREE.BufferGeometry().setFromPoints(railPts);
  rig.add(new THREE.Line(railGeo, lineMat(RED, 0.30)));

  // Route hub markers at key stops
  const hubIndices = [1, 3, 5, 7, 9, 10];
  const hubs = [];
  for (const idx of hubIndices) {
    const hGrp = new THREE.Group();
    const ring = polyline(circlePts(0.18, 36), redLine.clone(), true);
    const inner = polyline(circlePts(0.08, 24), ink.clone(), true);
    const pin = segments([new THREE.Vector3(0, -0.26, 0), new THREE.Vector3(0, 0.26, 0)], redSoft.clone());
    hGrp.add(ring, inner, pin);
    hGrp.position.copy(routePts[idx]);
    hGrp.userData.u = idx / (routePts.length - 1);
    rig.add(hGrp);
    hubs.push(hGrp);
  }

  // 6 physical 3D serial-tagged packets travelling along the 3D route
  const packets = [];
  const pktGeo = new THREE.BoxGeometry(0.46, 0.24, 0.18);
  const pktEdgeGeo = new THREE.EdgesGeometry(pktGeo, 15);
  const stripeGeo = new THREE.BoxGeometry(0.47, 0.055, 0.19);

  for (let i = 0; i < 6; i++) {
    const pGrp = new THREE.Group();
    pGrp.add(new THREE.Mesh(pktGeo, cardMat));
    pGrp.add(new THREE.LineSegments(pktEdgeGeo, ink.clone()));
    const stripe = new THREE.Mesh(stripeGeo, redSolidMat);
    stripe.position.y = 0.055;
    pGrp.add(stripe);

    // Serial tick bars on both front and back faces
    const nTicks = 4 + (i % 3) * 2;
    const tPts = [];
    for (let k = 0; k < nTicks; k++) {
      const x = -0.17 + (k * 0.34) / (nTicks - 1);
      tPts.push(new THREE.Vector3(x, -0.09, 0.095), new THREE.Vector3(x, 0.01, 0.095));
      tPts.push(new THREE.Vector3(x, -0.09, -0.095), new THREE.Vector3(x, 0.01, -0.095));
    }
    pGrp.add(segments(tPts, ink.clone()));
    rig.add(pGrp);
    packets.push(pGrp);
  }

  // Subtle architectural drafting sheet grid in the background plane
  const grid = [];
  for (let gx = -9; gx <= 9; gx += 0.6) grid.push(new THREE.Vector3(gx, -6, -3.2), new THREE.Vector3(gx, 6, -3.2));
  for (let gy = -6; gy <= 6; gy += 0.6) grid.push(new THREE.Vector3(-9, gy, -3.2), new THREE.Vector3(9, gy, -3.2));
  rig.add(segments(grid, lineMat(PENCIL, 0.11)));

  let baseY = 0;
  function resize(W, H) {
    camera.aspect = W / H;
    const wide = W > 760;
    const dist = wide ? 11.2 : 14.2;
    camera.position.z = dist;
    camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(16)) * dist;
    const halfW = halfH * camera.aspect;
    if (wide) {
      baseY = -0.05;
      rig.position.set(halfW * 0.38, baseY, 0);
      rig.scale.setScalar(Math.min(1.06, halfH / 3.25));
    } else {
      baseY = halfH * 0.55;
      rig.position.set(halfW * 0.04, baseY, 0);
      rig.scale.setScalar(Math.min(0.58, halfW / 4.05));
    }
  }

  const tangent = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const lookMat = new THREE.Matrix4();
  const totalTubeIndices = TUBE_SEGS * RADIAL_SEGS * 6;

  function update(t, pointer, scroll) {
    // Multi-part mechanical counter-motion
    shaft.rotation.y = t * 0.42;
    collar.rotation.y = -t * 0.65;
    indexRing.rotation.y = t * 0.18;
    assembly.rotation.x = 0.24 + Math.sin(t * 0.31) * 0.07;
    assembly.rotation.z = -0.14 + Math.cos(t * 0.23) * 0.04;

    endView.rotation.z = -t * 0.14;
    caliper.position.x = -0.25 + Math.sin(t * 0.9) * 1.45;

    // Responsive 3D parallax with pointer & scroll
    rig.rotation.y = Math.sin(t * 0.18) * 0.24 + pointer.x * 0.26;
    rig.rotation.x = Math.cos(t * 0.15) * 0.09 - pointer.y * 0.18;
    rig.position.y = baseY;
    scene.position.y = scroll * 1.35;

    // Route draws smoothly through 3D space, holds, then cycles
    const cycle = (t * 0.14) % 1.32;
    const drawn = Math.min(1, cycle / 0.95);
    const drawCount = Math.max(RADIAL_SEGS * 6, Math.floor(drawn * totalTubeIndices / 6) * 6);
    tubeGeo.setDrawRange(0, drawCount);
    railGeo.setDrawRange(0, Math.max(2, Math.floor(drawn * 261)));

    // Hubs pulse open as route reaches them
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i];
      const on = drawn >= h.userData.u * 0.96;
      const sc = on ? 1.0 + Math.sin(t * 2.8 + i * 1.1) * 0.14 : 0.0001;
      h.scale.setScalar(sc);
      h.quaternion.copy(camera.quaternion);
    }

    // Serial-tagged packets glide along the 3D curve and align to its tangent
    for (let i = 0; i < packets.length; i++) {
      const g = packets[i];
      const u = Math.min(0.9999, Math.max(0.0001, ((t * 0.068) + i / packets.length) % 1));
      const p = route.getPoint(u);
      route.getTangent(u, tangent);
      g.position.copy(p);
      g.position.y += 0.22;
      lookMat.lookAt(p, p.clone().add(tangent), upVec);
      g.quaternion.setFromRotationMatrix(lookMat);
      g.rotateY(Math.PI / 2);
      const vis = u < drawn ? 1 : 0.0001;
      g.scale.setScalar(vis);
    }
  }

  const fade = makeFader(scene);
  return { scene, camera, resize, update, fade };
}

// ================================================================
// PERSONAL: tilted physical Chladni acoustic plate with real-time
// 3D standing-wave surface vibration, 9,000 jumping sand grains,
// animated bow exciter, and 3D acoustic rings
// ================================================================
function buildPersonal() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.2, 10.6);
  addStudioLights(scene);

  const rig = new THREE.Group();
  scene.add(rig);

  const plateGroup = new THREE.Group();
  rig.add(plateGroup);

  const ink = lineMat(INK, 0.92);
  const inkSoft = lineMat(INK, 0.36);
  const amberLine = lineMat(AMBER, 0.95);

  const S = 2.45;
  const SEG = 64;

  // --- 1. Physical vibrating acoustic plate with vertex-colored standing-wave shading ---
  const plateGeo = new THREE.PlaneGeometry(S * 2, S * 2, SEG, SEG);
  const vCount = plateGeo.attributes.position.count;
  const baseXY = new Float32Array(vCount * 2);
  const pColors = new Float32Array(vCount * 3);
  const posAttr = plateGeo.attributes.position;
  for (let i = 0; i < vCount; i++) {
    baseXY[i * 2] = posAttr.getX(i);
    baseXY[i * 2 + 1] = posAttr.getY(i);
    pColors[i * 3] = 0.85; pColors[i * 3 + 1] = 0.80; pColors[i * 3 + 2] = 0.70;
  }
  plateGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

  const plateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.28,
    side: THREE.DoubleSide
  });
  plateMat.userData.solid = true;
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateGroup.add(plateMesh);

  // Solid rim frame & central brass mounting stem beneath the plate
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b352d, roughness: 0.55, metalness: 0.35 });
  frameMat.userData.solid = true;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.35, 24), frameMat);
  stem.rotation.x = Math.PI / 2;
  stem.position.z = -0.68;
  plateGroup.add(stem);

  const clampCap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 24), frameMat);
  clampCap.rotation.x = Math.PI / 2;
  clampCap.position.z = 0.04;
  plateGroup.add(clampCap);

  // Crisp ink border lines around the plate
  plateGroup.add(polyline([
    new THREE.Vector3(-S, -S, 0.01), new THREE.Vector3(S, -S, 0.01),
    new THREE.Vector3(S, S, 0.01), new THREE.Vector3(-S, S, 0.01)
  ], ink.clone(), true));
  plateGroup.add(polyline([
    new THREE.Vector3(-S - 0.12, -S - 0.12, -0.06), new THREE.Vector3(S + 0.12, -S - 0.12, -0.06),
    new THREE.Vector3(S + 0.12, S + 0.12, -0.06), new THREE.Vector3(-S - 0.12, S + 0.12, -0.06)
  ], inkSoft.clone(), true));

  // --- 2. Crisp dark-ink nodal contour lines (marching squares) ---
  const N = 96;
  const MAXSEG = N * N * 2;
  const nPos = new Float32Array(MAXSEG * 2 * 3);
  const nodalGeo = new THREE.BufferGeometry();
  nodalGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
  const nodalLines = new THREE.LineSegments(nodalGeo, lineMat(INK, 0.78));
  plateGroup.add(nodalLines);

  // --- 3. 9,000 high-contrast sand grains jumping in 3D and locking to nodal lines ---
  const GRAINS = 9000;
  const gpos = new Float32Array(GRAINS * 3);
  const gcol = new Float32Array(GRAINS * 3);
  const gx = new Float32Array(GRAINS);
  const gy = new Float32Array(GRAINS);
  const gz = new Float32Array(GRAINS);
  const gv = new Float32Array(GRAINS);
  const cInk = new THREE.Color(0x1d1b18);
  const cAmb = new THREE.Color(0x9a3316);
  const cTmp = new THREE.Color();

  for (let i = 0; i < GRAINS; i++) {
    gx[i] = (Math.random() * 2 - 1) * S * 0.98;
    gy[i] = (Math.random() * 2 - 1) * S * 0.98;
    gz[i] = 0.02;
    gv[i] = 0;
    cTmp.lerpColors(cAmb, cInk, Math.random() * 0.65);
    gcol[i * 3] = cTmp.r; gcol[i * 3 + 1] = cTmp.g; gcol[i * 3 + 2] = cTmp.b;
  }
  const sandGeo = new THREE.BufferGeometry();
  sandGeo.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
  sandGeo.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
  const sandMat = new THREE.PointsMaterial({
    size: 2.8,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.92
  });
  const sand = new THREE.Points(sandGeo, sandMat);
  plateGroup.add(sand);

  // --- 4. Animated 3D bow / exciter stroking the right edge of the plate ---
  const bowGroup = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a2518, roughness: 0.55, metalness: 0.1 });
  woodMat.userData.solid = true;
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 3.1, 10), woodMat);
  stick.rotation.x = Math.PI / 2;
  stick.position.set(0.06, 0, 0.25);
  bowGroup.add(stick);
  const frog = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 0.28), frameMat);
  frog.position.set(0.03, 0, -1.18);
  bowGroup.add(frog);
  const hair = segments([
    new THREE.Vector3(0, 0, -1.18), new THREE.Vector3(0, 0, 1.48)
  ], lineMat(0xf5efe2, 0.92));
  bowGroup.add(hair);
  const contactDot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 16), new THREE.MeshStandardMaterial({ color: AMBER, roughness: 0.4 }));
  contactDot.material.userData.solid = true;
  plateGroup.add(contactDot);
  plateGroup.add(bowGroup);

  // --- 5. Layered 3D acoustic rings radiating outward from the singing plate ---
  const rings = [];
  for (let i = 0; i < 6; i++) {
    const mat = i % 2 === 0 ? lineMat(AMBER, 0.36) : lineMat(INK, 0.26);
    const r = polyline(circlePts(1, 128), mat, true);
    plateGroup.add(r);
    rings.push({ mesh: r, baseOp: mat.opacity });
  }

  // Acoustic modes (n, m) cycling every 5.5 seconds
  const modes = [[1, 2], [2, 3], [1, 3], [3, 4], [2, 5], [3, 5], [4, 5], [2, 4], [1, 5]];
  function chladni(x, y, n, m) {
    const px = (x / S) * Math.PI;
    const py = (y / S) * Math.PI;
    return Math.cos(n * px) * Math.cos(m * py) - Math.cos(m * px) * Math.cos(n * py);
  }

  const field = new Float32Array((N + 1) * (N + 1));
  function computeField(n, m) {
    for (let j = 0; j <= N; j++) {
      const y = -S + (2 * S * j) / N;
      for (let i = 0; i <= N; i++) {
        const x = -S + (2 * S * i) / N;
        field[j * (N + 1) + i] = chladni(x, y, n, m);
      }
    }
  }

  function buildNodal() {
    let k = 0;
    const step = (2 * S) / N;
    const put = (x, y) => { nPos[k++] = x; nPos[k++] = y; nPos[k++] = 0.018; };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x0 = -S + i * step;
        const y0 = -S + j * step;
        const v00 = field[j * (N + 1) + i];
        const v10 = field[j * (N + 1) + i + 1];
        const v01 = field[(j + 1) * (N + 1) + i];
        const v11 = field[(j + 1) * (N + 1) + i + 1];
        const pts = [];
        const edge = (a, b, xa, ya, xb, yb) => {
          if ((a < 0) !== (b < 0)) {
            const u = a / (a - b);
            pts.push(xa + (xb - xa) * u, ya + (yb - ya) * u);
          }
        };
        edge(v00, v10, x0, y0, x0 + step, y0);
        edge(v10, v11, x0 + step, y0, x0 + step, y0 + step);
        edge(v01, v11, x0, y0 + step, x0 + step, y0 + step);
        edge(v00, v01, x0, y0, x0, y0 + step);
        if (pts.length >= 4) { put(pts[0], pts[1]); put(pts[2], pts[3]); }
        if (pts.length >= 8) { put(pts[4], pts[5]); put(pts[6], pts[7]); }
      }
    }
    nodalGeo.setDrawRange(0, k / 3);
    nodalGeo.attributes.position.needsUpdate = true;
  }

  let baseY = 0;
  function resize(W, H) {
    camera.aspect = W / H;
    const wide = W > 760;
    const dist = wide ? 10.4 : 12.6;
    camera.position.z = dist;
    camera.updateProjectionMatrix();
    const halfH = Math.tan(THREE.MathUtils.degToRad(17)) * dist;
    const halfW = halfH * camera.aspect;
    if (wide) {
      baseY = 0.05;
      rig.position.set(halfW * 0.40, baseY, 0);
      rig.scale.setScalar(Math.min(1.06, halfH / 3.25));
    } else {
      baseY = halfH * 0.46;
      rig.position.set(halfW * 0.06, baseY, 0);
      rig.scale.setScalar(Math.min(0.76, halfW / 3.15));
    }
    sandMat.size = Math.min(window.devicePixelRatio || 1, 2) * (wide ? 1.75 : 1.45);
  }

  let lastT = 0;
  const cNode = new THREE.Color(0xe6decb);
  const cPeak = new THREE.Color(0xcab696);
  const cTrough = new THREE.Color(0xb99d7a);
  const cWork = new THREE.Color();

  function update(t, pointer, scroll, isReduced) {
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;

    const period = 5.5;
    const idx = ((Math.floor(t / period) % modes.length) + modes.length) % modes.length;
    const nxt = (idx + 1) % modes.length;
    const ph = ((t % period) + period) % period / period;
    const glide = ph < 0.68 ? 0 : (ph - 0.68) / 0.32;
    const e = glide * glide * (3 - 2 * glide);
    const n = modes[idx][0] + (modes[nxt][0] - modes[idx][0]) * e;
    const m = modes[idx][1] + (modes[nxt][1] - modes[idx][1]) * e;

    computeField(n, m);
    buildNodal();

    // Real 3D standing-wave surface displacement & shading
    const waveOsc = Math.sin(t * (isReduced ? 2.5 : 11.5));
    const waveAmp = isReduced ? 0.07 : 0.19;
    const colAttr = plateGeo.attributes.color;
    for (let i = 0; i < vCount; i++) {
      const vx = baseXY[i * 2];
      const vy = baseXY[i * 2 + 1];
      const val = chladni(vx, vy, n, m);
      const disp = val * waveAmp * waveOsc;
      posAttr.setZ(i, disp);
      const a = Math.min(1, Math.abs(val) * 0.65);
      cWork.lerpColors(cNode, disp >= 0 ? cPeak : cTrough, a);
      colAttr.setXYZ(i, cWork.r, cWork.g, cWork.b);
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    plateGeo.computeVertexNormals();

    // Sand grains jump in 3D on antinodes and stream into crisp nodal lines
    const h = 0.025;
    const speed = isReduced ? 0.25 : 1.0;
    const agitate = glide > 0.02 && glide < 0.98 ? 1.85 : 1.0;
    for (let i = 0; i < GRAINS; i++) {
      const x = gx[i], y = gy[i];
      const v = chladni(x, y, n, m);
      const dx = (chladni(x + h, y, n, m) ** 2 - chladni(x - h, y, n, m) ** 2) / (2 * h);
      const dy = (chladni(x, y + h, n, m) ** 2 - chladni(x, y - h, n, m) ** 2) / (2 * h);
      const amp = Math.min(1, Math.abs(v) * 1.45);
      const k = 2.4 * dt * speed;
      gx[i] -= dx * k + (Math.random() - 0.5) * 1.05 * amp * agitate * dt * speed * 6.5;
      gy[i] -= dy * k + (Math.random() - 0.5) * 1.05 * amp * agitate * dt * speed * 6.5;

      // Vertical bounce proportional to local plate amplitude
      const plateZ = v * waveAmp * waveOsc;
      if (gz[i] <= plateZ + 0.015) {
        gz[i] = plateZ + 0.015;
        gv[i] = amp > 0.14 ? (0.35 + Math.random() * 0.95) * amp * agitate * speed : 0;
      } else {
        gv[i] -= 4.8 * dt * speed;
        gz[i] += gv[i] * dt;
      }

      if (Math.abs(gx[i]) > S * 0.99 || Math.abs(gy[i]) > S * 0.99 || Math.random() < 0.0012 * speed) {
        gx[i] = (Math.random() * 2 - 1) * S * 0.96;
        gy[i] = (Math.random() * 2 - 1) * S * 0.96;
        gz[i] = 0.03;
        gv[i] = 0;
      }
      gpos[i * 3] = gx[i];
      gpos[i * 3 + 1] = gy[i];
      gpos[i * 3 + 2] = Math.max(plateZ + 0.015, gz[i]);
    }
    sandGeo.attributes.position.needsUpdate = true;

    // Animated 3D bow stroking the right edge
    const bowY = Math.sin(t * 0.65) * (S * 0.58);
    const bowStroke = Math.sin(t * 2.4) * 0.55;
    bowGroup.position.set(S + 0.02, bowY, bowStroke);
    bowGroup.rotation.z = -0.06 + Math.sin(t * 2.4) * 0.04;
    contactDot.position.set(S, bowY, chladni(S, bowY, n, m) * waveAmp * waveOsc + 0.02);

    // Layered 3D acoustic rings radiating outward and rising off the plate
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const u = ((t * 0.22) + i / rings.length) % 1;
      const rad = S * 0.45 + u * S * 1.45;
      r.mesh.scale.setScalar(rad);
      r.mesh.position.z = u * 1.35;
      r.mesh.material.opacity = r.baseOp * (1 - u) * Math.min(1, u * 6);
      r.mesh.material.userData.base = r.mesh.material.opacity;
    }

    // Physical tilt and responsive mouse/scroll parallax
    plateGroup.rotation.x = -0.84 + Math.sin(t * 0.22) * 0.07 - pointer.y * 0.16;
    plateGroup.rotation.z = -0.22 + Math.sin(t * 0.13) * 0.06;
    plateGroup.rotation.y = Math.sin(t * 0.17) * 0.22 + pointer.x * 0.24;
    rig.position.y = baseY;
    scene.position.y = scroll * 1.25;
  }

  const fade = makeFader(scene);
  return { scene, camera, resize, update, fade };
}

// ================================================================
// Tabs: Personal and Professional, shareable by hash, keyboard usable
// ================================================================
const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const panels = {
  personal: document.getElementById('panel-personal'),
  professional: document.getElementById('panel-professional')
};

function viewFromHash() {
  const h = location.hash.replace('#', '').toLowerCase();
  return h === 'personal' || h === 'professional' ? h : null;
}

function setView(v, opts = {}) {
  document.body.dataset.view = v;
  for (const t of tabs) {
    const on = t.dataset.view === v;
    t.setAttribute('aria-selected', on ? 'true' : 'false');
    t.tabIndex = on ? 0 : -1;
    if (on && opts.focus) t.focus();
  }
  for (const k in panels) panels[k].hidden = k !== v;
  const p = panels[v];
  p.classList.remove('enter');
  void p.offsetWidth;
  p.classList.add('enter');
  document.title = v === 'personal'
    ? 'Hemanth Prathigadapa | Personal'
    : 'Hemanth Prathigadapa | Professional, Medical Equipment Logistics';
  window.dispatchEvent(new CustomEvent('viewchange', { detail: v }));
  if (opts.scroll !== false) window.scrollTo(0, 0);
}

function go(v, push = true) {
  if (push && location.hash !== '#' + v) history.pushState(null, '', '#' + v);
  setView(v);
}

tabs.forEach((t, i) => {
  t.addEventListener('click', () => go(t.dataset.view));
  t.addEventListener('keydown', (e) => {
    let j = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = (i + 1) % tabs.length;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = (i - 1 + tabs.length) % tabs.length;
    if (e.key === 'Home') j = 0;
    if (e.key === 'End') j = tabs.length - 1;
    if (j !== null) {
      e.preventDefault();
      const v = tabs[j].dataset.view;
      if (location.hash !== '#' + v) history.pushState(null, '', '#' + v);
      setView(v, { focus: true });
    }
  });
});

document.querySelectorAll('a.brand').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  go('professional');
}));
window.addEventListener('hashchange', () => { const v = viewFromHash(); if (v) setView(v); });
window.addEventListener('popstate', () => { setView(viewFromHash() || 'professional'); });
document.querySelector('.skip').addEventListener('click', (e) => {
  e.preventDefault();
  const main = document.getElementById('main');
  main.setAttribute('tabindex', '-1');
  main.focus();
});

setView(viewFromHash() || 'professional', { scroll: false });
