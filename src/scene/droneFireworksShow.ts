import * as THREE from 'three';
import { STADIUM_GEOMETRY } from '../data/stadiumData';

interface DroneTarget {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  phase: number;
  isTrophy: boolean;
}

interface FireworkRocket {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  wobblePhase: number;
  wobbleAmp: number;
  color: THREE.Color;
  secondaryColor: THREE.Color;
  willBurst: boolean;
  stationIndex: number;
}

interface SparkParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  r: number;
  g: number;
  b: number;
  drag: number;
  gravity: number;
  crackle: boolean;
}

interface SmokePuff {
  pos: THREE.Vector3;
  basePos: THREE.Vector3;
  velY: number;
  phase: number;
  driftX: number;
  driftZ: number;
}

export interface DroneFireworksShowHandles {
  root: THREE.Group;
  droneGlowLight: THREE.PointLight;
  fireworkFlashLight: THREE.PointLight;
  update: (
    dt: number,
    elapsed: number,
    active: boolean,
    viewerEyePos: THREE.Vector3 | null
  ) => void;
  resetShow: () => void;
  dispose: () => void;
}

// Reusable scratch vectors (zero GC in per-frame tick)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();

/**
 * Generates a crisp circular glowing LED sprite texture (bright pinpoint core + soft radial halo)
 */
function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.36)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft wispy pyrotechnic smoke cloud sprite (illuminated pink/crimson/gold over the roof)
 */
function createSmokeCloudTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const lobes = [
    { x: 64, y: 64, r: 46, a: 0.24 },
    { x: 46, y: 58, r: 34, a: 0.18 },
    { x: 82, y: 60, r: 32, a: 0.16 },
    { x: 62, y: 46, r: 30, a: 0.16 },
    { x: 58, y: 78, r: 30, a: 0.14 },
  ];

  for (const lobe of lobes) {
    const g = ctx.createRadialGradient(lobe.x, lobe.y, 2, lobe.x, lobe.y, lobe.r);
    g.addColorStop(0, `rgba(255, 240, 245, ${lobe.a})`);
    g.addColorStop(0.55, `rgba(255, 210, 225, ${lobe.a * 0.45})`);
    g.addColorStop(1, 'rgba(255, 190, 210, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * High-fidelity closed polygon outline of India (normalized x in [-0.95..0.98], y in [-1.15..1.14])
 * Resampled uniformly for authentic synchronized drone-swarm spacing.
 */
function buildIndiaMapDrones(scaleX: number, scaleY: number): DroneTarget[] {
  const rawOutline: [number, number][] = [
    // Northern Crown: Jammu, Kashmir & Ladakh
    [-0.18, 1.12],
    [-0.08, 1.07],
    [0.01, 1.02],
    [0.11, 1.05],
    [0.18, 0.96],
    [0.15, 0.87],
    [0.07, 0.82],
    // Himachal & Uttarakhand
    [0.04, 0.72],
    [0.11, 0.65],
    [0.16, 0.56],
    // Uttar Pradesh / Nepal border -> Bihar -> Sikkim
    [0.26, 0.49],
    [0.37, 0.44],
    [0.48, 0.43],
    [0.54, 0.51],
    [0.57, 0.44],
    // Northeast Seven Sisters: Arunachal, Assam, Nagaland, Manipur, Mizoram, Tripura
    [0.67, 0.46],
    [0.78, 0.54],
    [0.91, 0.58],
    [0.98, 0.49],
    [0.91, 0.39],
    [0.85, 0.31],
    [0.84, 0.21],
    [0.77, 0.14],
    [0.73, 0.22],
    [0.68, 0.18],
    [0.65, 0.26],
    [0.58, 0.28],
    // West Bengal / Sundarbans
    [0.55, 0.16],
    [0.51, 0.08],
    // Odisha & Andhra East Coast
    [0.42, 0.01],
    [0.34, -0.10],
    [0.24, -0.22],
    [0.14, -0.34],
    [0.10, -0.49],
    // Tamil Nadu down to Kanyakumari tip
    [0.09, -0.65],
    [0.04, -0.82],
    [-0.01, -0.97],
    [-0.08, -1.12],
    // Kerala & Karnataka West Coast
    [-0.14, -1.01],
    [-0.20, -0.85],
    [-0.26, -0.68],
    [-0.31, -0.50],
    [-0.35, -0.32],
    // Konkan, Mumbai & Gulf of Khambhat
    [-0.38, -0.14],
    [-0.41, 0.02],
    [-0.47, 0.06],
    // Gujarat: Saurashtra Peninsula & Rann of Kutch
    [-0.57, 0.01],
    [-0.68, 0.07],
    [-0.70, 0.16],
    [-0.61, 0.20],
    [-0.72, 0.25],
    [-0.66, 0.33],
    // Rajasthan Thar Curve & Punjab
    [-0.55, 0.38],
    [-0.60, 0.48],
    [-0.50, 0.59],
    [-0.38, 0.69],
    [-0.32, 0.79],
    [-0.30, 0.90],
    [-0.34, 0.99],
    [-0.27, 1.08],
  ];

  // Compute cumulative arc length around closed contour
  const segLens: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < rawOutline.length; i++) {
    const [x0, y0] = rawOutline[i];
    const [x1, y1] = rawOutline[(i + 1) % rawOutline.length];
    const d = Math.hypot(x1 - x0, y1 - y0);
    segLens.push(d);
    totalLen += d;
  }

  const targetCount = 260;
  const drones: DroneTarget[] = [];
  const saffron = new THREE.Color('#ff731d');
  const white = new THREE.Color('#f8fafc');
  const green = new THREE.Color('#22c55e');
  const col = new THREE.Color();

  for (let i = 0; i < targetCount; i++) {
    let dist = (i / targetCount) * totalLen;
    let segIdx = 0;
    while (segIdx < segLens.length - 1 && dist > segLens[segIdx]) {
      dist -= segLens[segIdx];
      segIdx++;
    }
    const t = segLens[segIdx] > 0 ? dist / segLens[segIdx] : 0;
    const [x0, y0] = rawOutline[segIdx];
    const [x1, y1] = rawOutline[(segIdx + 1) % rawOutline.length];
    const nx = x0 + (x1 - x0) * t;
    const ny = y0 + (y1 - y0) * t;

    // Tricolor gradient matching the attached India drone show photograph
    if (ny > 0.34) {
      const blend = THREE.MathUtils.clamp((ny - 0.34) / 0.22, 0, 1);
      col.copy(white).lerp(saffron, blend);
    } else if (ny < -0.26) {
      const blend = THREE.MathUtils.clamp((-0.26 - ny) / 0.24, 0, 1);
      col.copy(white).lerp(green, blend);
    } else {
      col.copy(white);
    }

    // Subtle 3D volumetric depth wave across the map outline
    const zDepth = Math.sin(nx * 2.4 + ny * 1.9) * 1.4;
    drones.push({
      x: nx * scaleX,
      y: ny * scaleY,
      z: zDepth,
      r: col.r,
      g: col.g,
      b: col.b,
      phase: i * 0.37,
      isTrophy: false,
    });
  }

  return drones;
}

/**
 * Builds the iconic 3D ICC T20 World Cup Trophy drone formation tilted diagonally across India,
 * closely matching the uploaded drone-show photograph (fluted cyan pedestal dome + 3 sculptural
 * tapering light-rib columns + glowing top rim + diagonal finial spire).
 */
function buildT20TrophyDrones(scale: number): DroneTarget[] {
  const drones: DroneTarget[] = [];
  const deepCyan = new THREE.Color('#0284c7');
  const brightCyan = new THREE.Color('#38bdf8');
  const iceWhite = new THREE.Color('#e0f2fe');
  const col = new THREE.Color();

  // Dynamic diagonal tilt (-28 deg, leaning upper-right just like the reference image)
  const tilt = -0.49;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  // Center the trophy across central-west India matching the reference composition
  const offsetX = -0.06 * scale;
  const offsetY = 0.04 * scale;

  const pushPoint = (
    lx: number,
    ly: number,
    lz: number,
    color: THREE.Color,
    phaseSeed: number
  ) => {
    const rx = lx * cosT - ly * sinT;
    const ry = lx * sinT + ly * cosT;
    drones.push({
      x: rx * scale + offsetX,
      y: ry * scale + offsetY,
      z: lz * scale + 2.6, // Slightly proud in front of the map plane for crisp 3D depth
      r: color.r,
      g: color.g,
      b: color.b,
      phase: phaseSeed,
      isTrophy: true,
    });
  };

  let seed = 1000;

  // 1. Fluted Circular Pedestal Dome Base (y_local from -0.58 to -0.30)
  const domeRings = 6;
  for (let rIdx = 0; rIdx < domeRings; rIdx++) {
    const v = rIdx / (domeRings - 1); // 0 = bottom lip, 1 = collar neck
    const y = -0.58 + v * 0.27;
    const rad = 0.255 * Math.cos(v * 0.92) + 0.045;
    const count = Math.round(28 - v * 10);
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2;
      col.copy(deepCyan).lerp(brightCyan, 0.35 + v * 0.45);
      pushPoint(Math.cos(a) * rad, y, Math.sin(a) * rad * 0.65, col, seed++ * 0.23);
    }
  }

  // Vertical meridian flutes on pedestal base for crisp architectural ribs
  const flutes = 12;
  for (let f = 0; f < flutes; f++) {
    const a = (f / flutes) * Math.PI * 2;
    for (let s = 1; s <= 4; s++) {
      const v = s / 5;
      const y = -0.57 + v * 0.26;
      const rad = 0.258 * Math.cos(v * 0.92) + 0.045;
      col.copy(brightCyan).lerp(iceWhite, 0.22);
      pushPoint(Math.cos(a) * rad, y, Math.sin(a) * rad * 0.65, col, seed++ * 0.19);
    }
  }

  // 2. Three Iconic Sculptural Rising Columns / Blades of the ICC T20 World Cup Trophy
  //    Tapering cleanly outward from the collar (y = -0.30) to the crown (y = +0.58)
  const colAngles = [-Math.PI * 0.85, -Math.PI * 0.15, Math.PI * 0.5];
  const stepsY = 26;
  for (let c = 0; c < colAngles.length; c++) {
    const baseAngle = colAngles[c];
    for (let s = 0; s <= stepsY; s++) {
      const u = s / stepsY; // 0 = base collar, 1 = top rim
      const y = -0.30 + u * 0.88;
      // Gentle sculptural flare outward + slight helical twist
      const rad = 0.085 + u * 0.165;
      const twist = baseAngle + u * 0.16;

      // Double-edge crisp beam for each blade
      for (const edgeOffset of [-0.14, 0.14]) {
        const ang = twist + edgeOffset;
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad * 0.58;
        col.copy(brightCyan).lerp(iceWhite, 0.25 + u * 0.45);
        pushPoint(x, y, z, col, seed++ * 0.17);
      }
    }
  }

  // 3. Outer Silhouette Edge Frame & Horizontal Structural Rings across the Cup Body
  for (let s = 0; s <= 22; s++) {
    const u = s / 22;
    const y = -0.30 + u * 0.88;
    const halfW = 0.095 + u * 0.165;
    col.copy(brightCyan).lerp(iceWhite, 0.42 + u * 0.32);
    pushPoint(-halfW, y, 0.03, col, seed++ * 0.31);
    pushPoint(halfW, y, 0.03, col, seed++ * 0.29);
    // Central bright spine seam
    if (s % 2 === 0) {
      pushPoint(0, y, 0.09 + u * 0.04, col, seed++ * 0.13);
    }
  }

  // Upper Rim Crown Ring + Mid-Cup Decorative Ring
  const rimLevels = [
    { y: 0.58, rad: 0.255, n: 26, bright: 0.8 },
    { y: 0.46, rad: 0.23, n: 18, bright: 0.5 },
    { y: -0.30, rad: 0.115, n: 16, bright: 0.65 },
  ];
  for (const ring of rimLevels) {
    for (let j = 0; j < ring.n; j++) {
      const a = (j / ring.n) * Math.PI * 2;
      col.copy(brightCyan).lerp(iceWhite, ring.bright);
      pushPoint(Math.cos(a) * ring.rad, ring.y, Math.sin(a) * ring.rad * 0.55, col, seed++ * 0.27);
    }
  }

  // 4. Distinctive Diagonal Top Finial / Spire extending from upper-right edge (exact match to photo!)
  for (let k = 1; k <= 9; k++) {
    const u = k / 9;
    const y = 0.58 + u * 0.19;
    col.copy(iceWhite);
    pushPoint(0.095, y, 0.02, col, seed++ * 0.41);
    if (k <= 6) {
      pushPoint(0.145, y - 0.02, 0.01, brightCyan, seed++ * 0.37);
    }
  }

  return drones;
}

