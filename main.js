import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
$('app').appendChild(renderer.domElement);

// ---------- scene ----------
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xa8c4dd, 90, 210);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 4.5, -10);

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x3a4a35, 1.0));

const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
sun.position.set(40, 60, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45;
sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45;
sun.shadow.camera.bottom = -45;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0005;
scene.add(sun);
scene.add(sun.target);

// ---------- sky dome ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x3d6ea8) },
    midColor: { value: new THREE.Color(0x9fc4e4) },
    botColor: { value: new THREE.Color(0xd9e6ef) },
  },
  vertexShader: 'varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    varying vec3 vPos;
    uniform vec3 topColor; uniform vec3 midColor; uniform vec3 botColor;
    void main(){
      float h = normalize(vPos).y;
      vec3 c = mix(botColor, midColor, smoothstep(-0.05, 0.35, h));
      c = mix(c, topColor, smoothstep(0.35, 0.95, h));
      gl_FragColor = vec4(c, 1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 16), skyMat);
scene.add(sky);

// ---------- ground ----------
function makeGroundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#55663f';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 2 + Math.random() * 9;
    const g = 70 + Math.random() * 60;
    const tone = Math.random();
    if (tone < 0.45) ctx.fillStyle = `rgba(${g * 0.75},${g},${g * 0.55},0.35)`;
    else if (tone < 0.8) ctx.fillStyle = `rgba(${90 + g * 0.4},${75 + g * 0.4},${45},0.30)`;
    else ctx.fillStyle = 'rgba(120,115,95,0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(240, 240, 1, 1),
  new THREE.MeshStandardMaterial({ map: makeGroundTexture(), roughness: 0.96, metalness: 0.0 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ---------- deterministic rng ----------
let seed = 20261202;
function rnd() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

// ---------- map props ----------
const obstacles = [];
const targets = [];
const mapProps = new THREE.Group();
scene.add(mapProps);

const matTrunk = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.95 });
const matLeaf = new THREE.MeshStandardMaterial({ color: 0x3f6b35, roughness: 0.9 });
const matLeaf2 = new THREE.MeshStandardMaterial({ color: 0x507d3c, roughness: 0.9 });
const matStone = new THREE.MeshStandardMaterial({ color: 0x7b7f83, roughness: 0.95 });

function addTree(x, z, s = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 2.2 * s, 7), matTrunk);
  trunk.position.y = 1.1 * s;
  trunk.castShadow = true;
  const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 3.2 * s, 8), matLeaf);
  c1.position.y = 3.0 * s;
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.15 * s, 2.4 * s, 8), matLeaf2);
  c2.position.y = 4.4 * s;
  c2.castShadow = true;
  g.add(trunk, c1, c2);
  g.position.set(x, 0, z);
  g.rotation.y = rnd() * Math.PI * 2;
  mapProps.add(g);
  obstacles.push({ x, z, r: 0.9 * s });
}

function addRock(x, z, s = 1) {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 * s, 0), matStone);
  m.position.set(x, 0.55 * s, z);
  m.scale.set(1 + rnd() * 0.5, 0.7 + rnd() * 0.4, 1 + rnd() * 0.5);
  m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
  m.castShadow = true;
  m.receiveShadow = true;
  mapProps.add(m);
  obstacles.push({ x, z, r: 0.8 * s });
}

const matWall = new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.9 });
const matRoof = new THREE.MeshStandardMaterial({ color: 0x6b3f33, roughness: 0.85 });

function addBuilding(x, z, w, d, h) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matWall);
  body.position.y = h / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.72, h * 0.55, 4), matRoof);
  roof.position.y = h + h * 0.27;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(body, roof);
  g.position.set(x, 0, z);
  mapProps.add(g);
  obstacles.push({ x, z, r: Math.max(w, d) * 0.62 });
}

function addTarget(x, z) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 6), matTrunk);
  post.position.y = 0.75;
  post.castShadow = true;
  const shield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.72, 0.07, 24),
    new THREE.MeshStandardMaterial({ color: 0xb8352f, roughness: 0.6, emissive: 0x2a0303 })
  );
  shield.rotation.x = Math.PI / 2;
  shield.position.y = 1.85;
  shield.castShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.045, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 })
  );
  ring.position.set(0, 1.85, 0.05);
  g.add(post, shield, ring);
  g.position.set(x, 0, z);
  g.userData = { type: 'target', alive: true, falling: 0, radius: 1.05, center: new THREE.Vector3(x, 1.85, z) };
  mapProps.add(g);
  targets.push(g);
}

