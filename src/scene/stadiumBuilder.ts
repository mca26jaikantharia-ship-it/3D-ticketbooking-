import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STADIUM_GEOMETRY, STADIUM_STANDS } from '../data/stadiumData';
import type { SeatNode, StandInfo } from '../types/stadium';
import { buildMoteraSurroundings, type SurroundingsHandles } from './surroundingsBuilder';
import {
  createBoundaryCushionTexture,
  createConcreteNormalMap,
  createConcreteTexture,
  createGcaSignageTexture,
  createGrassNormalMap,
  createHospitalitySuitesTexture,
  createLedRibbonTexture,
  createOutfieldGrassTexture,
  createPitchNormalMap,
  createPitchTexture,
  createPtfeCanopyNormalMap,
  createPtfeCanopyTexture,
  createScoreboardTexture,
} from './textures';

export interface BuiltStadiumHandles {
  root: THREE.Group;
  seatInstancedMesh: THREE.InstancedMesh;
  standHitMeshes: THREE.Mesh[];
  standHighlightRings: Map<string, THREE.Mesh>;
  ledRingMat: THREE.MeshStandardMaterial;
  ledWallMat: THREE.MeshStandardMaterial;
  ledRibbonTex: THREE.CanvasTexture;
  hospitalityMat: THREE.MeshStandardMaterial;
  roofCanopyMat: THREE.MeshPhysicalMaterial;
  scoreboardMat: THREE.MeshStandardMaterial;
  volumetricBeamsGroup: THREE.Group;
  nightMotes: THREE.Points;
  spidercamGroup: THREE.Group;
  scoreboardScreens: THREE.Mesh[];
  selectedBeacon: THREE.Group;
  surroundings: SurroundingsHandles;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

// Reusable colors for the real Narendra Modi Stadium seat mosaic
const MOTERA_LOWER_FRONT = new THREE.Color('#ef621b');
const MOTERA_LOWER_BACK = new THREE.Color('#c7340d');
const MOTERA_UPPER_NAVY = new THREE.Color('#283659');
const MOTERA_UPPER_ORANGE = new THREE.Color('#ea5c17');
const MOTERA_UPPER_GOLD = new THREE.Color('#f4ae2b');

/**
 * Computes the authentic Narendra Modi Stadium seat color:
 * - Lower Bowl: Warm Saffron-Orange / Vermilion gradient (matching Photo 1 & 2)
 * - Upper Bowl: Iconic 360° Navy + Saffron-Orange + Golden-Yellow Zig-Zag Chevron Mosaic
 */
export function writeRealMoteraSeatColor(seat: SeatNode, target: THREE.Color): void {
  const rowT = seat.rowIndex / 9; // 0 (front) -> 1 (back)

  // Subtle deterministic sun-weathering micro-variation per seat so rows feel genuinely real
  const seed = Math.sin(seat.rowIndex * 43.17 + seat.seatNumber * 19.73 + seat.azimuthRad * 11.3);
  const microShade = 0.96 + (seed - Math.floor(seed)) * 0.08;

  // Lower tier (Rows A..K): rich vermilion-orange bucket seats
  if (seat.elevationM < 15) {
    target.copy(MOTERA_LOWER_FRONT).lerp(MOTERA_LOWER_BACK, rowT * 0.85);
    target.multiplyScalar(microShade);
    return;
  }

  // Upper tier (Rows L..V): 12-peak geometric zig-zag chevron mountain pattern around 360°
  const angleDeg = ((seat.azimuthRad * 180) / Math.PI + 360) % 360;
  const periodDeg = 30; // 12 bold chevrons around 360 degrees
  const phase = (angleDeg % periodDeg) / periodDeg; // 0..1
  const triPeak = 1 - Math.abs(phase * 2 - 1); // 0 -> 1 -> 0 triangle wave

  const distFromChevron = Math.abs(rowT - triPeak);
  if (distFromChevron < 0.145) {
    target.copy(MOTERA_UPPER_ORANGE);
  } else if (distFromChevron < 0.275) {
    target.copy(MOTERA_UPPER_GOLD);
  } else {
    target.copy(MOTERA_UPPER_NAVY);
  }
  target.multiplyScalar(microShade);
}

/**
 * Curved elliptical stepped wedge geometry for a stand tier
 */
function createCurvedTierGeometry(
  innerRx: number,
  innerRz: number,
  outerRx: number,
  outerRz: number,
  yBottom: number,
  yTop: number,
  angleStartDeg: number,
  angleEndDeg: number,
  radialSteps = 10,
  arcSegments = 18
): THREE.BufferGeometry {
  const startRad = (angleStartDeg * Math.PI) / 180;
  const endRad = (angleEndDeg * Math.PI) / 180;
  const positions: number[] = [];
  const indices: number[] = [];

  const profilePoints: { t: number; y: number }[] = [
    { t: 0, y: Math.max(0, yBottom - 2.2) },
    { t: 0, y: yBottom - 0.15 },
  ];

  for (let r = 0; r < radialSteps; r++) {
    const t0 = r / radialSteps;
    const t1 = (r + 1) / radialSteps;
    const yStep = yBottom + (yTop - yBottom) * (r / Math.max(1, radialSteps - 1)) - 0.25;
    profilePoints.push({ t: t0, y: yStep });
    profilePoints.push({ t: t1, y: yStep });
  }
  profilePoints.push({ t: 1.03, y: yTop + 0.8 });
  profilePoints.push({ t: 1.03, y: Math.max(0, yBottom - 3.5) });

  const numP = profilePoints.length;
  for (let a = 0; a <= arcSegments; a++) {
    const u = a / arcSegments;
    const theta = startRad + (endRad - startRad) * u;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    for (let p = 0; p < numP; p++) {
      const { t, y } = profilePoints[p];
      const rx = innerRx + (outerRx - innerRx) * t;
      const rz = innerRz + (outerRz - innerRz) * t;
      positions.push(rx * cosT, y, rz * sinT);
    }
  }

  for (let a = 0; a < arcSegments; a++) {
    for (let p = 0; p < numP - 1; p++) {
      const i0 = a * numP + p;
      const i1 = (a + 1) * numP + p;
      const i2 = (a + 1) * numP + (p + 1);
      const i3 = a * numP + (p + 1);
      indices.push(i0, i1, i2, i0, i2, i3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved elliptical highlight ribbon along a stand's front rail
 */
function createStandRailHighlight(
  rx: number,
  rz: number,
  y: number,
  angleStartDeg: number,
  angleEndDeg: number,
  height = 0.9
): THREE.BufferGeometry {
  const startRad = (angleStartDeg * Math.PI) / 180;
  const endRad = (angleEndDeg * Math.PI) / 180;
  const segs = 22;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const theta = startRad + (endRad - startRad) * (i / segs);
    const x = rx * Math.cos(theta);
    const z = rz * Math.sin(theta);
    positions.push(x, y, z);
    positions.push(x, y + height, z);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, d, a, d, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

type CricketRole =
  | 'batter-striker'
  | 'batter-nonstriker'
  | 'bowler'
  | 'wicketkeeper'
  | 'fielder'
  | 'umpire';

/**
 * Creates a soft radial ground contact shadow texture so players look naturally planted on turf/clay
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 12, 8, 0.56)');
  grad.addColorStop(0.55, 'rgba(6, 12, 8, 0.24)');
  grad.addColorStop(1, 'rgba(6, 12, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shared reusable geometries & materials for anatomically proportioned posed cricket players
 */
interface PlayerSharedKit {
  thighGeo: THREE.CylinderGeometry;
  shinGeo: THREE.CylinderGeometry;
  padGeo: THREE.CylinderGeometry;
  padKneeGeo: THREE.SphereGeometry;
  shoeGeo: THREE.BoxGeometry;
  pelvisGeo: THREE.CylinderGeometry;
  chestGeo: THREE.CylinderGeometry;
  collarGeo: THREE.CylinderGeometry;
  shoulderGeo: THREE.SphereGeometry;
  upperArmGeo: THREE.CylinderGeometry;
  forearmGeo: THREE.CylinderGeometry;
  handGeo: THREE.SphereGeometry;
  gloveGeo: THREE.BoxGeometry;
  neckGeo: THREE.CylinderGeometry;
  headGeo: THREE.SphereGeometry;
  helmetShellGeo: THREE.SphereGeometry;
  helmetPeakGeo: THREE.CylinderGeometry;
  grilleGeo: THREE.TorusGeometry;
  capCrownGeo: THREE.SphereGeometry;
  capBrimGeo: THREE.BoxGeometry;
  sunHatBrimGeo: THREE.CylinderGeometry;
  batBladeGeo: THREE.BoxGeometry;
  batHandleGeo: THREE.CylinderGeometry;
  ballGeo: THREE.SphereGeometry;
  shadowDiscGeo: THREE.CircleGeometry;
  shadowMat: THREE.MeshBasicMaterial;
  padMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  grilleMat: THREE.MeshStandardMaterial;
  batWoodMat: THREE.MeshStandardMaterial;
  batGripMat: THREE.MeshStandardMaterial;
  ballMat: THREE.MeshStandardMaterial;
  sunHatMat: THREE.MeshStandardMaterial;
  hairMat: THREE.MeshStandardMaterial;
}

function createPlayerSharedKit(
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  textures: THREE.Texture[]
): PlayerSharedKit {
  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);

  const thighGeo = new THREE.CylinderGeometry(0.105, 0.088, 0.44, 10);
  const shinGeo = new THREE.CylinderGeometry(0.084, 0.068, 0.42, 10);
  const padGeo = new THREE.CylinderGeometry(0.118, 0.098, 0.56, 10);
  const padKneeGeo = new THREE.SphereGeometry(0.115, 10, 8);
  const shoeGeo = new THREE.BoxGeometry(0.125, 0.085, 0.27);
  const pelvisGeo = new THREE.CylinderGeometry(0.195, 0.19, 0.22, 12);
  const chestGeo = new THREE.CylinderGeometry(0.245, 0.195, 0.5, 12);
  const collarGeo = new THREE.CylinderGeometry(0.105, 0.125, 0.075, 10);
  const shoulderGeo = new THREE.SphereGeometry(0.085, 8, 8);
  const upperArmGeo = new THREE.CylinderGeometry(0.068, 0.058, 0.3, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.056, 0.048, 0.28, 8);
  const handGeo = new THREE.SphereGeometry(0.052, 8, 8);
  const gloveGeo = new THREE.BoxGeometry(0.1, 0.13, 0.11);
  const neckGeo = new THREE.CylinderGeometry(0.065, 0.072, 0.1, 8);
  const headGeo = new THREE.SphereGeometry(0.132, 12, 12);
  const helmetShellGeo = new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.68);
  const helmetPeakGeo = new THREE.CylinderGeometry(0.145, 0.155, 0.024, 10, 1, false, -0.7, 1.4);
  const grilleGeo = new THREE.TorusGeometry(0.125, 0.012, 6, 12, Math.PI);
  const capCrownGeo = new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const capBrimGeo = new THREE.BoxGeometry(0.18, 0.018, 0.14);
  const sunHatBrimGeo = new THREE.CylinderGeometry(0.25, 0.27, 0.022, 14);
  const batBladeGeo = new THREE.BoxGeometry(0.108, 0.56, 0.042);
  const batHandleGeo = new THREE.CylinderGeometry(0.019, 0.022, 0.3, 8);
  const ballGeo = new THREE.SphereGeometry(0.038, 8, 8);
  const shadowDiscGeo = new THREE.CircleGeometry(0.72, 16);
  shadowDiscGeo.rotateX(-Math.PI / 2);

  geometries.push(
    thighGeo,
    shinGeo,
    padGeo,
    padKneeGeo,
    shoeGeo,
    pelvisGeo,
    chestGeo,
    collarGeo,
    shoulderGeo,
    upperArmGeo,
    forearmGeo,
    handGeo,
    gloveGeo,
    neckGeo,
    headGeo,
    helmetShellGeo,
    helmetPeakGeo,
    grilleGeo,
    capCrownGeo,
    capBrimGeo,
    sunHatBrimGeo,
    batBladeGeo,
    batHandleGeo,
    ballGeo,
    shadowDiscGeo
  );

  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
  });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, roughness: 0.58, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.52, metalness: 0.04 });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.78 });
  const batWoodMat = new THREE.MeshStandardMaterial({ color: 0xe2c38f, roughness: 0.52, metalness: 0.02 });
  const batGripMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36, metalness: 0.05 });
  const sunHatMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.74 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.85 });

  materials.push(
    shadowMat,
    padMat,
    shoeMat,
    grilleMat,
    batWoodMat,
    batGripMat,
    ballMat,
    sunHatMat,
    hairMat
  );

  return {
    thighGeo,
    shinGeo,
    padGeo,
    padKneeGeo,
    shoeGeo,
    pelvisGeo,
    chestGeo,
    collarGeo,
    shoulderGeo,
    upperArmGeo,
    forearmGeo,
    handGeo,
    gloveGeo,
    neckGeo,
    headGeo,
    helmetShellGeo,
    helmetPeakGeo,
    grilleGeo,
    capCrownGeo,
    capBrimGeo,
    sunHatBrimGeo,
    batBladeGeo,
    batHandleGeo,
    ballGeo,
    shadowDiscGeo,
    shadowMat,
    padMat,
    shoeMat,
    grilleMat,
    batWoodMat,
    batGripMat,
    ballMat,
    sunHatMat,
    hairMat,
  };
}

