import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { floorTexture, blobShadowTexture, softDotTexture, mulberry32 } from './textures.js';

export const STAGE_RADIUS = 5.5;

/**
 * Renderer, scene, lights, floor and atmospheric extras.
 * Kept deliberately lean so mid-range phones stay smooth.
 */
export function createWorld(canvas) {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const compact = Math.min(window.innerWidth, window.innerHeight) < 700;
  const lowPower = coarse && compact;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b10');
  scene.fog = new THREE.Fog('#080c11', 11, 36);

  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.045, 90);

  // Image-based fill light for believable skin sheen. Built once, then the generator is freed.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.38;
  pmrem.dispose();

  // ---------------------------------------------------------------- backdrop dome
  const bgMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color('#0c1922') },
      uMid: { value: new THREE.Color('#162229') },
      uBottom: { value: new THREE.Color('#070b10') },
      uGlow: { value: new THREE.Color('#7a4a24') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uBottom;
      uniform vec3 uGlow;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uBottom, uMid, smoothstep(-0.18, 0.10, d.y));
        col = mix(col, uTop, smoothstep(0.08, 0.65, d.y));
        // warm studio glow behind the stage (character's back side)
        float g1 = pow(max(dot(d, normalize(vec3(-0.45, 0.08, -0.89))), 0.0), 6.0);
        col += uGlow * g1 * 0.55;
        // cool kicker on the opposite side
        float g2 = pow(max(dot(d, normalize(vec3(0.75, 0.12, -0.55))), 0.0), 8.0);
        col += vec3(0.06, 0.14, 0.19) * g2 * 0.6;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(48, 32, 20), bgMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // --------------------------------------------------------------------- lights
  const hemi = new THREE.HemisphereLight('#b9d5ea', '#2b2018', 0.5);
  scene.add(hemi);

  const key = new THREE.DirectionalLight('#ffd9b3', 2.7);
  const keyOffset = new THREE.Vector3(-3.4, 7.0, 4.4);
  key.castShadow = true;
  const shadowSize = lowPower ? 1024 : 2048;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.camera.left = -3.1;
  key.shadow.camera.right = 3.1;
  key.shadow.camera.top = 3.4;
  key.shadow.camera.bottom = -2.0;
  key.shadow.camera.near = 1.2;
  key.shadow.camera.far = 18;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.022;
  key.shadow.radius = 3;
  scene.add(key);
  scene.add(key.target);

  const rim = new THREE.DirectionalLight('#6fc4ff', 2.3);
  rim.position.set(4.2, 4.6, -5.2);
  scene.add(rim);
  scene.add(rim.target);

  const warmFill = new THREE.DirectionalLight('#ffab72', 0.55);
  warmFill.position.set(4.5, 2.2, 4.0);
  scene.add(warmFill);

  // ---------------------------------------------------------------------- floor
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({ color: '#090c10', roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.032;
  ground.receiveShadow = true;
  scene.add(ground);

  const floorTex = floorTexture();
  floorTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const stage = new THREE.Mesh(
    new THREE.CircleGeometry(STAGE_RADIUS, 96),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: 0.55,
    })
  );
  stage.rotation.x = -Math.PI / 2;
  stage.receiveShadow = true;
  scene.add(stage);

  // Brushed-brass rim around the stage
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(STAGE_RADIUS, 0.028, 8, 120),
    new THREE.MeshStandardMaterial({ color: '#8a6a3d', metalness: 0.85, roughness: 0.38 })
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 0.006;
  scene.add(rimRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.52, 0.011, 6, 120),
    new THREE.MeshStandardMaterial({ color: '#5c4a33', metalness: 0.8, roughness: 0.45 })
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.004;
  scene.add(innerRing);

  // Soft contact shadow that follows the character (fakes ambient occlusion under the feet)
  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: blobShadowTexture(),
      color: '#000000',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      toneMapped: false,
    })
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.016;
  blob.scale.set(1.25, 1.05, 1);
  blob.renderOrder = 2;
  scene.add(blob);

  // ------------------------------------------------------------------ dust motes
  const dustCount = lowPower ? 34 : 64;
  const dustGeo = new THREE.BufferGeometry();
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSeed = new Float32Array(dustCount * 2);
  const rnd = mulberry32(90210);
  for (let i = 0; i < dustCount; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 1.4 + rnd() * 2.9;
    dustPositions[i * 3] = Math.cos(a) * r;
    dustPositions[i * 3 + 1] = 0.25 + rnd() * 3.1;
    dustPositions[i * 3 + 2] = Math.sin(a) * r;
    dustSeed[i * 2] = rnd() * Math.PI * 2;
    dustSeed[i * 2 + 1] = 0.15 + rnd() * 0.4;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: softDotTexture(),
    color: '#f6d7a8',
    size: 0.032,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // Dust is animated relative to its base positions on the CPU (few dozen points, negligible cost)
  const dustBase = dustPositions.slice();

  const focus = new THREE.Vector3(0, 0.95, 0);

  function update(dt, t, center, speed = 0) {
    focus.set(center.x, 0.95, center.z);

    key.position.copy(focus).add(keyOffset);
    key.target.position.copy(focus);
    key.target.updateMatrixWorld();

    rim.position.set(focus.x + 4.2, 4.6, focus.z - 5.2);
    rim.target.position.copy(focus);
    rim.target.updateMatrixWorld();

    warmFill.position.set(focus.x + 4.5, 2.2, focus.z + 4.0);
    warmFill.target.position.copy(focus);
    warmFill.target.updateMatrixWorld();

    blob.position.x = center.x;
    blob.position.z = center.z;
    const breathe = 1 + 0.025 * Math.sin(t * 1.3);
    blob.scale.set(1.25 * breathe, 1.05 * breathe, 1);
    // Slightly lighter contact shadow when the character is walking
    blob.material.opacity = 0.72 - 0.08 * Math.min(1, speed);

    for (let i = 0; i < dustCount; i++) {
      const ph = dustSeed[i * 2];
      const sp = dustSeed[i * 2 + 1];
      dustPositions[i * 3] = dustBase[i * 3] + Math.sin(t * sp + ph) * 0.12;
      dustPositions[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(t * sp * 0.7 + ph * 1.7) * 0.16;
      dustPositions[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(t * sp * 0.8 + ph) * 0.12;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  function resize(w, h) {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  return { renderer, scene, camera, update, resize, lowPower };
}