for (let i = 0; i < 70; i++) {
  const a = rnd() * Math.PI * 2;
  const r = 14 + rnd() * 95;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (Math.abs(x) < 10 && Math.abs(z) < 10) continue;
  if (Math.abs(x) < 10 && Math.abs(z) < 10) continue;
  if (Math.abs(x) < 9 && z > 40 && z < 88) continue;
  addTree(x, z, 0.8 + rnd() * 0.7);
}
for (let i = 0; i < 22; i++) {
  const a = rnd() * Math.PI * 2;
  const r = 16 + rnd() * 85;
  const x = Math.cos(a) * r;
  const z = Math.sin(a) * r;
  if (Math.abs(x) < 9 && z > 38 && z < 90) continue;
  addRock(x, z, 0.5 + rnd() * 0.8);
}
addBuilding(-26, 34, 9, 7, 4.2);
addBuilding(30, 46, 7, 9, 3.6);
addBuilding(-44, -28, 12, 8, 5.0);
addBuilding(52, -36, 8, 8, 3.4);

const targetSpots = [
  [-22, 28], [22, 34], [-30, 58], [28, 62],
  [18, 76], [-40, 78], [44, 84], [-58, 60], [60, 52], [0, 92], [-48, 36], [48, 40],
];
for (const [x, z] of targetSpots) addTarget(x, z);

// ---------- state ----------
const state = {
  keys: {},
  mouse: new THREE.Vector2(0, 0),
  aiming: false,
  zoom: 1,
  shots: 0,
  hits: 0,
  speed: 0,
  cooldown: 0,
  tankReady: false,
  playerHp: 15,
  enemyHp: 15,
  enemyCooldown: 2.6,
  over: false,
};

let tank = null;
let turret = null;
let gun = null;
let wheels = {};
let trackSystems = [];
let trackOffsets = { R: 0, L: 0 };
let enemyRoot = null;
let enemyTurret = null;
let enemyGun = null;
let enemyObstacle = null;
let enemyTrackSystems = [];
let enemyTrackOffsets = { R: 0, L: 0 };
const enemyWheels = {};
const enemyState = { target: new THREE.Vector3(0, 0, 74), speed: 0 };
const smokes = [];
const aimPoint = new THREE.Vector3(0, 0, 40);
const muzzleWorld = new THREE.Vector3();
const shellDir = new THREE.Vector3();
const shells = [];
const explosions = [];
const reticleEl = $('reticle');
let toastTimer = 0;

function showToast(text) {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 1100);
}

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (e.code === 'KeyR') resetGame();
});
window.addEventListener('keyup', (e) => { state.keys[e.code] = false; });

window.addEventListener('blur', () => { state.keys = {}; state.aiming = false; reticleEl.classList.remove('on'); });

renderer.domElement.addEventListener('mousemove', (e) => {
  state.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  state.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
  reticleEl.style.left = e.clientX + 'px';
  reticleEl.style.top = e.clientY + 'px';
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 0) shoot();
  if (e.button === 2) {
    state.aiming = true;
    reticleEl.classList.add('on');
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) {
    state.aiming = false;
    reticleEl.classList.remove('on');
  }
});
renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.zoom = clamp(state.zoom - Math.sign(e.deltaY) * 0.35, 1, 4);
  $('zoomVal').textContent = state.zoom.toFixed(1) + '×';
}, { passive: false });

// ---------- raycast aim point ----------
const raycaster = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const tmpVec = new THREE.Vector3();

function updateAimPoint(dt) {
  raycaster.setFromCamera(state.mouse, camera);
  const objHits = raycaster.intersectObjects(mapProps.children, true);
  const planeHit = raycaster.ray.intersectPlane(aimPlane, tmpVec);
  const planeDist = planeHit ? raycaster.ray.origin.distanceTo(tmpVec) : Infinity;
  let point = null;
  if (objHits.length && objHits[0].distance < planeDist) point = objHits[0].point;
  else if (planeHit) point = tmpVec;
  if (point) {
    const k = 1 - Math.exp(-14 * dt);
    aimPoint.x += (clamp(point.x, -112, 112) - aimPoint.x) * k;
    aimPoint.y += (point.y - aimPoint.y) * k;
    aimPoint.z += (clamp(point.z, -112, 112) - aimPoint.z) * k;
  }
}