/**
 * Anatomically proportioned, role-posed multi-part cricket athlete with authentic kit & ground contact shadow
 */
function createCricketPlayer(
  role: CricketRole,
  jerseyColor: number,
  accentColor: number,
  trouserColor: number,
  skinHex: number,
  kit: PlayerSharedKit,
  materials: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();

  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.74, metalness: 0.02 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.68, metalness: 0.04 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: trouserColor, roughness: 0.78, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.64, metalness: 0.02 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.36, metalness: 0.14 });
  materials.push(jerseyMat, accentMat, trouserMat, skinMat, helmetMat);

  // Soft radial contact shadow so the athlete feels firmly planted on the turf or clay
  const contactShadow = new THREE.Mesh(kit.shadowDiscGeo, kit.shadowMat);
  contactShadow.position.y = 0.015;
  group.add(contactShadow);

  const isBatter = role === 'batter-striker' || role === 'batter-nonstriker';
  const hasPads = isBatter || role === 'wicketkeeper';
  const hasHelmet = isBatter || role === 'wicketkeeper';
  const hasGloves = isBatter || role === 'wicketkeeper';

  // Role-specific athletic posture metrics
  const isCrouch = role === 'batter-striker' || role === 'wicketkeeper' || role === 'fielder';
  const crouchDrop = role === 'wicketkeeper' ? 0.24 : role === 'batter-striker' ? 0.11 : role === 'fielder' ? 0.09 : 0;
  const hipY = 0.92 - crouchDrop;
  const stanceWidth = role === 'wicketkeeper' ? 0.23 : role === 'fielder' ? 0.21 : 0.16;

  // Build articulated left & right legs
  const buildLeg = (side: -1 | 1) => {
    const legRoot = new THREE.Group();
    const isBowlerLead = role === 'bowler' && side === -1;
    const isBowlerTrail = role === 'bowler' && side === 1;
    const zOffset = isBowlerLead ? 0.28 : isBowlerTrail ? -0.24 : role === 'batter-striker' && side === -1 ? 0.09 : 0;
    legRoot.position.set(side * stanceWidth, hipY, zOffset * 0.35);

    const thighAngleX = isBowlerLead
      ? -0.44
      : isBowlerTrail
        ? 0.42
        : role === 'wicketkeeper'
          ? -0.68
          : isCrouch
            ? -0.34
            : 0;
    const shinAngleX = isBowlerLead
      ? 0.18
      : isBowlerTrail
        ? 0.38
        : role === 'wicketkeeper'
          ? 0.72
          : isCrouch
            ? 0.36
            : 0;

    const thigh = new THREE.Mesh(kit.thighGeo, trouserMat);
    thigh.position.set(0, -0.2, 0);
    thigh.rotation.x = thighAngleX;
    thigh.castShadow = true;
    legRoot.add(thigh);

    const kneeY = -0.4 * Math.cos(thighAngleX);
    const kneeZ = -0.4 * Math.sin(thighAngleX);

    const shinGroup = new THREE.Group();
    shinGroup.position.set(0, kneeY, kneeZ);
    shinGroup.rotation.x = shinAngleX;

    if (hasPads) {
      const pad = new THREE.Mesh(kit.padGeo, kit.padMat);
      pad.position.set(0, -0.22, 0.03);
      pad.castShadow = true;
      const kneeRoll = new THREE.Mesh(kit.padKneeGeo, kit.padMat);
      kneeRoll.position.set(0, 0.03, 0.05);
      kneeRoll.scale.set(1.0, 0.75, 0.85);
      shinGroup.add(pad, kneeRoll);
    } else {
      const shin = new THREE.Mesh(kit.shinGeo, trouserMat);
      shin.position.set(0, -0.21, 0);
      shin.castShadow = true;
      shinGroup.add(shin);
    }

    const shoe = new THREE.Mesh(kit.shoeGeo, kit.shoeMat);
    shoe.position.set(0, -0.42, 0.06);
    shoe.rotation.x = -shinAngleX * 0.7;
    shoe.castShadow = true;
    shinGroup.add(shoe);

    legRoot.add(shinGroup);
    return legRoot;
  };

  group.add(buildLeg(-1), buildLeg(1));

  // Upper Body Assembly (Pelvis + Chest + Collar + Head + Arms)
  const upperBody = new THREE.Group();
  upperBody.position.set(0, hipY, 0);
  if (role === 'wicketkeeper') {
    upperBody.rotation.x = 0.42;
  } else if (role === 'batter-striker') {
    upperBody.rotation.x = 0.22;
    upperBody.rotation.y = -0.28;
  } else if (role === 'fielder') {
    upperBody.rotation.x = 0.25;
  } else if (role === 'bowler') {
    upperBody.rotation.x = 0.16;
    upperBody.rotation.y = 0.22;
  }

  const pelvis = new THREE.Mesh(kit.pelvisGeo, trouserMat);
  pelvis.position.y = 0.05;
  pelvis.castShadow = true;

  const chest = new THREE.Mesh(kit.chestGeo, jerseyMat);
  chest.position.y = 0.36;
  chest.scale.set(1.06, 1.0, 0.82);
  chest.castShadow = true;

  // Team accent chest stripe & collar
  const stripe = new THREE.Mesh(kit.collarGeo, accentMat);
  stripe.position.set(0, 0.42, 0);
  stripe.scale.set(2.35, 1.25, 1.95);

  const collar = new THREE.Mesh(kit.collarGeo, accentMat);
  collar.position.set(0, 0.62, 0);

  upperBody.add(pelvis, chest, stripe, collar);

  // Articulated Arms
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.27, 0.56, 0);

    const shoulder = new THREE.Mesh(kit.shoulderGeo, jerseyMat);
    const upperArm = new THREE.Mesh(kit.upperArmGeo, jerseyMat);
    upperArm.position.y = -0.14;
    upperArm.castShadow = true;

    const forearm = new THREE.Mesh(kit.forearmGeo, isBatter ? jerseyMat : skinMat);
    forearm.position.set(0, -0.36, 0.08);
    forearm.rotation.x = -0.52;
    forearm.castShadow = true;

    const hand = new THREE.Mesh(hasGloves ? kit.gloveGeo : kit.handGeo, hasGloves ? kit.padMat : skinMat);
    hand.position.set(0, -0.49, 0.18);

    arm.add(shoulder, upperArm, forearm, hand);

    if (role === 'batter-striker') {
      arm.rotation.x = side === 1 ? -0.68 : -0.58;
      arm.rotation.z = side === 1 ? -0.36 : 0.36;
    } else if (role === 'batter-nonstriker') {
      arm.rotation.x = side === 1 ? -0.25 : -0.1;
      arm.rotation.z = side * 0.14;
    } else if (role === 'bowler') {
      if (side === 1) {
        // High bowling release arm holding the cricket ball
        arm.rotation.x = -2.45;
        arm.rotation.z = -0.18;
        const ball = new THREE.Mesh(kit.ballGeo, kit.ballMat);
        ball.position.set(0, -0.53, 0.21);
        arm.add(ball);
      } else {
        // Front balance arm pulling down
        arm.rotation.x = -0.65;
        arm.rotation.z = 0.42;
      }
    } else if (role === 'wicketkeeper') {
      arm.rotation.x = -0.78;
      arm.rotation.z = side * -0.28;
    } else if (role === 'fielder') {
      arm.rotation.x = -0.52;
      arm.rotation.z = side * -0.12;
    } else {
      // Umpire standing tall with hands behind/at sides
      arm.rotation.x = 0.12;
      arm.rotation.z = side * 0.08;
    }

    return arm;
  };
  upperBody.add(buildArm(-1), buildArm(1));

  // Neck, Head, Helmet / Cap / Umpire Sun Hat
  const neck = new THREE.Mesh(kit.neckGeo, skinMat);
  neck.position.set(0, 0.67, 0);
  const head = new THREE.Mesh(kit.headGeo, skinMat);
  head.position.set(0, 0.79, 0.01);
  head.castShadow = true;
  upperBody.add(neck, head);

  if (hasHelmet) {
    const shell = new THREE.Mesh(kit.helmetShellGeo, helmetMat);
    shell.position.set(0, 0.81, -0.01);
    shell.castShadow = true;
    const peak = new THREE.Mesh(kit.helmetPeakGeo, helmetMat);
    peak.position.set(0, 0.84, 0.08);
    peak.rotation.x = 0.15;
    const grille = new THREE.Mesh(kit.grilleGeo, kit.grilleMat);
    grille.position.set(0, 0.75, 0.055);
    grille.rotation.x = Math.PI / 2;
    upperBody.add(shell, peak, grille);
  } else if (role === 'umpire') {
    const crown = new THREE.Mesh(kit.capCrownGeo, kit.sunHatMat);
    crown.position.set(0, 0.83, 0);
    const brim = new THREE.Mesh(kit.sunHatBrimGeo, kit.sunHatMat);
    brim.position.set(0, 0.845, 0);
    brim.castShadow = true;
    upperBody.add(crown, brim);
  } else if (role === 'fielder') {
    const cap = new THREE.Mesh(kit.capCrownGeo, helmetMat);
    cap.position.set(0, 0.83, 0);
    const brim = new THREE.Mesh(kit.capBrimGeo, accentMat);
    brim.position.set(0, 0.835, 0.13);
    upperBody.add(cap, brim);
  } else {
    // Bowler natural hair crown
    const hair = new THREE.Mesh(kit.capCrownGeo, kit.hairMat);
    hair.position.set(0, 0.825, -0.01);
    upperBody.add(hair);
  }

  // English Willow Cricket Bat (Handle + Grip + Tapered Blade)
  if (isBatter) {
    const batGroup = new THREE.Group();
    const handle = new THREE.Mesh(kit.batHandleGeo, kit.batGripMat);
    handle.position.y = 0.42;
    const blade = new THREE.Mesh(kit.batBladeGeo, kit.batWoodMat);
    blade.position.y = 0;
    blade.castShadow = true;
    batGroup.add(handle, blade);

    if (role === 'batter-striker') {
      batGroup.position.set(0.06, -0.26, 0.42);
      batGroup.rotation.set(0.32, 0.18, -0.14);
    } else {
      batGroup.position.set(0.32, -0.34, 0.24);
      batGroup.rotation.set(0.14, 0, -0.06);
    }
    upperBody.add(batGroup);
  }

  group.add(upperBody);
  return group;
}

