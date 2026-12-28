import '@fontsource-variable/cairo/index.css';
import './style.css';
import * as THREE from 'three';
import { createWorld, STAGE_RADIUS } from './world.js';
import { createHuman, poseHuman, EYE_HEIGHT } from './human.js';

const DEG = Math.PI / 180;
const WALK_SPEED = 1.55;
const TURN_SPEED = 2.35;
const MAX_STAGE_R = STAGE_RADIUS - 0.55;
const AUTO_RADIUS = 1.75;

// ------------------------------------------------------------------- icons
const ICONS = {
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 12S6.2 6 12 6s9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6Z"/><circle cx="12" cy="12" r="2.7"/><circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none"/></svg>`,
  other: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.6" cy="7.2" r="2.7"/><path d="M3.6 19c.4-3.1 2.3-5.2 5-5.2 1.4 0 2.6.5 3.5 1.3"/><circle cx="16.4" cy="11.2" r="2.3"/><path d="M13 19.4c.3-2.3 1.6-3.8 3.4-3.8 1.9 0 3.2 1.5 3.5 3.8"/><path d="M19.8 3.4c1.5.9 1.5 3.3 0 4.2M21 2l1.4-1M21 9l1.4 1" stroke-opacity=".6"/></svg>`,
  orbit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="4.6" r="2"/><path d="M12 6.6v5.2m0 0-2.8 5.4M12 11.8l2.8 5.4M7.3 10.4 12 8.2l4.7 2.2"/><path d="M4.2 11.2a8.6 8.6 0 0 0 1.3 7.9M19.8 11.2a8.6 8.6 0 0 1-1.3 7.9" stroke-opacity=".55"/></svg>`,
};

const MODES = {
  1: {
    eyebrow: 'المنظور الأول',
    title: 'من عيني الشخصية',
    desc: 'الكاميرا داخل عيني الشخصية؛ انظر حولك بالسحب أو بمفاتيح الأسهم، والجسد كله يستدير مع نظرك.',
    glyph: 'eye',
    keys: [
      { keys: ['W', 'A', 'S', 'D'], label: 'حركة' },
      { keys: ['سحب'], label: 'نظر' },
      { keys: ['↑', '↓', '←', '→'], label: 'التفات' },
    ],
  },
  2: {
    eyebrow: 'المنظور الثاني',
    title: 'عين الآخر',
    desc: 'شخص آخر يقف أمامك ويراك بعينيه. أنت من يتحكم بالشخصية: تقدّم نحوه، ابتعد، أو استدر حوله.',
    glyph: 'other',
    keys: [
      { keys: ['W', 'S'], label: 'تقدّم وتراجع' },
      { keys: ['A', 'D'], label: 'استدارة' },
      { keys: ['سحب'], label: 'حركة عين الآخر' },
    ],
  },
  3: {
    eyebrow: 'المنظور الثالث',
    title: 'عين المراقب',
    desc: 'كاميرا حرة تدور حول الشخصية وتتبعه من الخلف. اسحب لتدوير الكاميرا وتحرّك بحرية على المنصة.',
    glyph: 'orbit',
    keys: [
      { keys: ['W', 'A', 'S', 'D'], label: 'حركة' },
      { keys: ['سحب'], label: 'دوران' },
      { keys: ['عجلة'], label: 'تقريب' },
    ],
  },
};

// ------------------------------------------------------------------- DOM
const $ = (id) => document.getElementById(id);
const app = $('app');
const canvas = $('scene');
const flashEl = $('mode-flash');
const panel = $('pose-panel');
const btnPanel = $('btn-panel');
const btnPanelClose = $('btn-panel-close');
const camBtns = [...document.querySelectorAll('.cam-btn')];
const eyebrowEl = $('mode-eyebrow');
const titleEl = $('mode-title');
const descEl = $('mode-desc');
const glyphEl = $('mode-glyph');
const keysEl = $('mode-keys');
const fpsEl = $('fps');
const toastEl = $('toast');
const loadingEl = $('loading');
const loadingTextEl = $('loading-text');
const btnAuto = $('btn-auto');
const autoLabel = $('auto-label');
const btnClothes = $('btn-clothes');
const btnReset = $('btn-reset');
const btnResetPose = $('btn-reset-pose');
const joystick = $('joystick');
const joyKnob = $('joy-knob');
const joyCaption = $('joy-caption');
const sliders = [...document.querySelectorAll('input[type="range"][data-pose]')];

function showToast(text, duration = 1900) {
  toastEl.textContent = text;
  toastEl.classList.add('is-show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('is-show'), duration);
}

// ---------------------------------------------------------------- WebGL boot
let world;
let human;
try {
  world = createWorld(canvas);
  human = createHuman();
  world.scene.add(human.root);
} catch (err) {
  console.error('WebGL initialisation failed:', err);
  loadingEl.classList.add('is-error');
  loadingTextEl.textContent = 'تعذّر تشغيل العرض ثلاثي الأبعاد. تأكّد من دعم المتصفح لتقنية WebGL ثم أعد تحميل الصفحة.';
  throw err;
}

// ------------------------------------------------------------------- state
const coarsePointer = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const state = {
  mode: 1,
  heading: 0,
  pos: new THREE.Vector3(0, 0, 0),
  lookYaw: 0,
  lookPitch: 0,
  orbitYaw: 0,
  orbitPitch: 0.17,
  orbitDist: 3.35,
  secondOffset: 0,
  secondEyeY: 1.62,
  auto: false,
  autoT: 0,
  autoAngle: 0,
  autoR0: 0,
  joy: { x: 0, y: 0, active: false },
  panelOpen: window.innerWidth > 1180 && !coarsePointer,
  clothes: true,
};
const held = new Set();
let lastWide = window.innerWidth > 1180 && !coarsePointer;
let hadManualInput = false;
let snapCam = true;
let walk = 0;
let phase = 0;
let curSpeed = 0;
let currentFps = 60;

// Pose targets (radians) vs. smoothed values for fluid slider changes
const poseTarget = { armR: 0, elbowR: 0, armL: 0, elbowL: 0, torso: 0, head: 0 };
const poseNow = { armR: 0, elbowR: 0, armL: 0, elbowL: 0, torso: 0, head: 0 };

human.setHeadVisible(false); // start in first-person mode

// ------------------------------------------------------------------- helpers
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const wrapPi = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
const dampAngle = (cur, target, lambda, dt) => cur + wrapPi(target - cur) * (1 - Math.exp(-lambda * dt));

// --------------------------------------------------------------------- UI
function renderModeBanner(mode) {
  const m = MODES[mode];
  eyebrowEl.textContent = m.eyebrow;
  titleEl.textContent = m.title;
  descEl.textContent = m.desc;
  glyphEl.innerHTML = ICONS[m.glyph];
  keysEl.innerHTML = m.keys
    .map((g) => `<span class="grp">${g.keys.map((k) => `<kbd>${k}</kbd>`).join('')}<span>${g.label}</span></span>`)
    .join('<span class="sep"></span>');
  joyCaption.textContent = mode === 2 ? 'تقدّم • استدر' : 'تحرّك';
}

function triggerFlash() {
  flashEl.classList.remove('go');
  // restart the CSS animation
  void flashEl.offsetWidth;
  flashEl.classList.add('go');
}

function setPanel(open) {
  state.panelOpen = open;
  panel.classList.toggle('is-open', open);
  panel.setAttribute('aria-hidden', open ? 'false' : 'true');
  if ('inert' in panel) panel.inert = !open;
  btnPanel.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function setMode(mode, { flash = true } = {}) {
  if (!MODES[mode] || mode === state.mode) return;
  state.mode = mode;

  // Re-express the shared character through the new camera without moving it.
  if (mode === 1) {
    state.lookYaw = state.heading;
    state.lookPitch = 0;
  } else if (mode === 2) {
    state.secondOffset = 0;
    state.secondEyeY = 1.62;
  } else if (mode === 3) {
    state.orbitYaw = state.heading;
    state.orbitPitch = 0.17;
  }

  human.setHeadVisible(mode !== 1);
  snapCam = true;
  app.dataset.mode = String(mode);

  for (const btn of camBtns) {
    const active = Number(btn.dataset.mode) === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  renderModeBanner(mode);
  // Apply the new camera in the same call so a mode switch never shows a stale view.
  updateCamera(0.016);
  if (flash) triggerFlash();
}

function updatePoseUI(name) {
  const input = sliders.find((el) => el.dataset.pose === name);
  if (!input) return;
  const val = Number(input.value);
  const min = Number(input.min);
  const max = Number(input.max);
  const pct = ((val - min) / (max - min)) * 100;
  input.style.setProperty('--fill', `${pct}%`);
  const out = $(`val-${name}`);
  if (out) out.textContent = `${val}°`;
  poseTarget[name] = val * DEG;
}

function resetPose({ silent = false } = {}) {
  for (const input of sliders) {
    input.value = '0';
    updatePoseUI(input.dataset.pose);
  }
  if (!silent) showToast('تمت إعادة ضبط الوضعية');
}

// ------------------------------------------------------------- mode actions
function setAuto(on, { quiet = false } = {}) {
  if (state.auto === on) return;
  state.auto = on;
  if (on) {
    const r = Math.hypot(state.pos.x, state.pos.z);
    state.autoR0 = r;
    state.autoAngle = r > 0.02 ? Math.atan2(state.pos.z, state.pos.x) : Math.PI / 2;
    state.autoT = 0;
    app.dataset.auto = 'on';
    btnAuto.classList.add('is-on');
    btnAuto.setAttribute('aria-pressed', 'true');
    btnAuto.setAttribute('aria-label', 'إيقاف المشي التجريبي');
    btnAuto.title = 'إيقاف المشي التجريبي';
    autoLabel.textContent = 'إيقاف المشي';
    if (!quiet) showToast('مشي تجريبي حول المنصة — أي حركة يدوية توقفه', 2600);
  } else {
    app.dataset.auto = 'off';
    btnAuto.classList.remove('is-on');
    btnAuto.setAttribute('aria-pressed', 'false');
    btnAuto.setAttribute('aria-label', 'مشي تجريبي حول المنصة');
    btnAuto.title = 'مشي تجريبي حول المنصة';
    autoLabel.textContent = 'مشي تجريبي';
    if (!quiet) showToast('توقّف المشي التجريبي');
  }
}

function toggleClothes({ silent = false } = {}) {
  state.clothes = !state.clothes;
  human.setClothesVisible(state.clothes);
  app.dataset.clothes = state.clothes ? 'on' : 'off';
  btnClothes.classList.toggle('is-on', state.clothes);
  btnClothes.setAttribute('aria-pressed', state.clothes ? 'true' : 'false');
  btnClothes.setAttribute('aria-label', state.clothes ? 'إخفاء الملابس' : 'إظهار الملابس');
  btnClothes.title = state.clothes ? 'إخفاء الملابس' : 'إظهار الملابس';
  if (!silent) showToast(state.clothes ? 'الملابس ظاهرة' : 'تم إخفاء الملابس — الجسم الأساسي');
}

function resetCharacter() {
  if (state.auto) setAuto(false, { quiet: true });
  state.pos.set(0, 0, 0);
  state.heading = 0;
  state.lookYaw = 0;
  state.lookPitch = 0;
  state.orbitYaw = 0;
  state.orbitPitch = 0.17;
  state.orbitDist = 3.35;
  state.secondOffset = 0;
  state.secondEyeY = 1.62;
  phase = 0;
  walk = 0;
  curSpeed = 0;
  snapCam = true;
  showToast('عادت الشخصية إلى مركز المنصة');
}

// ------------------------------------------------------------------ sliders
for (const input of sliders) {
  input.addEventListener('input', () => updatePoseUI(input.dataset.pose));
  // Once a slider is released, return keyboard focus to the scene so WASD works immediately.
  input.addEventListener('change', () => input.blur());
}
resetPose({ silent: true });

// --------------------------------------------------------------------- input
function endDrag(e) {
  if (!drag) return;
  if (e && e.pointerId !== undefined && e.pointerId !== drag.id) return;
  const id = drag.id;
  drag = null;
  document.body.classList.remove('is-dragging');
  try {
    canvas.releasePointerCapture(id);
  } catch {
    /* pointer already released */
  }
}

let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (state.panelOpen && window.innerWidth <= 1180 && e.pointerType !== 'mouse') {
    setPanel(false);
  }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
  document.body.classList.add('is-dragging');
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
  const sens = drag.touch ? 0.0062 : 0.0044;

  if (state.mode === 1) {
    state.lookYaw += dx * sens;
    state.lookPitch = clamp(state.lookPitch - dy * sens * 0.85, -1.22, 1.22);
  } else if (state.mode === 2) {
    state.secondOffset = clamp(state.secondOffset - dx * sens * 0.95, -1.1, 1.1);
    state.secondEyeY = clamp(state.secondEyeY - dy * sens * 0.38, 1.12, 2.05);
  } else {
    state.orbitYaw += dx * sens;
    state.orbitPitch = clamp(state.orbitPitch + dy * sens * 0.8, -0.12, 0.9);
  }
  e.preventDefault();
});

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('lostpointercapture', endDrag);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener(
  'wheel',
  (e) => {
    if (state.mode !== 3) return;
    state.orbitDist = clamp(state.orbitDist + e.deltaY * 0.0016, 2.2, 5.8);
    e.preventDefault();
  },
  { passive: false }
);

// ------------------------------------------------------------- touch joystick
let joyPointer = null;
function updateJoystick(e) {
  const rect = joystick.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const max = rect.width * 0.29;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const len = Math.hypot(dx, dy);
  if (len > max) {
    dx = (dx / len) * max;
    dy = (dy / len) * max;
  }
  state.joy.x = dx / max;
  state.joy.y = -dy / max;
  state.joy.active = true;
  joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
}

function resetJoystick() {
  joyPointer = null;
  state.joy.x = 0;
  state.joy.y = 0;
  state.joy.active = false;
  joystick.classList.remove('is-active');
  joyKnob.style.transform = 'translate(0px, 0px)';
}

joystick.addEventListener('pointerdown', (e) => {
  if (joyPointer !== null) return;
  joyPointer = e.pointerId;
  joystick.classList.add('is-active');
  try {
    joystick.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
  updateJoystick(e);
  e.preventDefault();
  e.stopPropagation();
});

joystick.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointer) return;
  updateJoystick(e);
  e.preventDefault();
});

const endJoy = (e) => {
  if (joyPointer === null) return;
  if (e && e.pointerId !== undefined && e.pointerId !== joyPointer) return;
  resetJoystick();
};
joystick.addEventListener('pointerup', endJoy);
joystick.addEventListener('pointercancel', endJoy);
joystick.addEventListener('lostpointercapture', endJoy);

// ------------------------------------------------------------------ keyboard
const HANDLED_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  let digit = '';
  if (code.startsWith('Digit')) digit = code.slice(5);
  else if (code.startsWith('Numpad')) digit = code.slice(6);
  if (digit === '1' || digit === '2' || digit === '3') {
    e.preventDefault();
    setMode(Number(digit));
    return;
  }

  const tag = e.target instanceof HTMLElement ? e.target.tagName : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') {
    if (code === 'Escape') e.target.blur();
    return;
  }

  if (code === 'Escape') {
    if (state.panelOpen) setPanel(false);
    return;
  }

  if (HANDLED_KEYS.has(code)) {
    held.add(code);
    e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  held.delete(e.code);
});

function clearInputs() {
  held.clear();
  endDrag();
  resetJoystick();
}

window.addEventListener('blur', clearInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearInputs();
});

// -------------------------------------------------------------- button wiring
for (const btn of camBtns) {
  btn.addEventListener('click', () => setMode(Number(btn.dataset.mode)));
}
btnPanel.addEventListener('click', () => setPanel(!state.panelOpen));
btnPanelClose.addEventListener('click', () => setPanel(false));
btnAuto.addEventListener('click', () => setAuto(!state.auto));
btnClothes.addEventListener('click', () => toggleClothes());
btnReset.addEventListener('click', resetCharacter);
btnResetPose.addEventListener('click', () => resetPose());
btnClothes.setAttribute('aria-label', 'إخفاء الملابس');

// ------------------------------------------------------------------- resize
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  world.resize(w, h);
  const wide = w > 1180 && !coarsePointer;
  if (wide !== lastWide) {
    lastWide = wide;
    setPanel(wide);
  }
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 120));

// ------------------------------------------------------------------- camera
const desiredPos = new THREE.Vector3();
const desiredQuat = new THREE.Quaternion();
const camPos = new THREE.Vector3();
const camQuat = new THREE.Quaternion();
const _target = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _mat = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

function desiredFovFor(mode) {
  const portrait = world.camera.aspect < 0.82;
  if (mode === 1) return portrait ? 74 : 68;
  if (mode === 2) return portrait ? 58 : 46;
  return portrait ? 58 : 44;
}

/** Writes the ideal camera position/quaternion for the current mode into the shared temporaries. */
function computeCamera() {
  const portrait = world.camera.aspect < 0.82;
  const h = state.heading;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const px = state.pos.x;
  const pz = state.pos.z;

  if (state.mode === 1) {
    const bob = walk * 0.017 * Math.sin(phase * 2);
    desiredPos.set(px + fx * 0.085, EYE_HEIGHT + bob, pz + fz * 0.085);
    _euler.set(state.lookPitch, state.lookYaw + Math.PI, 0, 'YXZ');
    desiredQuat.setFromEuler(_euler);
  } else if (state.mode === 2) {
    const dist = portrait ? 3.5 : 2.95;
    const yaw = h + state.secondOffset;
    desiredPos.set(px + Math.sin(yaw) * dist, state.secondEyeY, pz + Math.cos(yaw) * dist);
    _target.set(px + fx * 0.02, 0.95, pz + fz * 0.02);
    _mat.lookAt(desiredPos, _target, UP);
    desiredQuat.setFromRotationMatrix(_mat);
  } else {
    const dist = state.orbitDist * (portrait ? 1.06 : 1.0);
    const cp = Math.cos(state.orbitPitch);
    const sp = Math.sin(state.orbitPitch);
    _target.set(px, 0.97, pz);
    desiredPos.set(px - Math.sin(state.orbitYaw) * dist * cp, _target.y + dist * sp, pz - Math.cos(state.orbitYaw) * dist * cp);
    _mat.lookAt(desiredPos, _target, UP);
    desiredQuat.setFromRotationMatrix(_mat);
  }
}

function updateCamera(dt) {
  computeCamera();
  const fov = desiredFovFor(state.mode);
  if (Math.abs(world.camera.fov - fov) > 0.01) {
    world.camera.fov = fov;
    world.camera.updateProjectionMatrix();
  }

  if (snapCam || state.mode === 1) {
    camPos.copy(desiredPos);
    camQuat.copy(desiredQuat);
    snapCam = false;
  } else {
    const kp = 1 - Math.exp(-15 * dt);
    const kr = 1 - Math.exp(-16 * dt);
    camPos.lerp(desiredPos, kp);
    camQuat.slerp(desiredQuat, kr);
  }
  world.camera.position.copy(camPos);
  world.camera.quaternion.copy(camQuat);
}

// ---------------------------------------------------------------- simulation
function readLookKeys(dt) {
  const yawKey = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0);
  const pitchKey = (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0);
  if (!yawKey && !pitchKey) return;

  if (state.mode === 1) {
    state.lookYaw += yawKey * 1.9 * dt;
    state.lookPitch = clamp(state.lookPitch + pitchKey * 1.2 * dt, -1.22, 1.22);
  } else if (state.mode === 2) {
    state.secondOffset = clamp(state.secondOffset - yawKey * 1.25 * dt, -1.1, 1.1);
    state.secondEyeY = clamp(state.secondEyeY + pitchKey * 0.55 * dt, 1.12, 2.05);
  } else {
    state.orbitYaw += yawKey * 1.7 * dt;
    state.orbitPitch = clamp(state.orbitPitch + pitchKey * 0.85 * dt, -0.12, 0.9);
  }
}

function updateSimulation(dt) {
  readLookKeys(dt);

  // Manual movement input: keyboard + joystick, normalised to a unit disc.
  let fb = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0) + state.joy.y;
  let rl = (held.has('KeyD') ? 1 : 0) - (held.has('KeyA') ? 1 : 0) + state.joy.x;
  const rawLen = Math.hypot(fb, rl);
  if (rawLen < 0.1) {
    fb = 0;
    rl = 0;
  } else if (rawLen > 1) {
    fb /= rawLen;
    rl /= rawLen;
  }
  const len = Math.hypot(fb, rl);
  const manual = len > 0.1;

  if (manual && state.auto) {
    setAuto(false, { quiet: true });
  }

  let walkTarget = 0;
  let stride = 0;

  if (state.auto) {
    state.autoT += dt;
    const r = AUTO_RADIUS + (state.autoR0 - AUTO_RADIUS) * Math.exp(-1.4 * state.autoT);
    const omega = WALK_SPEED / AUTO_RADIUS;
    const angle = state.autoAngle + omega * state.autoT;
    state.pos.x = Math.cos(angle) * r;
    state.pos.z = Math.sin(angle) * r;
    state.heading = -angle;
    stride = Math.min(1, Math.max(0.18, r / AUTO_RADIUS));
    curSpeed = omega * r;
    walkTarget = 1;
    // Keep the view following the path, while still letting the user look around.
    if (state.mode === 1) {
      state.lookYaw = dampAngle(state.lookYaw, state.heading, 3.4, dt);
      state.lookPitch = damp(state.lookPitch, -0.05, 1.8, dt);
    } else if (state.mode === 2) {
      state.secondOffset = damp(state.secondOffset, 0, 2.4, dt);
    } else if (!drag) {
      state.orbitYaw = dampAngle(state.orbitYaw, state.heading, 2.6, dt);
    }
  } else {
    if (state.mode === 1) {
      state.heading = state.lookYaw;
      const sh = Math.sin(state.heading);
      const ch = Math.cos(state.heading);
      const vx = sh * fb + ch * rl;
      const vz = ch * fb - sh * rl;
      state.pos.x += vx * WALK_SPEED * dt;
      state.pos.z += vz * WALK_SPEED * dt;
      curSpeed = len * WALK_SPEED;
      stride = len * (fb < -0.15 ? -1 : 1);
    } else if (state.mode === 2) {
      state.heading += rl * TURN_SPEED * dt;
      const move = fb * (fb < 0 ? 0.72 : 1);
      state.pos.x += Math.sin(state.heading) * move * WALK_SPEED * dt;
      state.pos.z += Math.cos(state.heading) * move * WALK_SPEED * dt;
      curSpeed = Math.abs(move) * WALK_SPEED;
      stride = move;
      // While moving, the observer glides back in front of the character.
      if (manual) state.secondOffset = damp(state.secondOffset, 0, 2.2, dt);
    } else {
      const sh = Math.sin(state.orbitYaw);
      const ch = Math.cos(state.orbitYaw);
      const vx = sh * fb + ch * rl;
      const vz = ch * fb - sh * rl;
      if (len > 0.1) {
        state.pos.x += vx * WALK_SPEED * dt;
        state.pos.z += vz * WALK_SPEED * dt;
        const targetHeading = Math.atan2(vx, vz);
        state.heading = dampAngle(state.heading, targetHeading, 12, dt);
        curSpeed = len * WALK_SPEED;
        stride = len;
      }
    }
    walkTarget = curSpeed > 0.12 ? 1 : 0;
    if (!manual) curSpeed = 0;

    // Stay on the stage
    const rr = Math.hypot(state.pos.x, state.pos.z);
    if (rr > MAX_STAGE_R) {
      state.pos.x *= MAX_STAGE_R / rr;
      state.pos.z *= MAX_STAGE_R / rr;
      walkTarget = 0;
      curSpeed = 0;
    }
  }

  walk = damp(walk, walkTarget, walkTarget > walk ? 8 : 10, dt);
  if (walk < 0.002) walk = 0;
  phase += dt * 6.45 * stride;
  if (phase > Math.PI * 200 || phase < -Math.PI * 200) phase = phase % (Math.PI * 2);

  for (const k of Object.keys(poseNow)) {
    poseNow[k] = damp(poseNow[k], poseTarget[k], 14, dt);
  }

  // Apply to the rig
  human.root.position.set(state.pos.x, 0, state.pos.z);
  human.root.rotation.y = state.heading;
  poseHuman(human, elapsed, { phase, walk, pose: poseNow });
}

// --------------------------------------------------------------------- loop
let elapsed = 0;
let lastNow = performance.now();
let fpsAccum = 0;
let fpsFrames = 0;
let firstFrameDone = false;

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastNow) / 1000;
  lastNow = now;
  const dt = clamp(rawDt, 0.001, 0.05);
  elapsed += dt;

  updateSimulation(dt);
  world.update(dt, elapsed, state.pos, curSpeed);
  updateCamera(dt);
  world.renderer.render(world.scene, world.camera);

  // FPS read-out (desktop HUD)
  fpsAccum += rawDt;
  fpsFrames += 1;
  if (fpsAccum >= 0.5) {
    currentFps = Math.round(fpsFrames / fpsAccum);
    fpsEl.textContent = `${Math.min(240, currentFps)}`;
    fpsAccum = 0;
    fpsFrames = 0;
  }

  if (!firstFrameDone) {
    firstFrameDone = true;
    loadingEl.classList.add('is-done');
    document.body.classList.add('is-ready');
    document.documentElement.dataset.ready = '1';
    window.setTimeout(() => showToast('مرحباً بك في بَشَر — جرّب المنظور الثاني «عين الآخر» بالمفتاح 2', 3600), 700);
  }
}

// --------------------------------------------------------------------- init
renderModeBanner(1);
app.dataset.mode = '1';
human.setHeadVisible(false);
setPanel(state.panelOpen);
for (const input of sliders) {
  input.value = '0';
  updatePoseUI(input.dataset.pose);
  poseNow[input.dataset.pose] = 0;
}
// Mount the head correctly even before the first frame, so the initial camera is right.
snapCam = true;
lastNow = performance.now();
requestAnimationFrame(frame);

// Small read-only surface for automated checks and curious users.
window.__bashar = {
  getState() {
    return {
      mode: state.mode,
      x: Number(state.pos.x.toFixed(3)),
      y: Number(state.pos.z.toFixed(3)),
      heading: Number(wrapPi(state.heading).toFixed(3)),
      walk: Number(walk.toFixed(2)),
      speed: Number(curSpeed.toFixed(2)),
      clothes: state.clothes,
      auto: state.auto,
      panelOpen: state.panelOpen,
      pose: Object.fromEntries(Object.entries(poseNow).map(([k, v]) => [k, Number((v / DEG).toFixed(1))])),
      camera: world.camera.position.toArray().map((n) => Number(n.toFixed(3))),
      fov: world.camera.fov,
      fps: currentFps,
      headVisible: human.parts.head.visible,
    };
  },
  /** World + projected screen positions of key joints, handy for automated checks. */
  getLandmarks() {
    const v = new THREE.Vector3();
    const out = {};
    for (const [name, obj] of Object.entries(human.parts)) {
      if (!obj || !obj.isObject3D) continue;
      obj.getWorldPosition(v);
      const worldPos = v.toArray().map((n) => Number(n.toFixed(3)));
      v.project(world.camera);
      out[name] = {
        world: worldPos,
        screen: [Math.round((v.x * 0.5 + 0.5) * window.innerWidth), Math.round((-v.y * 0.5 + 0.5) * window.innerHeight)],
      };
    }
    return out;
  },
};
