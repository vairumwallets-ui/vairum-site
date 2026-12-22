/* Vairum hero: a real-time 3D model of the wallet (three.js, WebGL).
   - Leather sleeve: rounded box, 68 x 108 x 12 mm, with the real front/back photos as its faces.
   - Metal case ends top and bottom; seven cards inside that fan out through the top.
   - 8-second loop: float in, spin to show the back, click, fan the cards, put them back, next colour.
   - Drag to turn it by hand. Pauses when off screen. Still pose if the visitor prefers reduced motion.
   If WebGL or this module can't run, the page keeps its CSS version of the hero (no "gl" class). */
import * as THREE from "three";
import { RoundedBoxGeometry } from "./vendor/three/RoundedBoxGeometry.js";
import { RoomEnvironment } from "./vendor/three/RoomEnvironment.js";

const hero = document.getElementById("hero");
const stage = hero.querySelector(".hero-stage");
const colourSource = hero.querySelector(".flat");          // its data-c is the colour on show
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const V = typeof HERO_V !== "undefined" ? HERO_V : "3";   // image version from the page script
const LOOP = 8;                                             // seconds

const LEATHER = { black: "#262626", brown: "#975842", navy: "#2f3742" };   // sampled from the photos' edges
const CARD_COLOURS = ["#2f3640", "#dfe3e6", "#9dbfa5", "#f3f3f0", "#7aa0d4", "#ece6d6", "#c9d2dc"];

// ---------- renderer, scene, camera ----------
const canvas = document.createElement("canvas");
canvas.className = "hero-gl";
canvas.setAttribute("aria-hidden", "true");
stage.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.75;

const camera = new THREE.PerspectiveCamera(26, 1, 10, 3000);

const key = new THREE.DirectionalLight(0xffffff, 1.5);
key.position.set(-90, 160, 200);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffffff, 0.6);
rim.position.set(160, 60, -120);
scene.add(rim);

// Soft contact shadow under the wallet: a blurred ellipse that tightens as the wallet floats down
function shadowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(0,0,0,0.55)"); grad.addColorStop(0.45, "rgba(0,0,0,0.22)"); grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false }));
ground.rotation.x = -Math.PI / 2;
ground.position.y = -72;
scene.add(ground);

// ---------- the wallet ----------
const W = 68, H = 108, D = 12;
const rig = new THREE.Group();     // float + enter/exit
const spin = new THREE.Group();    // turns
rig.add(spin);
scene.add(rig);

const loader = new THREE.TextureLoader();
const maxAniso = renderer.capabilities.getMaxAnisotropy();
const textures = {};
function loadFace(c, side) {
  return new Promise((res, rej) => loader.load(`img/hero/${c}-${side}.webp?v=${V}`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    // the caps' UVs are millimetres from the wallet's centre; the back is seen from behind, so mirror it
    t.repeat.set((side === "back" ? -1 : 1) / W, 1 / H);
    t.offset.set(0.5, 0.5);
    res(t);
  }, undefined, rej));
}

const edgeMat = new THREE.MeshStandardMaterial({ color: LEATHER.black, roughness: 0.62 });
const metalMat = new THREE.MeshStandardMaterial({ color: "#2b2b2e", roughness: 0.38, metalness: 0.75 });
const frontMat = new THREE.MeshStandardMaterial({ roughness: 0.68 });
const backMat = new THREE.MeshStandardMaterial({ roughness: 0.68 });

/* Leather sleeve: the wallet's real outline, with the corner notch cut out where the trigger shows.
   Measured from the front photo (68 x 108 mm face, origin at the centre, y up):
   the leather comes down the left side to y = -39.4, cuts across to x = -19.4, then runs diagonally
   to x = -10.9 at the bottom edge. The back is the same cut, seen mirrored. */
