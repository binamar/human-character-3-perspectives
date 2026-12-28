import * as THREE from 'three';
import { skinColorTexture, skinBumpTexture, fabricTexture } from './textures.js';

/** Total standing height in metres. */
export const HUMAN_HEIGHT = 1.77;
/** World-space eye height; the first-person camera lives here. */
export const EYE_HEIGHT = 1.642;

const HIP_Y = 0.955;
const THIGH_LEN = 0.43;
const SHIN_LEN = 0.41;
const UPPER_ARM_LEN = 0.295;
const FOREARM_LEN = 0.255;

// Shared low-cost primitives (scaled per mesh so we keep geometry count low).
const SPHERE = new THREE.SphereGeometry(1, 24, 16);
const SPHERE_MID = new THREE.SphereGeometry(1, 16, 10);
const SPHERE_LOW = new THREE.SphereGeometry(1, 10, 8);

function orb(mat, rx, ry, rz, x, y, z, opts = {}) {
  const mesh = new THREE.Mesh(opts.low ? SPHERE_LOW : opts.mid ? SPHERE_MID : SPHERE, mat);
  mesh.scale.set(rx, ry, rz);
  mesh.position.set(x, y, z);
  if (opts.rot) mesh.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  return mesh;
}

/** Build a smooth LatheGeometry from [y, radius] pairs. Points must be ordered bottom → top. */
function latheMesh(mat, pts, opts = {}) {
  const vecs = pts.map(([y, r]) => new THREE.Vector2(Math.max(r, 0.0001), y));
  const geo = new THREE.LatheGeometry(vecs, opts.segments || 24);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.z = opts.scaleZ || 1;
  mesh.castShadow = opts.cast !== false;
  mesh.receiveShadow = opts.receive !== false;
  if (opts.pos) mesh.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  return mesh;
}

/** Rounded, slightly bulging limb profile from y=-length up to a rounded cap at y≈0. Returns [y, r]. */
function limbPoints(length, rTop, rBottom, bulge = 1.04) {
  const pts = [];
  const cB = rBottom * 0.62;
  const cT = rTop * 0.62;
  pts.push([-length - cB, 0.0001]);
  for (let i = 1; i <= 3; i++) {
    const a = (i / 3) * Math.PI * 0.5;
    pts.push([-length - cB * Math.cos(a), rBottom * Math.sin(a)]);
  }
  for (let i = 1; i <= 7; i++) {
    const t = i / 7;
    const b = 1 + (bulge - 1) * Math.sin(Math.PI * t);
    pts.push([-length + length * t, (rBottom + (rTop - rBottom) * t) * b]);
  }
  for (let i = 1; i <= 3; i++) {
    const a = (i / 3) * Math.PI * 0.5;
    pts.push([cT * Math.sin(a), rTop * Math.cos(a)]);
  }
  return pts;
}

function limbMesh(mat, length, rTop, rBottom, bulge, opts = {}) {
  return latheMesh(mat, limbPoints(length, rTop, rBottom, bulge), {
    segments: opts.segments || 20,
    scaleZ: opts.scaleZ || 1,
    cast: opts.cast,
    pos: opts.pos,
  });
}

function capsuleGeo(radius, totalLength, radial = 8) {
  const body = Math.max(0.002, totalLength - radius * 2);
  return new THREE.CapsuleGeometry(radius, body, 3, radial);
}

function material(params) {
  return new THREE.MeshPhysicalMaterial(params);
}

/**
 * Creates the complete procedural human.
 * The rig is a hierarchy of groups (hips → waist → chest → neck → head, plus limbs),
 * which lets the animation code pose every joint directly without a skinning step.
 */