const FIREWORK_PALETTES: [number, number][] = [
  [0xff2e63, 0xffb3c6], // Crimson / Rose-Pink (matches Image 2 stadium roof fireworks!)
  [0xff8811, 0xffe066], // Saffron Orange + Molten Gold
  [0x38bdf8, 0xe0f2fe], // Electric T20 Cyan + Diamond White
  [0x22c55e, 0xfef08a], // India Emerald Green + Gold Crackle
  [0xfbbf24, 0xffffff], // Championship Gold + Pure White Willow
  [0xf43f5e, 0xfb923c], // Vermilion Crimson + Amber
];

export function createDroneFireworksShow(): DroneFireworksShowHandles {
  const root = new THREE.Group();
  root.visible = false;

  const disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = {
    geometries: [],
    materials: [],
    textures: [],
  };

  const glowSpriteTex = createGlowSpriteTexture();
  const smokeTex = createSmokeCloudTexture();
  disposables.textures.push(glowSpriteTex, smokeTex);

  // =========================================================================
  // 1. SYNCHRONIZED 3D INDIA MAP + ICC T20 WORLD CUP DRONE SWARM
  // =========================================================================
  const droneFormationGroup = new THREE.Group();
  root.add(droneFormationGroup);

  const mapDrones = buildIndiaMapDrones(29, 31);
  const trophyDrones = buildT20TrophyDrones(33);
  const allDrones: DroneTarget[] = [...mapDrones, ...trophyDrones];
  const droneCount = allDrones.length;

  const dronePositions = new Float32Array(droneCount * 3);
  const droneColors = new Float32Array(droneCount * 3);
  const droneStartPositions = new Float32Array(droneCount * 3);

  for (let i = 0; i < droneCount; i++) {
    const d = allDrones[i];
    // Spiral takeoff start positions above the stadium floor
    const angle = (i / droneCount) * Math.PI * 10;
    const rad = 12 + (i % 25) * 1.4;
    droneStartPositions[i * 3] = Math.cos(angle) * rad;
    droneStartPositions[i * 3 + 1] = -38 + (i % 14) * 1.8;
    droneStartPositions[i * 3 + 2] = Math.sin(angle) * rad;

    dronePositions[i * 3] = d.x;
    dronePositions[i * 3 + 1] = d.y;
    dronePositions[i * 3 + 2] = d.z;

    droneColors[i * 3] = d.r;
    droneColors[i * 3 + 1] = d.g;
    droneColors[i * 3 + 2] = d.b;
  }

  const droneGeo = new THREE.BufferGeometry();
  droneGeo.setAttribute('position', new THREE.BufferAttribute(dronePositions, 3));
  droneGeo.setAttribute('color', new THREE.BufferAttribute(droneColors, 3));
  disposables.geometries.push(droneGeo);

  // Outer soft glowing halo layer for drones
  const droneHaloMat = new THREE.PointsMaterial({
    size: 3.1,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  // Crisp bright pinpoint LED core layer so every single drone dot reads razor-sharp
  const droneCoreMat = new THREE.PointsMaterial({
    size: 1.35,
    map: glowSpriteTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.materials.push(droneHaloMat, droneCoreMat);

  const droneHaloPoints = new THREE.Points(droneGeo, droneHaloMat);
  const droneCorePoints = new THREE.Points(droneGeo, droneCoreMat);
  droneHaloPoints.frustumCulled = false;
  droneCorePoints.frustumCulled = false;
  droneFormationGroup.add(droneHaloPoints, droneCorePoints);

  // =========================================================================
  // 2. STADIUM ROOF-RIM PYROTECHNIC MORTAR FLARES + RISING COMETS + BURSTS
  // =========================================================================
  const STATION_COUNT = 24;
  const stationPositions: THREE.Vector3[] = [];
  const stationFlareBrightness = new Float32Array(STATION_COUNT);
  for (let i = 0; i < STATION_COUNT; i++) {
    const a = (i / STATION_COUNT) * Math.PI * 2;
    stationPositions.push(
      new THREE.Vector3(
        Math.cos(a) * (STADIUM_GEOMETRY.roofInnerRx + 8),
        STADIUM_GEOMETRY.roofHeightY + 0.6,
        Math.sin(a) * (STADIUM_GEOMETRY.roofInnerRz + 8)
      )
    );
  }

  // Roof-rim mortar ignition flare sprites
  const flarePositions = new Float32Array(STATION_COUNT * 3);
  const flareColors = new Float32Array(STATION_COUNT * 3);
  for (let i = 0; i < STATION_COUNT; i++) {
    flarePositions[i * 3] = stationPositions[i].x;
    flarePositions[i * 3 + 1] = stationPositions[i].y + 1.5;
    flarePositions[i * 3 + 2] = stationPositions[i].z;
  }
  const flareGeo = new THREE.BufferGeometry();
  flareGeo.setAttribute('position', new THREE.BufferAttribute(flarePositions, 3));
  flareGeo.setAttribute('color', new THREE.BufferAttribute(flareColors, 3));
  const flareMat = new THREE.PointsMaterial({
    size: 16,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.geometries.push(flareGeo);
  disposables.materials.push(flareMat);
  const flarePoints = new THREE.Points(flareGeo, flareMat);
  flarePoints.frustumCulled = false;
  root.add(flarePoints);

  // Illuminated Rose-Crimson & Amber Pyrotechnic Smoke Plumes above the roof rim (Image 2 atmosphere!)
  const SMOKE_COUNT = 42;
  const smokePuffs: SmokePuff[] = [];
  const smokePositions = new Float32Array(SMOKE_COUNT * 3);
  const smokeColors = new Float32Array(SMOKE_COUNT * 3);
  for (let i = 0; i < SMOKE_COUNT; i++) {
    const a = (i / SMOKE_COUNT) * Math.PI * 2 + (i % 3) * 0.08;
    const rx = STADIUM_GEOMETRY.roofInnerRx + 6 + (i % 5) * 4.5;
    const rz = STADIUM_GEOMETRY.roofInnerRz + 6 + (i % 5) * 4.5;
    const baseY = STADIUM_GEOMETRY.roofHeightY + 8 + (i % 6) * 7.5;
    const basePos = new THREE.Vector3(Math.cos(a) * rx, baseY, Math.sin(a) * rz);
    smokePuffs.push({
      pos: basePos.clone(),
      basePos,
      velY: 1.4 + (i % 4) * 0.55,
      phase: i * 1.13,
      driftX: Math.cos(a + 1.2) * 0.7,
      driftZ: Math.sin(a + 1.2) * 0.7,
    });
    smokePositions[i * 3] = basePos.x;
    smokePositions[i * 3 + 1] = basePos.y;
    smokePositions[i * 3 + 2] = basePos.z;
    smokeColors[i * 3] = 0.45;
    smokeColors[i * 3 + 1] = 0.14;
    smokeColors[i * 3 + 2] = 0.24;
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
  smokeGeo.setAttribute('color', new THREE.BufferAttribute(smokeColors, 3));
  const smokeMat = new THREE.PointsMaterial({
    size: 46,
    map: smokeTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.geometries.push(smokeGeo);
  disposables.materials.push(smokeMat);
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.frustumCulled = false;
  root.add(smokePoints);

  // Firework Spark & Comet Trail Particle Pool (1,600 additive luminous sparks)
  const MAX_SPARKS = 1600;
  const sparks: SparkParticle[] = [];
  for (let i = 0; i < MAX_SPARKS; i++) {
    sparks.push({
      active: false,
      pos: new THREE.Vector3(0, -999, 0),
      vel: new THREE.Vector3(),
      age: 0,
      maxAge: 1,
      r: 1,
      g: 1,
      b: 1,
      drag: 0.96,
      gravity: 11,
      crackle: false,
    });
  }
  let sparkCursor = 0;

  const sparkPositions = new Float32Array(MAX_SPARKS * 3);
  const sparkColors = new Float32Array(MAX_SPARKS * 3);
  for (let i = 0; i < MAX_SPARKS; i++) {
    sparkPositions[i * 3 + 1] = -999;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 4.2,
    map: glowSpriteTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.geometries.push(sparkGeo);
  disposables.materials.push(sparkMat);
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  root.add(sparkPoints);

  // Active Firework Rocket Shells Pool (14 simultaneous roof-rim rockets & aerial shells)
  const MAX_ROCKETS = 14;
  const rockets: FireworkRocket[] = [];
  for (let i = 0; i < MAX_ROCKETS; i++) {
    rockets.push({
      active: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      age: 0,
      maxAge: 1.2,
      wobblePhase: 0,
      wobbleAmp: 0,
      color: new THREE.Color(0xff4d6d),
      secondaryColor: new THREE.Color(0xffd166),
      willBurst: true,
      stationIndex: 0,
    });
  }

  // Dynamic stadium show lighting (zero shadows -> fast 60fps!)
  const droneGlowLight = new THREE.PointLight(0x38bdf8, 0, 260, 1.1);
  droneGlowLight.position.set(0, 74, 0);
  root.add(droneGlowLight);

  const fireworkFlashLight = new THREE.PointLight(0xff4d79, 0, 320, 0.9);
  fireworkFlashLight.position.set(0, 62, 0);
  root.add(fireworkFlashLight);

  let showTime = 0;
  let launchCooldown = 0.12;
  let fountainCooldown = 0.04;
  let burstFlashEnergy = 0;
  let lastBurstColor = new THREE.Color(0xff4d79);
  let targetAzimuth = 0;
  let currentAzimuth = 0;
  let azimuthInitialized = false;

  const spawnSpark = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    maxAge: number,
    drag: number,
    gravity: number,
    crackle: boolean
  ) => {
    const p = sparks[sparkCursor];
    sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
    p.active = true;
    p.pos.set(x, y, z);
    p.vel.set(vx, vy, vz);
    p.age = 0;
    p.maxAge = maxAge;
    p.r = r;
    p.g = g;
    p.b = b;
    p.drag = drag;
    p.gravity = gravity;
    p.crackle = crackle;
  };

  const triggerAerialBurst = (origin: THREE.Vector3, primary: THREE.Color, secondary: THREE.Color) => {
    const isTricolorBurst = Math.random() < 0.28;
    const isWillow = !isTricolorBurst && Math.random() < 0.32;
    const count = isWillow ? 68 : 82;

    const cSaffron = new THREE.Color(0xff7a18);
    const cWhite = new THREE.Color(0xffffff);
    const cGreen = new THREE.Color(0x22c55e);

    for (let i = 0; i < count; i++) {
      // Uniform spherical shell distribution (Fibonacci-jittered)
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const speed = (isWillow ? 20 : 28) * (0.62 + Math.random() * 0.56);

      const vx = Math.sin(phi) * Math.cos(theta) * speed;
      const vy = Math.cos(phi) * speed;
      const vz = Math.sin(phi) * Math.sin(theta) * speed;

      let chosen = primary;
      if (isTricolorBurst) {
        chosen = vy > 6 ? cSaffron : vy < -6 ? cGreen : cWhite;
      } else if (i % 3 === 0) {
        chosen = secondary;
      }

      spawnSpark(
        origin.x,
        origin.y,
        origin.z,
        vx,
        vy,
        vz,
        chosen.r,
        chosen.g,
        chosen.b,
        (isWillow ? 2.1 : 1.45) + Math.random() * 0.75,
        isWillow ? 0.94 : 0.955,
        isWillow ? 15.5 : 11.5,
        Math.random() < 0.35
      );
    }

    // Trigger warm flash reflection on stadium roof & stands
    burstFlashEnergy = Math.min(2.6, burstFlashEnergy + 1.55);
    lastBurstColor.copy(primary);
    fireworkFlashLight.position.set(origin.x * 0.65, Math.min(origin.y, 82), origin.z * 0.65);
  };

  const launchRocket = (preferredOppositeAzimuth: number) => {
    const rocket = rockets.find((r) => !r.active);
    if (!rocket) return;

    // Pick roof stations biased slightly toward the visible forward arc so user sees abundant fireworks!
    let stationIdx = Math.floor(Math.random() * STATION_COUNT);
    if (Math.random() < 0.72) {
      // Spread across -85 deg to +85 deg around opposite sky (framing left, right, and behind the drone show)
      const spread = (Math.random() - 0.5) * 2.75;
      const desiredAngle = preferredOppositeAzimuth + spread;
      const normalized = ((desiredAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      stationIdx = Math.round((normalized / (Math.PI * 2)) * STATION_COUNT) % STATION_COUNT;
    }

    const base = stationPositions[stationIdx];
    const palette = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];

    rocket.active = true;
    rocket.stationIndex = stationIdx;
    rocket.pos.copy(base);
    // Shoot slightly outward/upward with high-velocity whistling comet arc
    const outwardX = base.x * 0.08 + (Math.random() - 0.5) * 14;
    const outwardZ = base.z * 0.08 + (Math.random() - 0.5) * 14;
    rocket.vel.set(outwardX, 46 + Math.random() * 26, outwardZ);
    rocket.age = 0;
    rocket.maxAge = 0.85 + Math.random() * 0.75;
    rocket.wobblePhase = Math.random() * Math.PI * 2;
    rocket.wobbleAmp = 2.8 + Math.random() * 4.5;
    rocket.color.setHex(palette[0]);
    rocket.secondaryColor.setHex(palette[1]);
    rocket.willBurst = Math.random() < 0.76;

    // Bright mortar flash right on the stadium roof rim
    stationFlareBrightness[stationIdx] = 1.0;

    // Burst of bright white-gold roof fountain sparks on ignition
    for (let k = 0; k < 10; k++) {
      spawnSpark(
        base.x,
        base.y + 0.5,
        base.z,
        (Math.random() - 0.5) * 8,
        14 + Math.random() * 20,
        (Math.random() - 0.5) * 8,
        1.0,
        0.86,
        0.58,
        0.38 + Math.random() * 0.3,
        0.92,
        18,
        false
      );
    }
  };

  const resetShow = () => {
    showTime = 0;
    launchCooldown = 0.08;
    burstFlashEnergy = 0;
    azimuthInitialized = false;
    for (const r of rockets) r.active = false;
    for (const s of sparks) s.active = false;
    stationFlareBrightness.fill(0);
  };

  const update = (
    dt: number,
    elapsed: number,
    active: boolean,
    viewerEyePos: THREE.Vector3 | null
  ) => {
    root.visible = active;
    if (!active) {
      droneGlowLight.intensity = 0;
      fireworkFlashLight.intensity = 0;
      return;
    }

    showTime += dt;

    // Compute opposite-side azimuth from viewer's seat so the Drone Show always faces the viewer squarely!
    if (viewerEyePos) {
      const seatAngle = Math.atan2(viewerEyePos.z, viewerEyePos.x);
      targetAzimuth = seatAngle + Math.PI;
      if (!azimuthInitialized) {
        currentAzimuth = targetAzimuth;
        azimuthInitialized = true;
      } else {
        // Shortest angular interpolation
        let diff = targetAzimuth - currentAzimuth;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        currentAzimuth += diff * Math.min(1, dt * 4.5);
      }
    }

    // Position the giant India Map + T20 World Cup Drone Formation across the dark sky above the opposite roof rim
    const formationRadius = 56;
    const hoverY = 79 + Math.sin(elapsed * 0.85) * 1.4;
    droneFormationGroup.position.set(
      Math.cos(currentAzimuth) * formationRadius,
      hoverY,
      Math.sin(currentAzimuth) * formationRadius
    );
    // Face directly toward the viewer seat!
    if (viewerEyePos) {
      _vecA.set(viewerEyePos.x, hoverY - 4, viewerEyePos.z);
      droneFormationGroup.lookAt(_vecA);
    }

    // Smooth morph-in from swirling takeoff spiral -> crisp locked India Map + T20 World Cup formation
    const rawMorph = THREE.MathUtils.clamp(showTime / 2.2, 0, 1);
    // Cubic ease-out for majestic precision lock-in
    const morphT = 1 - Math.pow(1 - rawMorph, 3);
    const dPosAttr = droneGeo.attributes.position as THREE.BufferAttribute;
    const dColAttr = droneGeo.attributes.color as THREE.BufferAttribute;

    for (let i = 0; i < droneCount; i++) {
      const d = allDrones[i];
      const sx = droneStartPositions[i * 3];
      const sy = droneStartPositions[i * 3 + 1];
      const sz = droneStartPositions[i * 3 + 2];

      // Subtle living quadcopter hover jitter
      const jitterScale = 0.22 * morphT;
      const hx = Math.sin(elapsed * 2.1 + d.phase) * jitterScale;
      const hy = Math.cos(elapsed * 1.85 + d.phase * 1.3) * jitterScale;
      const hz = Math.sin(elapsed * 1.6 + d.phase * 0.8) * jitterScale;

      dPosAttr.setXYZ(
        i,
        THREE.MathUtils.lerp(sx, d.x, morphT) + hx,
        THREE.MathUtils.lerp(sy, d.y, morphT) + hy,
        THREE.MathUtils.lerp(sz, d.z, morphT) + hz
      );

      // Luminous LED pulse shimmer (trophy shines slightly extra crisp!)
      const shimmer = (d.isTrophy ? 0.92 : 0.84) + Math.sin(elapsed * 3.8 + d.phase * 2.1) * 0.14;
      const fadeIn = Math.min(1, showTime * 1.4);
      const mult = shimmer * fadeIn;
      dColAttr.setXYZ(i, d.r * mult, d.g * mult, d.b * mult);
    }
    dPosAttr.needsUpdate = true;
    dColAttr.needsUpdate = true;

    // Drone formation subtle bounce illumination onto stadium bowl
    droneGlowLight.position.set(
      droneFormationGroup.position.x * 0.55,
      62,
      droneFormationGroup.position.z * 0.55
    );
    droneGlowLight.intensity = 1.65 * Math.min(1, showTime * 0.9);

    // =========================================================================
    // LAUNCH ROOF-RIM FIRECRACKERS & AERIAL FIREWORK SHELLS
    // =========================================================================
    launchCooldown -= dt;
    if (launchCooldown <= 0) {
      launchRocket(currentAzimuth);
      // Frequent celebratory salvos (double/triple bursts every few seconds!)
      if (Math.random() < 0.36) {
        launchRocket(currentAzimuth);
      }
      launchCooldown = 0.24 + Math.random() * 0.34;
    }

    // Continuous shimmering roof-rim spark fountains (matching bright roof columns in Image 2!)
    fountainCooldown -= dt;
    if (fountainCooldown <= 0) {
      fountainCooldown = 0.055;
      const fIdx = Math.floor(Math.random() * STATION_COUNT);
      const base = stationPositions[fIdx];
      stationFlareBrightness[fIdx] = Math.max(stationFlareBrightness[fIdx], 0.72);
      spawnSpark(
        base.x + (Math.random() - 0.5) * 1.2,
        base.y + 0.4,
        base.z + (Math.random() - 0.5) * 1.2,
        (Math.random() - 0.5) * 4.5,
        16 + Math.random() * 14,
        (Math.random() - 0.5) * 4.5,
        1.0,
        0.74 + Math.random() * 0.24,
        0.48 + Math.random() * 0.35,
        0.45 + Math.random() * 0.32,
        0.95,
        16,
        false
      );
    }

    // Update active rising firecracker rockets & leave wavy comet trails (matching Image 2!)
    for (const r of rockets) {
      if (!r.active) continue;
      r.age += dt;
      const wobble = Math.sin(r.age * 16 + r.wobblePhase) * r.wobbleAmp;
      r.vel.y -= 9.5 * dt;
      r.pos.x += (r.vel.x + wobble) * dt;
      r.pos.y += r.vel.y * dt;
      r.pos.z += (r.vel.z + Math.cos(r.age * 14 + r.wobblePhase) * r.wobbleAmp) * dt;

      // Dense luminous spark trail behind ascending firecracker
      for (let t = 0; t < 2; t++) {
        spawnSpark(
          r.pos.x + (Math.random() - 0.5) * 0.7,
          r.pos.y + (Math.random() - 0.5) * 0.7,
          r.pos.z + (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 3.5,
          -4 - Math.random() * 4,
          (Math.random() - 0.5) * 3.5,
          1.0,
          0.84,
          0.62,
          0.42 + Math.random() * 0.32,
          0.93,
          6,
          false
        );
      }

      if (r.age >= r.maxAge) {
        r.active = false;
        if (r.willBurst) {
          triggerAerialBurst(r.pos, r.color, r.secondaryColor);
        }
      }
    }

    // Update spark particles
    const sPosAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
    const sColAttr = sparkGeo.attributes.color as THREE.BufferAttribute;
    const stepDragScale = Math.max(0.2, dt * 60);

    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = sparks[i];
      if (!p.active) {
        sPosAttr.setXYZ(i, 0, -999, 0);
        sColAttr.setXYZ(i, 0, 0, 0);
        continue;
      }
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        sPosAttr.setXYZ(i, 0, -999, 0);
        sColAttr.setXYZ(i, 0, 0, 0);
        continue;
      }

      const damping = Math.pow(p.drag, stepDragScale);
      p.vel.multiplyScalar(damping);
      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      const life = 1 - p.age / p.maxAge;
      const crackleFlicker =
        p.crackle && life < 0.45 ? (Math.sin(elapsed * 55 + i * 7.1) > 0 ? 1.25 : 0.15) : 1.0;
      const intensity = Math.pow(life, 0.72) * crackleFlicker;

      sPosAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
      sColAttr.setXYZ(i, p.r * intensity, p.g * intensity, p.b * intensity);
    }
    sPosAttr.needsUpdate = true;
    sColAttr.needsUpdate = true;

    // Update roof-rim mortar flare glow
    const fColAttr = flareGeo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < STATION_COUNT; i++) {
      stationFlareBrightness[i] = Math.max(0, stationFlareBrightness[i] - dt * 2.4);
      const b = stationFlareBrightness[i];
      fColAttr.setXYZ(i, b * 1.0, b * 0.72, b * 0.48);
    }
    fColAttr.needsUpdate = true;

    // Update illuminated crimson/rose/gold pyrotechnic smoke clouds drifting over the roof rim
    const smPosAttr = smokeGeo.attributes.position as THREE.BufferAttribute;
    const smColAttr = smokeGeo.attributes.color as THREE.BufferAttribute;
    const smokeGlow = 0.48 + Math.min(0.65, burstFlashEnergy * 0.35);
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const sm = smokePuffs[i];
      const cycle = ((elapsed * sm.velY + sm.phase * 6) % 44) / 44; // 0..1 rise cycle
      const fade = Math.sin(cycle * Math.PI);
      _vecB.set(
        sm.basePos.x + Math.sin(elapsed * 0.35 + sm.phase) * 6 + sm.driftX * cycle * 12,
        sm.basePos.y + cycle * 42,
        sm.basePos.z + Math.cos(elapsed * 0.32 + sm.phase) * 6 + sm.driftZ * cycle * 12
      );
      smPosAttr.setXYZ(i, _vecB.x, _vecB.y, _vecB.z);
      // Warm crimson-magenta-amber illumination from fireworks (matching Image 2!)
      const cMult = fade * smokeGlow * Math.min(1, showTime * 0.5);
      smColAttr.setXYZ(i, 0.72 * cMult, 0.22 * cMult, 0.34 * cMult);
    }
    smPosAttr.needsUpdate = true;
    smColAttr.needsUpdate = true;

    // Dynamic warm crimson/gold firework flash bouncing across the darkened stadium bowl
    burstFlashEnergy = Math.max(0, burstFlashEnergy - dt * 3.2);
    fireworkFlashLight.color.lerp(lastBurstColor, Math.min(1, dt * 8));
    fireworkFlashLight.intensity = 0.55 + burstFlashEnergy * 2.4;
  };

  const dispose = () => {
    disposables.geometries.forEach((g) => g.dispose());
    disposables.materials.forEach((m) => m.dispose());
    disposables.textures.forEach((t) => t.dispose());
  };

  return {
    root,
    droneGlowLight,
    fireworkFlashLight,
    update,
    resetShow,
    dispose,
  };
}
