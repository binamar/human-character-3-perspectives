import * as THREE from 'three';

/** Deterministic PRNG so the canvas textures look the same on every launch. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

function finishTexture(canvas, { srgb = true, repeat = null } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Warm, slightly mottled skin albedo. Drawn once and shared by every body part. */
export function skinColorTexture() {
  const s = 256;
  const canvas = makeCanvas(s);
  const ctx = canvas.getContext('2d');
  const rnd = mulberry32(7411);

  const base = ctx.createLinearGradient(0, 0, s, s);
  base.addColorStop(0, '#c99270');
  base.addColorStop(0.5, '#c18865');
  base.addColorStop(1, '#bd8362');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);

  // Soft, tileable tonal clouds
  for (let i = 0; i < 26; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 22 + rnd() * 46;
    const warm = rnd() > 0.5;
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, warm ? 'rgba(214,160,124,0.11)' : 'rgba(146,89,67,0.09)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
  }

  // Fine pores / freckles
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 0.35 + rnd() * 0.9;
    ctx.fillStyle = rnd() > 0.55
      ? `rgba(116,72,53,${0.035 + rnd() * 0.07})`
      : `rgba(236,186,150,${0.03 + rnd() * 0.06})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTexture(canvas);
}

/** Greyscale micro-relief for the skin bump channel. */
export function skinBumpTexture() {
  const s = 256;
  const canvas = makeCanvas(s);
  const ctx = canvas.getContext('2d');
  const rnd = mulberry32(9127);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 5200; i++) {
    const v = Math.floor(100 + rnd() * 90);
    ctx.fillStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.35})`;
    ctx.beginPath();
    ctx.arc(rnd() * s, rnd() * s, 0.35 + rnd() * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  return finishTexture(canvas, { srgb: false, repeat: [2, 2] });
}

/** Subtle woven fabric, tinted by the material colour. */
export function fabricTexture() {
  const s = 128;
  const canvas = makeCanvas(s);
  const ctx = canvas.getContext('2d');
  const rnd = mulberry32(3319);
  ctx.fillStyle = '#f4f4f4';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < s; i += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.055)';
    ctx.fillRect(0, i, s, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(i + 1, 0, 1, s);
  }
  for (let i = 0; i < 340; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 5, 1);
  }
  return finishTexture(canvas, { repeat: [2, 2] });
}

/** Studio stage disc: honed dark stone with engraved brass rings and survey ticks. */
export function floorTexture() {
  const s = 1024;
  const c = s / 2;
  const canvas = makeCanvas(s);
  const ctx = canvas.getContext('2d');
  const rnd = mulberry32(2277);
  const PX = c / 5.5; // stage radius is 5.5 m

  const base = ctx.createRadialGradient(c, c, 0, c, c, c);
  base.addColorStop(0, '#57514a');
  base.addColorStop(0.3, '#49443e');
  base.addColorStop(0.62, '#393632');
  base.addColorStop(0.88, '#2b2a29');
  base.addColorStop(1, '#202124');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);

  // Large soft unevenness
  for (let i = 0; i < 34; i++) {
    const x = c + (rnd() - 0.5) * s;
    const y = c + (rnd() - 0.5) * s;
    const r = 50 + rnd() * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(255,230,200,0.045)' : 'rgba(0,0,0,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Stone grain
  for (let i = 0; i < 15000; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    if ((x - c) ** 2 + (y - c) ** 2 > c * c) continue;
    const v = rnd();
    ctx.fillStyle = v > 0.5
      ? `rgba(255,240,220,${0.025 + rnd() * 0.055})`
      : `rgba(0,0,0,${0.04 + rnd() * 0.08})`;
    const w = 0.7 + rnd() * 2.2;
    ctx.fillRect(x, y, w, w * (0.5 + rnd()));
  }

  // Faint concentric joints in the stone
  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 2;
  for (const m of [0.9, 2.05, 3.05, 4.55]) {
    ctx.beginPath();
    ctx.arc(0, 0, m * PX, 0, Math.PI * 2);
    ctx.stroke();
  }

  const ring = (radiusM, widthPx, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = widthPx;
    ctx.beginPath();
    ctx.arc(0, 0, radiusM * PX, 0, Math.PI * 2);
    ctx.stroke();
  };
  const gold = (a) => `rgba(228,184,112,${a})`;

  // Soft glow under the brass engravings
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;
  ring(1.26, 4, gold(0.60));
  ring(1.34, 1.6, gold(0.36));
  ring(2.28, 2.4, gold(0.26));
  ring(3.42, 1.6, gold(0.18));
  ring(4.52, 2.2, gold(0.22));
  ring(5.12, 7, gold(0.48));
  ring(5.31, 2, gold(0.30));
  ctx.shadowColor = 'transparent';

  // Dashed centre ring
  ctx.setLineDash([5, 10]);
  ring(0.62, 2, 'rgba(240,210,160,0.28)');
  ctx.setLineDash([]);

  // Survey ticks between r=4.68 m and r=4.92 m
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = (major ? 4.62 : 4.75) * PX;
    const r1 = 4.92 * PX;
    ctx.strokeStyle = gold(major ? 0.5 : 0.24);
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // Four brass cardinal studs on the inner ring
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.cos(a) * 1.30 * PX;
    const y = Math.sin(a) * 1.30 * PX;
    const g = ctx.createRadialGradient(x - 3, y - 3, 0, x, y, 10);
    g.addColorStop(0, 'rgba(255,232,185,0.95)');
    g.addColorStop(1, 'rgba(170,120,55,0.65)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Vignette so the edge melts into the dark floor
  const edge = ctx.createRadialGradient(c, c, c * 0.82, c, c, c);
  edge.addColorStop(0, 'rgba(8,10,13,0)');
  edge.addColorStop(1, 'rgba(8,10,13,0.62)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, s, s);

  return finishTexture(canvas);
}

/** Soft contact shadow blob placed under the feet. */
export function blobShadowTexture() {
  const s = 256;
  const canvas = makeCanvas(s);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.32, 'rgba(0,0,0,0.48)');
  g.addColorStop(0.66, 'rgba(0,0,0,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Tiny round particle sprite. */
export function softDotTexture() {
  const s = 64;
  const canvas = makeCanvas(s);
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(canvas);
}
