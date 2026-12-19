// bVille in 3D: Birmingham, Michigan from OpenStreetMap, with the 78 historic sites.
// Walk (the only way to scout), golf cart, drone, and the Woodward GT (roads only; park it legally or get a ticket).
import * as THREE from "three";
import { pack, QUERY, MIRRORS, toXZ } from "./world-pack.js";

const $ = s => document.querySelector(s);
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const TOUCH = matchMedia("(pointer: coarse)").matches;
const LOWPOWER = TOUCH || (navigator.hardwareConcurrency || 4) <= 4;
const QS = new URLSearchParams(location.search);
const wait = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

/* ---------------- player state ---------------- */
const FOUND = store.get("bville-exp-found", {}) || {};     // verified in the real world (main game)
const SCOUTED = store.get("bville3d-scouted", {}) || {};    // found on foot in 3D
const TIPS = store.get("bville3d-tips", {}) || {};
let HANDLE = store.get("bville3d-handle", null);
let CAR = store.get("bville3d-car", null);                  // {x,z,h,street} when parked
let TICKETS = store.get("bville3d-tickets", 0);
const isFound = id => !!FOUND[id], isScouted = id => !!SCOUTED[id] || !!FOUND[id];
const finds = () => new Set([...Object.keys(FOUND), ...Object.keys(SCOUTED)]).size;
const TITLES = [[78, "Legend"], [45, "Main Character"], [25, "Plugged In"], [12, "Insider"], [5, "In the Know"], [1, "Fresh"], [0, "New in town"]];
const titleOf = n => TITLES.find(t => n >= t[0])[1];
const UNLOCK = { walk: 0, cart: 5, drone: 12, gt: 25 };
const unlocked = m => QS.get("unlock") === "all" || finds() >= UNLOCK[m];
const HANDLE_A = ["woodward", "shainpark", "quarton", "rouge", "poppleton", "maple", "pierce", "merrill", "oldwoodward", "248", "lincoln", "brownst"];
const HANDLE_B = ["after.dark", "static", "drift", "lowkey", "club", "mood", "wave", "run", "glow", "gold", "hours", "signal"];
const pickHandles = () => { const out = new Set(); while (out.size < 3) out.add(HANDLE_A[Math.random() * HANDLE_A.length | 0] + "." + HANDLE_B[Math.random() * HANDLE_B.length | 0]); return [...out]; };
if (!HANDLE) HANDLE = "guest." + pickHandles()[0].split(".").pop();

/* ---------------- loading ---------------- */
function progress(p, phase) { p = Math.max(0, Math.min(100, Math.round(p))); $("#pct").textContent = p; $("#pbar").style.width = p + "%"; if (phase) $("#phase").textContent = phase; }
function fail(msg) { const e = $("#err"); e.hidden = false; e.innerHTML = msg; }
async function loadWorld() {
  progress(4, "Loading Birmingham");
  try { const r = await fetch("world-data.json", { cache: "no-cache" }); if (r.ok) { const d = await r.json(); if (d && d.b) return d; } } catch (e) {}
  progress(8, "Asking OpenStreetMap for the town");
  for (const m of MIRRORS) {
    try {
      const r = await fetch(m, { method: "POST", body: "data=" + encodeURIComponent(QUERY), headers: { "content-type": "application/x-www-form-urlencoded" } });
      if (r.ok && (r.headers.get("content-type") || "").includes("json")) { const d = pack(await r.json()); if (d.b.length > 500) return d; }
    } catch (e) {}
  }
  throw new Error("map");
}