export function createHuman() {
  const root = new THREE.Group();
  root.name = 'Bashar';

  // ---------------------------------------------------------------- materials
  const skinMap = skinColorTexture();
  const skinBump = skinBumpTexture();
  const fabricMap = fabricTexture();

  const skinMat = material({
    map: skinMap,
    bumpMap: skinBump,
    bumpScale: 0.55,
    roughness: 0.6,
    metalness: 0,
    clearcoat: 0.07,
    clearcoatRoughness: 0.55,
    sheen: 0.3,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color('#ffb891'),
  });
  const skinWarmMat = skinMat.clone();
  skinWarmMat.color.set('#e3c8b8');
  skinWarmMat.bumpMap = null;

  const hairMat = material({
    color: '#1b130f',
    roughness: 0.5,
    metalness: 0.02,
    clearcoat: 0.12,
    clearcoatRoughness: 0.5,
    sheen: 0.7,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color('#8f6648'),
  });
  const browMat = new THREE.MeshStandardMaterial({ color: '#241711', roughness: 0.85 });
  const eyeWhiteMat = material({ color: '#f2ece2', roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const irisMat = material({ color: '#5b3620', roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.15 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#0b0806', roughness: 0.35 });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const lipMat = material({ color: '#a65f55', roughness: 0.48, clearcoat: 0.18, clearcoatRoughness: 0.5 });
  const nostrilMat = new THREE.MeshStandardMaterial({ color: '#6f4636', roughness: 0.8 });

  const tealMat = new THREE.MeshStandardMaterial({
    map: fabricMap, color: '#1f6970', roughness: 0.86, metalness: 0,
  });
  const tealDsMat = new THREE.MeshStandardMaterial({
    map: fabricMap, color: '#1f6970', roughness: 0.86, metalness: 0, side: THREE.DoubleSide,
  });
  const tealDarkMat = new THREE.MeshStandardMaterial({ color: '#154c52', roughness: 0.82 });
  const shortsMat = new THREE.MeshStandardMaterial({
    map: fabricMap, color: '#262b33', roughness: 0.9, metalness: 0, side: THREE.DoubleSide,
  });
  const shortsSingleMat = new THREE.MeshStandardMaterial({
    map: fabricMap, color: '#262b33', roughness: 0.9, metalness: 0,
  });
  const shortsBandMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.88 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#e8dcc6', roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#20333a', roughness: 0.62 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#e3d8c6', roughness: 0.74 });

  const clothes = [];

  // -------------------------------------------------------------------- torso
  const hips = new THREE.Group();
  hips.position.set(0, HIP_Y, 0);
  root.add(hips);

  const pelvisMesh = latheMesh(skinMat, [
    [-0.09, 0.118], [-0.065, 0.148], [-0.03, 0.166], [0.015, 0.167],
    [0.055, 0.158], [0.09, 0.150], [0.115, 0.146],
  ], { scaleZ: 0.66, segments: 28 });
  hips.add(pelvisMesh);

  const waist = new THREE.Group();
  waist.position.set(0, 0.09, 0);
  hips.add(waist);
  const waistMesh = latheMesh(skinMat, [
    [-0.06, 0.140], [-0.02, 0.137], [0.03, 0.138], [0.08, 0.143],
    [0.12, 0.150], [0.155, 0.155],
  ], { scaleZ: 0.66, segments: 28 });
  waist.add(waistMesh);

  const chest = new THREE.Group();
  chest.position.set(0, 0.15, 0);
  waist.add(chest);
  const chestMesh = latheMesh(skinMat, [
    [-0.09, 0.143], [-0.06, 0.150], [-0.02, 0.158], [0.02, 0.164],
    [0.06, 0.174], [0.10, 0.190], [0.14, 0.202], [0.175, 0.208],
    [0.205, 0.205], [0.23, 0.188], [0.252, 0.150], [0.265, 0.100], [0.275, 0.060],
  ], { scaleZ: 0.61, segments: 30 });
  chest.add(chestMesh);

  // Subtle collarbones and chest plane give the bare torso a little anatomy.
  for (const s of [-1, 1]) {
    const clavicle = orb(skinMat, 0.062, 0.009, 0.010, s * 0.072, 0.236, 0.078, {
      mid: true, rot: [0.15, s * -0.25, s * 0.17], cast: false,
    });
    chest.add(clavicle);
  }

  const neck = new THREE.Group();
  neck.position.set(0, 0.262, 0);
  chest.add(neck);
  const neckMesh = latheMesh(skinMat, [
    [-0.035, 0.068], [-0.02, 0.066], [0.005, 0.060], [0.045, 0.055],
    [0.085, 0.056], [0.108, 0.062], [0.118, 0.050],
  ], { scaleZ: 0.92, segments: 24 });
  neck.add(neckMesh);

  // --------------------------------------------------------------------- head
  const head = new THREE.Group();
  head.position.set(0, 0.10, 0);
  neck.add(head);

  // Cranium + jaw + chin
  head.add(orb(skinMat, 0.086, 0.112, 0.098, 0, 0.105, -0.006));
  head.add(orb(skinMat, 0.069, 0.066, 0.076, 0, 0.024, 0.018));
  head.add(orb(skinMat, 0.035, 0.030, 0.031, 0, -0.012, 0.048));

  // Ears
  for (const s of [-1, 1]) {
    const ear = orb(skinMat, 0.012, 0.028, 0.019, s * 0.087, 0.074, -0.005, {
      rot: [0, s * 0.28, s * -0.1], cast: false,
    });
    head.add(ear);
    head.add(orb(skinWarmMat, 0.006, 0.017, 0.011, s * 0.092, 0.076, 0.002, {
      low: true, rot: [0, s * 0.28, s * -0.1], cast: false, receive: false,
    }));
  }

  // Eyes: sclera, iris, pupil, catch-light, upper and lower lids
  for (const s of [-1, 1]) {
    const ex = s * 0.0335;
    const ey = 0.09;
    head.add(orb(eyeWhiteMat, 0.0165, 0.0094, 0.0102, ex, ey, 0.0802, { cast: false }));
    head.add(orb(irisMat, 0.0069, 0.0069, 0.0024, ex, ey, 0.0892, { low: true, cast: false, receive: false }));
    head.add(orb(pupilMat, 0.0032, 0.0032, 0.0013, ex, ey, 0.0911, { low: true, cast: false, receive: false }));
    head.add(orb(glintMat, 0.0014, 0.0014, 0.0009, ex - 0.0022, ey + 0.0026, 0.092, {
      low: true, cast: false, receive: false,
    }));

    // Upper lid, shaped like a relaxed almond
    head.add(orb(skinMat, 0.0205, 0.0078, 0.012, ex, ey + 0.0052, 0.0790, {
      mid: true, rot: [-0.1, 0, s * -0.08], cast: false,
    }));
    // Lower lid
    head.add(orb(skinMat, 0.0185, 0.0042, 0.009, ex, ey - 0.0068, 0.0794, {
      mid: true, cast: false,
    }));
    // Brow ridge + eyebrow
    head.add(orb(skinMat, 0.029, 0.0075, 0.012, ex, ey + 0.0235, 0.0750, { mid: true, cast: false }));
    head.add(orb(browMat, 0.0265, 0.0052, 0.0065, s * 0.035, 0.1165, 0.0885, {
      mid: true, rot: [0.05, s * -0.18, s * -0.11], cast: false, receive: false,
    }));
  }

  // Nose: bridge, body, tip, alae, nostrils
  head.add(orb(skinMat, 0.0105, 0.031, 0.0135, 0, 0.089, 0.086, { mid: true, cast: false }));
  head.add(orb(skinMat, 0.0135, 0.026, 0.0165, 0, 0.064, 0.0965, { mid: true }));
  head.add(orb(skinMat, 0.0165, 0.0135, 0.0145, 0, 0.050, 0.1095, { mid: true }));
  for (const s of [-1, 1]) {
    head.add(orb(skinMat, 0.0085, 0.009, 0.009, s * 0.0135, 0.049, 0.1005, { low: true, cast: false }));
    head.add(orb(nostrilMat, 0.0042, 0.0026, 0.0042, s * 0.0095, 0.0435, 0.1055, {
      low: true, rot: [0.3, 0, 0], cast: false, receive: false,
    }));
  }

  // Lips built from small tubes following a gentle smile curve
  const tubeFromPoints = (mat, pts, radius, radial = 7) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const geo = new THREE.TubeGeometry(curve, 18, radius, radial, false);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  };
  head.add(tubeFromPoints(lipMat, [
    [-0.0235, 0.0125, 0.0835], [-0.011, 0.0165, 0.0940], [0, 0.0138, 0.0985],
    [0.011, 0.0165, 0.0940], [0.0235, 0.0125, 0.0835],
  ], 0.0042));
  head.add(tubeFromPoints(lipMat, [
    [-0.0215, 0.0092, 0.0845], [-0.010, 0.0040, 0.0950], [0, 0.0028, 0.0975],
    [0.010, 0.0040, 0.0950], [0.0215, 0.0092, 0.0845],
  ], 0.0050));
  // Philtrum + shadow under the lower lip
  head.add(orb(skinWarmMat, 0.005, 0.009, 0.004, 0, 0.027, 0.0945, { low: true, cast: false, receive: false }));

  // Hair: cap + back mass + sides + quiff pieces
  const capGeo = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.43);
  const hairCap = new THREE.Mesh(capGeo, hairMat);
  hairCap.scale.set(0.0895, 0.1155, 0.102);
  hairCap.position.set(0, 0.1055, -0.006);
  hairCap.castShadow = true;
  head.add(hairCap);
  head.add(orb(hairMat, 0.086, 0.083, 0.067, 0, 0.076, -0.045));
  head.add(orb(hairMat, 0.062, 0.036, 0.035, 0, 0.028, -0.073, { mid: true }));
  for (const s of [-1, 1]) {
    head.add(orb(hairMat, 0.017, 0.052, 0.062, s * 0.078, 0.111, -0.013, {
      mid: true, rot: [0.05, 0, s * 0.06],
    }));
    // short sideburn in front of the ear
    head.add(orb(hairMat, 0.006, 0.022, 0.012, s * 0.080, 0.086, 0.020, {
      low: true, rot: [0, 0, s * -0.05], cast: false,
    }));
  }
  // Textured top / fringe
  head.add(orb(hairMat, 0.067, 0.038, 0.072, 0, 0.185, 0.012, { mid: true, rot: [-0.12, 0, 0] }));
  head.add(orb(hairMat, 0.040, 0.025, 0.026, -0.034, 0.158, 0.080, {
    mid: true, rot: [0.2, -0.15, 0.28],
  }));
  head.add(orb(hairMat, 0.046, 0.022, 0.026, 0.012, 0.168, 0.082, {
    mid: true, rot: [0.15, 0.12, -0.18],
  }));
  head.add(orb(hairMat, 0.030, 0.020, 0.024, 0.050, 0.155, 0.070, {
    mid: true, rot: [0.15, 0.3, -0.32],
  }));
  head.add(orb(hairMat, 0.032, 0.020, 0.025, -0.058, 0.146, 0.054, {
    mid: true, rot: [0.1, -0.4, 0.36],
  }));

  // --------------------------------------------------------------------- arms
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.183, 0.207, 0.004);
    chest.add(shoulder);

    // Deltoid cap
    shoulder.add(orb(skinMat, 0.061, 0.073, 0.066, side * 0.006, 0.002, 0, { mid: true }));

    // Upper arm
    const upperArm = limbMesh(skinMat, UPPER_ARM_LEN, 0.052, 0.0435, 1.07);
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(0, -UPPER_ARM_LEN, 0);
    shoulder.add(forearm);
    // Elbow
    forearm.add(orb(skinMat, 0.0435, 0.045, 0.0445, 0, 0, 0, { mid: true }));
    forearm.add(orb(skinMat, 0.024, 0.03, 0.022, 0, -0.004, -0.030, { low: true, cast: false }));
    // Forearm
    const foreMesh = limbMesh(skinMat, FOREARM_LEN, 0.047, 0.033, 1.07);
    forearm.add(foreMesh);
    // Forearm muscle hint
    forearm.add(orb(skinMat, 0.040, 0.072, 0.043, 0, -0.068, 0.004, { mid: true }));
    // Wrist
    forearm.add(orb(skinMat, 0.0315, 0.031, 0.0315, 0, -FOREARM_LEN, 0, { mid: true, cast: false }));

    // Hand: palm, four fingers (two phalanges), thumb
    const hand = new THREE.Group();
    hand.position.set(0, -FOREARM_LEN, 0);
    forearm.add(hand);

    const palmGeo = capsuleGeo(0.024, 0.102, 14);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.scale.set(1.02, 1, 1.72);
    palm.position.set(0, -0.052, 0);
    palm.castShadow = true;
    palm.receiveShadow = true;
    hand.add(palm);

    // Fingers hang down; they curl gently toward the palm (-side on X).
    const fingerDefs = [
      { z: 0.0305, len: 0.070, r: 0.0097, curl: 0.16, fan: 0.06 },
      { z: 0.0100, len: 0.078, r: 0.0100, curl: 0.22, fan: 0.01 },
      { z: -0.0105, len: 0.072, r: 0.0094, curl: 0.28, fan: -0.04 },
      { z: -0.0300, len: 0.059, r: 0.0082, curl: 0.34, fan: -0.09 },
    ];
    for (const f of fingerDefs) {
      const fg = new THREE.Group();
      fg.position.set(0, -0.094, f.z);
      fg.rotation.set(f.fan, 0, -side * f.curl);
      hand.add(fg);

      const l1 = f.len * 0.56;
      const m1 = new THREE.Mesh(capsuleGeo(f.r, l1, 8), skinMat);
      m1.position.y = -l1 / 2;
      m1.castShadow = false;
      fg.add(m1);

      const dg = new THREE.Group();
      dg.position.y = -l1;
      dg.rotation.z = -side * f.curl * 1.35;
      fg.add(dg);
      const l2 = f.len * 0.47;
      const m2 = new THREE.Mesh(capsuleGeo(f.r * 0.88, l2, 8), skinMat);
      m2.position.y = -l2 / 2;
      m2.castShadow = false;
      dg.add(m2);
    }

    // Thumb
    const thumb = new THREE.Group();
    thumb.position.set(-side * 0.010, -0.046, 0.041);
    thumb.rotation.set(-0.62, side * -0.18, -side * 0.78);
    hand.add(thumb);
    const t1 = 0.050;
    const tm1 = new THREE.Mesh(capsuleGeo(0.0117, t1, 8), skinMat);
    tm1.position.y = -t1 / 2;
    tm1.castShadow = false;
    thumb.add(tm1);
    const tg = new THREE.Group();
    tg.position.y = -t1;
    tg.rotation.set(-0.12, 0, -side * 0.35);
    thumb.add(tg);
    const t2 = 0.042;
    const tm2 = new THREE.Mesh(capsuleGeo(0.0103, t2, 8), skinMat);
    tm2.position.y = -t2 / 2;
    tm2.castShadow = false;
    tg.add(tm2);

    return { shoulder, forearm, hand };
  }

  // Facing +Z, the character's anatomical right side is -X (viewer's left when seen from the front).
  const armR = buildArm(-1);
  const armL = buildArm(1);

  // --------------------------------------------------------------------- legs
  function buildLeg(side) {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(side * 0.096, -0.03, 0);
    hips.add(hipJoint);

    // Thigh
    const thighMesh = limbMesh(skinMat, THIGH_LEN, 0.087, 0.057, 1.07, { scaleZ: 0.97 });
    hipJoint.add(thighMesh);
    // Upper thigh / hip fill so the joint stays full when the leg lifts
    hipJoint.add(orb(skinMat, 0.077, 0.075, 0.081, side * -0.004, 0.005, 0, { mid: true, cast: false }));

    const shin = new THREE.Group();
    shin.position.set(0, -THIGH_LEN, 0);
    hipJoint.add(shin);
    // Knee + patella
    shin.add(orb(skinMat, 0.056, 0.058, 0.058, 0, 0, 0, { mid: true }));
    shin.add(orb(skinMat, 0.034, 0.038, 0.020, 0, 0.006, 0.040, { mid: true, cast: false }));
    // Shin
    const shinMesh = limbMesh(skinMat, SHIN_LEN, 0.053, 0.035, 1.06, { scaleZ: 1.06 });
    shin.add(shinMesh);
    // Calf
    shin.add(orb(skinMat, 0.047, 0.098, 0.050, 0, -0.118, -0.024, { mid: true }));
    // Ankle
    shin.add(orb(skinMat, 0.038, 0.042, 0.040, 0, -SHIN_LEN, 0, { mid: true, cast: false }));

    // Foot: ankle at y=0 world 0.085, sole at local y=-0.085
    const foot = new THREE.Group();
    foot.position.set(0, -SHIN_LEN, 0);
    shin.add(foot);

    foot.add(orb(skinMat, 0.041, 0.044, 0.052, 0, -0.044, -0.018));
    foot.add(orb(skinMat, 0.045, 0.037, 0.086, 0, -0.049, 0.036));
    foot.add(orb(skinMat, 0.052, 0.028, 0.060, 0, -0.059, 0.112));

    // Toes (medial = toward the body centre)
    const med = -side;
    const toeDefs = [
      { x: med * 0.030, rx: 0.0195, ry: 0.0170, rz: 0.028, z: 0.174, y: -0.068 },
      { x: med * 0.005, rx: 0.0135, ry: 0.0155, rz: 0.027, z: 0.183, y: -0.069 },
      { x: -med * 0.015, rx: 0.0123, ry: 0.0145, rz: 0.024, z: 0.179, y: -0.069 },
      { x: -med * 0.032, rx: 0.0112, ry: 0.0133, rz: 0.022, z: 0.171, y: -0.069 },
      { x: -med * 0.047, rx: 0.0102, ry: 0.0122, rz: 0.019, z: 0.160, y: -0.069 },
    ];
    for (const t of toeDefs) {
      foot.add(orb(skinMat, t.rx, t.ry, t.rz, t.x, t.y, t.z, { mid: true, cast: false }));
    }

    // Sneaker (visible only with clothes on)
    const shoe = new THREE.Group();
    foot.add(shoe);
    clothes.push(shoe);

    const soleMesh = new THREE.Mesh(capsuleGeo(0.051, 0.286, 18), soleMat);
    soleMesh.rotation.x = Math.PI / 2;
    soleMesh.scale.set(1, 1, 0.42);
    soleMesh.position.set(0, -0.065, 0.052);
    soleMesh.castShadow = true;
    soleMesh.receiveShadow = true;
    shoe.add(soleMesh);


    shoe.add(orb(shoeMat, 0.051, 0.047, 0.100, 0, -0.035, 0.032));
    shoe.add(orb(shoeMat, 0.045, 0.043, 0.045, 0, -0.030, -0.028));
    shoe.add(orb(creamMat, 0.052, 0.034, 0.059, 0, -0.040, 0.113, { mid: true }));
    shoe.add(orb(tealDarkMat, 0.029, 0.019, 0.048, 0, 0.002, 0.035, { mid: true }));
    shoe.add(orb(creamMat, 0.034, 0.032, 0.020, 0, -0.024, -0.062, { mid: true }));
    // Laces across the tongue
    for (const [y, z] of [[0.004, 0.018], [-0.001, 0.040], [-0.011, 0.062]]) {
      shoe.add(orb(creamMat, 0.047, 0.0045, 0.006, 0, y, z, { low: true, cast: false, receive: false }));
    }
    // Padded collar
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.012, 7, 22), tealDarkMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, -0.002, -0.016);
    collar.scale.set(1, 0.86, 1);
    shoe.add(collar);

    return { hipJoint, shin, foot };
  }

  const legR = buildLeg(-1);
  const legL = buildLeg(1);

  // ------------------------------------------------------------------ clothes
  // Crew-neck T-shirt
  const shirt = latheMesh(tealDsMat, [
    [-0.265, 0.170], [-0.255, 0.173], [-0.22, 0.171], [-0.16, 0.166],
    [-0.10, 0.165], [-0.05, 0.170], [0.0, 0.178], [0.05, 0.190],
    [0.10, 0.203], [0.14, 0.216], [0.175, 0.223], [0.205, 0.219],
    [0.23, 0.200], [0.252, 0.161], [0.266, 0.108], [0.272, 0.082],
  ], { scaleZ: 0.64, segments: 30 });
  chest.add(shirt);
  clothes.push(shirt);

  const collarRib = new THREE.Mesh(new THREE.TorusGeometry(0.069, 0.0125, 9, 36), tealDarkMat);
  collarRib.rotation.x = Math.PI / 2;
  collarRib.scale.set(1, 0.94, 1);
  collarRib.position.set(0, 0.268, 0.002);
  collarRib.castShadow = true;
  chest.add(collarRib);
  clothes.push(collarRib);

  // Sleeves are children of the upper arm so they follow shoulder rotation.
  for (const arm of [armR, armL]) {
    const sleeve = latheMesh(tealDsMat, [
      [-0.158, 0.069], [-0.152, 0.071], [-0.12, 0.0715], [-0.08, 0.073],
      [-0.04, 0.075], [0.0, 0.077], [0.035, 0.076], [0.055, 0.070],
      [0.070, 0.056], [0.080, 0.036], [0.083, 0.0001],
    ], { segments: 22 });
    arm.shoulder.add(sleeve);
    clothes.push(sleeve);

    // Plain hem band for a touch of tailoring
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.0712, 0.0036, 6, 26), tealDarkMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = -0.154;
    arm.shoulder.add(hem);
    clothes.push(hem);
  }

  // Shorts: hip shell, waistband, legs, drawstring
  const shortsHip = latheMesh(shortsMat, [
    [-0.102, 0.140], [-0.094, 0.152], [-0.06, 0.170], [-0.025, 0.181],
    [0.015, 0.181], [0.055, 0.172], [0.09, 0.163], [0.112, 0.159],
  ], { scaleZ: 0.675, segments: 30 });
  hips.add(shortsHip);
  clothes.push(shortsHip);

  const waistband = new THREE.Mesh(new THREE.TorusGeometry(0.157, 0.015, 8, 40), shortsBandMat);
  waistband.rotation.x = Math.PI / 2;
  waistband.scale.set(1, 0.675, 1);
  waistband.position.y = 0.102;
  waistband.castShadow = true;
  hips.add(waistband);
  clothes.push(waistband);

  for (const leg of [legR, legL]) {
    const legShell = latheMesh(shortsMat, [
      [-0.305, 0.090], [-0.308, 0.102], [-0.298, 0.103], [-0.25, 0.101],
      [-0.17, 0.099], [-0.09, 0.101], [-0.02, 0.105], [0.035, 0.105],
      [0.062, 0.092], [0.078, 0.058],
    ], { segments: 24 });
    leg.hipJoint.add(legShell);
    clothes.push(legShell);

    // Twill stripe down the outer seam
    const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.24, 3, 6), creamMat);
    stripe.position.set(leg.hipJoint === legR.hipJoint ? -0.100 : 0.100, -0.135, 0);
    stripe.castShadow = false;
    leg.hipJoint.add(stripe);
    clothes.push(stripe);
  }

  for (const s of [-1, 1]) {
    const cord = new THREE.Mesh(capsuleGeo(0.0042, 0.060, 6), creamMat);
    cord.position.set(s * 0.018, 0.078, 0.111);
    cord.rotation.z = s * 0.10;
    hips.add(cord);
    clothes.push(cord);
    const aglet = orb(creamMat, 0.006, 0.008, 0.006, s * 0.0215, 0.048, 0.112, {
      low: true, cast: false, receive: false,
    });
    hips.add(aglet);
    clothes.push(aglet);
  }

  // ------------------------------------------------------------------- helpers
  function setClothesVisible(visible) {
    for (const m of clothes) m.visible = visible;
  }

  function setHeadVisible(visible) {
    head.visible = visible;
  }

  return {
    root,
    parts: {
      hips, waist, chest, chestMesh, neck, head,
      shoulderR: armR.shoulder, forearmR: armR.forearm, handR: armR.hand,
      shoulderL: armL.shoulder, forearmL: armL.forearm, handL: armL.hand,
      thighR: legR.hipJoint, shinR: legR.shin, footR: legR.foot,
      thighL: legL.hipJoint, shinL: legL.shin, footL: legL.foot,
    },
    setClothesVisible,
    setHeadVisible,
  };
}

