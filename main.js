import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger);

/* ═══════════════════════════════════════
   RENDERER
═══════════════════════════════════════ */
const canvas = document.getElementById('canvas');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.6;

/* ═══════════════════════════════════════
   SCENE + CAMERA
═══════════════════════════════════════ */
const scene = new THREE.Scene();

/* HDRI Environment — studio reflections on iPhone metal/glass */
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment()).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(
  40,
  window.innerWidth / window.innerHeight,
  0.01,
  100
);
camera.position.z = 5;

/* ═══════════════════════════════════════
   BLOOM COMPOSER
═══════════════════════════════════════ */
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  1.4,   // strength
  0.85,  // radius
  0.68   // threshold — lower = more things glow
);
composer.addPass(bloomPass);

/* ═══════════════════════════════════════
   LIGHTS
═══════════════════════════════════════ */
scene.add(new THREE.AmbientLight(0xffffff, 0.35));

const keyLight = new THREE.DirectionalLight(0xff9940, 4.5);
keyLight.position.set(3, 4, 5);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x4466ff, 1.8);
fillLight.position.set(-4, 1, -3);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0xffffff, 2.2);
rimLight.position.set(0, 6, -6);
scene.add(rimLight);

const topLight = new THREE.DirectionalLight(0xffe8cc, 1.2);
topLight.position.set(0, 8, 2);
scene.add(topLight);

/* ═══════════════════════════════════════
   GROUPS
   iphoneFloat  → gentle Y float (GSAP repeat)
   iphoneScroll → X position + Y rotation (ScrollTrigger)
═══════════════════════════════════════ */
const iphoneFloat    = new THREE.Group();
const iphoneParallax = new THREE.Group();
const iphoneScroll   = new THREE.Group();
iphoneFloat.add(iphoneParallax);
iphoneParallax.add(iphoneScroll);
scene.add(iphoneFloat);

/* Glow lights — attached to iphoneFloat so they move with iPhone */
const glowOrange = new THREE.PointLight(0xff8800, 4, 5);
glowOrange.position.set(0.5, 0.5, 1.8);
iphoneFloat.add(glowOrange);

const glowBlue = new THREE.PointLight(0x3377ff, 2.5, 4);
glowBlue.position.set(-0.6, -0.4, 1.5);
iphoneFloat.add(glowBlue);