/* ---------------- renderer, sky, light ---------------- */
const canvas = $("#gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOWPOWER, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, LOWPOWER ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = !LOWPOWER; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(new THREE.Color("#C9B9A6"), 300, 1700);
const camera = new THREE.PerspectiveCamera(58, 1, 0.5, 9000);
const SUN_DIR = new THREE.Vector3(-0.62, 0.36, 0.7).normalize();
{ // golden-hour sky: clear blue overhead, warm haze at the horizon, a soft sun
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: SUN_DIR } },
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `uniform vec3 sun; varying vec3 p; void main(){ float h = max(p.y, -.2);
      vec3 zen = vec3(.20,.38,.66), mid = vec3(.52,.66,.84), hor = vec3(.96,.80,.62), low = vec3(.78,.70,.60);
      vec3 c = h > .18 ? mix(mid, zen, smoothstep(.18,.8,h)) : h > 0. ? mix(hor, mid, smoothstep(0.,.18,h)) : low;
      float d = max(dot(p, sun), 0.); c += vec3(1.,.85,.6) * pow(d, 900.) * 3. + vec3(1.,.6,.3) * pow(d, 8.) * .35 * smoothstep(.5,0.,h);
      gl_FragColor = vec4(c, 1.); }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(6000, 32, 16), m); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky); scene.userData.sky = sky;
}
scene.add(new THREE.HemisphereLight(0xCFE0F5, 0x5E5A44, 1.15));
const sun = new THREE.DirectionalLight(0xFFE2B8, 2.6); scene.add(sun, sun.target);
if (renderer.shadowMap.enabled) { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const c = sun.shadow.camera; c.left = c.bottom = -150; c.right = c.top = 150; c.near = 10; c.far = 1500; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.5; }

/* ---------------- procedural textures (painted once, tinted per building) ---------------- */
function tex(w, h, paint, rep = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; paint(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function noise(g, w, h, a, b) { for (let i = 0; i < w * h / 6; i++) { const v = a + rnd() * (b - a) | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } }
function windowAt(g, x, y, w, h, trim = "#F4F1EA") {
  g.fillStyle = trim; g.fillRect(x - 6, y - 6, w + 12, h + 12);
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, "#5D6E82"); gr.addColorStop(.45, "#2C3644"); gr.addColorStop(1, "#1C232D");
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.moveTo(x, y + h * .55); g.lineTo(x + w * .55, y); g.lineTo(x + w * .8, y); g.lineTo(x, y + h * .85); g.fill();
  g.fillStyle = trim; g.fillRect(x + w / 2 - 2, y, 4, h); g.fillRect(x, y + h / 2 - 2, w, 4);
  g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x - 6, y + h + 6, w + 12, 4);
}
const T = {
  siding: tex(256, 256, (g, w, h) => { // lap siding + one double-hung window per bay
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 11) { g.fillStyle = "#D8D8D8"; g.fillRect(0, y, w, 2); g.fillStyle = "#F0F0F0"; g.fillRect(0, y + 2, w, 3); }
    noise(g, w, h, 225, 255); windowAt(g, 92, 58, 72, 120);
    g.fillStyle = "#7A7A7A"; g.fillRect(70, 52, 14, 132); g.fillRect(172, 52, 14, 132); // shutters (tinted)
  }),
  brick: tex(256, 256, (g, w, h) => {
    g.fillStyle = "#E6E1DA"; g.fillRect(0, 0, w, h);
    for (let r = 0, y = 0; y < h; r++, y += 9) for (let x = (r % 2) * -14; x < w; x += 28) { const v = 165 + rnd() * 70 | 0; g.fillStyle = `rgb(${v},${v * .97 | 0},${v * .95 | 0})`; g.fillRect(x + 1, y + 1, 26, 7); }
    windowAt(g, 90, 60, 76, 118, "#EDE7DC"); g.fillStyle = "#EFE9DE"; g.fillRect(82, 44, 92, 12);
  }),
  store: tex(256, 336, (g, w, h) => { // ground-floor storefront bay (4.2 m tall)
    g.fillStyle = "#EDE6DA"; g.fillRect(0, 0, w, h); noise(g, w, h, 210, 245);
    g.fillStyle = "#2B2B2B"; g.fillRect(0, 22, w, 44);              // sign band
    g.fillStyle = "#F2E6C8"; for (let i = 0; i < 5; i++) g.fillRect(30 + i * 40, 38, 24, 10);
    const gr = g.createLinearGradient(0, 80, 0, 300); gr.addColorStop(0, "#41505F"); gr.addColorStop(1, "#1F262E");
    g.fillStyle = "#1E1E1E"; g.fillRect(10, 76, w - 20, 230); g.fillStyle = gr; g.fillRect(16, 82, w - 32, 200);
    g.fillStyle = "rgba(255,236,200,.22)"; g.fillRect(16, 82, w - 32, 200);   // warm interior glow
    g.fillStyle = "#1E1E1E"; g.fillRect(w / 2 - 3, 82, 6, 200);
    g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.moveTo(16, 230); g.lineTo(140, 82); g.lineTo(180, 82); g.lineTo(16, 270); g.fill();
    g.fillStyle = "#8C8C8C"; g.fillRect(10, 306, w - 20, 30);
  }),
  shingle: tex(256, 256, (g, w, h) => {
    g.fillStyle = "#8E8E8E"; g.fillRect(0, 0, w, h);
    for (let r = 0, y = 0; y < h; r++, y += 16) for (let x = (r % 2) * -16; x < w; x += 32) { const v = 120 + rnd() * 90 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y, 30, 15); g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x, y + 13, 32, 3); }
  }),
  flat: tex(256, 256, (g, w, h) => { g.fillStyle = "#B9B6B0"; g.fillRect(0, 0, w, h); noise(g, w, h, 150, 235); g.fillStyle = "rgba(0,0,0,.12)"; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 2, h); }),
  plain: tex(128, 128, (g, w, h) => { g.fillStyle = "#F2F2F2"; g.fillRect(0, 0, w, h); noise(g, w, h, 215, 255); }),
  ground: tex(256, 256, (g, w, h) => { g.fillStyle = "#E0E0E0"; g.fillRect(0, 0, w, h); noise(g, w, h, 150, 255); }),
};

/* ---------------- geometry ---------------- */
class Mesher { // non-indexed triangles, vertex colors, uvs (given, or computed by uvf)
  constructor(uvf) { this.p = []; this.c = []; this.u = []; this.uvf = uvf; }
  tri(a, b, c, col, ua, ub, uc) {
    this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b);
    if (!ua) { const f = this.uvf || (() => [0.5, 0.5]); ua = f(a); ub = f(b); uc = f(c); }
    this.u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  }
  triUp(a, b, c, col) { const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2]; if (uz * vx - ux * vz < 0) this.tri(a, c, b, col); else this.tri(a, b, c, col); }
  triOut(a, b, c, col, ctr) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [(a[0] + b[0] + c[0]) / 3 - ctr[0], (a[1] + b[1] + c[1]) / 3 - ctr[1], (a[2] + b[2] + c[2]) / 3 - ctr[2]];
    if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) this.tri(a, c, b, col); else this.tri(a, b, c, col);
  }
  quadOut(a, b, c, d, col, ctr) { this.triOut(a, b, c, col, ctr); this.triOut(a, c, d, col, ctr); }
  build(mat, cast, recv = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; return m;
  }
}
const C = h => new THREE.Color(h);
const signedArea = p => { let a = 0; for (let i = 0, n = p.length; i < n; i += 2) { const j = (i + 2) % n; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return a / 2; };
const hash = (x, z) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };
function pip(x, z, p) { let inside = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside; } return inside; }
function flatPoly(m, p, y, col) {
  const v = []; for (let i = 0; i < p.length; i += 2) v.push(new THREE.Vector2(p[i], p[i + 1]));
  let tris; try { tris = THREE.ShapeUtils.triangulateShape(v, []); } catch (e) { return; }
  for (const [a, b, c] of tris) m.triUp([v[a].x, y, v[a].y], [v[b].x, y, v[b].y], [v[c].x, y, v[c].y], col);
}
function obb(p) {
  let best = null;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
    const ux = dx / L, uz = dz / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let k = 0; k < p.length; k += 2) { const a = p[k] * ux + p[k + 1] * uz, b = -p[k] * uz + p[k + 1] * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const A = (a1 - a0) * (b1 - b0); if (!best || A < best.A) best = { A, ux, uz, a0, a1, b0, b1 };
  }
  return best;
}

/* ---------------- spatial grids ---------------- */
const CELL = 24;
const key = (x, z) => (Math.floor(x / CELL) + 4000) * 10000 + (Math.floor(z / CELL) + 4000);
function gridAdd(G, p, idx, pad = 0) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
  for (let gx = Math.floor((x0 - pad) / CELL); gx <= Math.floor((x1 + pad) / CELL); gx++)
    for (let gz = Math.floor((z0 - pad) / CELL); gz <= Math.floor((z1 + pad) / CELL); gz++) { const k = (gx + 4000) * 10000 + (gz + 4000); (G.get(k) || G.set(k, []).get(k)).push(idx); }
}
const BG = new Map(); let BLD = [];
const RG = new Map(); const SEG = [];   // [x1,z1,x2,z2,halfWidth,nameIdx,cls]
const PG = new Map(); let LOTS = [];
let NAMES = []; let BMESH = [];
const blocked = (x, z) => { const L = BG.get(key(x, z)); if (!L) return false; for (const i of L) if (pip(x, z, BLD[i][3])) return true; return false; };
const inLot = (x, z) => { const L = PG.get(key(x, z)); if (!L) return false; for (const i of L) if (pip(x, z, LOTS[i])) return true; return false; };
function segDist(x, z, s) { const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1; let t = ((x - s[0]) * dx + (z - s[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(x - s[0] - t * dx, z - s[1] - t * dz); }
function nearestRoad(x, z, filter) {
  let best = null, bd = 1e9;
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const L = RG.get(key(x + ox * CELL, z + oz * CELL)); if (!L) continue;
    for (const i of L) { const s = SEG[i]; if (filter && !filter(s)) continue; const d = segDist(x, z, s); if (d < bd) { bd = d; best = s; } }
  }
  return best ? { s: best, d: bd } : null;
}
const named = s => s[5] >= 0, driveable = s => s[6] <= 3;
const onRoad = (x, z, pad = 0.6) => { const n = nearestRoad(x, z, driveable); return !!n && n.d < n.s[4] + pad; };
function freeSpot(x, z, wantRoad = true) {
  for (let r = 0; r <= 90; r += 3) for (let a = 0; a < 16; a++) {
    const px = x + Math.cos(a / 8 * Math.PI) * r, pz = z + Math.sin(a / 8 * Math.PI) * r;
    if (blocked(px, pz)) continue;
    if (!wantRoad) return [px, pz];
    const n = nearestRoad(px, pz); if (n && n.d < n.s[4] + 2.2) return [px, pz];
  }
  return [x, z];
}

/* ---------------- the town ---------------- */
const SIDING = ["#F3EEE3", "#E9DFC6", "#F7F5F0", "#D9CDB3", "#BCC8BE", "#AEBBC6", "#E7D7B0", "#C9BCA7", "#9EAE98", "#56606B", "#3E4A44", "#7D8A93"].map(C);
const BRICKS = ["#B5654A", "#A0503A", "#C08A62", "#9B4A3A", "#D3C1A0", "#8E5A47", "#C9A27A"].map(C);
const ROOFS = ["#4B4B4F", "#5C524A", "#6B5A4C", "#3E4950", "#6F6C68", "#7A5D48", "#4D5A4A"].map(C);
const TRIM_SHUTTER = ["#2F3B34", "#3A2E2A", "#263345", "#1E1E1E"].map(C);

async function buildTown(W) {
  NAMES = W.names || [];
  const std = (map, extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: 0.92, metalness: 0, ...extra });
  const M = { siding: new Mesher(), brick: new Mesher(), store: new Mesher(), plain: new Mesher(p => [p[0] / 3 + p[2] / 5, p[1] / 3]), shingle: new Mesher(), flat: new Mesher(p => [p[0] / 8, p[2] / 8]) };
  BLD = W.b;
  for (let i = 0; i < W.b.length; i++) {
    const [k, h, roof, p0] = W.b[i];
    let p = p0; if (signedArea(p) > 0) { p = []; for (let j = p0.length - 2; j >= 0; j -= 2) p.push(p0[j], p0[j + 1]); W.b[i][3] = p; }
    gridAdd(BG, p, i);
    let cx = 0, cz = 0; for (let j = 0; j < p.length; j += 2) { cx += p[j]; cz += p[j + 1]; } cx /= p.length / 2; cz /= p.length / 2;
    const r = hash(cx, cz), r2 = hash(cz, cx);
    const ob = roof && p.length <= 40 ? obb(p) : null;
    const pitched = !!ob && (ob.a1 - ob.a0) < 40 && (ob.b1 - ob.b0) < 30;
    const span = pitched ? Math.min(ob.a1 - ob.a0, ob.b1 - ob.b0) : 0;
    const roofH = pitched ? Math.min(span * 0.42, 4.6) : 0;
    const wallH = pitched ? Math.max(2.7, h - roofH) : h;
    const brickHouse = k === 0 && r2 < 0.22;
    const wallMesh = k === 1 ? M.plain : k === 0 && !brickHouse ? M.siding : M.brick;
    const wc = k === 0 ? (brickHouse ? BRICKS[r * BRICKS.length | 0] : SIDING[r * SIDING.length | 0]) : k === 1 ? SIDING[r * 9 | 0].clone().multiplyScalar(0.95) : BRICKS[r * BRICKS.length | 0];
    const rc = ROOFS[r2 * ROOFS.length | 0];
    const storefront = k === 2 && h < 22 && h >= 6;
    const base = storefront ? 4.2 : 0;
    for (let j = 0; j < p.length; j += 2) {
      const n = (j + 2) % p.length, ax = p[j], az = p[j + 1], bx = p[n], bz = p[n + 1], L = Math.hypot(bx - ax, bz - az);
      const bays = Math.max(1, Math.round(L / 3.2)), floors = Math.max(1, Math.round((wallH - base) / 3.3));
      if (base) { const sb = Math.max(1, Math.round(L / 3.4)); M.store.tri([ax, 0, az], [bx, 0, bz], [bx, base, bz], wc, [0, 0], [sb, 0], [sb, 1]); M.store.tri([ax, 0, az], [bx, base, bz], [ax, base, az], wc, [0, 0], [sb, 1], [0, 1]); }
      const m = L < 1.6 ? M.plain : wallMesh;
      const u1 = m === M.plain ? L / 3 : bays, v0 = m === M.plain ? base / 3 : 0, v1 = m === M.plain ? wallH / 3 : floors;
      m.tri([ax, base, az], [bx, base, bz], [bx, wallH, bz], wc, [0, v0], [u1, v0], [u1, v1]);
      m.tri([ax, base, az], [bx, wallH, bz], [ax, wallH, az], wc, [0, v0], [u1, v1], [0, v1]);
    }
    if (!pitched) { flatPoly(M.flat, p, wallH, C("#FFFFFF").lerp(rc, 0.25)); continue; }
    flatPoly(M.plain, p, wallH, wc);
    const { ux, uz } = ob; let { a0, a1, b0, b1 } = ob; const o = 0.5; a0 -= o; a1 += o; b0 -= o; b1 += o;
    const alongA = (a1 - a0) >= (b1 - b0);
    const P = (a, b, y) => [a * ux - b * uz, y, a * uz + b * ux];
    const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, top = wallH + roofH, ctr = P(am, bm, wallH + roofH * 0.3), y = wallH - 0.15;
    const hip = roof === 2 || (roof === 1 && r > 0.62 && k === 0);
    // shingle uv: across the ridge = slope distance, along = ridge distance
    const ridge = alongA ? [ux, uz] : [-uz, ux];
    M.shingle.uvf = q => [(q[0] * ridge[0] + q[2] * ridge[1]) / 2.2, (q[1] + Math.abs(-q[0] * ridge[1] + q[2] * ridge[0] - (alongA ? bm : am) * 0)) / 1.4];
    const rf = (a, b, c, d) => { M.shingle.quadOut(a, b, c, d, rc, ctr); };
    const gable = (a, b, c) => (hip ? M.shingle : M.plain).triOut(a, b, c, hip ? rc : wc, ctr);
    if (alongA) {
      const ins = hip ? Math.min((b1 - b0) / 2, (a1 - a0) / 2 - 0.3) : 0, r1 = P(a0 + ins, bm, top), r2p = P(a1 - ins, bm, top);
      rf(P(a0, b0, y), P(a1, b0, y), r2p, r1); rf(P(a1, b1, y), P(a0, b1, y), r1, r2p);
      gable(P(a0, b1, y), P(a0, b0, y), r1); gable(P(a1, b0, y), P(a1, b1, y), r2p);
    } else {
      const ins = hip ? Math.min((a1 - a0) / 2, (b1 - b0) / 2 - 0.3) : 0, r1 = P(am, b0 + ins, top), r2p = P(am, b1 - ins, top);
      rf(P(a0, b0, y), P(a0, b1, y), r2p, r1); rf(P(a1, b1, y), P(a1, b0, y), r1, r2p);
      gable(P(a1, b0, y), P(a0, b0, y), r1); gable(P(a0, b1, y), P(a1, b1, y), r2p);
    }
    if (k === 0 && r < 0.45 && span > 6) { // brick chimney
      const ca = a0 + (a1 - a0) * (alongA ? 0.22 : 0.5), cb = b0 + (b1 - b0) * (alongA ? 0.5 : 0.22), s = 0.55, ch = BRICKS[r2 * BRICKS.length | 0];
      const q = [P(ca - s, cb - s, 0), P(ca + s, cb - s, 0), P(ca + s, cb + s, 0), P(ca - s, cb + s, 0)], cc = P(ca, cb, top);
      for (let e = 0; e < 4; e++) { const A = q[e], B = q[(e + 1) % 4]; M.plain.quadOut([A[0], wallH, A[2]], [B[0], wallH, B[2]], [B[0], top + 1.1, B[2]], [A[0], top + 1.1, A[2]], ch, cc); }
    }
    if (i % 1500 === 0) { progress(30 + 35 * i / W.b.length, "Raising " + W.b.length.toLocaleString() + " buildings"); await wait(); }
  }
  BMESH = [M.siding.build(std(T.siding), true), M.brick.build(std(T.brick), true), M.store.build(std(T.store), true),
    M.plain.build(std(T.plain), true), M.shingle.build(std(T.shingle), true), M.flat.build(std(T.flat), true)];
  scene.add(...BMESH);
  progress(66, "Paving the streets"); await wait();

  // ground and everything flat on it, textured in world space
  T.ground.repeat.set(900, 900);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: "#6A8448", map: T.ground, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const RM = new Mesher(p => [p[0] / 6, p[2] / 6]);
  const GREEN = [C("#6E9A4C"), C("#4A7034"), C("#6C8C52"), C("#5FA04E")];
  for (const [gk, p] of W.g) flatPoly(RM, p, 0.04, GREEN[gk] || GREEN[0]);
  LOTS = W.pk; W.pk.forEach((p, i) => { gridAdd(PG, p, i); flatPoly(RM, p, 0.07, C("#6B6D70")); });
  const WATER = C("#4F7889");
  for (const p of W.w) flatPoly(RM, p, 0.1, WATER);
  const WIDTH = [13, 10, 7.4, 4.4, 1.8], ROADC = [C("#4A4B4F"), C("#4E4F53"), C("#55565A"), C("#5E5F62"), C("#CFC8B8")], WALK = C("#CBC5B6"), DASH = C("#F0C24E"), CURB = C("#D8D3C8");
  const ribbon = (pts, w, y, col) => {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.01) continue;
      const nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2;
      RM.triUp([ax + nx, y, az + nz], [bx + nx, y, bz + nz], [bx - nx, y, bz - nz], col); RM.triUp([ax + nx, y, az + nz], [bx - nx, y, bz - nz], [ax - nx, y, az - nz], col);
    }
  };
  const disc = (x, z, r, y, col, n = 8) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; RM.triUp([x, y, z], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(b) * r, y, z + Math.sin(b) * r], col); } };
  const offsetLine = (pts, d) => { const out = []; for (let i = 0; i < pts.length; i += 2) { const pi = Math.max(0, i - 2), ni = Math.min(pts.length - 2, i + 2), dx = pts[ni] - pts[pi], dz = pts[ni + 1] - pts[pi + 1], L = Math.hypot(dx, dz) || 1; out.push(pts[i] - dz / L * d, pts[i + 1] + dx / L * d); } return out; };
  for (const pl of W.wl) ribbon(pl[1], pl[0], 0.1, WATER);
  for (const pl of W.rl) { ribbon(pl, 3.4, 0.09, C("#6B5E55")); ribbon(offsetLine(pl, 0.75), 0.18, 0.12, C("#A4A4AA")); ribbon(offsetLine(pl, -0.75), 0.18, 0.12, C("#A4A4AA")); }
  for (const [c, , pts] of W.r) if (c <= 2) { const off = WIDTH[c] / 2 + 2.3; ribbon(offsetLine(pts, off), 1.7, 0.12, WALK); ribbon(offsetLine(pts, -off), 1.7, 0.12, WALK); ribbon(offsetLine(pts, WIDTH[c] / 2 + 0.15), 0.3, 0.17, CURB); ribbon(offsetLine(pts, -WIDTH[c] / 2 - 0.15), 0.3, 0.17, CURB); }
  for (const [c, ni, pts] of W.r) {
    const w = WIDTH[c], y = c === 4 ? 0.13 : 0.15 + (4 - c) * 0.012;
    ribbon(pts, w, y, ROADC[c]);
    if (c <= 2) for (let i = 0; i < pts.length; i += 2) disc(pts[i], pts[i + 1], w / 2, y, ROADC[c], 6);
    if (c <= 1) { let acc = 0; for (let i = 0; i + 3 < pts.length; i += 2) { const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3], L = Math.hypot(bx - ax, bz - az); for (let s = (9 - acc % 9) % 9; s + 3 <= L; s += 9) { const t0 = s / L, t1 = (s + 3) / L; ribbon([ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1], 0.22, y + 0.03, DASH); } acc += L; } }
    for (let i = 0; i + 3 < pts.length; i += 2) { const s = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3], w / 2, ni, c]; SEG.push(s); gridAdd(RG, s.slice(0, 4), SEG.length - 1, w); }
  }
  const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.ground, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  scene.add(RM.build(flatMat, false));
  progress(78, "Planting trees"); await wait();
  plantTrees(W);
}

function plantTrees(W) {
  const pts = W.t.slice();
  const near = (x, z, pad) => { const n = nearestRoad(x, z); return n && n.d < n.s[4] + pad; };
  for (const [c, , p] of W.r) {
    if (c < 1 || c > 2) continue;
    const off = (c === 1 ? 5 : 3.7) + 4.6;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
      const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let s = 6; s < L - 4; s += 11) for (const side of [1, -1]) {
        const j = hash(ax + s, az - s * side); if (j < 0.2) continue;
        const x = ax + (bx - ax) * s / L + nx * side * (off + j * 2), z = az + (bz - az) * s / L + nz * side * (off + j * 2);
        if (!blocked(x, z) && !blocked(x + 2.5, z) && !blocked(x - 2.5, z) && !near(x, z, 1.5)) pts.push(x, z);
      }
    }
  }
  for (const [gk, p] of W.g) {
    if (gk === 3) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
    const step = gk === 1 ? 8 : 20;
    for (let x = x0; x < x1; x += step) for (let z = z0; z < z1; z += step) { const jx = x + (hash(x, z) - .5) * step, jz = z + (hash(z, x) - .5) * step; if (hash(jx, jz) < (gk === 1 ? .12 : .5)) continue; if (pip(jx, jz, p) && !blocked(jx, jz) && !near(jx, jz, 2)) pts.push(jx, jz); }
  }
  for (let x = -1800; x < 1800; x += 24) for (let z = -1800; z < 1800; z += 24) {
    const jx = x + hash(x, z) * 18, jz = z + hash(z, x) * 18;
    if (hash(jx * 3, jz) < 0.4) continue;
    const L = BG.get(key(jx, jz)); if (!L || L.some(i => BLD[i][0] === 2 && BLD[i][1] > 9)) continue;
    if (!blocked(jx, jz) && !blocked(jx + 3, jz) && !blocked(jx, jz + 3) && !blocked(jx - 3, jz) && !blocked(jx, jz - 3) && !near(jx, jz, 3)) pts.push(jx, jz);
  }
  const max = LOWPOWER ? 9000 : 20000, n = Math.min(pts.length / 2, max), every = (pts.length / 2) / n;
  // a fuller crown: three overlapping lumpy spheres
  const parts = [[0, 0, 0, 1], [0.55, -0.25, 0.2, 0.72], [-0.45, -0.2, -0.3, 0.7], [0.1, 0.45, -0.1, 0.62]].map(([x, y, z, s]) => { const g = new THREE.IcosahedronGeometry(s, 2); const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const f = 1 + (hash(a.getX(i) * 9 + x, a.getZ(i) * 9 + y) - .5) * .22; a.setXYZ(i, a.getX(i) * f + x, a.getY(i) * f + y, a.getZ(i) * f + z); } return a.array; });
  const all = new Float32Array(parts.reduce((s, a) => s + a.length, 0)); let off = 0; for (const a of parts) { all.set(a, off); off += a.length; }
  const crownG = new THREE.BufferGeometry(); crownG.setAttribute("position", new THREE.BufferAttribute(all, 3)); crownG.computeVertexNormals();
  const trunkG = new THREE.CylinderGeometry(0.17, 0.3, 1, 6); trunkG.translate(0, 0.5, 0);
  const crown = new THREE.InstancedMesh(crownG, new THREE.MeshStandardMaterial({ roughness: 0.95 }), n);
  const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: "#4E3B2E", roughness: 1 }), n);
  const Mx = new THREE.Matrix4(), q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const LEAF = ["#4C6E2F", "#587C34", "#3F6229", "#668A3E", "#4F7330", "#5B7A3A", "#B8742E", "#A65530", "#C9962F"].map(C);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(i * every) * 2, x = pts[k], z = pts[k + 1], r = hash(x, z), big = 2.4 + r * 2.8, th = 2.3 + r * 2.4;
    q.setFromAxisAngle(up, r * 6.28);
    Mx.compose(P.set(x, th + big * 0.7, z), q, S.set(big, big * (0.9 + hash(z, x) * 0.35), big)); crown.setMatrixAt(i, Mx);
    Mx.compose(P.set(x, 0, z), q, S.set(1, th + big * 0.3, 1)); trunk.setMatrixAt(i, Mx);
    const leaf = LEAF[r < 0.88 ? Math.floor(hash(x * 2, z) * 6) : 6 + Math.floor(hash(z, x * 2) * 3)].clone(); leaf.offsetHSL(0, 0, (hash(x, z * 3) - .5) * .07); crown.setColorAt(i, leaf);
  }
  crown.castShadow = trunk.castShadow = true; crown.receiveShadow = true; scene.add(crown, trunk);
}

/* ---------------- sites ---------------- */
let SITES = [], MARK = [];
const houseShape = new THREE.Shape([[-3, 0], [3, 0], [3, 4.2], [0, 7.4], [-3, 4.2]].map(([x, y]) => new THREE.Vector2(x, y)));
houseShape.holes.push(new THREE.Path([[-0.9, 0], [0.9, 0], [0.9, 2.6], [-0.9, 2.6]].map(([x, y]) => new THREE.Vector2(x, y))));
const markG = new THREE.ExtrudeGeometry(houseShape, { depth: 0.8, bevelEnabled: true, bevelSize: 0.2, bevelThickness: 0.2, bevelSegments: 2 }); markG.translate(0, 0, -0.4);
const beamG = new THREE.CylinderGeometry(1.6, 1.6, 120, 12, 1, true); beamG.translate(0, 60, 0);
const GLOW = tex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(.35, "rgba(255,255,255,.35)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, false);
const siteColor = s => s.lost ? "#FF6B4A" : isFound(s.id) ? "#F0C36A" : isScouted(s.id) ? "#9EF0B8" : "#DCE6F2";
function buildSites(list) {
  SITES = list.map(s => { const [x, z] = toXZ(s.lat, s.lon); return { ...s, x, z }; });
  for (const s of SITES) {
    const g = new THREE.Group(); g.position.set(s.x, 0, s.z);
    const lift = new THREE.Group(); g.add(lift);
    const house = new THREE.Mesh(markG, new THREE.MeshBasicMaterial({ color: siteColor(s), fog: false, transparent: true, opacity: 0.92 })); lift.add(house);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: siteColor(s), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0.55 })); glow.scale.set(20, 20, 1); glow.position.y = 3.7; lift.add(glow);
    const beam = new THREE.Mesh(beamG, new THREE.MeshBasicMaterial({ color: siteColor(s), transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); g.add(beam);
    const hit = new THREE.Mesh(new THREE.SphereGeometry(9, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 3.7; lift.add(hit); hit.userData.site = s;
    scene.add(g); const m = { s, g, lift, house, glow, beam, hit }; MARK.push(m); s.m = m;
    const tg = document.createElement("div"); $("#labels").append(tg); s.tag = tg; tg.hidden = true;
    paintSite(s);
  }
}
function paintSite(s) {
  const c = new THREE.Color(siteColor(s)); s.m.house.material.color = c; s.m.glow.material.color = c; s.m.beam.material.color = c;
  s.tag.className = "tag " + (isFound(s.id) ? "f" : isScouted(s.id) ? "s" : "u"); s.tag.textContent = isScouted(s.id) ? s.name : "Unknown site";
}
function scout(s) {
  if (isScouted(s.id)) return openCard(s);
  const before = finds();
  SCOUTED[s.id] = Date.now(); store.set("bville3d-scouted", SCOUTED); paintSite(s); refreshMe(); SND.scout();
  openCard(s, true);
  const after = finds();
  for (const m of ["cart", "drone", "gt"]) if (before < UNLOCK[m] && after >= UNLOCK[m]) setTimeout(() => { SND.unlock(); toast(`Unlocked: ${MODES[m].label}. Tap ${MODES[m].label} to try it.`); }, 900);
}

/* ---------------- sound: warm, soft, never beepy ---------------- */
const SND = {
  on: store.get("bville3d-sound", true), ctx: null, out: null, verb: null, eng: null,
  init() {
    if (this.ctx || !this.on) return;
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)(); this.ctx = A;
      this.out = A.createGain(); this.out.gain.value = 0.55; this.out.connect(A.destination);
      // a small, soft room so notes bloom instead of click
      const len = A.sampleRate * 1.6, ir = A.createBuffer(2, len, A.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      this.verb = A.createConvolver(); this.verb.buffer = ir; const vg = A.createGain(); vg.gain.value = 0.32; this.verb.connect(vg); vg.connect(this.out);
    } catch (e) { this.ctx = null; }
  },
  // a mallet-like note: sine body + quiet octave, gentle attack, long natural decay, rolled-off highs
  note(f, at = 0, dur = 1.4, vol = 0.22) {
    const A = this.ctx; if (!A || !this.on) return; const t = A.currentTime + at;
    const lp = A.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.Q.value = 0.3;
    const g = A.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [mult, lvl, type] of [[1, 1, "sine"], [2, 0.18, "sine"], [3.01, 0.05, "triangle"]]) { const o = A.createOscillator(); o.type = type; o.frequency.value = f * mult; const og = A.createGain(); og.gain.value = lvl; o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.05); }
    lp.connect(g); g.connect(this.out); g.connect(this.verb);
  },
  scout() { this.note(659.3, 0, 1.6, 0.2); this.note(987.8, 0.12, 2.0, 0.16); },
  tip() { this.note(784, 0, 0.9, 0.08); },
  tap() { this.note(523.3, 0, 0.45, 0.07); },
  unlock() { [523.3, 659.3, 784, 1046.5].forEach((f, i) => this.note(f, i * 0.09, 1.8, 0.15)); },
  ticket() { this.note(440, 0, 1.6, 0.18); this.note(349.2, 0.22, 2.2, 0.18); },
  engine(speed) { // a low, filtered purr that follows the GT's speed
    const A = this.ctx; if (!A) return;
    if (!this.eng) { const o = A.createOscillator(), o2 = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain(); o.type = "sawtooth"; o2.type = "triangle"; f.type = "lowpass"; f.frequency.value = 260; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(this.out); o.start(); o2.start(); this.eng = { o, o2, f, g }; }
    const e = this.eng, t = A.currentTime, on = this.on && speed !== null;
    e.o.frequency.setTargetAtTime(38 + Math.abs(speed || 0) * 2.2, t, 0.15); e.o2.frequency.setTargetAtTime(19 + Math.abs(speed || 0) * 1.1, t, 0.15);
    e.f.frequency.setTargetAtTime(200 + Math.abs(speed || 0) * 14, t, 0.2); e.g.gain.setTargetAtTime(on ? 0.035 + Math.min(0.05, Math.abs(speed || 0) / 700) : 0, t, 0.25);
  },
  toggle() { this.on = !this.on; store.set("bville3d-sound", this.on); if (this.on) { this.init(); this.ctx && this.ctx.resume(); this.tap(); } else if (this.eng) this.eng.g.gain.value = 0; paintSound(); },
};
const wake = () => { SND.init(); SND.ctx && SND.ctx.state === "suspended" && SND.ctx.resume(); };
addEventListener("pointerdown", wake, { passive: true }); addEventListener("keydown", wake);
function paintSound() { const b = $("#sndbtn"); if (!b) return; b.setAttribute("aria-pressed", String(!SND.on)); b.setAttribute("aria-label", SND.on ? "Mute sound" : "Turn sound on"); b.innerHTML = SND.on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 10l4 4M21 10l-4 4"/></svg>'; }

/* ---------------- explorer + vehicles ---------------- */
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
function part(parent, g, m, x, y, z) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; }
const me = new THREE.Group(); scene.add(me);
const person = new THREE.Group(); me.add(person);
const legs = [];
{ // modern explorer: cream hoodie, dark jeans, white sneakers, sunglasses
  const jean = std("#2B3A55"), hood = std("#E9DFCD"), skin = std("#D9A887"), sneaker = std("#F4F4F2");
  for (const x of [-0.13, 0.13]) { const leg = new THREE.Group(); leg.position.set(x, 0.86, 0); person.add(leg); part(leg, new THREE.CylinderGeometry(0.12, 0.11, 0.84, 8), jean, 0, -0.42, 0); part(leg, new THREE.BoxGeometry(0.17, 0.1, 0.3), sneaker, 0, -0.82, 0.05); legs.push(leg); }
  part(person, new THREE.CapsuleGeometry(0.27, 0.42, 4, 10), hood, 0, 1.2, 0);
  for (const x of [-0.33, 0.33]) part(person, new THREE.CapsuleGeometry(0.08, 0.45, 4, 8), hood, x, 1.18, 0);
  part(person, new THREE.SphereGeometry(0.17, 14, 12), skin, 0, 1.72, 0);
  part(person, new THREE.SphereGeometry(0.175, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std("#2A2018"), 0, 1.74, -0.01);
  part(person, new THREE.BoxGeometry(0.26, 0.06, 0.04), std("#111", { roughness: 0.2, metalness: 0.4 }), 0, 1.73, 0.16);
  part(person, new THREE.BoxGeometry(0.26, 0.32, 0.1), std("#C9A27A"), 0.2, 1.05, -0.2);
}
function wheel(parent, r, w, x, y, z) { const g = new THREE.CylinderGeometry(r, r, w, 16); g.rotateZ(Math.PI / 2); return part(parent, g, std("#151515", { roughness: 0.9 }), x, y, z); }
const cart = new THREE.Group(); me.add(cart);
{
  const white = std("#F2F1EC"), seat = std("#6B4A35"), dark = std("#222");
  part(cart, new THREE.BoxGeometry(1.3, 0.35, 2.4), white, 0, 0.45, 0);
  part(cart, new THREE.BoxGeometry(1.3, 0.5, 0.5), white, 0, 0.8, 0.95);
  part(cart, new THREE.BoxGeometry(1.1, 0.18, 0.6), seat, 0, 0.75, -0.25);
  part(cart, new THREE.BoxGeometry(1.1, 0.5, 0.12), seat, 0, 1.05, -0.55);
  for (const [x, z] of [[-0.6, 0.9], [0.6, 0.9], [-0.6, -0.75], [0.6, -0.75]]) part(cart, new THREE.CylinderGeometry(0.035, 0.035, 1.35, 6), dark, x, 1.5, z);
  part(cart, new THREE.BoxGeometry(1.45, 0.08, 1.95), white, 0, 2.2, 0.08);
  part(cart, new THREE.BoxGeometry(0.4, 0.06, 0.4), dark, 0.25, 1.15, 0.55).rotation.x = -0.6;
  for (const [x, z] of [[-0.62, 0.8], [0.62, 0.8], [-0.62, -0.8], [0.62, -0.8]]) wheel(cart, 0.27, 0.2, x, 0.27, z);
}
const drone = new THREE.Group(); me.add(drone);
const rotors = [];
{
  const body = std("#EDEDED", { roughness: 0.4 }), dark = std("#1B1B1B", { roughness: 0.5 });
  part(drone, new THREE.BoxGeometry(0.55, 0.16, 0.75), body, 0, 0, 0);
  part(drone, new THREE.SphereGeometry(0.11, 12, 10), dark, 0, -0.1, 0.36);
  for (const [x, z] of [[-0.6, 0.6], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6]]) {
    const arm = part(drone, new THREE.BoxGeometry(0.06, 0.05, 0.85), body, x / 2, 0.02, z / 2); arm.rotation.y = Math.atan2(x, z);
    part(drone, new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), dark, x, 0.08, z);
    const r = part(drone, new THREE.BoxGeometry(0.62, 0.01, 0.06), dark, x, 0.15, z); rotors.push(r);
  }
  part(drone, new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: "#FF453A" }), -0.25, 0.02, -0.38);
  part(drone, new THREE.SphereGeometry(0.03, 6, 6), new THREE.MeshBasicMaterial({ color: "#30D158" }), 0.25, 0.02, -0.38);
  drone.scale.setScalar(1.6);
}
function makeGT() { // the Woodward GT: our own low supercar (not any real brand's design)
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color: "#C8141F", roughness: 0.32, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.12 });
  const glass = std("#0E1218", { roughness: 0.08, metalness: 0.6 }), dark = std("#121212");
  const side = new THREE.Shape(); // side profile: z = forward
  [[-2.25, 0.32], [-2.3, 0.75], [-1.6, 0.95], [-0.7, 1.22], [0.35, 1.2], [1.25, 0.86], [2.25, 0.62], [2.3, 0.32]].forEach(([z, y], i) => i ? side.lineTo(z, y) : side.moveTo(z, y));
  const bodyG = new THREE.ExtrudeGeometry(side, { depth: 1.9, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 3 });
  bodyG.rotateY(-Math.PI / 2); bodyG.translate(0.95, 0, 0);
  const body = new THREE.Mesh(bodyG, paint); body.castShadow = true; g.add(body);
  const cab = new THREE.Shape(); [[-0.75, 1.15], [-0.35, 1.5], [0.45, 1.5], [1.05, 1.1]].forEach(([z, y], i) => i ? cab.lineTo(z, y) : cab.moveTo(z, y));
  const cabG = new THREE.ExtrudeGeometry(cab, { depth: 1.5, bevelEnabled: false }); cabG.rotateY(-Math.PI / 2); cabG.translate(0.75, 0, 0);
  const c = new THREE.Mesh(cabG, glass); c.castShadow = true; g.add(c);
  for (const [x, z] of [[-0.95, 1.4], [0.95, 1.4], [-0.95, -1.45], [0.95, -1.45]]) { wheel(g, 0.36, 0.32, x, 0.36, z); part(g, (() => { const q = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 10); q.rotateZ(Math.PI / 2); return q; })(), std("#9A9A9A", { metalness: 0.9, roughness: 0.3 }), x, 0.36, z); }
  for (const x of [-0.65, 0.65]) { part(g, new THREE.BoxGeometry(0.45, 0.06, 0.05), new THREE.MeshBasicMaterial({ color: "#FFFFFF" }), x, 0.68, 2.31); part(g, new THREE.BoxGeometry(0.55, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: "#FF2A2A" }), x, 0.72, -2.3); }
  part(g, new THREE.BoxGeometry(1.7, 0.05, 0.3), dark, 0, 1.0, -2.15);
  return g;
}
const gt = makeGT(); me.add(gt);
const parkedGT = makeGT(); scene.add(parkedGT); parkedGT.visible = false;

const MODES = {
  walk: { label: "Walk", speed: 4.4, fast: 8.5, dist: 6.5, h: 2.1, icon: '<circle cx="13" cy="4" r="2"/><path d="M9 21l2-6 3 3v5M8 12l3-4 4 2 3 3M11 15l-1-4"/>' },
  cart: { label: "Cart", speed: 7, fast: 10, dist: 8, h: 2.8, icon: '<path d="M4 15h14l-2-6H7z"/><path d="M6 9V5h11v4"/><circle cx="7" cy="17" r="2"/><circle cx="16" cy="17" r="2"/>' },
  drone: { label: "Drone", speed: 22, fast: 48, dist: 14, h: 4, icon: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M7 8l3 3M17 8l-3 3M7 16l3-3M17 16l-3-3"/><rect x="10" y="10" width="4" height="4" rx="1"/>' },
  gt: { label: "GT", speed: 20, fast: 34, dist: 9.5, h: 2.6, icon: '<path d="M3 15l2-4 5-2h6l4 3 1 3z"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/>' },
};
const LOCK = '<svg class="lk" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1v11H6V10zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>';
function paintModes() {
  $("#modes").innerHTML = Object.entries(MODES).map(([k, m], i) => `<button type="button" data-mode="${k}" aria-pressed="${mode === k}" class="${unlocked(k) ? "" : "locked"}" title="${m.label} (${i + 1})${unlocked(k) ? "" : " · unlocks at " + UNLOCK[k] + " finds"}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${m.icon}</svg><span>${m.label}</span>${unlocked(k) ? "" : LOCK}</button>`).join("");
  document.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => tryMode(b.dataset.mode));
}

