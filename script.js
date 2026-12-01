const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- UI : nav, apparitions, démo de chat ---------- */
const nav = document.getElementById("nav");
const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 20);
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("is-visible");
      revealObserver.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));

const chat = document.querySelector(".chat__body");
if (chat) {
  const msgs = [...chat.querySelectorAll(".msg")];
  const chatObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    msgs.forEach((m, i) => setTimeout(() => m.classList.add("is-in"), reduceMotion ? 0 : 400 + i * 750));
    chatObserver.disconnect();
  }, { threshold: 0.4 });
  chatObserver.observe(chat);
}

/* ---------- Scène 3D : un réseau de neurones en constellation ---------- */
// Three.js est chargé via import() dynamique : le site marche aussi en ouvrant index.html directement
import("https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js")
  .then(initScene)
  .catch(() => document.getElementById("scene")?.remove());

function initScene(THREE) {
const canvas = document.getElementById("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch (e) {
  canvas.remove(); // pas de WebGL : le site reste lisible sans la 3D
}

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
  camera.position.set(0, 0, 34);

  const network = new THREE.Group();
  scene.add(network);

  const ACCENT = new THREE.Color(0x6ef2c4);
  const ACCENT_2 = new THREE.Color(0x8aa2ff);
  const isMobile = window.innerWidth < 760;

  // 1. Les neurones : des points répartis dans une sphère, plus denses à la surface
  const NODE_COUNT = isMobile ? 110 : 180;
  const nodes = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    const r = 9 + Math.pow(Math.random(), 0.5) * 5;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    nodes.push(new THREE.Vector3(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.sin(phi) * Math.sin(theta),
      r * Math.cos(phi)
    ));
  }

  const nodePositions = new Float32Array(NODE_COUNT * 3);
  const nodeColors = new Float32Array(NODE_COUNT * 3);
  nodes.forEach((p, i) => {
    p.toArray(nodePositions, i * 3);
    ACCENT.clone().lerp(ACCENT_2, Math.random()).toArray(nodeColors, i * 3);
  });
  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePositions, 3));
  nodeGeo.setAttribute("color", new THREE.BufferAttribute(nodeColors, 3));

  // Texture ronde et douce pour les points
  const dot = document.createElement("canvas");
  dot.width = dot.height = 64;
  const g = dot.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,.8)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const dotTexture = new THREE.CanvasTexture(dot);

  network.add(new THREE.Points(nodeGeo, new THREE.PointsMaterial({
    size: 0.55, map: dotTexture, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  })));

  // 2. Les synapses : chaque neurone est relié à ses voisins les plus proches
  const edges = [];
  const linkPositions = [];
  const MAX_LINKS = 3;
  nodes.forEach((a, i) => {
    nodes
      .map((b, j) => ({ j, d: a.distanceTo(b) }))
      .filter(({ j, d }) => j > i && d < 4.2)
      .sort((x, y) => x.d - y.d)
      .slice(0, MAX_LINKS)
      .forEach(({ j }) => {
        edges.push([i, j]);
        linkPositions.push(...a.toArray(), ...nodes[j].toArray());
      });
  });
  const linkGeo = new THREE.BufferGeometry();
  linkGeo.setAttribute("position", new THREE.Float32BufferAttribute(linkPositions, 3));
  network.add(new THREE.LineSegments(linkGeo, new THREE.LineBasicMaterial({
    color: 0x8aa2ff, transparent: true, opacity: 0.14,
    depthWrite: false, blending: THREE.AdditiveBlending,
  })));

  // 3. Les signaux : des impulsions qui voyagent le long des synapses
  const SIGNAL_COUNT = isMobile ? 30 : 60;
  const signals = Array.from({ length: SIGNAL_COUNT }, () => newSignal());
  function newSignal() {
    const [a, b] = edges[Math.floor(Math.random() * edges.length)];
    return Math.random() < 0.5
      ? { from: a, to: b, t: Math.random(), speed: 0.25 + Math.random() * 0.5 }
      : { from: b, to: a, t: Math.random(), speed: 0.25 + Math.random() * 0.5 };
  }
  const signalPositions = new Float32Array(SIGNAL_COUNT * 3);
  const signalGeo = new THREE.BufferGeometry();
  signalGeo.setAttribute("position", new THREE.BufferAttribute(signalPositions, 3));
  network.add(new THREE.Points(signalGeo, new THREE.PointsMaterial({
    size: 0.9, map: dotTexture, color: 0xb9ffe6, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  })));

  // 4. Poussière lointaine pour donner de la profondeur
  const DUST = 500;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST * 3; i++) dustPos[i] = (Math.random() - 0.5) * 120;
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    size: 0.18, map: dotTexture, color: 0x8d93a5, transparent: true, opacity: 0.5, depthWrite: false,
  }));
  scene.add(dust);

  // Redimensionnement : le réseau se place à droite sur grand écran, au centre sur mobile
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    network.position.x = w > 1000 ? 10 : 0;
    network.position.y = w > 1000 ? 0 : 4;
  }
  resize();
  window.addEventListener("resize", resize);

  // Parallaxe à la souris + réaction au scroll
  const mouse = { x: 0, y: 0 };
  window.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
    mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  const clock = new THREE.Clock();
  const tmp = new THREE.Vector3();
  function animate() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const scroll = window.scrollY / window.innerHeight;

    network.rotation.y += dt * 0.06;
    network.rotation.x = Math.sin(t * 0.1) * 0.15 + scroll * 0.25;
    camera.position.x += (mouse.x * 2.5 - camera.position.x) * 0.03;
    camera.position.y += (-mouse.y * 2 - camera.position.y) * 0.03;
    camera.position.z = 34 + Math.min(scroll, 3) * 4;
    camera.lookAt(0, 0, 0);
    dust.rotation.y = t * 0.01;

    signals.forEach((s, i) => {
      s.t += dt * s.speed;
      if (s.t >= 1) {
        // le signal arrivé repart vers un voisin, comme une propagation
        const next = edges.filter(([a, b]) => a === s.to || b === s.to);
        const [a, b] = next.length ? next[Math.floor(Math.random() * next.length)] : edges[0];
        s.from = s.to;
        s.to = a === s.to ? b : a;
        s.t = 0;
      }
      tmp.lerpVectors(nodes[s.from], nodes[s.to], s.t).toArray(signalPositions, i * 3);
    });
    signalGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
    if (!reduceMotion) requestAnimationFrame(animate);
  }
  animate();
}
}