const NOTCH = { top: -39.4, inner: -19.4, foot: -10.9 };
function walletOutline() {
  const s = new THREE.Shape(), r = 3, n = 1.4;
  const L = -W / 2, R = W / 2, T = H / 2, B = -H / 2;
  s.moveTo(NOTCH.foot, B);
  s.lineTo(R - r, B); s.quadraticCurveTo(R, B, R, B + r);
  s.lineTo(R, T - r); s.quadraticCurveTo(R, T, R - r, T);
  s.lineTo(L + r, T); s.quadraticCurveTo(L, T, L, T - r);
  s.lineTo(L, NOTCH.top + n); s.quadraticCurveTo(L, NOTCH.top, L + n, NOTCH.top);
  s.lineTo(NOTCH.inner - n, NOTCH.top); s.quadraticCurveTo(NOTCH.inner, NOTCH.top, NOTCH.inner + n * 0.5, NOTCH.top - n);
  s.lineTo(NOTCH.foot, B);
  return s;
}
const BEVEL = 1.5;
const sleeveGeo = new THREE.ExtrudeGeometry(walletOutline(), {
  depth: D - 2 * BEVEL, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL,
  bevelSegments: 4, curveSegments: 10,
});
sleeveGeo.translate(0, 0, -(D - 2 * BEVEL) / 2);
// Sort the triangles into materials: 0 front photo, 1 back photo, 2 leather edges, 3 metal top (the case shows there)
function regroup(geo) {
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, uv = geo.attributes.uv.array;
  const lidEnd = geo.groups[0].count;
  const buckets = [[], [], [], []];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let t = 0; t < pos.length / 9; t++) {
    a.fromArray(pos, t * 9); b.fromArray(pos, t * 9 + 3); c.fromArray(pos, t * 9 + 6);
    fn.subVectors(c, b).cross(b.clone().sub(a)).normalize().negate();
    const cy = (a.y + b.y + c.y) / 3;
    let m;
    if (t * 3 < lidEnd) m = fn.z > 0 ? 0 : 1;
    else m = fn.y > 0.5 && cy > H / 2 - BEVEL - 0.01 ? 3 : 2;
    buckets[m].push(t);
  }
  const P = [], N = [], U = [];
  geo.clearGroups();
  let start = 0;
  buckets.forEach((list, m) => {
    for (const t of list) { for (let k = 0; k < 9; k++) { P.push(pos[t * 9 + k]); N.push(nor[t * 9 + k]); } for (let k = 0; k < 6; k++) U.push(uv[t * 6 + k]); }
    geo.addGroup(start, list.length * 3, m);
    start += list.length * 3;
  });
  geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  return geo;
}
const sleeve = new THREE.Mesh(regroup(sleeveGeo), [frontMat, backMat, edgeMat, metalMat]);
spin.add(sleeve);

/* Trigger: the metal end of the case, showing through the notch. It is its own part so it can slide
   in (towards the logo) when pressed. Its right end runs on under the leather. */
const CASE_COLOUR = { black: "#1f1f22", brown: "#2a2930", navy: "#272833" };
const triggerMat = new THREE.MeshStandardMaterial({ color: CASE_COLOUR.black, roughness: 0.4, metalness: 0.6 });
const TRIG = { left: -32, right: -9, bottom: -51.3, top: -39.7, depth: 9.2 };
const trigger = new THREE.Group();
const trigBody = new THREE.Mesh(
  new RoundedBoxGeometry(TRIG.right - TRIG.left, TRIG.top - TRIG.bottom, TRIG.depth, 3, 1.1), triggerMat);
trigBody.position.set((TRIG.left + TRIG.right) / 2, (TRIG.top + TRIG.bottom) / 2, 0);
trigger.add(trigBody);
// grip ridges on both faces
const ridgeGeo = new THREE.BoxGeometry(0.7, 6.5, 0.5);
const ridgeMat = new THREE.MeshStandardMaterial({ color: "#121214", roughness: 0.5, metalness: 0.4 });
for (const z of [TRIG.depth / 2, -TRIG.depth / 2]) for (let k = 0; k < 4; k++) {
  const r = new THREE.Mesh(ridgeGeo, ridgeMat);
  r.position.set(TRIG.left + 4 + k * 2.4, (TRIG.top + TRIG.bottom) / 2, z);
  trigger.add(r);
}
spin.add(trigger);