/**
 * Broadcast TV Camera Operator on Tripod stationed outside the boundary cushion
 */
function createBroadcastCameraman(
  kit: PlayerSharedKit,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[]
): THREE.Group {
  const g = new THREE.Group();
  const op = createCricketPlayer('umpire', 0x1e293b, 0x38bdf8, 0x0f172a, 0xb87b48, kit, materials);
  op.position.set(0, 0, -0.58);
  g.add(op);

  const tripodMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8, roughness: 0.18 });
  const legGeo = new THREE.CylinderGeometry(0.025, 0.02, 1.48, 6);
  const camBoxGeo = new THREE.BoxGeometry(0.32, 0.34, 0.72);
  const camLensGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.44, 10);
  camLensGeo.rotateX(Math.PI / 2);
  geometries.push(legGeo, camBoxGeo, camLensGeo);
  materials.push(tripodMat, lensMat);

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(legGeo, tripodMat);
    leg.position.set(Math.cos(a) * 0.24, 0.72, Math.sin(a) * 0.24);
    leg.rotation.z = Math.cos(a) * 0.24;
    leg.rotation.x = -Math.sin(a) * 0.24;
    leg.castShadow = true;
    g.add(leg);
  }
  const camBox = new THREE.Mesh(camBoxGeo, tripodMat);
  camBox.position.set(0, 1.52, 0);
  camBox.castShadow = true;
  const camLens = new THREE.Mesh(camLensGeo, lensMat);
  camLens.position.set(0, 1.52, 0.48);
  g.add(camBox, camLens);

  return g;
}

/**
 * Authentic illuminated LED-stump + glowing bail cricket wicket set
 */
function createWicketSet(
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[]
): THREE.Group {
  const g = new THREE.Group();
  const stumpGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.72, 8);
  const bailGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.11, 6);
  const stumpMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.12,
    roughness: 0.35,
  });
  const bailMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.28,
    roughness: 0.3,
  });
  geometries.push(stumpGeo, bailGeo);
  materials.push(stumpMat, bailMat);

  [-0.115, 0, 0.115].forEach((x) => {
    const stump = new THREE.Mesh(stumpGeo, stumpMat);
    stump.position.set(x, 0.36, 0);
    stump.castShadow = true;
    g.add(stump);
  });

  [-0.057, 0.057].forEach((x) => {
    const bail = new THREE.Mesh(bailGeo, bailMat);
    bail.rotation.z = Math.PI / 2;
    bail.position.set(x, 0.73, 0);
    g.add(bail);
  });

  return g;
}

/**
 * Team Dugout shelter with tinted curved roof canopy and padded bench
 */
function createTeamDugout(
  accentHex: number,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[]
): THREE.Group {
  const g = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(10.5, 0.35, 3.2);
  const benchGeo = new THREE.BoxGeometry(9.6, 0.55, 0.8);
  const backGeo = new THREE.BoxGeometry(10.2, 2.2, 0.18);
  const roofGeo = new THREE.BoxGeometry(10.6, 0.16, 3.4);
  const accentGeo = new THREE.BoxGeometry(10.6, 0.22, 0.22);

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.32,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.38,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  geometries.push(baseGeo, benchGeo, backGeo, roofGeo, accentGeo);
  materials.push(frameMat, glassMat, accentMat);

  const base = new THREE.Mesh(baseGeo, frameMat);
  base.position.y = 0.18;
  const bench = new THREE.Mesh(benchGeo, frameMat);
  bench.position.set(0, 0.62, -0.5);
  const back = new THREE.Mesh(backGeo, glassMat);
  back.position.set(0, 1.45, -1.4);
  const roof = new THREE.Mesh(roofGeo, glassMat);
  roof.position.set(0, 2.65, 0.05);
  roof.rotation.x = 0.08;
  const trim = new THREE.Mesh(accentGeo, accentMat);
  trim.position.set(0, 2.52, 1.68);

  g.add(base, bench, back, roof, trim);
  return g;
}

/**
 * Sculpted ergonomic tip-up injection-molded stadium bucket seat
 * Features curved waterfall front lip, contoured lumbar backrest, rounded headrest crest & armrests
 */
function createContouredSeatGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Contoured fold-down seat pan tilted slightly back for ergonomic comfort
  const panCore = new THREE.BoxGeometry(0.98, 0.13, 0.68);
  panCore.rotateX(0.06);
  panCore.translate(0, 0.37, 0.02);
  parts.push(panCore);

  // Smooth waterfall front lip cylinder roll
  const frontLip = new THREE.CylinderGeometry(0.075, 0.075, 0.98, 8);
  frontLip.rotateZ(Math.PI / 2);
  frontLip.translate(0, 0.34, 0.36);
  parts.push(frontLip);

  // Ergonomic curved multi-segment backrest shell (lumbar + upper shoulder cradle)
  const backLumbar = new THREE.BoxGeometry(0.96, 0.42, 0.12);
  backLumbar.rotateX(-0.14);
  backLumbar.translate(0, 0.64, -0.32);
  parts.push(backLumbar);

  const backUpper = new THREE.BoxGeometry(0.92, 0.44, 0.11);
  backUpper.rotateX(-0.22);
  backUpper.translate(0, 1.01, -0.4);
  parts.push(backUpper);

  // Curved side wings cradling the backrest for authentic bucket-seat silhouette
  const wingL = new THREE.BoxGeometry(0.11, 0.72, 0.16);
  wingL.rotateY(0.28);
  wingL.rotateX(-0.17);
  wingL.translate(-0.46, 0.82, -0.32);
  const wingR = new THREE.BoxGeometry(0.11, 0.72, 0.16);
  wingR.rotateY(-0.28);
  wingR.rotateX(-0.17);
  wingR.translate(0.46, 0.82, -0.32);
  parts.push(wingL, wingR);

  // Rounded top backrest crest roll (looks ultra-clean in first-person Seat View!)
  const crest = new THREE.CylinderGeometry(0.065, 0.065, 0.9, 8);
  crest.rotateZ(Math.PI / 2);
  crest.translate(0, 1.21, -0.45);
  parts.push(crest);

  // Contoured side armrests
  const armL = new THREE.CylinderGeometry(0.045, 0.045, 0.52, 6);
  armL.rotateX(Math.PI / 2);
  armL.translate(-0.5, 0.57, 0.02);
  const armR = new THREE.CylinderGeometry(0.045, 0.045, 0.52, 6);
  armR.rotateX(Math.PI / 2);
  armR.translate(0.5, 0.57, 0.02);
  parts.push(armL, armR);

  // Compact cantilever riser pedestal anchoring to concrete step
  const pedestal = new THREE.BoxGeometry(0.24, 0.34, 0.26);
  pedestal.translate(0, 0.17, -0.14);
  parts.push(pedestal);

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());

  if (!merged) {
    return new THREE.BoxGeometry(1.0, 0.96, 0.78);
  }
  merged.computeVertexNormals();
  return merged;
}