// ---------- loading ----------
const loader = new GLTFLoader();
loader.load(
  './t80bvm_rigged.glb',
  (gltf) => {
    const root = gltf.scene;
    root.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    scene.add(root);

    tank = root.getObjectByName('T80BVM_Root') || root;
    turret = root.getObjectByName('Turret');
    gun = root.getObjectByName('Gun');
    for (const n of ['Sprocket_R', 'Sprocket_L', 'Idler_L', 'Idler_R']) {
      wheels[n] = root.getObjectByName(n);
    }

    trackSystems = buildTrackSystems(root);
    spawnEnemy(root);
    initBars();
    updateBars();
    state.tankReady = true;
    $('loading').classList.add('hide');
    showToast('Дуэль: 15 попаданий у каждого');
  },
  (xhr) => {
    const pct = xhr.total ? Math.min(100, Math.round((xhr.loaded / xhr.total) * 100)) : 0;
    $('bar').firstElementChild.style.width = pct + '%';
    $('pct').textContent = pct ? pct + '%' : (xhr.loaded / 1048576).toFixed(1) + ' МБ';
  },
  (err) => {
    console.error(err);
    $('err').textContent = 'Не удалось загрузить модель.\n' + (err?.message || err);
  }
);

function buildTrackSystems(root) {
  const systems = [];
  for (const side of ['R', 'L']) {
    const links = [];
    root.traverse((o) => {
      if (o.name && o.name.startsWith('Track_' + side + '_')) links.push(o);
    });
    links.sort((a, b) => a.name.localeCompare(b.name));
    if (links.length < 8) continue;

    const pts = links.map((o) => o.position.clone());
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
    const length = curve.getLength();
    const data = links.map((obj) => {
      let bestT = 0, bestD = Infinity;
      for (let k = 0; k <= 500; k++) {
        const t = k / 500;
        const d = curve.getPointAt(t).distanceToSquared(obj.position);
        if (d < bestD) { bestD = d; bestT = t; }
      }
      return { obj, p0: obj.position.clone(), t0: bestT, q0: obj.quaternion.clone(), tan0: curve.getTangentAt(bestT).clone() };
    });
    systems.push({ side, curve, length, data });
  }
  return systems;
}

// ---------- enemy ----------
function spawnEnemy(src) {
  const clone = src.clone(true);
  clone.name = 'EnemyTank';
  clone.traverse((o) => {
    if (o.isMesh) {
      o.material = Array.isArray(o.material)
        ? o.material.map((m) => m.clone())
        : o.material.clone();
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  clone.position.set(0, 0, 74);
  clone.rotation.y = Math.PI;
  scene.add(clone);
  enemyRoot = clone;
  enemyTurret = clone.getObjectByName('Turret');
  enemyGun = clone.getObjectByName('Gun');
  enemyTrackSystems = buildTrackSystems(clone);
  for (const n of ['Sprocket_R', 'Sprocket_L', 'Idler_L', 'Idler_R']) {
    enemyWheels[n] = clone.getObjectByName(n);
  }
  enemyState.target.set(0, 0, 74);
  enemyState.speed = 0;
  enemyObstacle = { x: 0, z: 74, r: 2.2 };
  obstacles.push(enemyObstacle);
}

function pickEnemyTarget() {
  for (let i = 0; i < 30; i++) {
    const x = (Math.random() - 0.5) * 190;
    const z = (Math.random() - 0.5) * 190;
    if (Math.abs(x) > 104 || Math.abs(z) > 104) continue;
    let ok = true;
    for (const o of obstacles) {
      if (o === enemyObstacle) continue;
      if ((x - o.x) ** 2 + (z - o.z) ** 2 < (o.r + 5) ** 2) { ok = false; break; }
    }
    if (!ok) continue;
    if (tank && Math.hypot(x - tank.position.x, z - tank.position.z) < 16) continue;
    enemyState.target.set(x, 0, z);
    return;
  }
  enemyState.target.set((Math.random() - 0.5) * 80, 0, 50 + Math.random() * 40);
}

function initBars() {
  for (const id of ['hpPlayer', 'hpEnemy']) {
    const el = $(id);
    el.innerHTML = '';
    for (let i = 0; i < 15; i++) el.appendChild(document.createElement('i'));
  }
}

function updateBars() {
  const p = $('hpPlayer').children;
  const e = $('hpEnemy').children;
  for (let i = 0; i < 15; i++) {
    if (p[i]) p[i].classList.toggle('off', i >= state.playerHp);
    if (e[i]) e[i].classList.toggle('off', i >= state.enemyHp);
  }
  $('hpEnemyNum').textContent = state.enemyHp;
  $('hits').textContent = state.hits + ' / 15';
}

function showResult(text, cls) {
  const r = $('result');
  r.className = 'on ' + cls;
  $('resultText').textContent = text;
}

const smokeGeo = new THREE.SphereGeometry(1, 8, 6);
function spawnSmoke(pos, count) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(
      smokeGeo,
      new THREE.MeshBasicMaterial({ color: 0x2e2e2e, transparent: true, opacity: 0.55, depthWrite: false })
    );
    m.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 2.2, Math.random() * 1.6, (Math.random() - 0.5) * 2.2));
    m.scale.setScalar(0.35 + Math.random() * 0.5);
    scene.add(m);
    smokes.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.9 + Math.random() * 0.9, (Math.random() - 0.5) * 0.6),
      t: 0,
      dur: 2 + Math.random() * 2,
    });
  }
}