/* ---------------- movement ---------------- */
let mode = "walk", px = 0, pz = 0, py = 0, alt = 60, heading = 0, yaw = Math.PI, pitch = 0.18, vel = 0, t0 = performance.now(), bob = 0, lastLook = 0;
let mapView = false, zoom = 1, mapH = 1100; const mapC = { x: 0, z: 0 };
const keys = new Set(), joy = { x: 0, y: 0 }; let rise = 0;
function tryMode(m) {
  if (m === mode) return;
  if (!unlocked(m)) return toast(`${MODES[m].label} unlocks at ${UNLOCK[m]} finds. You have ${finds()}. Scout sites on foot to get there.`);
  if (m === "gt" && CAR) { // the car is parked somewhere: walk back to it
    const d = Math.hypot(CAR.x - px, CAR.z - pz);
    if (d > 14) return toast(`Your GT is parked ${CAR.street ? "on " + CAR.street : "nearby"}, ${fmtDist(d)} away. Walk back to it.`);
    px = CAR.x; pz = CAR.z; heading = CAR.h; CAR = null; store.set("bville3d-car", null); parkedGT.visible = false; m = "gt!";
  }
  const fromCar = m === "gt!"; if (fromCar) m = "gt";
  const from = mode;
  if (from === "gt" && m !== "gt") { if (!park()) return; }
  if (from === "drone") { const s = freeSpot(px, pz, true); px = s[0]; pz = s[1]; }
  if (m === "gt" && !fromCar && from !== "gt") { const s = roadSpot(px, pz); px = s[0]; pz = s[1]; }
  if ((m === "walk" || m === "cart") && blocked(px, pz)) [px, pz] = freeSpot(px, pz);
  mode = m; vel = 0; SND.tap(); if (m === "drone") alt = Math.max(alt, 45);
  person.visible = m === "walk" || m === "cart"; cart.visible = m === "cart"; drone.visible = m === "drone"; gt.visible = m === "gt";
  person.position.set(m === "cart" ? -0.28 : 0, m === "cart" ? 0.22 : 0, m === "cart" ? -0.25 : 0); person.scale.setScalar(m === "cart" ? 0.92 : 1);
  legs.forEach(l => l.rotation.x = m === "cart" ? -1.35 : 0);
  $("#updown").hidden = !(TOUCH && m === "drone");
  paintModes(); if (mapView) toggleMap(false);
  tipFor("mode-" + m);
}
function roadSpot(x, z) { for (let r = 0; r <= 120; r += 3) for (let a = 0; a < 16; a++) { const qx = x + Math.cos(a / 8 * Math.PI) * r, qz = z + Math.sin(a / 8 * Math.PI) * r; if (!blocked(qx, qz) && onRoad(qx, qz, -1)) return [qx, qz]; } return [x, z]; }
const gtCanBe = (x, z) => !blocked(x, z) && (onRoad(x, z, 0.8) || inLot(x, z));
// parking: lots and decks are free, side streets are fine, anything else earns a ticket
function park() {
  const n = nearestRoad(px, pz), street = n && named(n.s) ? NAMES[n.s[5]] : "";
  CAR = { x: px, z: pz, h: heading, street }; store.set("bville3d-car", CAR);
  parkedGT.position.set(px, 0, pz); parkedGT.rotation.y = heading; parkedGT.visible = true;
  for (const sd of [1, -1]) { const ox = px + Math.cos(heading) * 2.4 * sd, oz = pz - Math.sin(heading) * 2.4 * sd; if (!blocked(ox, oz)) { px = ox; pz = oz; break; } } // step out beside the car
  if (inLot(px, pz)) { toast("Parked in the lot. Free for 2 hours."); return true; }
  if (n && n.d < n.s[4] + 0.8 && n.s[6] === 2) { toast(`Parked on ${street || "a side street"}. Legal, nice.`); return true; }
  const why = n && n.d < n.s[4] + 0.8 ? (n.s[6] <= 1 ? `No parking on ${street || "a main road"}` : "Blocking an alley or driveway") : "Parked on the grass";
  TICKETS++; store.set("bville3d-tickets", TICKETS); SND.ticket(); ticket(why, street); return true;
}
function ticket(why, street) {
  const no = "BV-" + String(Date.now()).slice(-6), t = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  sheet(`<div class="ticket" role="dialog" aria-modal="true" aria-label="Parking ticket">
    <div class="h"><span>CITY OF bVILLE · PARKING</span><span>${no}</span></div>
    <h3>${esc(why)}</h3>
    <dl><dt>Vehicle</dt><dd>Woodward GT, red</dd><dt>Location</dt><dd>${esc(street || "Birmingham")}</dd><dt>Time</dt><dd>${t}</dd><dt>Driver</dt><dd>@${esc(HANDLE)}</dd><dt>Tickets</dt><dd>${TICKETS} so far</dd></dl>
    <div style="display:flex;justify-content:space-between;align-items:baseline"><span>FINE</span><span class="fine">45 Marthas</span></div>
    <p style="font-size:11px;margin:8px 0 0">Tip: the downtown decks and lots are free in bVille. Park once, then walk.</p>
    <div class="row"><button class="btn w" type="button" id="tshare">Share the shame</button><button class="btn" type="button" id="tok">Pay later</button></div></div>`, true);
  $("#tok").onclick = closeSheet; $("#tok").focus();
  $("#tshare").onclick = () => share(`I just got a parking ticket in bVille: "${why}" 🚗 Birmingham in 3D →`);
}
addEventListener("keydown", e => {
  if (e.key === "Escape") { closeSheet(); return; }
  if (!$("#sheet").hidden) return;
  const k = e.key.toLowerCase(); keys.add(k);
  if (k === "1") tryMode("walk"); else if (k === "2") tryMode("cart"); else if (k === "3") tryMode("drone"); else if (k === "4") tryMode("gt");
  else if (k === "m") toggleMap(); else if (k === "e" || k === "enter") $("#action").hidden || $("#action").click();
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
});
addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());