export function buildNarendraModiStadium(
  seats: SeatNode[],
  matchShortTitle: string,
  maxAnisotropy: number
): BuiltStadiumHandles {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const grassTex = createOutfieldGrassTexture(maxAnisotropy);
  const grassNorm = createGrassNormalMap(maxAnisotropy);
  const pitchTex = createPitchTexture(maxAnisotropy);
  const pitchNorm = createPitchNormalMap(maxAnisotropy);
  const boundaryCushionTex = createBoundaryCushionTexture(maxAnisotropy);
  const ledRibbonTex = createLedRibbonTexture(maxAnisotropy);
  const hospitalityTex = createHospitalitySuitesTexture(maxAnisotropy);
  const ptfeCanopyTex = createPtfeCanopyTexture(maxAnisotropy);
  const ptfeCanopyNorm = createPtfeCanopyNormalMap(maxAnisotropy);
  const scoreboardTex = createScoreboardTexture(matchShortTitle, maxAnisotropy);
  const concreteTex = createConcreteTexture(maxAnisotropy);
  const concreteNorm = createConcreteNormalMap(maxAnisotropy);
  const gcaSignTex = createGcaSignageTexture(maxAnisotropy);
  textures.push(
    grassTex,
    grassNorm,
    pitchTex,
    pitchNorm,
    boundaryCushionTex,
    ledRibbonTex,
    hospitalityTex,
    ptfeCanopyTex,
    ptfeCanopyNorm,
    scoreboardTex,
    concreteTex,
    concreteNorm,
    gcaSignTex
  );

  const dummy = new THREE.Object3D();

  // ==========================================================================
  // 1. PHOTOREALISTIC MOTERA / AHMEDABAD SURROUNDING URBAN COMPLEX
  // ==========================================================================
  const surroundings = buildMoteraSurroundings(
    maxAnisotropy,
    geometries,
    materials,
    textures
  );
  root.add(surroundings.group);

  // ==========================================================================
  // 2. CRICKET PLAYING FIELD, 22-YARD PITCH, BOUNDARY WALL, DUGOUTS & PLAYERS
  // ==========================================================================
  const fieldGeo = new THREE.CircleGeometry(1, 96);
  fieldGeo.rotateX(-Math.PI / 2);
  fieldGeo.scale(STADIUM_GEOMETRY.outfieldRx, 1, STADIUM_GEOMETRY.outfieldRz);
  const fieldMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    normalMap: grassNorm,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.92,
    metalness: 0.0,
  });
  geometries.push(fieldGeo);
  materials.push(fieldMat);
  const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
  fieldMesh.position.y = 0;
  fieldMesh.receiveShadow = true;
  root.add(fieldMesh);

  // 22-yard Motera rolled clay pitch with clay-grain normal relief
  const pitchGeo = new THREE.PlaneGeometry(
    STADIUM_GEOMETRY.pitchWidth,
    STADIUM_GEOMETRY.pitchLength + 4.4
  );
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    normalMap: pitchNorm,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.9,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  geometries.push(pitchGeo);
  materials.push(pitchMat);
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.position.y = 0.035;
  pitchMesh.receiveShadow = true;
  root.add(pitchMesh);

  // Authentic Angled Triangular Padded Cricket Boundary Cushions (Toblerones)
  const cushionSegs = 96;
  const cPositions: number[] = [];
  const cUvs: number[] = [];
  const cIndices: number[] = [];
  for (let i = 0; i <= cushionSegs; i++) {
    const u = i / cushionSegs;
    const a = u * Math.PI * 2;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const innerRx = STADIUM_GEOMETRY.boundaryRx - 0.55;
    const innerRz = STADIUM_GEOMETRY.boundaryRz - 0.55;
    const outerRx = STADIUM_GEOMETRY.boundaryRx + 0.55;
    const outerRz = STADIUM_GEOMETRY.boundaryRz + 0.55;
    const midRx = STADIUM_GEOMETRY.boundaryRx;
    const midRz = STADIUM_GEOMETRY.boundaryRz;

    // 0: inner bottom, 1: top ridge, 2: outer bottom
    cPositions.push(cosA * innerRx, 0.02, sinA * innerRz);
    cUvs.push(u, 0);
    cPositions.push(cosA * midRx, 0.62, sinA * midRz);
    cUvs.push(u, 1);
    cPositions.push(cosA * outerRx, 0.02, sinA * outerRz);
    cUvs.push(u, 0);
  }
  for (let i = 0; i < cushionSegs; i++) {
    const b = i * 3;
    const n = (i + 1) * 3;
    cIndices.push(b, b + 1, n + 1, b, n + 1, n);
    cIndices.push(b + 1, b + 2, n + 2, b + 1, n + 2, n + 1);
  }
  const boundaryGeo = new THREE.BufferGeometry();
  boundaryGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPositions, 3));
  boundaryGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUvs, 2));
  boundaryGeo.setIndex(cIndices);
  boundaryGeo.computeVertexNormals();
  const boundaryMat = new THREE.MeshStandardMaterial({
    map: boundaryCushionTex,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  geometries.push(boundaryGeo);
  materials.push(boundaryMat);
  const boundaryMesh = new THREE.Mesh(boundaryGeo, boundaryMat);
  boundaryMesh.castShadow = true;
  boundaryMesh.receiveShadow = true;
  root.add(boundaryMesh);

  // Crisp matte-white inner boundary rope directly inside the padded cushions
  const bSegs = 88;
  const ropePts: THREE.Vector3[] = [];
  for (let i = 0; i < bSegs; i++) {
    const a = (i / bSegs) * Math.PI * 2;
    ropePts.push(
      new THREE.Vector3(
        Math.cos(a) * (STADIUM_GEOMETRY.boundaryRx - 1.15),
        0.1,
        Math.sin(a) * (STADIUM_GEOMETRY.boundaryRz - 1.15)
      )
    );
  }
  const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts, true), 96, 0.1, 6, true);
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf2,
    roughness: 0.72,
  });
  geometries.push(ropeGeo);
  materials.push(ropeMat);
  root.add(new THREE.Mesh(ropeGeo, ropeMat));

  // Perimeter LED Advertising Wall around outfield apron (calm non-glaring brightness)
  const ledWallGeo = new THREE.LatheGeometry(
    [new THREE.Vector2(1, 0), new THREE.Vector2(1, 1.38)],
    80
  );
  ledWallGeo.scale(STADIUM_GEOMETRY.outfieldRx - 0.5, 1, STADIUM_GEOMETRY.outfieldRz - 0.5);
  const ledWallMat = new THREE.MeshStandardMaterial({
    map: ledRibbonTex,
    emissiveMap: ledRibbonTex,
    emissive: new THREE.Color(0xf8fafc),
    emissiveIntensity: 0.38,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });
  geometries.push(ledWallGeo);
  materials.push(ledWallMat);
  const ledWall = new THREE.Mesh(ledWallGeo, ledWallMat);
  ledWall.position.y = 0.02;
  root.add(ledWall);

  // Team Dugouts near South Pavilion boundary apron
  const homeDugout = createTeamDugout(0x2563eb, geometries, materials);
  homeDugout.position.set(22, 0.02, 74.5);
  homeDugout.lookAt(0, 0.02, 0);
  const awayDugout = createTeamDugout(0xf59e0b, geometries, materials);
  awayDugout.position.set(-22, 0.02, 74.5);
  awayDugout.lookAt(0, 0.02, 0);
  root.add(homeDugout, awayDugout);

  // North & South Wickets + Sightscreens
  const northWicket = createWicketSet(geometries, materials);
  northWicket.position.set(0, 0.035, -10.06);
  const southWicket = createWicketSet(geometries, materials);
  southWicket.position.set(0, 0.035, 10.06);
  root.add(northWicket, southWicket);

  const sightMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
  const sightFrameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.55,
    roughness: 0.35,
  });
  materials.push(sightMat, sightFrameMat);
  const buildSightscreen = (zPos: number) => {
    const sg = new THREE.Group();
    const boardGeo = new THREE.BoxGeometry(15.2, 5.4, 0.45);
    const frameGeo = new THREE.BoxGeometry(16.0, 6.0, 0.35);
    const baseGeo = new THREE.BoxGeometry(16.2, 0.85, 1.7);
    geometries.push(boardGeo, frameGeo, baseGeo);
    const board = new THREE.Mesh(boardGeo, sightMat);
    board.position.y = 3.3;
    const frame = new THREE.Mesh(frameGeo, sightFrameMat);
    frame.position.y = 3.3;
    const base = new THREE.Mesh(baseGeo, sightFrameMat);
    base.position.y = 0.42;
    sg.add(frame, board, base);
    sg.position.set(0, 0.02, zPos);
    return sg;
  };
  root.add(buildSightscreen(-78.5), buildSightscreen(78.5));

  // Broadcast Spidercam hovering overhead
  const spidercamGroup = new THREE.Group();
  const camBodyGeo = new THREE.SphereGeometry(0.65, 12, 12);
  const camLensGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.5, 10);
  camLensGeo.rotateX(Math.PI / 2);
  const camRingGeo = new THREE.TorusGeometry(0.95, 0.08, 8, 20);
  camRingGeo.rotateX(Math.PI / 2);
  const camMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.75,
    roughness: 0.25,
  });
  const camLensMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
    roughness: 0.15,
  });
  geometries.push(camBodyGeo, camLensGeo, camRingGeo);
  materials.push(camMat, camLensMat);
  const camBody = new THREE.Mesh(camBodyGeo, camMat);
  const camLens = new THREE.Mesh(camLensGeo, camLensMat);
  camLens.position.set(0, -0.35, 0.45);
  const camRing = new THREE.Mesh(camRingGeo, camMat);
  camRing.position.y = 0.25;
  spidercamGroup.add(camBody, camLens, camRing);
  spidercamGroup.position.set(16, 22, -12);
  root.add(spidercamGroup);

  // Live Match Players, Umpires & Boundary Broadcast Camera Operators
  const playerKit = createPlayerSharedKit(geometries, materials, textures);
  const skinTones = [0xc68642, 0xb8743b, 0xd49b6a, 0x9e6338, 0xdcb089];

  // Batting Team (India Royal Blue + Saffron Accent)
  const striker = createCricketPlayer(
    'batter-striker',
    0x1d4ed8,
    0xf97316,
    0x1e3a8a,
    skinTones[0],
    playerKit,
    materials
  );
  striker.position.set(0.18, 0.035, 8.9);
  striker.rotation.y = Math.PI;

  const nonStriker = createCricketPlayer(
    'batter-nonstriker',
    0x1d4ed8,
    0xf97316,
    0x1e3a8a,
    skinTones[1],
    playerKit,
    materials
  );
  nonStriker.position.set(-1.35, 0.035, -8.8);
  root.add(striker, nonStriker);

  // Bowling & Fielding Team (Canary Gold + Forest Green Accent)
  const bowler = createCricketPlayer(
    'bowler',
    0xeab308,
    0x166534,
    0x14532d,
    skinTones[4],
    playerKit,
    materials
  );
  bowler.position.set(0.85, 0.035, -14.8);

  const keeper = createCricketPlayer(
    'wicketkeeper',
    0xeab308,
    0x166534,
    0x14532d,
    skinTones[2],
    playerKit,
    materials
  );
  keeper.position.set(0.06, 0.035, 14.5);
  keeper.rotation.y = Math.PI;
  root.add(bowler, keeper);

  const fielderPositions: [number, number][] = [
    [-19, 10], // Cover point
    [-26, -6], // Extra cover
    [-16, -24], // Mid-off
    [15, -24], // Mid-on
    [25, -4], // Mid-wicket
    [22, 16], // Square leg
    [-50, -32], // Long-off boundary
    [48, -36], // Long-on boundary
    [52, 24], // Deep mid-wicket
  ];
  fielderPositions.forEach(([fx, fz], idx) => {
    const f = createCricketPlayer(
      'fielder',
      0xeab308,
      0x166534,
      0x14532d,
      skinTones[idx % skinTones.length],
      playerKit,
      materials
    );
    f.position.set(fx, 0.01, fz);
    f.lookAt(0, 0.01, 8.5);
    root.add(f);
  });

  // Match Officials (ICC Orange Shirt + Charcoal Trousers + Classic White Sun Hat)
  const umpireBowler = createCricketPlayer(
    'umpire',
    0xea580c,
    0x1e293b,
    0x0f172a,
    skinTones[3],
    playerKit,
    materials
  );
  umpireBowler.position.set(0, 0.035, -11.9);

  const umpireSquare = createCricketPlayer(
    'umpire',
    0xea580c,
    0x1e293b,
    0x0f172a,
    skinTones[2],
    playerKit,
    materials
  );
  umpireSquare.position.set(17.5, 0.01, 8.9);
  umpireSquare.lookAt(0, 0.01, 8.9);
  root.add(umpireBowler, umpireSquare);

  // 4 Boundary Broadcast Camera Operators stationed outside the boundary cushions
  const camAngles = [0.35, 1.85, -1.25, -2.75];
  for (const ang of camAngles) {
    const camOp = createBroadcastCameraman(playerKit, geometries, materials);
    camOp.position.set(
      Math.cos(ang) * (STADIUM_GEOMETRY.boundaryRx + 2.4),
      0.01,
      Math.sin(ang) * (STADIUM_GEOMETRY.boundaryRz + 2.4)
    );
    camOp.lookAt(0, 0.8, 0);
    root.add(camOp);
  }

  // ==========================================================================
  // 3. TWO-TIER ARCHITECTURAL BOWL, CANTILEVER SOFFIT OVERHANG & SUITES
  // ==========================================================================
  const bowlConcreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0x4b4642,
    roughness: 0.78,
    metalness: 0.1,
  });
  const clubConcreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    normalScale: new THREE.Vector2(0.3, 0.3),
    color: 0x57524c,
    roughness: 0.65,
    metalness: 0.18,
  });
  const glassRailMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.08,
    metalness: 0.12,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.36,
  });
  materials.push(bowlConcreteMat, clubConcreteMat, glassRailMat);

  const standHitMeshes: THREE.Mesh[] = [];
  const standHighlightRings = new Map<string, THREE.Mesh>();

  for (const stand of STADIUM_STANDS) {
    const isLower = stand.level === 1;
    const innerRx = isLower ? STADIUM_GEOMETRY.lowerInnerRx - 1.2 : STADIUM_GEOMETRY.upperInnerRx - 1.2;
    const innerRz = isLower ? STADIUM_GEOMETRY.lowerInnerRz - 1.2 : STADIUM_GEOMETRY.upperInnerRz - 1.2;
    const outerRx = isLower ? STADIUM_GEOMETRY.lowerOuterRx + 1.4 : STADIUM_GEOMETRY.upperOuterRx + 1.4;
    const outerRz = isLower ? STADIUM_GEOMETRY.lowerOuterRz + 1.4 : STADIUM_GEOMETRY.upperOuterRz + 1.4;
    const yStart = isLower ? STADIUM_GEOMETRY.lowerStartY : STADIUM_GEOMETRY.upperStartY;
    const yEnd = isLower ? STADIUM_GEOMETRY.lowerEndY : STADIUM_GEOMETRY.upperEndY;

    const tierGeo = createCurvedTierGeometry(
      innerRx,
      innerRz,
      outerRx,
      outerRz,
      yStart,
      yEnd,
      stand.angleStartDeg - 1.6,
      stand.angleEndDeg + 1.6,
      10,
      18
    );
    geometries.push(tierGeo);
    const tierMesh = new THREE.Mesh(
      tierGeo,
      stand.tier === 'VIP Pavilion' || stand.tier === 'Club Pavilion'
        ? clubConcreteMat
        : bowlConcreteMat
    );
    tierMesh.receiveShadow = true;
    tierMesh.castShadow = true;
    root.add(tierMesh);

    // Clear glass parapet fencing (matching Photo 2!)
    const railGeo = createStandRailHighlight(
      innerRx - 0.1,
      innerRz - 0.1,
      yStart - 0.1,
      stand.angleStartDeg - 1.4,
      stand.angleEndDeg + 1.4,
      1.05
    );
    geometries.push(railGeo);
    root.add(new THREE.Mesh(railGeo, glassRailMat));

    // Stand Highlight Ribbon (lights up warmly on hover or active stand!)
    const highlightGeo = createStandRailHighlight(
      innerRx - 0.34,
      innerRz - 0.34,
      yStart - 1.05,
      stand.angleStartDeg - 1.2,
      stand.angleEndDeg + 1.2,
      0.72
    );
    geometries.push(highlightGeo);
    const highlightMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(stand.accentHex),
      emissive: new THREE.Color(stand.accentHex),
      emissiveIntensity: 0.3,
      roughness: 0.32,
      side: THREE.DoubleSide,
    });
    materials.push(highlightMat);
    const highlightMesh = new THREE.Mesh(highlightGeo, highlightMat);
    root.add(highlightMesh);
    standHighlightRings.set(stand.id, highlightMesh);

    // Generous hitbox wedge for crisp Mouse & Touch/Hand stand selection in Overview
    const hitGeo = createCurvedTierGeometry(
      innerRx - 0.8,
      innerRz - 0.8,
      outerRx + 0.8,
      outerRz + 0.8,
      yStart + 0.4,
      yEnd + 2.2,
      stand.angleStartDeg - 1.8,
      stand.angleEndDeg + 1.8,
      2,
      8
    );
    const hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    geometries.push(hitGeo);
    materials.push(hitMat);
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData = { standId: stand.id };
    root.add(hitMesh);
    standHitMeshes.push(hitMesh);
  }

  // AUTHENTIC NORTH & SOUTH PRESIDENTIAL VIP TERRACE DECKS + EAST/WEST PLAYER TUNNEL CUTOUTS (Matches aerial photo!)
  const vipDeckGeo = new THREE.BoxGeometry(20, 1.4, 15.5);
  const vipDeckMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    color: 0xd9be8c,
    roughness: 0.72,
    metalness: 0.08,
  });
  const tunnelGeo = new THREE.BoxGeometry(15, 5.2, 6.8);
  const tunnelMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f17,
    roughness: 0.92,
    metalness: 0.05,
  });
  geometries.push(vipDeckGeo, tunnelGeo);
  materials.push(vipDeckMat, tunnelMat);

  const northVipDeck = new THREE.Mesh(vipDeckGeo, vipDeckMat);
  northVipDeck.position.set(0, 3.3, -89.5);
  northVipDeck.receiveShadow = true;
  const southVipDeck = new THREE.Mesh(vipDeckGeo, vipDeckMat);
  southVipDeck.position.set(0, 3.3, 89.5);
  southVipDeck.receiveShadow = true;

  const westTunnel = new THREE.Mesh(tunnelGeo, tunnelMat);
  westTunnel.position.set(-85.5, 2.9, 0);
  const eastTunnel = new THREE.Mesh(tunnelGeo, tunnelMat);
  eastTunnel.position.set(85.5, 2.9, 0);
  root.add(northVipDeck, southVipDeck, westTunnel, eastTunnel);

  // Iconic Bold Golden "G C A" Signage Panel on South Upper Navy Stand (Matches attached aerial photo!)
  const gcaBannerGeo = new THREE.PlaneGeometry(34, 8.6);
  const gcaBannerMat = new THREE.MeshStandardMaterial({
    map: gcaSignTex,
    emissiveMap: gcaSignTex,
    emissive: new THREE.Color(0xfbbf24),
    emissiveIntensity: 0.18,
    roughness: 0.45,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  geometries.push(gcaBannerGeo);
  materials.push(gcaBannerMat);
  const gcaBanner = new THREE.Mesh(gcaBannerGeo, gcaBannerMat);
  gcaBanner.position.set(0, 29.8, STADIUM_GEOMETRY.upperOuterRz - 6.5);
  gcaBanner.rotation.x = -Math.PI * 0.34;
  gcaBanner.rotation.y = Math.PI;
  root.add(gcaBanner);

  // AUTHENTIC UPPER-DECK CONCRETE CANTILEVER SOFFIT & BEAMS OVER LOWER BACK ROWS
  const soffitGeo = new THREE.RingGeometry(1, 1.13, 72);
  soffitGeo.rotateX(Math.PI / 2); // face downward
  soffitGeo.scale(STADIUM_GEOMETRY.lowerOuterRx - 4.2, 1, STADIUM_GEOMETRY.lowerOuterRz - 4.2);
  const soffitMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    normalScale: new THREE.Vector2(0.4, 0.4),
    color: 0x3f332c,
    roughness: 0.88,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  geometries.push(soffitGeo);
  materials.push(soffitMat);
  const soffitMesh = new THREE.Mesh(soffitGeo, soffitMat);
  soffitMesh.position.y = STADIUM_GEOMETRY.upperStartY - 1.85;
  root.add(soffitMesh);

  // 36 Radial Concrete Overhang Beams underneath the Upper Deck Cantilever (Photo 2 ceiling ribs!)
  const overhangBeamCount = 36;
  const oBeamGeo = new THREE.BoxGeometry(1.15, 1.35, 13.5);
  const oBeamInst = new THREE.InstancedMesh(oBeamGeo, soffitMat, overhangBeamCount);
  geometries.push(oBeamGeo);
  for (let i = 0; i < overhangBeamCount; i++) {
    const a = (i / overhangBeamCount) * Math.PI * 2;
    const rx = STADIUM_GEOMETRY.lowerOuterRx + 0.8;
    const rz = STADIUM_GEOMETRY.lowerOuterRz + 0.8;
    dummy.position.set(
      Math.cos(a) * rx,
      STADIUM_GEOMETRY.upperStartY - 2.3,
      Math.sin(a) * rz
    );
    dummy.lookAt(0, STADIUM_GEOMETRY.upperStartY - 2.3, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    oBeamInst.setMatrixAt(i, dummy.matrix);
  }
  oBeamInst.instanceMatrix.needsUpdate = true;
  oBeamInst.computeBoundingSphere();
  root.add(oBeamInst);

  // Crisp Light-Concrete Radial Stairways between stands (matching Photo 1 & Photo 2!)
  const stairAnglesDeg = [-120, -90, -60, -30, 0, 30, 60, 90, 120, 150, 180, -150];
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.72,
    metalness: 0.08,
  });
  materials.push(stairMat);
  for (let idx = 0; idx < stairAnglesDeg.length; idx++) {
    const deg = stairAnglesDeg[idx];
    const rad = (deg * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);
    const isMajor = idx % 2 === 0;
    const width = isMajor ? 0.52 : 0.24;

    const lGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(cosT * 81, 2.75, sinT * 85),
        new THREE.Vector3(cosT * 96.5, 11.45, sinT * 100.5),
      ]),
      6,
      width,
      6,
      false
    );
    const uGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(cosT * 102, 17.75, sinT * 106),
        new THREE.Vector3(cosT * 118.5, 28.25, sinT * 122.5),
      ]),
      6,
      width,
      6,
      false
    );
    geometries.push(lGeo, uGeo);
    root.add(new THREE.Mesh(lGeo, stairMat), new THREE.Mesh(uGeo, stairMat));
  }

  // Lit Corporate Hospitality Glass Suites Ring between Lower & Upper Tiers
  const midFasciaGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(1, STADIUM_GEOMETRY.lowerEndY + 0.35),
      new THREE.Vector2(1, STADIUM_GEOMETRY.upperStartY - 1.35),
    ],
    80
  );
  midFasciaGeo.scale(STADIUM_GEOMETRY.lowerOuterRx + 1.8, 1, STADIUM_GEOMETRY.lowerOuterRz + 1.8);
  const hospitalityMat = new THREE.MeshStandardMaterial({
    map: hospitalityTex,
    emissiveMap: hospitalityTex,
    emissive: new THREE.Color(0xfef3c7),
    emissiveIntensity: 0.52,
    roughness: 0.26,
    metalness: 0.45,
    side: THREE.DoubleSide,
  });
  geometries.push(midFasciaGeo);
  materials.push(hospitalityMat);
  root.add(new THREE.Mesh(midFasciaGeo, hospitalityMat));

  // Glowing 360 Mid-Tier LED Scoreboard Ribbon
  const midRibbonGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(1, STADIUM_GEOMETRY.upperStartY - 1.4),
      new THREE.Vector2(1, STADIUM_GEOMETRY.upperStartY - 0.2),
    ],
    80
  );
  midRibbonGeo.scale(STADIUM_GEOMETRY.upperInnerRx - 1.4, 1, STADIUM_GEOMETRY.upperInnerRz - 1.4);
  geometries.push(midRibbonGeo);
  root.add(new THREE.Mesh(midRibbonGeo, ledWallMat));

  // Outer Stadium Concrete Shell + Architectural Vertical Facade Louvers
  const outerShellGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(1.0, -0.2),
      new THREE.Vector2(1.028, 14),
      new THREE.Vector2(1.045, 29.8),
    ],
    72
  );
  outerShellGeo.scale(STADIUM_GEOMETRY.upperOuterRx + 2.6, 1, STADIUM_GEOMETRY.upperOuterRz + 2.6);
  const outerShellMat = new THREE.MeshStandardMaterial({
    color: 0x262c38,
    roughness: 0.58,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  geometries.push(outerShellGeo);
  materials.push(outerShellMat);
  root.add(new THREE.Mesh(outerShellGeo, outerShellMat));

  // 64 Exterior Vertical Structural Facade Fins
  const finCount = 64;
  const finGeo = new THREE.BoxGeometry(0.65, 31.5, 2.4);
  finGeo.translate(0, 15.75, 0);
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.6,
    roughness: 0.34,
  });
  geometries.push(finGeo);
  materials.push(finMat);
  const finInst = new THREE.InstancedMesh(finGeo, finMat, finCount);
  for (let i = 0; i < finCount; i++) {
    const a = (i / finCount) * Math.PI * 2;
    const rx = STADIUM_GEOMETRY.upperOuterRx + 8.6;
    const rz = STADIUM_GEOMETRY.upperOuterRz + 8.6;
    dummy.position.set(Math.cos(a) * rx, -0.2, Math.sin(a) * rz);
    dummy.rotation.set(0, -a + Math.PI / 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    finInst.setMatrixAt(i, dummy.matrix);
  }
  finInst.instanceMatrix.needsUpdate = true;
  finInst.computeBoundingSphere();
  root.add(finInst);

  // SIGNATURE GOLDEN-BRONZE SCULPTED DIAMOND ENTRANCE CANOPY (Matches Photo 1 Exterior!)
  const diamondMat = new THREE.MeshStandardMaterial({
    color: 0xc98a36,
    emissive: 0x78350f,
    emissiveIntensity: 0.28,
    metalness: 0.72,
    roughness: 0.28,
  });
  const diamondGeo = new THREE.OctahedronGeometry(5.2, 0);
  diamondGeo.scale(1.6, 0.82, 0.35);
  geometries.push(diamondGeo);
  materials.push(diamondMat);

  const buildGoldenFacadeArc = (centerAngleDeg: number) => {
    const group = new THREE.Group();
    for (let row = 0; row < 3; row++) {
      const cols = 9 - row;
      for (let c = 0; c < cols; c++) {
        const offsetDeg = (c - (cols - 1) / 2) * 5.2;
        const rad = ((centerAngleDeg + offsetDeg) * Math.PI) / 180;
        const rx = STADIUM_GEOMETRY.upperOuterRx + 11.4;
        const rz = STADIUM_GEOMETRY.upperOuterRz + 11.4;
        const petal = new THREE.Mesh(diamondGeo, diamondMat);
        petal.position.set(Math.cos(rad) * rx, 9.5 + row * 5.8, Math.sin(rad) * rz);
        petal.lookAt(0, 9.5 + row * 5.8, 0);
        group.add(petal);
      }
    }
    return group;
  };
  root.add(buildGoldenFacadeArc(90), buildGoldenFacadeArc(-90));

  // ==========================================================================
  // 4. LUMINOUS WHITE PTFE ROOF, OUTER SPACE-FRAME RING TRUSS & LED RING
  // ==========================================================================
  const steelArchMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    roughness: 0.24,
    metalness: 0.82,
    clearcoat: 0.25,
  });
  const roofCanopyMat = new THREE.MeshPhysicalMaterial({
    map: ptfeCanopyTex,
    normalMap: ptfeCanopyNorm,
    normalScale: new THREE.Vector2(0.85, 0.85),
    color: 0xeef2f6,
    emissive: new THREE.Color(0xcbd5e1),
    emissiveIntensity: 0.06,
    roughness: 0.58,
    metalness: 0.03,
    sheen: 0.22,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xe2e8f0),
    side: THREE.DoubleSide,
  });
  const ledRingMat = new THREE.MeshStandardMaterial({
    color: 0xfaf7ee,
    emissive: new THREE.Color(0xf5eed8),
    emissiveIntensity: 0.92,
    roughness: 0.28,
  });
  const podHousingMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.28,
  });
  materials.push(steelArchMat, roofCanopyMat, ledRingMat, podHousingMat);

  // 48 Exterior Tapered Architectural Flying-Buttress Columns anchoring the Compression Ring
  const buttressGeo = new THREE.CylinderGeometry(0.65, 1.35, 39.2, 8);
  buttressGeo.translate(0, 19.6, 0);
  const buttressMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    color: 0xcbd2da,
    roughness: 0.62,
    metalness: 0.16,
  });
  geometries.push(buttressGeo);
  materials.push(buttressMat);
  const ribCount = 48;
  const buttressInst = new THREE.InstancedMesh(buttressGeo, buttressMat, ribCount);
  buttressInst.castShadow = true;
  buttressInst.receiveShadow = true;
  for (let i = 0; i < ribCount; i++) {
    const theta = (i / ribCount) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    dummy.position.set(cosT * 133.5, -0.25, sinT * 137.5);
    dummy.lookAt(0, 12, 0);
    dummy.rotateX(-0.08);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    buttressInst.setMatrixAt(i, dummy.matrix);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cosT * 129, 0, sinT * 133),
      new THREE.Vector3(cosT * 131.2, 25, sinT * 135.2),
      new THREE.Vector3(cosT * 124, 38.8, sinT * 128),
      new THREE.Vector3(
        cosT * STADIUM_GEOMETRY.roofInnerRx,
        STADIUM_GEOMETRY.roofHeightY,
        sinT * STADIUM_GEOMETRY.roofInnerRz
      ),
    ]);
    const ribGeo = new THREE.TubeGeometry(curve, 14, 0.46, 6, false);
    geometries.push(ribGeo);
    root.add(new THREE.Mesh(ribGeo, steelArchMat));
  }
  buttressInst.instanceMatrix.needsUpdate = true;
  buttressInst.computeBoundingSphere();
  root.add(buttressInst);

  // Exposed Outer Circular Tubular Steel Space-Frame Compression Ring Truss (Photo 1!)
  const trussTopPts: THREE.Vector3[] = [];
  const trussBotPts: THREE.Vector3[] = [];
  const trussSegs = 64;
  for (let i = 0; i < trussSegs; i++) {
    const a = (i / trussSegs) * Math.PI * 2;
    trussTopPts.push(
      new THREE.Vector3(Math.cos(a) * 129.5, 39.2, Math.sin(a) * 133.5)
    );
    trussBotPts.push(
      new THREE.Vector3(Math.cos(a) * 129.5, 35.4, Math.sin(a) * 133.5)
    );
  }
  const topChordGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trussTopPts, true), 80, 0.42, 6, true);
  const botChordGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trussBotPts, true), 80, 0.42, 6, true);
  geometries.push(topChordGeo, botChordGeo);
  root.add(new THREE.Mesh(topChordGeo, steelArchMat), new THREE.Mesh(botChordGeo, steelArchMat));

  // Diagonal Zig-Zag Space-Frame Web Struts around Outer Truss Ring
  const strutGeo = new THREE.CylinderGeometry(0.18, 0.18, 1, 5);
  const strutInst = new THREE.InstancedMesh(strutGeo, steelArchMat, trussSegs * 2);
  geometries.push(strutGeo);
  const _pA = new THREE.Vector3();
  const _pB = new THREE.Vector3();
  const _mid = new THREE.Vector3();
  const _dir = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _yAxis = new THREE.Vector3(0, 1, 0);
  let sIdx = 0;
  for (let i = 0; i < trussSegs; i++) {
    const next = (i + 1) % trussSegs;
    // Vertical post
    _pA.copy(trussBotPts[i]);
    _pB.copy(trussTopPts[i]);
    _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
    _dir.subVectors(_pB, _pA);
    const len1 = _dir.length();
    _q.setFromUnitVectors(_yAxis, _dir.normalize());
    dummy.position.copy(_mid);
    dummy.quaternion.copy(_q);
    dummy.scale.set(1, len1, 1);
    dummy.updateMatrix();
    strutInst.setMatrixAt(sIdx++, dummy.matrix);

    // Diagonal brace
    _pA.copy(i % 2 === 0 ? trussBotPts[i] : trussTopPts[i]);
    _pB.copy(i % 2 === 0 ? trussTopPts[next] : trussBotPts[next]);
    _mid.addVectors(_pA, _pB).multiplyScalar(0.5);
    _dir.subVectors(_pB, _pA);
    const len2 = _dir.length();
    _q.setFromUnitVectors(_yAxis, _dir.normalize());
    dummy.position.copy(_mid);
    dummy.quaternion.copy(_q);
    dummy.scale.set(1, len2, 1);
    dummy.updateMatrix();
    strutInst.setMatrixAt(sIdx++, dummy.matrix);
  }
  strutInst.instanceMatrix.needsUpdate = true;
  strutInst.computeBoundingSphere();
  root.add(strutInst);

  // Sculpted Luminous White PTFE Membrane Roof Ring
  const roofPositions: number[] = [];
  const roofUvs: number[] = [];
  const roofIndices: number[] = [];
  const roofSegs = 96;
  for (let i = 0; i <= roofSegs; i++) {
    const u = i / roofSegs;
    const theta = u * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const scallop = Math.abs(Math.sin(u * ribCount * Math.PI)) * 0.72;

    roofPositions.push(
      cosT * STADIUM_GEOMETRY.roofInnerRx,
      STADIUM_GEOMETRY.roofHeightY - scallop * 0.35,
      sinT * STADIUM_GEOMETRY.roofInnerRz
    );
    roofUvs.push(u, 0);

    roofPositions.push(
      cosT * 112,
      STADIUM_GEOMETRY.roofHeightY - 0.9 + scallop * 0.55,
      sinT * 116
    );
    roofUvs.push(u, 0.5);

    roofPositions.push(
      cosT * (STADIUM_GEOMETRY.roofOuterRx + 2.5),
      36.8 - scallop * 0.35,
      sinT * (STADIUM_GEOMETRY.roofOuterRz + 2.5)
    );
    roofUvs.push(u, 1);
  }
  for (let i = 0; i < roofSegs; i++) {
    const base = i * 3;
    const next = (i + 1) * 3;
    roofIndices.push(base, next, next + 1, base, next + 1, base + 1);
    roofIndices.push(base + 1, next + 1, next + 2, base + 1, next + 2, base + 2);
  }
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(roofPositions, 3));
  roofGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roofUvs, 2));
  roofGeo.setIndex(roofIndices);
  roofGeo.computeVertexNormals();
  geometries.push(roofGeo);
  const roofMesh = new THREE.Mesh(roofGeo, roofCanopyMat);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  root.add(roofMesh);

  // Signature Integrated 360° LED Floodlight Ring + 96 Metallic Armature Housings & Optical Lenses
  const ledRingPts: THREE.Vector3[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    ledRingPts.push(
      new THREE.Vector3(
        Math.cos(a) * (STADIUM_GEOMETRY.roofInnerRx - 0.5),
        STADIUM_GEOMETRY.roofHeightY - 0.85,
        Math.sin(a) * (STADIUM_GEOMETRY.roofInnerRz - 0.5)
      )
    );
  }
  const ledRingGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledRingPts, true), 80, 0.55, 8, true);
  geometries.push(ledRingGeo);
  root.add(new THREE.Mesh(ledRingGeo, ledRingMat));

  const podCount = 96;
  const podHousingGeo = new THREE.BoxGeometry(2.35, 1.15, 0.95);
  const podLensGeo = new THREE.BoxGeometry(2.0, 0.78, 0.25);
  podLensGeo.translate(0, 0, 0.46);
  const podHousingInst = new THREE.InstancedMesh(podHousingGeo, podHousingMat, podCount);
  const podInst = new THREE.InstancedMesh(podLensGeo, ledRingMat, podCount);
  geometries.push(podHousingGeo, podLensGeo);
  for (let i = 0; i < podCount; i++) {
    const a = (i / podCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(a) * (STADIUM_GEOMETRY.roofInnerRx - 1.25),
      STADIUM_GEOMETRY.roofHeightY - 1.32,
      Math.sin(a) * (STADIUM_GEOMETRY.roofInnerRz - 1.25)
    );
    dummy.lookAt(0, 1.0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    podHousingInst.setMatrixAt(i, dummy.matrix);
    podInst.setMatrixAt(i, dummy.matrix);
  }
  podHousingInst.instanceMatrix.needsUpdate = true;
  podInst.instanceMatrix.needsUpdate = true;
  podHousingInst.computeBoundingSphere();
  podInst.computeBoundingSphere();
  root.add(podHousingInst, podInst);

  // Subtle Volumetric Floodlight Light Shafts
  const volumetricBeamsGroup = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(1.8, 17, 58, 14, 1, true);
  beamGeo.translate(0, -29, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf5f0de,
    transparent: true,
    opacity: 0.008,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  geometries.push(beamGeo);
  materials.push(beamMat);

  const beamCount = 16;
  for (let i = 0; i < beamCount; i++) {
    const a = (i / beamCount) * Math.PI * 2;
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(
      Math.cos(a) * (STADIUM_GEOMETRY.roofInnerRx - 1.2),
      STADIUM_GEOMETRY.roofHeightY - 1.4,
      Math.sin(a) * (STADIUM_GEOMETRY.roofInnerRz - 1.2)
    );
    beam.lookAt(Math.cos(a) * 18, 0, Math.sin(a) * 18);
    volumetricBeamsGroup.add(beam);
  }
  volumetricBeamsGroup.visible = false;
  root.add(volumetricBeamsGroup);

  // Subtle Night Stadium Air Motes
  const moteCount = 120;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = (i / moteCount) * Math.PI * 2 * 5;
    const r = 12 + Math.abs(Math.sin(i * 19.3)) * 74;
    motePositions[i * 3] = Math.cos(a) * r;
    motePositions[i * 3 + 1] = 6 + ((i * 7.3) % 32);
    motePositions[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xfef3c7,
    size: 0.26,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  geometries.push(moteGeo);
  materials.push(moteMat);
  const nightMotes = new THREE.Points(moteGeo, moteMat);
  root.add(nightMotes);

  // Two Giant HD Scoreboards mounted on North & South upper fascias (balanced brightness)
  const scoreboardScreens: THREE.Mesh[] = [];
  const sbMat = new THREE.MeshStandardMaterial({
    map: scoreboardTex,
    emissiveMap: scoreboardTex,
    emissive: new THREE.Color(0xf8fafc),
    emissiveIntensity: 0.62,
    roughness: 0.34,
  });
  const sbCasingMat = new THREE.MeshStandardMaterial({
    color: 0x0b1322,
    metalness: 0.65,
    roughness: 0.32,
  });
  materials.push(sbMat, sbCasingMat);

  const buildGiantScoreboard = (angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const sbGroup = new THREE.Group();
    const casingGeo = new THREE.BoxGeometry(31, 11.8, 1.5);
    const screenGeo = new THREE.PlaneGeometry(29.2, 10.4);
    geometries.push(casingGeo, screenGeo);

    const casing = new THREE.Mesh(casingGeo, sbCasingMat);
    const screen = new THREE.Mesh(screenGeo, sbMat);
    screen.position.z = 0.78;
    scoreboardScreens.push(screen);

    sbGroup.add(casing, screen);
    sbGroup.position.set(
      Math.cos(rad) * (STADIUM_GEOMETRY.upperOuterRx - 2),
      33.8,
      Math.sin(rad) * (STADIUM_GEOMETRY.upperOuterRz - 2)
    );
    sbGroup.lookAt(0, 6, 0);
    return sbGroup;
  };
  root.add(buildGiantScoreboard(-90), buildGiantScoreboard(90));

  // ==========================================================================
  // 5. 2,400 AUTHENTIC CONTOURED 3D INSTANCED SEATS (ORANGE + CHEVRON MOSAIC!)
  // ==========================================================================
  const seatGeo = createContouredSeatGeometry();
  const seatMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.04,
    clearcoat: 0.08,
    clearcoatRoughness: 0.65,
  });
  geometries.push(seatGeo);
  materials.push(seatMat);

  const seatInstancedMesh = new THREE.InstancedMesh(seatGeo, seatMat, seats.length);
  seatInstancedMesh.castShadow = true;
  seatInstancedMesh.receiveShadow = true;

  const seatDummy = new THREE.Object3D();
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    seatDummy.position.set(s.position.x, s.position.y, s.position.z);
    seatDummy.lookAt(0, s.position.y, 0);
    seatDummy.scale.set(1.24, 1.08, 1.18);
    seatDummy.updateMatrix();
    seatInstancedMesh.setMatrixAt(i, seatDummy.matrix);
  }
  seatInstancedMesh.instanceMatrix.needsUpdate = true;
  seatInstancedMesh.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(seats.length * 3),
    3
  );
  seatInstancedMesh.computeBoundingSphere();
  root.add(seatInstancedMesh);

  // Floating precision marker beacon above active focused/selected seat
  const selectedBeacon = new THREE.Group();
  const beaconConeGeo = new THREE.ConeGeometry(0.62, 1.35, 6);
  beaconConeGeo.rotateX(Math.PI);
  const beaconRingGeo = new THREE.RingGeometry(0.75, 1.1, 28);
  beaconRingGeo.rotateX(-Math.PI / 2);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.4,
    roughness: 0.22,
    side: THREE.DoubleSide,
  });
  geometries.push(beaconConeGeo, beaconRingGeo);
  materials.push(beaconMat);
  const coneMesh = new THREE.Mesh(beaconConeGeo, beaconMat);
  coneMesh.position.y = 2.65;
  const ringMesh = new THREE.Mesh(beaconRingGeo, beaconMat);
  ringMesh.position.y = 0.08;
  selectedBeacon.add(coneMesh, ringMesh);
  selectedBeacon.visible = false;
  root.add(selectedBeacon);

  return {
    root,
    seatInstancedMesh,
    standHitMeshes,
    standHighlightRings,
    ledRingMat,
    ledWallMat,
    ledRibbonTex,
    hospitalityMat,
    roofCanopyMat,
    scoreboardMat: sbMat,
    volumetricBeamsGroup,
    nightMotes,
    spidercamGroup,
    scoreboardScreens,
    selectedBeacon,
    surroundings,
    disposables: { geometries, materials, textures },
  };
}