/* Pulsing glow — orange breathes, blue counter-phase */
gsap.to(glowOrange, { intensity: 8, duration: 1.6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
gsap.to(glowBlue,   { intensity: 5, duration: 2.1, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 0.8 });

/* Gentle float — only touches iphoneFloat.position.y */
gsap.to(iphoneFloat.position, {
  y: 0.14,
  duration: 2.8,
  ease: 'sine.inOut',
  yoyo: true,
  repeat: -1,
});

/* ═══════════════════════════════════════
   MOUSE PARALLAX + IDLE AUTO-ROTATE
═══════════════════════════════════════ */
let mouseX = 0, mouseY = 0;       // normalized -1 … +1
let lastInteraction = 0;
let idleAngle = 0;

window.addEventListener('mousemove', (e) => {
  mouseX = (e.clientX / window.innerWidth)  * 2 - 1;
  mouseY = (e.clientY / window.innerHeight) * 2 - 1;
  lastInteraction = performance.now();
}, { passive: true });

window.addEventListener('scroll', () => {
  lastInteraction = performance.now();
}, { passive: true });

/* ═══════════════════════════════════════
   FRUSTUM HELPER
   Returns safe right-side X for the phone
═══════════════════════════════════════ */
function rightX() {
  const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
  return halfH * camera.aspect * 0.38;
}

/* ═══════════════════════════════════════
   MODEL LOAD
═══════════════════════════════════════ */
const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');

const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

let mixer;
const clock = new THREE.Clock();

gltfLoader.load(
  './iphone-17-pro-1/source/iphone17pro.glb',

  (gltf) => {
    const model = gltf.scene;

    /* Auto-scale to fit ~2 units tall */
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const s = 2.0 / Math.max(size.x, size.y, size.z);
    model.scale.setScalar(s);

    /* Center pivot */
    const center = new THREE.Vector3();
    box.getCenter(center);
    model.position.addScaledVector(center, -s);

    iphoneScroll.add(model);

    /* Play first animation if any */
    if (gltf.animations.length) {
      mixer = new THREE.AnimationMixer(model);
      mixer.clipAction(gltf.animations[0]).play();
    }

    /* Initial position: right side */
    iphoneScroll.position.x = rightX();

    hideLoader();
    initScrollAnimations();
    initContentAnimations();
  },

  undefined,

  (err) => {
    console.warn('[iCare] 3D model failed to load:', err.message || err);
    hideLoader();
    initScrollAnimations();
    initContentAnimations();
  }
);

function hideLoader() {
  document.getElementById('loader').classList.add('hidden');
}

/* ═══════════════════════════════════════
   SCROLL ANIMATIONS — simple left/right
═══════════════════════════════════════ */
function initScrollAnimations() {
  const px = rightX();

  iphoneScroll.position.x = px;

  /* Single scrub timeline over the whole page */
  gsap.timeline({
    scrollTrigger: {
      trigger: '#scroll-container',
      start: 'top top',
      end: 'bottom bottom',
      scrub: 2,
    },
  })
  /* hero → layanan : slide left */
  .to(iphoneScroll.position, { x: -px, duration: 1 }, 0)
  .to(iphoneScroll.rotation, { y: -0.3, duration: 1 }, 0)
  .to(iphoneScroll.scale,    { x: 1.08, y: 1.08, z: 1.08, duration: 1 }, 0)

  /* layanan → keunggulan : slide right */
  .to(iphoneScroll.position, { x: px,  duration: 1 }, 1)
  .to(iphoneScroll.rotation, { y:  0.3, duration: 1 }, 1)
  .to(iphoneScroll.scale,    { x: 1.0, y: 1.0, z: 1.0, duration: 1 }, 1)

  /* keunggulan → cta : center */
  .to(iphoneScroll.position, { x: 0, duration: 1 }, 2)
  .to(iphoneScroll.rotation, { y: 0, duration: 1 }, 2)
  .to(iphoneScroll.scale,    { x: 1.12, y: 1.12, z: 1.12, duration: 1 }, 2);
}

/* ═══════════════════════════════════════
   CONTENT ANIMATIONS — HTML reveal
═══════════════════════════════════════ */
function initContentAnimations() {
  /* Hero — fires on load */
  gsap.timeline({ delay: 0.2 })
    .from('#hero .label',      { opacity: 0, y: 16, duration: 0.5 })
    .from('#hero .hero-title', { opacity: 0, y: 44, duration: 0.9, ease: 'power3.out' }, '-=0.2')
    .from('#hero .hero-sub',   { opacity: 0, y: 24, duration: 0.7 }, '-=0.4')
    .from('#hero .hero-cta',   { opacity: 0, y: 18, duration: 0.6 }, '-=0.3')
    .from('#hero .hero-stats', { opacity: 0, y: 14, duration: 0.5 }, '-=0.2');

  /* Layanan */
  gsap.timeline({ scrollTrigger: { trigger: '#layanan', start: 'top 72%', once: true } })
    .from('#layanan .label',         { opacity: 0, y: 16, duration: 0.5 })
    .from('#layanan .section-title', { opacity: 0, y: 36, duration: 0.8, ease: 'power3.out' }, '-=0.2')
    .from('#layanan .card',          { opacity: 0, x: 30, duration: 0.5, stagger: 0.1 }, '-=0.3');

  /* Keunggulan */
  gsap.timeline({ scrollTrigger: { trigger: '#keunggulan', start: 'top 72%', once: true } })
    .from('#keunggulan .label',         { opacity: 0, y: 16, duration: 0.5 })
    .from('#keunggulan .section-title', { opacity: 0, y: 36, duration: 0.8, ease: 'power3.out' }, '-=0.2')
    .from('#keunggulan .adv-item',      { opacity: 0, x: -30, duration: 0.5, stagger: 0.1 }, '-=0.3');

  /* CTA */
  gsap.timeline({ scrollTrigger: { trigger: '#cta', start: 'top 72%', once: true } })
    .from('#cta .label',         { opacity: 0, y: 16, duration: 0.5 })
    .from('#cta .section-title', { opacity: 0, y: 36, duration: 0.8, ease: 'power3.out' }, '-=0.2')
    .from('#cta .cta-sub',       { opacity: 0, y: 18, duration: 0.6 }, '-=0.3')
    .from('#cta .btn-primary',   { opacity: 0, scale: 0.92, duration: 0.6, ease: 'back.out(1.7)' }, '-=0.2')
    .from('#cta .cta-details',   { opacity: 0, y: 14, duration: 0.5 }, '-=0.2');
}

/* ═══════════════════════════════════════
   NAV + PROGRESS BAR + SCROLL HINT
═══════════════════════════════════════ */
window.addEventListener('scroll', () => {
  document.getElementById('nav').classList.toggle('scrolled', window.scrollY > 80);

  const totalH = document.body.scrollHeight - window.innerHeight;
  const pct = totalH > 0 ? (window.scrollY / totalH) * 100 : 0;
  document.getElementById('progress-bar').style.width = pct + '%';

  document.getElementById('scroll-hint')?.classList.toggle('hidden', window.scrollY > 120);
}, { passive: true });

/* ═══════════════════════════════════════
   RESIZE
═══════════════════════════════════════ */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  ScrollTrigger.refresh();
});

/* ═══════════════════════════════════════
   RENDER LOOP
═══════════════════════════════════════ */
function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  if (mixer) mixer.update(delta);

  /* Mouse parallax — gentle tilt following cursor */
  const parallaxStrength = 0.18;
  iphoneParallax.rotation.y += (mouseX * parallaxStrength - iphoneParallax.rotation.y) * 0.06;
  iphoneParallax.rotation.x += (-mouseY * parallaxStrength * 0.5 - iphoneParallax.rotation.x) * 0.06;

  /* Idle auto-rotate — kicks in after 2.5 s of no interaction */
  const idleDelay = 2500;
  const timeSinceInteraction = performance.now() - lastInteraction;
  const idleBlend = Math.min(1, Math.max(0, (timeSinceInteraction - idleDelay) / 1500));
  idleAngle += delta * 0.45 * idleBlend;
  iphoneFloat.rotation.y += (idleAngle - iphoneFloat.rotation.y) * 0.04 * idleBlend;

  composer.render();
}
animate();