// Tap ripple on the trigger, so the click is easy to see
const ripple = new THREE.Mesh(new THREE.RingGeometry(3.4, 4.3, 48),
  new THREE.MeshBasicMaterial({ color: "#111111", transparent: true, opacity: 0, depthTest: false, toneMapped: false }));
const dot = new THREE.Mesh(new THREE.CircleGeometry(3, 40),
  new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthTest: false, toneMapped: false }));
const TAP = new THREE.Vector3(TRIG.left + 7.5, (TRIG.top + TRIG.bottom) / 2, D / 2 + 0.6);
ripple.position.copy(TAP); dot.position.copy(TAP);
ripple.renderOrder = dot.renderOrder = 10;
spin.add(ripple, dot);

// slot in the top of the case, where the cards come out
const slot = new THREE.Mesh(new THREE.BoxGeometry(W - 9, 0.4, D - 4.4), new THREE.MeshStandardMaterial({ color: "#0d0d0f", roughness: 0.9 }));
slot.position.y = H / 2 + 0.02;
spin.add(slot);

function cardShape(w, h, r) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return s;
}
const cardGeo = new THREE.ExtrudeGeometry(cardShape(54, 85.6, 3.2), { depth: 0.76, bevelEnabled: false, curveSegments: 6 });
cardGeo.translate(0, 0, -0.38);
const CARD_REST_Y = H / 2 - 4 - 85.6 / 2;     // fully inside the case
const cards = CARD_COLOURS.map((col, i) => {
  const m = new THREE.Mesh(cardGeo, new THREE.MeshStandardMaterial({ color: col, roughness: i === 0 ? 0.3 : 0.4, metalness: i === 0 ? 0.25 : 0.05 }));
  m.position.set(0, CARD_REST_Y, 3 - i);       // front card at z = +3, back card at z = -3
  m.userData.lift = 13 + i * 5.2;              // staggered fan: the back card rises highest
  m.userData.shift = i * 0.9;
  spin.add(m);
  return m;
});

let shownColour = null;
function showColour(c) {
  if (c === shownColour || !textures[c]) return;
  shownColour = c;
  frontMat.map = textures[c].front; backMat.map = textures[c].back;
  frontMat.needsUpdate = backMat.needsUpdate = true;
  edgeMat.color.set(LEATHER[c]);
  triggerMat.color.set(CASE_COLOUR[c]);
}

// ---------- layout ----------
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // fit the wallet with its cards fanned (about 70 mm wide, 175 mm tall incl. shadow) with some air
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(90 / t, 58 / (t * camera.aspect));
  camera.position.set(0, 22, dist);
  camera.lookAt(0, 10, 0);
  camera.updateProjectionMatrix();
  if (calm) render(5);
}
new ResizeObserver(resize).observe(stage);

// ---------- animation ----------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const span = (t, a, b) => clamp01((t - a) / (b - a));
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x, s = 1.5) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const deg = THREE.MathUtils.degToRad;