/**
 * Returns the 3D world center of a stand for floating interactive stand hotspot pins
 */
export function getStandWorldCenter(stand: StandInfo): THREE.Vector3 {
  const rad = (stand.centerAngleDeg * Math.PI) / 180;
  const isLower = stand.level === 1;
  const rx = isLower ? 89 : 111;
  const rz = isLower ? 93 : 115;
  const y = isLower ? 8.5 : 24.5;
  return new THREE.Vector3(Math.cos(rad) * rx, y, Math.sin(rad) * rz);
}

export function getStandOverviewCameraPose(stand: StandInfo): {
  position: THREE.Vector3;
  target: THREE.Vector3;
} {
  const rad = (stand.centerAngleDeg * Math.PI) / 180;
  const isLower = stand.level === 1;
  const targetRx = isLower ? 89 : 110;
  const targetRz = isLower ? 93 : 114;
  const targetY = isLower ? 7.2 : 22.8;

  // Closer angled view into the chosen stand so individual 3D seats are crisp & easy to tap with mouse or finger!
  const camRx = isLower ? 51 : 62;
  const camRz = isLower ? 54 : 65;
  const camY = isLower ? 21.5 : 34.5;

  return {
    position: new THREE.Vector3(Math.cos(rad) * camRx, camY, Math.sin(rad) * camRz),
    target: new THREE.Vector3(Math.cos(rad) * targetRx, targetY, Math.sin(rad) * targetRz),
  };
}