function updateSmokes(dt) {
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.t += dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    const k = s.t / s.dur;
    s.mesh.scale.multiplyScalar(1 + dt * 0.9);
    s.mesh.material.opacity = 0.55 * Math.max(0, 1 - k);
    if (k >= 1) {
      scene.remove(s.mesh);
      s.mesh.material.dispose();
      smokes.splice(i, 1);
    }
  }
}

function enemyShoot() {
  if (!enemyGun || state.enemyHp <= 0 || state.over) return;
  const q = new THREE.Quaternion();
  enemyGun.getWorldQuaternion(q);
  const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  dir.x += (Math.random() - 0.5) * 0.018;
  dir.y += (Math.random() - 0.5) * 0.018;
  dir.normalize();
  const muzzle = new THREE.Vector3(0, 0, 4.95);
  enemyGun.localToWorld(muzzle);
  addShell(muzzle, dir, 150, 'enemy');
  spawnExplosion(muzzle, 0.5);
}

function updateEnemy(dt) {
  if (!enemyRoot || !enemyTurret || !enemyGun || !tank) return;
  if (state.enemyHp <= 0 || state.over) {
    enemyState.speed = damp(enemyState.speed, 0, 3, dt);
    return;
  }

  // --- drive around the map ---
  const ex = enemyRoot.position.x;
  const ez = enemyRoot.position.z;
  let dx = enemyState.target.x - ex;
  let dz = enemyState.target.z - ez;
  let dist = Math.hypot(dx, dz);
  if (dist < 5) {
    pickEnemyTarget();
    dx = enemyState.target.x - ex;
    dz = enemyState.target.z - ez;
    dist = Math.hypot(dx, dz);
  }

  const desiredYaw = Math.atan2(dx, dz);
  let dYaw = desiredYaw - enemyRoot.rotation.y;
  dYaw = ((dYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const maxTurn = 45 * DEG * dt;
  const turn = clamp(dYaw, -maxTurn, maxTurn);
  enemyRoot.rotation.y += turn;

  const align = Math.max(0, Math.cos(dYaw));
  let targetSpeed = 4.2 * align;
  if (dist < 12) targetSpeed *= dist / 12;

  const aheadX = ex + Math.sin(enemyRoot.rotation.y) * 5;
  const aheadZ = ez + Math.cos(enemyRoot.rotation.y) * 5;
  let blocked = false;
  for (const o of obstacles) {
    if (o === enemyObstacle) continue;
    if ((aheadX - o.x) ** 2 + (aheadZ - o.z) ** 2 < (o.r + 1.8) ** 2) { blocked = true; break; }
  }
  const playerDist = Math.hypot(tank.position.x - ex, tank.position.z - ez);
  if (playerDist < 7) blocked = true;
  if (blocked) {
    targetSpeed = 0;
    if (Math.random() < 0.35) pickEnemyTarget();
  }

  enemyState.speed = damp(enemyState.speed, targetSpeed, 2.5, dt);
  enemyRoot.position.x = clamp(ex + Math.sin(enemyRoot.rotation.y) * enemyState.speed * dt, -108, 108);
  enemyRoot.position.z = clamp(ez + Math.cos(enemyRoot.rotation.y) * enemyState.speed * dt, -108, 108);

  // --- tracks & wheels ---
  const omega = dt > 0 ? turn / dt : 0;
  const half = 1.42;
  const vL = enemyState.speed + omega * half;
  const vR = enemyState.speed - omega * half;
  enemyTrackOffsets.L += vL * dt;
  enemyTrackOffsets.R += vR * dt;
  updateTrackGroup(enemyTrackSystems, enemyTrackOffsets, dt);
  if (enemyWheels.Sprocket_R) enemyWheels.Sprocket_R.rotation.x -= (vR / 0.34) * dt;
  if (enemyWheels.Sprocket_L) enemyWheels.Sprocket_L.rotation.x -= (vL / 0.34) * dt;
  if (enemyWheels.Idler_R) enemyWheels.Idler_R.rotation.x -= (vR / 0.26) * dt;
  if (enemyWheels.Idler_L) enemyWheels.Idler_L.rotation.x -= (vL / 0.26) * dt;

  if (enemyObstacle) {
    enemyObstacle.x = enemyRoot.position.x;
    enemyObstacle.z = enemyRoot.position.z;
  }

  // direction indicator
  const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  const relDir = ((Math.atan2(enemyRoot.position.x - tank.position.x, enemyRoot.position.z - tank.position.z) - tank.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const arrowIdx = ((Math.round(relDir / (Math.PI / 4)) % 8) + 8) % 8;
  const edEl = $('enemyDir');
  if (edEl) edEl.textContent = arrows[arrowIdx] + ' ' + Math.round(playerDist) + ' м';

  // --- turret on player ---
  const tw = new THREE.Vector3();
  enemyTurret.getWorldPosition(tw);
  const tdx = tank.position.x - tw.x;
  const tdz = tank.position.z - tw.z;
  const worldYaw = Math.atan2(tdx, tdz);
  let local = worldYaw - enemyRoot.rotation.y;
  local = ((local + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const diff = ((local - enemyTurret.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const aimStep = 55 * DEG * dt;
  enemyTurret.rotation.y += clamp(diff, -aimStep, aimStep);

  const gw = new THREE.Vector3();
  enemyGun.getWorldPosition(gw);
  const distToPlayer = Math.max(2, Math.hypot(tdx, tdz));
  const pitch = Math.atan2(1.4 - gw.y, distToPlayer);
  enemyGun.rotation.x = damp(enemyGun.rotation.x, clamp(-pitch, -20 * DEG, 5 * DEG), 4, dt);

  state.enemyCooldown -= dt;
  const aimed = Math.abs(diff) < 7 * DEG;
  if (state.enemyCooldown <= 0 && state.playerHp > 0 && aimed && distToPlayer < 110) {
    enemyShoot();
    state.enemyCooldown = 3.0 + Math.random() * 1.8;
  }
}

function onDestroyed(who) {
  state.over = true;
  if (who === 'enemy') {
    spawnSmoke(new THREE.Vector3(enemyRoot.position.x, 1.8, enemyRoot.position.z), 22);
    showResult('Победа!', 'win');
  } else {
    spawnSmoke(new THREE.Vector3(tank.position.x, 1.8, tank.position.z), 22);
    showResult('Поражение', 'lose');
  }
}

// ---------- shooting ----------
const shellGeo = new THREE.SphereGeometry(0.14, 10, 8);
const shellMatPlayer = new THREE.MeshBasicMaterial({ color: 0xffd27a });
const shellMatEnemy = new THREE.MeshBasicMaterial({ color: 0xff6b5c });

function addShell(pos, dir, speed, owner) {
  const mesh = new THREE.Mesh(shellGeo, owner === 'player' ? shellMatPlayer : shellMatEnemy);
  mesh.position.copy(pos);
  scene.add(mesh);
  shells.push({ mesh, vel: dir.clone().multiplyScalar(speed), life: 6, owner });
}

function shoot() {
  if (!state.tankReady || state.cooldown > 0 || !gun) return;
  state.cooldown = 1.4;
  state.shots++;
  $('shots').textContent = state.shots;

  const q = new THREE.Quaternion();
  gun.getWorldQuaternion(q);
  shellDir.set(0, 0, 1).applyQuaternion(q).normalize();
  muzzleWorld.set(0, 0, 4.95);
  gun.localToWorld(muzzleWorld);

  addShell(muzzleWorld, shellDir, 170, 'player');
  spawnExplosion(muzzleWorld, 0.55);
}

function spawnExplosion(pos, size) {
  const light = new THREE.PointLight(0xffb45c, 55 * size, 20 * size, 2);
  light.position.copy(pos);
  scene.add(light);

  const mat = new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.95, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), mat);
  mesh.position.copy(pos);
  mesh.scale.setScalar(size);
  scene.add(mesh);

  explosions.push({ light, mesh, t: 0, dur: 0.5, size });
}

const _prev = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _toC = new THREE.Vector3();
const _c = new THREE.Vector3();

function distancePointSegment(p, a, b) {
  _seg.subVectors(b, a);
  const len2 = _seg.lengthSq();
  if (len2 < 1e-9) return p.distanceTo(a);
  let t = _toC.subVectors(p, a).dot(_seg) / len2;
  t = Math.max(0, Math.min(1, t));
  _toC.copy(a).addScaledVector(_seg, t);
  return p.distanceTo(_toC);
}

function updateShells(dt) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i];
    _prev.copy(s.mesh.position);
    s.mesh.position.addScaledVector(s.vel, dt);
    s.life -= dt;
    let dead = s.life <= 0 || s.mesh.position.length() > 220;

    if (!dead) {
      if (s.owner === 'player' && enemyRoot && state.enemyHp > 0) {
        _c.set(enemyRoot.position.x, 1.5, enemyRoot.position.z);
        if (distancePointSegment(_c, _prev, s.mesh.position) < 2.7) {
          state.enemyHp--;
          state.hits++;
          updateBars();
          spawnExplosion(_c.clone(), 1.6);
          showToast(state.enemyHp > 0 ? 'Попадание! У противника ' + state.enemyHp : 'Противник уничтожен');
          if (state.enemyHp <= 0) onDestroyed('enemy');
          dead = true;
        }
      } else if (s.owner === 'enemy' && state.playerHp > 0) {
        _c.set(tank.position.x, 1.5, tank.position.z);
        if (distancePointSegment(_c, _prev, s.mesh.position) < 2.7) {
          state.playerHp--;
          updateBars();
          spawnExplosion(_c.clone(), 1.6);
          showToast('Вас зацепило! Осталось ' + state.playerHp);
          if (state.playerHp <= 0) onDestroyed('player');
          dead = true;
        }
      }
    }
    if (!dead && s.owner === 'player') {
      for (const t of targets) {
        if (!t.userData.alive) continue;
        if (distancePointSegment(t.userData.center, _prev, s.mesh.position) < t.userData.radius) {
          t.userData.alive = false;
          t.userData.falling = 0.0001;
          spawnExplosion(t.userData.center, 1.3);
          dead = true;
          break;
        }
      }
    }
    if (!dead && s.mesh.position.y < 0.05) {
      spawnExplosion(s.mesh.position.clone().setY(0.2), 1.0);
      dead = true;
    }
    if (dead) {
      scene.remove(s.mesh);
      shells.splice(i, 1);
    }
  }
}

function updateExplosions(dt) {
  for (let i = explosions.length - 1; i >= 0; i--) {
    const e = explosions[i];
    e.t += dt;
    const k = Math.min(1, e.t / e.dur);
    e.mesh.scale.setScalar(e.size * (1 + k * 3.2));
    e.mesh.material.opacity = 0.95 * (1 - k);
    e.light.intensity = 55 * e.size * (1 - k);
    if (k >= 1) {
      scene.remove(e.mesh);
      scene.remove(e.light);
      e.mesh.geometry.dispose();
      e.mesh.material.dispose();
      explosions.splice(i, 1);
    }
  }
}

function updateTargets(dt) {
  for (const t of targets) {
    if (t.userData.falling > 0) {
      t.userData.falling += dt;
      t.rotation.x = damp(t.rotation.x, -Math.PI / 2, 3.0, dt);
      if (t.userData.falling > 3) t.visible = false;
    }
  }
}

// ---------- reset ----------
function resetGame() {
  state.speed = 0;
  state.shots = 0;
  state.hits = 0;
  state.zoom = 1;
  state.cooldown = 0;
  state.playerHp = 15;
  state.enemyHp = 15;
  state.enemyCooldown = 2.6;
  state.over = false;
  $('shots').textContent = '0';
  $('zoomVal').textContent = '1.0×';
  updateBars();
  $('result').className = '';

  if (enemyRoot) {
    enemyRoot.visible = true;
    enemyRoot.position.set(0, 0, 74);
    enemyRoot.rotation.set(0, Math.PI, 0);
  }
  if (enemyTurret) enemyTurret.rotation.set(0, 0, 0);
  if (enemyGun) enemyGun.rotation.set(0, 0, 0);
  enemyState.target.set(0, 0, 74);
  enemyState.speed = 0;
  enemyTrackOffsets = { R: 0, L: 0 };
  for (const sys of enemyTrackSystems) {
    for (const d of sys.data) {
      d.obj.position.copy(d.p0);
      d.obj.quaternion.copy(d.q0);
    }
  }
  for (const n in enemyWheels) if (enemyWheels[n]) enemyWheels[n].rotation.x = 0;
  if (enemyObstacle) { enemyObstacle.x = 0; enemyObstacle.z = 74; }
  for (const s of smokes) { scene.remove(s.mesh); s.mesh.material.dispose(); }
  smokes.length = 0;

  if (tank) { tank.position.set(0, 0, 0); tank.rotation.set(0, 0, 0); }
  if (turret) turret.rotation.set(0, 0, 0);
  if (gun) gun.rotation.set(0, 0, 0);
  trackOffsets = { R: 0, L: 0 };
  for (const sys of trackSystems) {
    for (const d of sys.data) {
      d.obj.position.copy(d.p0);
      d.obj.quaternion.copy(d.q0);
    }
  }
  for (const t of targets) {
    t.userData.alive = true;
    t.userData.falling = 0;
    t.rotation.set(0, 0, 0);
    t.visible = true;
  }
  for (const s of shells) scene.remove(s.mesh);
  shells.length = 0;
  for (const e of explosions) { scene.remove(e.mesh); scene.remove(e.light); }
  explosions.length = 0;
  showToast('Сброс');
}

// ---------- tank ----------
function updateTank(dt) {
  if (!tank) return;
  if (state.over || state.playerHp <= 0) {
    state.speed = damp(state.speed, 0, 6, dt);
    return;
  }
  const fwd = (state.keys['KeyW'] ? 1 : 0) - (state.keys['KeyS'] ? 1 : 0);
  const turn = (state.keys['KeyA'] ? 1 : 0) - (state.keys['KeyD'] ? 1 : 0);

  const targetSpeed = fwd > 0 ? 6.5 : fwd < 0 ? -3.5 : 0;
  state.speed = damp(state.speed, targetSpeed, fwd !== 0 ? 2.0 : 4.0, dt);

  const turnRate = 34 * DEG;
  const omega = turn * turnRate;

  const dirX = Math.sin(tank.rotation.y);
  const dirZ = Math.cos(tank.rotation.y);
  const nx = tank.position.x + dirX * state.speed * dt;
  const nz = tank.position.z + dirZ * state.speed * dt;

  let blocked = false;
  for (const o of obstacles) {
    const dx = nx - o.x, dz = nz - o.z;
    if (dx * dx + dz * dz < (o.r + 1.7) * (o.r + 1.7)) { blocked = true; break; }
  }
  if (!blocked) {
    tank.position.x = clamp(nx, -112, 112);
    tank.position.z = clamp(nz, -112, 112);
  } else {
    state.speed *= 0.25;
  }

  tank.rotation.y += omega * dt;

  const half = 1.42;
  const vL = state.speed + omega * half;
  const vR = state.speed - omega * half;

  trackOffsets.L += vL * dt;
  trackOffsets.R += vR * dt;

  if (wheels.Sprocket_R) wheels.Sprocket_R.rotation.x -= (vR / 0.34) * dt;
  if (wheels.Sprocket_L) wheels.Sprocket_L.rotation.x -= (vL / 0.34) * dt;
  if (wheels.Idler_R) wheels.Idler_R.rotation.x -= (vR / 0.26) * dt;
  if (wheels.Idler_L) wheels.Idler_L.rotation.x -= (vL / 0.26) * dt;

  sun.position.set(tank.position.x + 40, 60, tank.position.z + 30);
  sun.target.position.copy(tank.position);
  sun.target.updateMatrixWorld();

  $('spd').textContent = Math.abs(state.speed).toFixed(1) + ' м/с';
}

const _q = new THREE.Quaternion();
function updateTrackGroup(systems, offsets, dt) {
  for (const sys of systems) {
    const off = ((offsets[sys.side] % sys.length) + sys.length) % sys.length;
    for (const d of sys.data) {
      const t = (d.t0 + off / sys.length) % 1;
      const p = sys.curve.getPointAt(t);
      const tan = sys.curve.getTangentAt(t);
      d.obj.position.copy(p);
      _q.setFromUnitVectors(d.tan0, tan);
      d.obj.quaternion.copy(_q).multiply(d.q0);
    }
  }
}

function updateTracks(dt) {
  updateTrackGroup(trackSystems, trackOffsets, dt);
}

// ---------- turret ----------
function updateTurret(dt) {
  if (!turret || !gun || !tank) return;

  const tw = new THREE.Vector3();
  turret.getWorldPosition(tw);
  const dx = aimPoint.x - tw.x;
  const dz = aimPoint.z - tw.z;

  const worldYaw = Math.atan2(dx, dz);
  let local = worldYaw - tank.rotation.y;
  local = ((local + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

  const diff = ((local - turret.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const maxStep = 60 * DEG * dt;
  turret.rotation.y += clamp(diff, -maxStep, maxStep);

  const gw = new THREE.Vector3();
  gun.getWorldPosition(gw);
  const dist = Math.max(2, Math.hypot(dx, dz));
  const pitch = Math.atan2(aimPoint.y - gw.y, dist);
  const targetRotX = clamp(-pitch, -20 * DEG, 5 * DEG);
  gun.rotation.x = damp(gun.rotation.x, targetRotX, 6, dt);
}

// ---------- camera ----------
const camLook = new THREE.Vector3(0, 1.6, 0);
let aimT = 0;

function updateCamera(dt) {
  if (!tank) return;
  aimT = damp(aimT, state.aiming ? 1 : 0, 3.0, dt);

  const targetFov = state.aiming ? 55 / Math.max(1.15, state.zoom) : 55;
  camera.fov = damp(camera.fov, targetFov, 5, dt);
  camera.updateProjectionMatrix();

  const zoomPull = 1 + (state.zoom - 1) * 0.16;
  const backDist = (10.5 - 4.6 * aimT) / zoomPull;
  const height = (4.6 - 1.0 * aimT) / Math.sqrt(zoomPull);
  const desired = new THREE.Vector3(0, height, -backDist)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), tank.rotation.y)
    .add(tank.position);
  camera.position.x = damp(camera.position.x, desired.x, 4, dt);
  camera.position.y = damp(camera.position.y, desired.y, 4, dt);
  camera.position.z = damp(camera.position.z, desired.z, 4, dt);

  const lookTarget = state.aiming
    ? new THREE.Vector3(aimPoint.x, 1.3, aimPoint.z)
    : new THREE.Vector3(tank.position.x, tank.position.y + 1.7, tank.position.z);

  camLook.x = damp(camLook.x, lookTarget.x, 4.5, dt);
  camLook.y = damp(camLook.y, lookTarget.y, 4.5, dt);
  camLook.z = damp(camLook.z, lookTarget.z, 4.5, dt);
  camera.lookAt(camLook);
}

// ---------- loop ----------
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.tankReady) {
    if (state.cooldown > 0) state.cooldown -= dt;
    updateTank(dt);
    updateEnemy(dt);
    updateCamera(dt);
    updateAimPoint(dt);
    updateTurret(dt);
    updateTracks(dt);
    updateShells(dt);
    updateExplosions(dt);
    updateTargets(dt);
    updateSmokes(dt);
  }

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.__game = { state, targets, getTank: () => tank, getCamera: () => camera, debug: { updateTank, updateCamera, updateTurret, updateTracks, updateShells, updateExplosions, updateTargets, updateEnemy, updateSmokes, shoot, aimPoint, getShells: () => shells, getGun: () => gun, getEnemy: () => enemyRoot, render: () => renderer.render(scene, camera) } };