let drag = null;
canvas.addEventListener("pointerdown", e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (mapView) { const s = mapH / 650, c = Math.cos(yaw), n = Math.sin(yaw); mapC.x -= s * (dx * c + dy * n); mapC.z += s * (dx * n - dy * c); return; }
  yaw -= dx * 0.006; pitch = Math.max(-0.15, Math.min(1.25, pitch + dy * 0.004)); lastLook = performance.now();
});
canvas.addEventListener("pointerup", e => { if (!drag || drag.id !== e.pointerId) return; if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8 && performance.now() - drag.t < 500) pick(e.clientX, e.clientY); drag = null; });
canvas.addEventListener("wheel", e => { e.preventDefault(); if (mapView) mapH = Math.max(250, Math.min(2600, mapH * (1 + e.deltaY * 0.001))); else zoom = Math.max(0.5, Math.min(2.5, zoom * (1 + e.deltaY * 0.001))); }, { passive: false });
const ray = new THREE.Raycaster();
function pick(cx, cy) {
  ray.setFromCamera(new THREE.Vector2(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1), camera);
  if (DAILY.active && !DAILY.done) { const h = ray.intersectObjects(BMESH, false); if (h.length) { const p = h[0].point.clone().addScaledVector(ray.ray.direction, 0.4); const b = buildingAt(p.x, p.z); if (b >= 0) return dailyGuess(b); } return toast("Tap a building to guess it."); }
  const h = ray.intersectObjects(MARK.map(m => m.hit), false); if (h.length) openCard(h[0].object.userData.site);
}
if (TOUCH) {
  const st = $("#stick"), knob = st.firstElementChild; st.hidden = false; let sid = null;
  const set = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)`; };
  st.addEventListener("pointerdown", e => { sid = e.pointerId; st.setPointerCapture(sid); set(e); });
  st.addEventListener("pointermove", e => { if (e.pointerId === sid) set(e); });
  const end = e => { if (e.pointerId !== sid) return; sid = null; joy.x = joy.y = 0; knob.style.transform = ""; }; st.addEventListener("pointerup", end); st.addEventListener("pointercancel", end);
  for (const [id, v] of [["#up", 1], ["#dn", -1]]) { const b = $(id); b.addEventListener("pointerdown", e => { rise = v; b.setPointerCapture(e.pointerId); }); b.addEventListener("pointerup", () => rise = 0); b.addEventListener("pointercancel", () => rise = 0); }
} else $("#keys").hidden = false;
function toggleMap(on = !mapView) { mapView = on; $("#mapbtn").setAttribute("aria-pressed", on); $("#stick").hidden = !TOUCH || on; if (on) { mapC.x = px; mapC.z = pz; } MARK.forEach(m => m.lift.scale.setScalar(on ? 5 : 1)); }
$("#mapbtn").onclick = () => toggleMap();

function step(dt) {
  const M = MODES[mode];
  let fx = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0) + joy.x, fz = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - joy.y;
  if (keys.has("arrowleft")) yaw += dt * 1.8; if (keys.has("arrowright")) yaw -= dt * 1.8;
  const L = Math.min(1, Math.hypot(fx, fz)); if (mapView) fx = fz = 0;
  const fast = keys.has("shift") || Math.hypot(joy.x, joy.y) > 0.92;
  const vehicle = mode === "cart" || mode === "gt";
  let mvx = 0, mvz = 0;
  if (vehicle) { // car controls: throttle and steering
    const target = fz * (fast ? M.fast : M.speed) * (fz < 0 ? 0.4 : 1);
    vel += (target - vel) * Math.min(1, dt * (Math.abs(target) > Math.abs(vel) ? 1.6 : 3));
    heading -= fx * dt * (mode === "gt" ? 1.5 : 1.9) * Math.max(-1, Math.min(1, vel / 4));
    mvx = Math.sin(heading) * vel * dt; mvz = Math.cos(heading) * vel * dt;
    if (performance.now() - lastLook > 1500) { let d = heading + Math.PI - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, dt * 2.5); }
  } else {
    const target = L * (fast ? M.fast : M.speed);
    vel += (target - vel) * Math.min(1, dt * (mode === "drone" ? 2 : 6));
    if (L > 0.05) {
      const sx = Math.sin(yaw), cz = Math.cos(yaw), n = Math.hypot(fx, fz);
      const dx = (-sx * fz + cz * fx) / n, dz = (-cz * fz - sx * fx) / n;
      let d = Math.atan2(dx, dz) - heading; d = Math.atan2(Math.sin(d), Math.cos(d)); heading += d * Math.min(1, dt * 10);
      mvx = dx * vel * dt; mvz = dz * vel * dt;
    }
  }
  if (mvx || mvz) {
    const ok = mode === "drone" ? () => true : mode === "gt" ? gtCanBe : (x, z) => !blocked(x, z);
    if (ok(px + mvx, pz + mvz)) { px += mvx; pz += mvz; } else if (ok(px + mvx, pz)) px += mvx; else if (ok(px, pz + mvz)) pz += mvz; else vel *= vehicle ? -0.25 : 0.3;
    bob += Math.abs(vel) * dt;
  }
  const lim = 2300; px = Math.max(-lim, Math.min(lim, px)); pz = Math.max(-lim, Math.min(lim, pz));
  if (mode === "drone") { const up = (keys.has(" ") ? 1 : 0) - (keys.has("c") || keys.has("q") ? 1 : 0) + rise; alt = Math.max(12, Math.min(380, alt + up * 26 * dt)); }
  const gy = mode === "drone" ? alt + Math.sin(performance.now() / 700) * 0.25 : 0;
  py += (gy - py) * Math.min(1, dt * (mode === "drone" ? 2 : 20));
  me.position.set(px, py, pz); me.rotation.y = heading;
  if (mode === "walk") { const s = Math.sin(bob * 2.6) * Math.min(1, vel / 3.5); legs[0].rotation.x = s * 0.6; legs[1].rotation.x = -s * 0.6; person.position.y = Math.abs(s) * 0.04; }
  if (mode === "drone") { rotors.forEach((r, i) => r.rotation.y += dt * (40 + i)); drone.rotation.x = Math.min(0.3, vel / 90); }
  if (mode === "gt") gt.rotation.z = Math.max(-0.05, Math.min(0.05, fx * 0.04 * Math.min(1, Math.abs(vel) / 10)));
}
const camPos = new THREE.Vector3(), look = new THREE.Vector3();
function placeCamera(dt) {
  const M = MODES[mode];
  if (mapView) { camPos.set(mapC.x + Math.sin(yaw) * mapH * .35, mapH, mapC.z + Math.cos(yaw) * mapH * .35); look.set(mapC.x, 0, mapC.z); camera.position.lerp(camPos, Math.min(1, dt * 4)); camera.lookAt(look); return; }
  const d = M.dist * zoom * (mode === "gt" ? 1 + Math.min(0.35, Math.abs(vel) / 90) : 1);
  camPos.set(px + Math.sin(yaw) * Math.cos(pitch) * d, py + M.h + Math.sin(pitch) * d, pz + Math.cos(yaw) * Math.cos(pitch) * d); camPos.y = Math.max(camPos.y, 1.2);
  if (mode !== "drone") for (let t = 0.35; t <= 1.001; t += 0.13) { const x = px + (camPos.x - px) * t, z = pz + (camPos.z - pz) * t; if (blocked(x, z)) { camPos.x = px + (camPos.x - px) * (t - .13); camPos.z = pz + (camPos.z - pz) * (t - .13); camPos.y = Math.max(camPos.y, py + M.h + 1.5); break; } }
  camera.position.lerp(camPos, Math.min(1, dt * 8));
  const ahead = mode === "drone" ? 0 : 6;
  look.set(px - Math.sin(yaw) * ahead, py + (mode === "drone" ? 0 : 1.9), pz - Math.cos(yaw) * ahead); camera.lookAt(look);
}

/* ---------------- HUD, tips, cards ---------------- */
const fmtDist = d => d < 160 ? Math.round(d * 3.28) + " ft" : (d / 1609).toFixed(2) + " mi";
function refreshMe() { const n = finds(); $("#handle").textContent = "@" + HANDLE; $("#title").textContent = `${n} / 78 · ${titleOf(n)}`; paintModes(); }
let hudT = 0, actionFor = null;
const v3 = new THREE.Vector3();
function hud(dt) {
  const lim = mapView ? 1e9 : mode === "drone" ? 900 : 260; let shown = 0;
  for (const m of MARK) {
    const s = m.s, d = mapView ? 0 : Math.hypot(s.x - px, s.z - pz), tg = s.tag;
    if (!m.g.visible || d > lim || shown > (mapView ? 80 : 10) || (mapView && !isScouted(s.id) && mapH > 500)) { tg.hidden = true; continue; }
    v3.set(s.x, (mapView ? 40 : 14) + 9 * m.lift.scale.y, s.z).project(camera);
    if (v3.z > 1 || Math.abs(v3.x) > 1.1 || Math.abs(v3.y) > 1.1) { tg.hidden = true; continue; }
    tg.hidden = false; shown++; tg.style.left = (v3.x + 1) / 2 * innerWidth + "px"; tg.style.top = (1 - v3.y) / 2 * innerHeight + "px"; tg.style.opacity = mapView ? 0.95 : Math.max(0.35, 1 - d / lim);
  }
  if (CAR && carTag) { v3.set(CAR.x, 3, CAR.z).project(camera); const vis = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 && mode !== "gt"; carTag.hidden = !vis; if (vis) { carTag.style.left = (v3.x + 1) / 2 * innerWidth + "px"; carTag.style.top = (1 - v3.y) / 2 * innerHeight + "px"; } } else if (carTag) carTag.hidden = true;
  hudT += dt; if (hudT < 0.25) return; hudT = 0;
  const r = nearestRoad(px, pz, named);
  if (mode === "drone") { $("#wherek").textContent = Math.round(alt * 3.28) + " FT OVER"; $("#where").textContent = r && r.d < 60 ? NAMES[r.s[5]] : "Birmingham"; }
  else { $("#wherek").textContent = r && r.d < 14 ? "ON" : "NEAR"; $("#where").textContent = r && r.d < 90 ? NAMES[r.s[5]] : "Birmingham"; }
  let best = null, bd = 1e9; for (const s of SITES) { if (isScouted(s.id)) continue; const d = Math.hypot(s.x - px, s.z - pz); if (d < bd) { bd = d; best = s; } }
  if (!best) { best = SITES[0]; bd = Math.hypot(best.x - px, best.z - pz); $("#seekt").textContent = "ALL 78 SCOUTED"; }
  $("#seek").dataset.id = best.id; $("#seekn").textContent = (isScouted(best.id) ? best.name : "Unknown site") + " · " + fmtDist(bd);
  $("#arrow").style.transform = `rotate(${-(Math.atan2(best.x - px, best.z - pz) - yaw + Math.PI)}rad)`;
  // what can you do right here?
  let at = null; for (const s of SITES) if (Math.hypot(s.x - px, s.z - pz) < 26) { at = s; break; }
  let act = null;
  if (DAILY.active && !DAILY.done) at = null;
  if (at && !mapView) {
    if (mode === "walk") act = isScouted(at.id) ? { k: "open" + at.id, tx: `${esc(at.name)}<small>You’ve scouted this one</small>`, go: "View", fn: () => openCard(at) } : { k: "scout" + at.id, tx: `You’re at an unknown site<small>Look closer to scout it</small>`, go: "Scout", fn: () => scout(at) };
    else if (mode === "drone") act = { k: "land" + at.id, tx: `A site is below you<small>Land and walk up to scout it</small>`, go: "Land", fn: () => tryMode("walk") };
    else act = { k: "out" + at.id, tx: `A site is right here<small>${mode === "gt" ? "Park and walk up to scout it" : "Hop out to scout it"}</small>`, go: mode === "gt" ? "Park" : "Hop out", fn: () => tryMode("walk") };
  } else if (mode === "walk" && CAR && Math.hypot(CAR.x - px, CAR.z - pz) < 10) act = { k: "car", tx: `Your Woodward GT<small>Parked ${CAR.street ? "on " + esc(CAR.street) : "here"}</small>`, go: "Drive", fn: () => tryMode("gt") };
  else if (mode === "gt" && Math.abs(vel) < 0.5) act = { k: "park", tx: `Stopped${inLot(px, pz) ? " in a lot" : ""}<small>Park here and walk</small>`, go: "Park", fn: () => tryMode("walk") };
  const A = $("#action");
  if (!act) { A.hidden = true; actionFor = null; }
  else if (actionFor !== act.k) { actionFor = act.k; A.hidden = false; $("#actiontx").innerHTML = act.tx; $("#actiongo").textContent = act.go; A.onclick = act.fn; if (act.k.startsWith("scout")) tipFor("scout"); }
}
let carTag = null;
$("#seek").onclick = () => { const s = SITES.find(x => x.id === $("#seek").dataset.id); if (s) openCard(s); };

function sheet(html, mid) { $("#sheetbody").innerHTML = html; $("#sheet").hidden = false; $("#sheet").classList.toggle("mid", !!mid); keys.clear(); }
function closeSheet() { $("#sheet").hidden = true; canvas.focus(); }
$("#sheet").addEventListener("pointerdown", e => { if (e.target === $("#sheet")) closeSheet(); });
function openCard(s, justScouted) {
  const f = isFound(s.id), sc = isScouted(s.id);
  sheet(`<article class="card" role="dialog" aria-modal="true" aria-label="${sc ? esc(s.name) : "Unknown site"}">
    <div class="ph">${sc && s.photo ? `<img src="img/${esc(s.photo)}.jpg" alt="${esc(s.name)}">` : `<div class="q">?</div>`}<span class="glass chip mono">${f ? "VERIFIED" : sc ? "SCOUTED IN 3D" : "NOT YET FOUND"}</span></div>
    <div class="k mono ${f ? "f" : sc ? "" : "u"}">${justScouted ? "JUST SCOUTED · " + finds() + " / 78 · " + titleOf(finds()).toUpperCase() : s.lost ? "LOST SITE" : f ? "VERIFIED IN PERSON" : sc ? "SCOUTED · VERIFY IT FOR FULL POINTS" : "UNKNOWN SITE"}</div>
    <h2>${sc ? esc(s.name) : "Unknown site"}</h2>
    ${sc ? `<p class="a">${s.year ? "Built " + esc(s.year) : ""}${s.lost ? " · demolished" : ""}</p>` : ""}
    ${s.clue ? `<p class="lead"><span class="mono">THE LEAD</span>${esc(s.clue)}</p>` : ""}
    <div class="row">${sc ? `<a class="btn w" href="/#site=${encodeURIComponent(s.id)}">${f ? "Open in bVille" : "Verify it for real"}</a>` : `<button class="btn w" type="button" id="goto">Take me there</button>`}<button class="btn" type="button" id="cx">Close</button></div>
    ${sc && !f ? `<p class="note">Scouting in 3D earns half points. Snap the real building in bVille to verify it and earn the rest.</p>` : !sc ? `<p class="note">Walk up to it on foot to scout it. Vehicles can’t scout.</p>` : ""}
  </article>`);
  const g = $("#goto"); if (g) g.onclick = () => { closeSheet(); if (mapView) toggleMap(false); if (mode === "drone") { px = s.x; pz = s.z + 50; } else { if (mode !== "walk") tryMode("walk"); [px, pz] = freeSpot(s.x, s.z + 6, false); } const a = Math.atan2(s.x - px, s.z - pz); heading = a; yaw = a + Math.PI; };
  $("#cx").onclick = () => { closeSheet(); if (justScouted && !TIPS.named) setTimeout(askHandle, 350); }; $("#cx").focus();
}
function askHandle() {
  const opts = pickHandles();
  sheet(`<article class="card" role="dialog" aria-modal="true" aria-label="Pick your name">
    <div class="k mono">FIRST FIND</div><h2>Pick your name</h2><p class="a">It shows on the leaderboard and on your reels.</p>
    <div class="handles">${opts.map(h => `<button type="button" data-h="${h}">@${h}</button>`).join("")}<button type="button" data-h="">Shuffle</button></div></article>`);
  document.querySelectorAll("[data-h]").forEach(b => b.onclick = () => { if (!b.dataset.h) return askHandle(); HANDLE = b.dataset.h; store.set("bville3d-handle", HANDLE); TIPS.named = 1; store.set("bville3d-tips", TIPS); refreshMe(); closeSheet(); toast(`You’re @${HANDLE}. Find 5 sites to unlock the golf cart.`); });
  document.querySelector("[data-h]").focus();
}
let toastT = 0;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 4200); }
async function share(text) { const url = location.origin + "/world.html"; try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(text + " " + url); toast("Copied. Paste it anywhere."); } } catch (e) {} }

// pop-up tips: each one shows once, the first time it matters
const TIP_TEXT = {
  start: TOUCH ? ["Drag anywhere to look around.", "Use the stick to walk. Head for the glowing beams."] : ["Drag to look. WASD to walk.", "Head for the glowing beams: each one is a historic site."],
  seek: ["This points to the nearest site you haven’t found.", "Tap it to read the site’s lead."],
  scout: ["You’re close. Tap Scout to claim it.", "Only explorers on foot can scout."],
  "mode-cart": ["Golf cart: W to go, A/D to steer.", "Quiet, quick, and it can cut through the parks."],
  "mode-drone": [TOUCH ? "Drone: ▲ ▼ to climb and descend." : "Drone: Space and C to climb and descend.", "Spot sites from the air, then land to scout."],
  "mode-gt": ["The Woodward GT: roads only.", "To scout, you must park it. Lots and side streets are legal. Anywhere else gets a ticket."],
};
let tipQ = [], tipOn = false;
function tipFor(id) { if (TIPS[id] || tipQ.includes(id) || !TIP_TEXT[id]) return; tipQ.push(id); if (!tipOn) nextTip(); }
function nextTip() {
  const id = tipQ.shift(); if (!id) { tipOn = false; $("#tip").hidden = true; return; } tipOn = true;
  const [a, b] = TIP_TEXT[id]; const t = $("#tip"); t.innerHTML = `<p>${esc(a)}<small>${esc(b)}</small></p><button type="button">Got it</button>`; t.hidden = false;
  const done = () => { TIPS[id] = 1; store.set("bville3d-tips", TIPS); clearTimeout(t._t); t.hidden = true; setTimeout(nextTip, 400); };
  t.querySelector("button").onclick = done; t._t = setTimeout(done, 9000); SND.tip();
}

/* ---------------- the bVille Daily: one lead a day, the same for everyone, 6 guesses ---------------- */
const DAY0 = new Date(2026, 11, 19); // bVille Daily #1 = Dec 19, 2026
const todayKey = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const dailyNo = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return Math.round((d - DAY0) / 864e5) + 1; };
const DLOG = store.get("bville-daily", {}) || {};
const DAILY = { active: false, done: false, site: null, target: -1, guesses: [], t0: 0, pins: [] };
const centroid = i => { const p = BLD[i][3]; let x = 0, z = 0; for (let j = 0; j < p.length; j += 2) { x += p[j]; z += p[j + 1]; } return [x / (p.length / 2), z / (p.length / 2)]; };
function buildingAt(x, z) { for (const [ox, oz] of [[0, 0], [CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]]) { const L = BG.get(key(x + ox * 0, z + oz * 0)); if (L) for (const i of L) if (pip(x, z, BLD[i][3])) return i; } let best = -1, bd = 1.2; const L = BG.get(key(x, z)) || []; for (const i of L) { const c = centroid(i), d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; best = i; } } return best; }
function nearestBuilding(x, z, max = 45) { const i0 = buildingAt(x, z); if (i0 >= 0) return i0; let best = -1, bd = max; for (let ox = -2; ox <= 2; ox++) for (let oz = -2; oz <= 2; oz++) { const L = BG.get(key(x + ox * CELL, z + oz * CELL)); if (L) for (const i of L) { if (BLD[i][0] === 1) continue; const c = centroid(i), d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; best = i; } } } return best; }
function dailySite() { // a fixed shuffle of the sites that have a lead, one per day
  const pool = SITES.filter(s => s.clue && !s.lost); let a = 20261219; const rnd2 = () => (a = (a * 1103515245 + 12345) % 2147483648) / 2147483648;
  const order = pool.map(s => [rnd2(), s]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  return order[(dailyNo() - 1 + order.length * 100) % order.length];
}
const SQ = { g: "🟩", y: "🟨", o: "🟧", r: "🟥" }, SQC = { g: "#4CC38A", y: "#F2C94C", o: "#F2994A", r: "#EB5757" };
const bearing = (dx, dz) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360 / 45) % 8];
function startDaily() {
  if (!SITES.length) return;
  closeSheet(); if (mapView) toggleMap(false);
  const s = dailySite(); DAILY.site = s; DAILY.target = nearestBuilding(s.x, s.z); DAILY.active = true;
  const saved = DLOG[todayKey()];
  DAILY.guesses = saved ? saved.g.slice() : []; DAILY.done = !!(saved && saved.done); DAILY.t0 = performance.now() - (saved ? saved.ms || 0 : 0);
  DAILY.pins.forEach(p => scene.remove(p)); DAILY.pins = [];
  for (const g of DAILY.guesses) addPin(g);
  MARK.forEach(m => m.g.visible = false); $("#seek").hidden = true; $("#dailybtn").hidden = true;
  if (!DAILY.done) { if (mode === "drone") tryMode("walk"); [px, pz] = freeSpot(-4, 14); yaw = Math.PI * 0.12; heading = yaw + Math.PI; alt = 60; }
  paintDaily(); if (DAILY.done) setTimeout(dailyResult, 300);
  tipFor("daily");
}
function addPin(g) {
  const pin = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: SQC[g.c], transparent: true, depthWrite: false, fog: false }));
  const c = centroid(g.b); pin.position.set(c[0], BLD[g.b][1] + 6, c[1]); pin.scale.set(10, 10, 1); scene.add(pin); DAILY.pins.push(pin);
}
function dailyGuess(b) {
  if (DAILY.guesses.some(g => g.b === b)) return toast("You already guessed that one.");
  const t = DAILY.target, c1 = centroid(b), c2 = centroid(t), dx = c2[0] - c1[0], dz = c2[1] - c1[1], d = Math.hypot(dx, dz);
  const hit = b === t || d < 8;
  const c = hit ? "g" : d < 150 ? "y" : d < 500 ? "o" : "r";
  const g = { b, c, d: Math.round(d), dir: hit ? "" : bearing(dx, dz) }; DAILY.guesses.push(g); addPin(g);
  hit ? SND.scout() : SND.tap();
  if (hit || DAILY.guesses.length >= 6) finishDaily(hit); else { saveDaily(); paintDaily(); toast(`${fmtDist(d)} away · head ${g.dir}`); }
}
function saveDaily() { DLOG[todayKey()] = { n: dailyNo(), g: DAILY.guesses, done: DAILY.done, won: DAILY.won, ms: Math.round(performance.now() - DAILY.t0) }; store.set("bville-daily", DLOG); }
function streak() { let n = 0; const d = new Date(); for (;;) { const k = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); if (DLOG[k] && DLOG[k].won) { n++; d.setDate(d.getDate() - 1); } else break; } return n; }
function finishDaily(won) {
  DAILY.done = true; DAILY.won = won; saveDaily();
  const s = DAILY.site; s.m.g.visible = true;
  if (won && !isScouted(s.id)) { SCOUTED[s.id] = Date.now(); store.set("bville3d-scouted", SCOUTED); paintSite(s); refreshMe(); }
  if (won) SND.unlock(); else SND.ticket();
  paintDaily(); setTimeout(dailyResult, 700);
}
function shareText() {
  const L = DLOG[todayKey()] || {}, sec = Math.round((L.ms || 0) / 1000);
  return `bVille Daily #${dailyNo()}  🏠 ${L.won ? L.g.length : "X"}/6\n${L.g.map(g => SQ[g.c]).join("")}\n⏱ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}   🔥 ${streak()}-day streak\nplaybville.com`;
}
function dailyResult() {
  const s = DAILY.site, L = DLOG[todayKey()] || {};
  sheet(`<article class="card dresult" role="dialog" aria-modal="true" aria-label="Today’s result">
    <div class="ph">${s.photo ? `<img src="img/${esc(s.photo)}.jpg" alt="${esc(s.name)}">` : `<div class="q">?</div>`}<span class="glass chip mono">bVILLE DAILY #${dailyNo()}</span></div>
    <div class="k mono ${L.won ? "" : "u"}">${L.won ? `FOUND IN ${L.g.length} · ${streak()}-DAY STREAK` : "NOT TODAY. NEW LEAD TOMORROW."}</div>
    <h2>${esc(s.name)}</h2><p class="a">${s.year ? "Built " + esc(s.year) : ""}</p>
    <pre>${esc(shareText())}</pre>
    <div class="row"><button class="btn w" type="button" id="dshare">Share result</button><button class="btn" type="button" id="dclose">Keep exploring</button></div>
    <p class="note">The share doesn’t give away the building. A new lead drops at midnight.</p></article>`);
  $("#dshare").onclick = () => share(shareText()); $("#dclose").onclick = () => { closeSheet(); endDaily(); }; $("#dshare").focus();
}
function endDaily() { DAILY.active = false; DAILY.pins.forEach(p => scene.remove(p)); DAILY.pins = []; MARK.forEach(m => m.g.visible = true); $("#seek").hidden = false; $("#daily").hidden = true; $("#dailybtn").hidden = false; $("#dailybtn").textContent = DLOG[todayKey()]?.done ? "Today’s Daily: done ✓" : "Today’s bVille Daily"; }
function paintDaily() {
  const s = DAILY.site, el = $("#daily"); el.hidden = false;
  el.innerHTML = `<div class="hd mono"><span><b>bVille Daily #${dailyNo()}</b> · ${DAILY.guesses.length}/6</span><button type="button" id="dexit" style="background:none;border:0;color:var(--mute);cursor:pointer;font:inherit">${DAILY.done ? "Close" : "Exit"}</button></div>
    <p class="ld">${esc(s.clue)}</p>
    ${DAILY.guesses.length ? `<div class="gs">${DAILY.guesses.map(g => `<span class="g"><i style="background:${SQC[g.c]}"></i>${g.c === "g" ? "Found!" : fmtDist(g.d) + " " + g.dir}</span>`).join("")}</div>` : `<div class="how">Find the building, then tap it to guess. 6 tries.</div>`}`;
  $("#dexit").onclick = () => DAILY.done ? endDaily() : (endDaily(), toast("Your Daily is saved. Come back any time today."));
}
$("#dailybtn").onclick = startDaily;
TIP_TEXT.daily = ["Today’s lead is at the top.", "Explore, then tap the building you think it is. Colors tell you how close you are."];