// ---------------------------------------------------------------- animation
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * Pose + animate the rig. All angles are recomputed from scratch each frame,
 * so slider poses and the procedural walk cycle compose cleanly.
 *
 * @param {object} human returned from createHuman()
 * @param {number} t seconds since start
 * @param {object} s { phase, walk, bob, pose, breath }
 */
export function poseHuman(human, t, s) {
  const p = human.parts;
  const w = clamp(s.walk, 0, 1);
  const phase = s.phase;
  const pose = s.pose;
  const idle = 1 - w;

  const sinP = Math.sin(phase);
  const cosP = Math.cos(phase);

  // Breathing and idle sway are deliberately small; the figure should feel alive, not floaty.
  const breath = Math.sin(t * 1.55);
  const sway = Math.sin(t * 0.62);
  const sway2 = Math.sin(t * 0.47 + 0.8);

  const { armR: pr, elbowR: er, armL: pl, elbowL: el, torso: pt, head: ph } = pose;

  // ---- root / torso
  p.hips.position.set(0, HIP_Y + w * (0.008 + 0.016 * Math.cos(2 * phase)) - 0.008 * w, 0);
  p.hips.rotation.set(0, -0.075 * sinP * w, 0.008 * sway * idle);

  const chestTwist = 0.20 * sinP * w + pt * 0.55;
  p.waist.rotation.set(0.055 * w + 0.006 * breath, -0.04 * sinP * w + pt * 0.45, 0.007 * sway2 * idle);
  p.chest.rotation.set(0.02 * w - 0.012 * breath, chestTwist, -0.008 * sway2 * idle);

  // Expand the ribcage a hair on the inhale
  p.chestMesh.scale.set(1 + 0.009 * breath, 1, 0.61 * (1 + 0.018 * breath));

  // Head stays level and gently counter-rotates the torso twist
  p.neck.rotation.set(-0.02 * w + 0.01 * breath, 0, 0);
  p.head.rotation.set(
    ph * -0.12 + 0.015 * Math.sin(t * 0.9) * idle,
    ph - chestTwist * 0.72 + 0.03 * Math.sin(t * 0.5) * idle,
    0.012 * Math.sin(t * 0.7 + 1.3) * idle
  );

  // ---- legs
  const stepAmp = 0.60;
  const thighR = -stepAmp * sinP * w;
  const thighL = stepAmp * sinP * w;

  // Knee flexes while the leg passes under the body during its forward swing.
  const kneeR = (0.065 * w + 0.06 * idle) + 0.95 * w * Math.pow(Math.max(0, cosP), 1.5);
  const kneeL = (0.065 * w + 0.06 * idle) + 0.95 * w * Math.pow(Math.max(0, -cosP), 1.5);

  // Foot pitch: heel strike → flat → toe-off. Ankle cancels the accumulated leg rotation.
  const footPitchR = 0.06 + 0.06 * cosP - 0.235 * sinP;
  const footPitchL = 0.06 - 0.06 * cosP + 0.235 * sinP;

  // Right limbs sit on -X; the z offsets below mirror the earlier +X convention.
  p.thighR.rotation.set(thighR - 0.02 * w, -0.015, -0.035 - 0.008 * sway * idle);
  p.thighL.rotation.set(thighL - 0.02 * w, 0.015, 0.035 + 0.008 * sway * idle);
  p.shinR.rotation.x = kneeR;
  p.shinL.rotation.x = kneeL;
  p.footR.rotation.set(w * (footPitchR - thighR - kneeR), 0, 0.035 + 0.005 * sway * idle);
  p.footL.rotation.set(w * (footPitchL - thighL - kneeL), 0, -0.035 - 0.005 * sway * idle);

  // ---- arms (contralateral swing, plus the user's pose sliders)
  const swingR = 0.42 * sinP * w;
  const swingL = -0.42 * sinP * w;
  const shoulderBaseZ = 0.105; // keeps the arms just clear of the torso

  // Negative Z raises the arm on -X (right side); positive Z raises the arm on +X (left side).
  p.shoulderR.rotation.set(
    swingR + 0.025 * sway2 * idle - 0.03,
    -0.06,
    -shoulderBaseZ - pr - 0.012 * sway * idle
  );
  p.shoulderL.rotation.set(
    swingL + 0.025 * sway2 * idle - 0.03,
    0.06,
    shoulderBaseZ + pl + 0.012 * sway * idle
  );

  // Elbows bend a little at rest and more when the arm swings forward
  p.forearmR.rotation.set(-0.13 - er - 0.32 * w * Math.max(0, -sinP), 0, 0.035);
  p.forearmL.rotation.set(-0.13 - el - 0.32 * w * Math.max(0, sinP), 0, -0.035);

  // Wrists hang naturally
  p.handR.rotation.set(0.02 * sway2 * idle, -0.1 + pr * 0.25, 0.11);
  p.handL.rotation.set(0.02 * sway2 * idle, 0.1 - pl * 0.25, -0.11);
}