let dragYaw = 0;
function render(t, clock = t) {
  // turn: enter from edge-on, rest showing the right side, spin 360 to show the back, slow drift
  let yaw = -110 + 90 * easeOut(span(t, 0, 0.9));
  yaw += 360 * easeInOut(span(t, 1.2, 3.3));
  yaw += 8 * span(t, 3.3, 7.0);
  const spinP = span(t, 1.2, 3.3);
  spin.rotation.set(deg(6 + 8 * Math.sin(Math.PI * spinP)), deg(yaw) + dragYaw, 0);

  // float, enter/exit, trigger press
  let y = 1.6 * Math.sin(clock * Math.PI * 2 / 6.4);
  y -= 12 * (1 - easeOut(span(t, 0, 0.9)));
  y += 8 * easeInOut(span(t, 7.0, 7.7));
  // the click: a fingertip lands on the trigger and pushes it in; the wallet gives a small kick
  const tap = span(t, 3.35, 3.95);
  ripple.material.opacity = tap > 0 && tap < 1 ? 0.85 * (1 - tap) : 0;
  ripple.scale.setScalar(0.6 + 1.6 * easeOut(tap));
  const touch = span(t, 3.3, 3.7);
  dot.material.opacity = touch > 0 && touch < 1 ? 0.75 * Math.sin(Math.PI * touch) : 0;
  dot.scale.setScalar(1 - 0.25 * Math.sin(Math.PI * touch));
  // the trigger is pushed in sideways, towards the logo (into the case), like the real wallet
  const slide = easeOut(span(t, 3.5, 3.66)) * (1 - easeInOut(span(t, 6.35, 6.7)));
  trigger.position.x = 3.6 * slide;
  dot.position.x = TAP.x + 3.6 * slide;                    // the fingertip travels with it
  rig.position.x = 0.9 * Math.sin(Math.PI * span(t, 3.5, 3.85));
  rig.position.y = y;
  const lift = clamp01((y + 14) / 24);                       // higher = softer, wider, lighter shadow
  ground.scale.set(82 + 22 * lift, 26 + 6 * lift, 1);
  ground.material.opacity = (0.9 - 0.35 * lift);
  rig.rotation.z = deg(0.6 * Math.sin(clock * Math.PI * 2 / 9));
  const fade = easeOut(span(t, 0, 0.7)) * (1 - easeInOut(span(t, 7.0, 7.7)));
  canvas.style.opacity = fade.toFixed(3);

  // cards: fan out after the click, back in before the loop ends
  cards.forEach((m, i) => {
    const out = easeOutBack(span(t, 3.65 + i * 0.055, 4.4 + i * 0.055));
    const back = easeInOut(span(t, 6.3 + (6 - i) * 0.03, 6.75 + (6 - i) * 0.03));
    const f = Math.max(0, out * (1 - back));
    m.position.y = CARD_REST_Y + m.userData.lift * f;
    m.position.x = m.userData.shift * f;
  });

  renderer.render(scene, camera);
}

// ---------- drag to turn ----------
let dragging = false, lastX = 0, dragVel = 0;
canvas.addEventListener("pointerdown", (e) => { dragging = true; lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX; lastX = e.clientX;
  dragYaw += dx * 0.012; dragVel = dx * 0.012;
});
const endDrag = () => { dragging = false; };
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

// ---------- loop ----------
let running = true, elapsed = 0, last = performance.now(), loopIndex = 0;
new IntersectionObserver(([e]) => { running = e.isIntersecting; }).observe(hero);

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (running && !document.hidden) {
    elapsed += dt;
    const n = Math.floor(elapsed / LOOP);
    if (n !== loopIndex) { loopIndex = n; window.heroAdvance?.(); }   // next colour, unless one was picked
    if (!dragging) { dragYaw += dragVel; dragVel *= 0.9; dragYaw *= 0.96; }  // let go: glide, then settle back
    showColour(colourSource.dataset.c);
    render(elapsed % LOOP, elapsed);
  }
  requestAnimationFrame(frame);
}

// ---------- start ----------
const COLOURS = ["black", "brown", "navy"];
async function start() {
  const first = colourSource.dataset.c || "black";
  const order = [first, ...COLOURS.filter((c) => c !== first)];
  for (const c of order) {
    const [front, back] = await Promise.all([loadFace(c, "front"), loadFace(c, "back")]);
    textures[c] = { front, back };
    if (c === first) {
      showColour(c);
      resize();
      render(calm ? 5 : 0);
      hero.classList.add("gl");          // hide the CSS version only once the 3D one has drawn
      if (calm) {
        new MutationObserver(() => { showColour(colourSource.dataset.c); render(5); })
          .observe(colourSource, { attributes: true, attributeFilter: ["data-c"] });
      } else {
        requestAnimationFrame((now) => { last = now; frame(now); });
      }
    }
  }
}
start().catch(() => { canvas.remove(); });

// debug hook for reviewing frames: window.vairumHero3d.seek(seconds)
window.vairumHero3d = { seek(t) { running = false; showColour(colourSource.dataset.c); render(t, t); }, resume() { running = true; } };