/* ---------------- main loop ---------------- */
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
function frame(now) {
  const dt = Math.min(0.05, (now - t0) / 1000); t0 = now;
  step(dt); placeCamera(dt); hud(dt); SND.engine(mode === "gt" && !mapView ? vel : null);
  const tt = now / 1000;
  for (const m of MARK) { m.lift.position.y = (mapView ? 40 : 14) + Math.sin(tt * 1.4 + m.s.x) * 0.6; m.house.rotation.y = tt * 0.6 + m.s.z; const bd = Math.hypot(m.s.x - px, m.s.z - pz); m.beam.material.opacity = 0.04 + 0.30 * Math.min(1, Math.max(0, (bd - 25) / 90)); }
  scene.userData.sky.position.copy(camera.position);
  const fh = mapView ? 1e5 : 300 + camera.position.y * 3.2; scene.fog.near += (fh - scene.fog.near) * 0.08; scene.fog.far += (fh * 5.6 - scene.fog.far) * 0.08;
  sun.position.copy(me.position).addScaledVector(SUN_DIR, 700); sun.target.position.copy(me.position);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

(async () => {
  try {
    const [W, list] = await Promise.all([loadWorld(), fetch("world-sites.json").then(r => r.json())]);
    progress(26, "Raising buildings"); await wait();
    await buildTown(W);
    progress(92, "Lighting 78 historic sites");
    buildSites(list);
    carTag = document.createElement("div"); carTag.className = "tag car"; carTag.textContent = "Your GT"; carTag.hidden = true; $("#labels").append(carTag);
    if (CAR) { parkedGT.position.set(CAR.x, 0, CAR.z); parkedGT.rotation.y = CAR.h; parkedGT.visible = true; }
    const asked = SITES.find(s => s.id === QS.get("site"));
    // First view: stand back from the main corner so its glowing marker (and its neighbours') are in frame
    const s0 = asked || SITES.find(s => s.id === "downtown-ford") || SITES[0];
    [px, pz] = asked ? freeSpot(s0.x, s0.z + 6, false) : freeSpot(64, 54, true); // on S. Old Woodward, a short block south of Maple, looking up to the main corner
    { const a = Math.atan2(s0.x - px, s0.z - pz); heading = a; yaw = a + Math.PI; }
    person.visible = true; cart.visible = drone.visible = gt.visible = false;
    camera.position.set(px + 160, 220, pz + 240);
    progress(100, "Ready");
    refreshMe(); paintSound(); $("#sndbtn").onclick = () => SND.toggle();
    $("#hudtop").hidden = $("#hudbot").hidden = false;
    requestAnimationFrame(t => { t0 = t; frame(t); });
    setTimeout(() => $("#load").classList.add("out"), 300);
    canvas.focus();
    $("#dailybtn").hidden = false; if (DLOG[todayKey()]?.done) $("#dailybtn").textContent = "Today’s Daily: done ✓";
    if (QS.has("daily")) startDaily(); else { setTimeout(() => tipFor("start"), 1400); setTimeout(() => tipFor("seek"), 1500); }
  } catch (e) {
    console.error(e);
    fail(e.message === "map" ? "Couldn’t load the map of Birmingham right now. <a href=\"\">Try again</a>." : "Something went wrong starting the 3D view (" + esc(e.message) + "). <a href=\"/\">Back to bVille</a>");
  }
})();
