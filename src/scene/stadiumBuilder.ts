import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STADIUM_GATES, STADIUM_GEOMETRY, STADIUM_STANDS } from '../data/stadiumData';
import type { SeatNode, StandInfo } from '../types/stadium';
import {
  createConcreteTexture,
  createHospitalitySuitesTexture,
  createLedRibbonTexture,
  createMoteraCityGroundTexture,
  createOutfieldGrassTexture,
  createPitchTexture,
  createPtfeCanopyTexture,
  createScoreboardTexture,
} from './textures';

export interface BuiltStadiumHandles {
  root: THREE.Group;
  seatInstancedMesh: THREE.InstancedMesh;
  standHitMeshes: THREE.Mesh[];
  standHighlightRings: Map<string, THREE.Mesh>;
  ledRingMat: THREE.MeshStandardMaterial;
  ledRibbonTex: THREE.CanvasTexture;
  hospitalityMat: THREE.MeshStandardMaterial;
  roofCanopyMat: THREE.MeshStandardMaterial;
  volumetricBeamsGroup: THREE.Group;
  nightMotes: THREE.Points;
  spidercamGroup: THREE.Group;
  scoreboardScreens: THREE.Mesh[];
  selectedBeacon: THREE.Group;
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

  // Lower tier (Rows A..K): rich vermilion-orange bucket seats
  if (seat.elevationM < 15) {
    target.copy(MOTERA_LOWER_FRONT).lerp(MOTERA_LOWER_BACK, rowT * 0.85);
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

/**
 * Composite 6-part cricket player grounded cleanly at y = 0
 */
function createCricketPlayer(
  jerseyColor: number,
  trouserColor: number,
  hasBat: boolean,
  hasHelmet: boolean,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[]
): THREE.Group {
  const group = new THREE.Group();
  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.62 });
  const trouserMat = new THREE.MeshStandardMaterial({ color: trouserColor, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68642, roughness: 0.58 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  materials.push(jerseyMat, trouserMat, skinMat, padMat, shoeMat);

  const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.82, 8);
  const shoeGeo = new THREE.BoxGeometry(0.14, 0.09, 0.26);
  geometries.push(legGeo, shoeGeo);

  const leftLeg = new THREE.Mesh(legGeo, hasBat ? padMat : trouserMat);
  leftLeg.position.set(-0.14, 0.45, 0);
  const rightLeg = new THREE.Mesh(legGeo, hasBat ? padMat : trouserMat);
  rightLeg.position.set(0.14, 0.45, 0);
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(-0.14, 0.045, 0.04);
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0.14, 0.045, 0.04);

  const torsoGeo = new THREE.CylinderGeometry(0.24, 0.2, 0.68, 10);
  geometries.push(torsoGeo);
  const torso = new THREE.Mesh(torsoGeo, jerseyMat);
  torso.position.set(0, 1.15, 0);

  const headGeo = new THREE.SphereGeometry(0.16, 10, 10);
  geometries.push(headGeo);
  const head = new THREE.Mesh(headGeo, hasHelmet ? jerseyMat : skinMat);
  head.position.set(0, 1.66, 0);

  const armGeo = new THREE.CylinderGeometry(0.065, 0.06, 0.56, 8);
  geometries.push(armGeo);
  const leftArm = new THREE.Mesh(armGeo, jerseyMat);
  leftArm.position.set(-0.29, 1.18, 0.08);
  leftArm.rotation.x = -0.35;
  const rightArm = new THREE.Mesh(armGeo, jerseyMat);
  rightArm.position.set(0.29, 1.18, 0.08);
  rightArm.rotation.x = -0.35;

  group.add(leftLeg, rightLeg, shoeL, shoeR, torso, head, leftArm, rightArm);

  if (hasBat) {
    const batGeo = new THREE.BoxGeometry(0.11, 0.88, 0.045);
    const batMat = new THREE.MeshStandardMaterial({ color: 0xe6c896, roughness: 0.48 });
    geometries.push(batGeo);
    materials.push(batMat);
    const bat = new THREE.Mesh(batGeo, batMat);
    bat.position.set(0.16, 0.56, 0.34);
    bat.rotation.x = 0.22;
    group.add(bat);
  }

  return group;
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
    color: 0xf8fafc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  const bailMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });
  geometries.push(stumpGeo, bailGeo);
  materials.push(stumpMat, bailMat);

  [-0.115, 0, 0.115].forEach((x) => {
    const stump = new THREE.Mesh(stumpGeo, stumpMat);
    stump.position.set(x, 0.36, 0);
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
 * Authentic curved Motera molded stadium bucket seat (matching Photo 2!)
 */
function createContouredSeatGeometry(): THREE.BufferGeometry {
  // Fold-down seat pan
  const pan = new THREE.BoxGeometry(1.06, 0.16, 0.82);
  pan.translate(0, 0.36, 0.06);

  // Curved ergonomic backrest shell
  const backLower = new THREE.BoxGeometry(1.04, 0.48, 0.15);
  backLower.rotateX(-0.12);
  backLower.translate(0, 0.68, -0.32);

  const backUpper = new THREE.BoxGeometry(0.96, 0.44, 0.14);
  backUpper.rotateX(-0.22);
  backUpper.translate(0, 1.08, -0.4);

  // Tapered support riser leg
  const pedestal = new THREE.BoxGeometry(0.28, 0.36, 0.32);
  pedestal.translate(0, 0.18, -0.06);

  // Compact molded side bolsters
  const sideL = new THREE.BoxGeometry(0.09, 0.24, 0.56);
  sideL.translate(-0.5, 0.54, 0.02);
  const sideR = new THREE.BoxGeometry(0.09, 0.24, 0.56);
  sideR.translate(0.5, 0.54, 0.02);

  const merged = mergeGeometries([pan, backLower, backUpper, pedestal, sideL, sideR], false);
  pan.dispose();
  backLower.dispose();
  backUpper.dispose();
  pedestal.dispose();
  sideL.dispose();
  sideR.dispose();

  if (!merged) {
    return new THREE.BoxGeometry(1.04, 0.96, 0.82);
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
  const pitchTex = createPitchTexture(maxAnisotropy);
  const cityGroundTex = createMoteraCityGroundTexture(maxAnisotropy);
  const ledRibbonTex = createLedRibbonTexture(maxAnisotropy);
  const hospitalityTex = createHospitalitySuitesTexture(maxAnisotropy);
  const ptfeCanopyTex = createPtfeCanopyTexture(maxAnisotropy);
  const scoreboardTex = createScoreboardTexture(matchShortTitle, maxAnisotropy);
  const concreteTex = createConcreteTexture(maxAnisotropy);
  textures.push(
    grassTex,
    pitchTex,
    cityGroundTex,
    ledRibbonTex,
    hospitalityTex,
    ptfeCanopyTex,
    scoreboardTex,
    concreteTex
  );

  // ==========================================================================
  // 1. REAL MOTERA DUSK CITYSCAPE GROUND, METRO VIADUCT, PLAZA & TREES
  // ==========================================================================
  const cityGroundGeo = new THREE.PlaneGeometry(1180, 1180);
  cityGroundGeo.rotateX(-Math.PI / 2);
  const cityGroundMat = new THREE.MeshStandardMaterial({
    map: cityGroundTex,
    roughness: 0.92,
    metalness: 0.05,
  });
  geometries.push(cityGroundGeo);
  materials.push(cityGroundMat);
  const cityGround = new THREE.Mesh(cityGroundGeo, cityGroundMat);
  cityGround.position.y = -0.35;
  cityGround.receiveShadow = true;
  root.add(cityGround);

  // Elevated Motera Stadium Metro Viaduct passing along North-West side (matches Photo 1!)
  const viaductGroup = new THREE.Group();
  const deckGeo = new THREE.BoxGeometry(440, 2.2, 11);
  const pierGeo = new THREE.CylinderGeometry(1.4, 1.7, 13, 10);
  const viaductMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.8,
    metalness: 0.15,
  });
  geometries.push(deckGeo, pierGeo);
  materials.push(viaductMat);
  const viaductDeck = new THREE.Mesh(deckGeo, viaductMat);
  viaductDeck.position.y = 12.5;
  viaductGroup.add(viaductDeck);
  for (let p = -180; p <= 180; p += 36) {
    const pier = new THREE.Mesh(pierGeo, viaductMat);
    pier.position.set(p, 6.2, 0);
    viaductGroup.add(pier);
  }
  viaductGroup.position.set(-145, -0.3, -210);
  viaductGroup.rotation.y = 0.54;
  root.add(viaductGroup);

  // Motera Grand Concourse Plaza & Lamp Bollards
  const plazaGeo = new THREE.RingGeometry(122, 178, 72);
  plazaGeo.rotateX(-Math.PI / 2);
  const plazaMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: 0x384150,
    roughness: 0.85,
    metalness: 0.08,
  });
  geometries.push(plazaGeo);
  materials.push(plazaMat);
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = -0.18;
  plaza.receiveShadow = true;
  root.add(plaza);

  const dummy = new THREE.Object3D();

  // Exterior plaza architectural lamp bollards
  const lampCount = 48;
  const lampPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 4.8, 6);
  lampPoleGeo.translate(0, 2.4, 0);
  const lampHeadGeo = new THREE.SphereGeometry(0.36, 8, 8);
  lampHeadGeo.translate(0, 4.9, 0);
  const lampPoleMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.7,
    roughness: 0.3,
  });
  const lampHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  geometries.push(lampPoleGeo, lampHeadGeo);
  materials.push(lampPoleMat, lampHeadMat);

  const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, lampCount);
  const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, lampHeadMat, lampCount);
  for (let i = 0; i < lampCount; i++) {
    const a = (i / lampCount) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 166, -0.18, Math.sin(a) * 170);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(i, dummy.matrix);
    lampHeadInst.setMatrixAt(i, dummy.matrix);
  }
  lampPoleInst.instanceMatrix.needsUpdate = true;
  lampHeadInst.instanceMatrix.needsUpdate = true;
  lampPoleInst.computeBoundingSphere();
  lampHeadInst.computeBoundingSphere();
  root.add(lampPoleInst, lampHeadInst);

  // Landscaped perimeter tree groves
  const treeCount = 96;
  const trunkGeo = new THREE.CylinderGeometry(0.42, 0.65, 4.4, 7);
  trunkGeo.translate(0, 2.2, 0);
  const canopyGeo = new THREE.DodecahedronGeometry(3.2, 1);
  canopyGeo.translate(0, 5.5, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92 });
  const treeFoliageMat = new THREE.MeshStandardMaterial({ color: 0x204d30, roughness: 0.84 });
  geometries.push(trunkGeo, canopyGeo);
  materials.push(trunkMat, treeFoliageMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, treeFoliageMat, treeCount);
  const tintColor = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2;
    const ringRadius = 194 + (i % 4) * 14 + Math.sin(i * 4.7) * 6;
    const scale = 0.85 + ((i * 17) % 10) * 0.036;
    dummy.position.set(Math.cos(angle) * ringRadius, -0.3, Math.sin(angle) * ringRadius);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(scale, scale * (0.9 + (i % 4) * 0.09), scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyInst.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.36 + (i % 5) * 0.014, 0.38, 0.18 + (i % 4) * 0.03);
    canopyInst.setColorAt(i, tintColor);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  root.add(trunkInst, canopyInst);

  // Surrounding low-rise Motera / Ahmedabad urban blocks
  const towerCount = 68;
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  towerGeo.translate(0, 0.5, 0);
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x1a2232,
    emissive: 0x241d15,
    emissiveIntensity: 0.28,
    roughness: 0.72,
    metalness: 0.25,
  });
  geometries.push(towerGeo);
  materials.push(towerMat);
  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
  for (let i = 0; i < towerCount; i++) {
    const a = (i / towerCount) * Math.PI * 2 + 0.12;
    const dist = 250 + (i % 6) * 28;
    const w = 13 + (i % 4) * 6;
    const h = 11 + ((i * 17) % 28);
    dummy.position.set(Math.cos(a) * dist, -0.4, Math.sin(a) * dist);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(w, h, w * 0.85);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);
  }
  towerInst.instanceMatrix.needsUpdate = true;
  towerInst.computeBoundingSphere();
  root.add(towerInst);

  // 6 Entry Gate Portal Arches
  const gatePillarGeo = new THREE.BoxGeometry(2.3, 10.0, 2.3);
  const gateLintGeo = new THREE.BoxGeometry(16, 2.6, 3.0);
  const gateGlowGeo = new THREE.BoxGeometry(12.2, 0.48, 3.2);
  const gateMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.52,
    roughness: 0.36,
  });
  const gateGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  geometries.push(gatePillarGeo, gateLintGeo, gateGlowGeo);
  materials.push(gateMat, gateGlowMat);

  for (const gate of STADIUM_GATES) {
    const gGroup = new THREE.Group();
    const pL = new THREE.Mesh(gatePillarGeo, gateMat);
    pL.position.set(-6.4, 5.0, 0);
    const pR = new THREE.Mesh(gatePillarGeo, gateMat);
    pR.position.set(6.4, 5.0, 0);
    const lintel = new THREE.Mesh(gateLintGeo, gateMat);
    lintel.position.set(0, 10.2, 0);
    const glowBar = new THREE.Mesh(gateGlowGeo, gateGlowMat);
    glowBar.position.set(0, 10.2, 0);
    gGroup.add(pL, pR, lintel, glowBar);
    gGroup.position.set(gate.position.x, -0.2, gate.position.z);
    gGroup.lookAt(0, -0.2, 0);
    root.add(gGroup);
  }

  // ==========================================================================
  // 2. CRICKET PLAYING FIELD, 22-YARD PITCH, BOUNDARY WALL, DUGOUTS & PLAYERS
  // ==========================================================================
  const fieldGeo = new THREE.CircleGeometry(1, 80);
  fieldGeo.rotateX(-Math.PI / 2);
  fieldGeo.scale(STADIUM_GEOMETRY.outfieldRx, 1, STADIUM_GEOMETRY.outfieldRz);
  const fieldMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    roughness: 0.84,
    metalness: 0.02,
  });
  geometries.push(fieldGeo);
  materials.push(fieldMat);
  const fieldMesh = new THREE.Mesh(fieldGeo, fieldMat);
  fieldMesh.position.y = 0;
  fieldMesh.receiveShadow = true;
  root.add(fieldMesh);

  // 22-yard Motera rolled clay pitch
  const pitchGeo = new THREE.PlaneGeometry(
    STADIUM_GEOMETRY.pitchWidth,
    STADIUM_GEOMETRY.pitchLength + 4.4
  );
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    roughness: 0.82,
    metalness: 0.02,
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

  // Sleek Dark Matte Boundary Cushion Wall (matching Photo 2's dark inner oval curb!)
  const boundaryPts: THREE.Vector3[] = [];
  const bSegs = 88;
  for (let i = 0; i < bSegs; i++) {
    const a = (i / bSegs) * Math.PI * 2;
    boundaryPts.push(
      new THREE.Vector3(
        Math.cos(a) * STADIUM_GEOMETRY.boundaryRx,
        0.38,
        Math.sin(a) * STADIUM_GEOMETRY.boundaryRz
      )
    );
  }
  const boundaryGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(boundaryPts, true), 104, 0.36, 8, true);
  const boundaryMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.52,
    metalness: 0.15,
  });
  geometries.push(boundaryGeo);
  materials.push(boundaryMat);
  root.add(new THREE.Mesh(boundaryGeo, boundaryMat));

  // Crisp white inner boundary rope right inside the cushion wall
  const ropePts: THREE.Vector3[] = [];
  for (let i = 0; i < bSegs; i++) {
    const a = (i / bSegs) * Math.PI * 2;
    ropePts.push(
      new THREE.Vector3(
        Math.cos(a) * (STADIUM_GEOMETRY.boundaryRx - 1.1),
        0.14,
        Math.sin(a) * (STADIUM_GEOMETRY.boundaryRz - 1.1)
      )
    );
  }
  const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts, true), 96, 0.12, 6, true);
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
  });
  geometries.push(ropeGeo);
  materials.push(ropeMat);
  root.add(new THREE.Mesh(ropeGeo, ropeMat));

  // Perimeter LED Advertising Wall around outfield apron
  const ledWallGeo = new THREE.LatheGeometry(
    [new THREE.Vector2(1, 0), new THREE.Vector2(1, 1.38)],
    80
  );
  ledWallGeo.scale(STADIUM_GEOMETRY.outfieldRx - 0.5, 1, STADIUM_GEOMETRY.outfieldRz - 0.5);
  const ledWallMat = new THREE.MeshStandardMaterial({
    map: ledRibbonTex,
    emissiveMap: ledRibbonTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.78,
    roughness: 0.28,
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

  // Live Match Players & Umpires
  const striker = createCricketPlayer(0x1d4ed8, 0x1e40af, true, true, geometries, materials);
  striker.position.set(0.18, 0.035, 8.9);
  striker.rotation.y = Math.PI;
  const nonStriker = createCricketPlayer(0x1d4ed8, 0x1e40af, true, true, geometries, materials);
  nonStriker.position.set(-1.35, 0.035, -8.8);
  root.add(striker, nonStriker);

  const bowler = createCricketPlayer(0xfacc15, 0x15803d, false, false, geometries, materials);
  bowler.position.set(0.9, 0.035, -16.5);
  const keeper = createCricketPlayer(0xfacc15, 0x15803d, false, true, geometries, materials);
  keeper.position.set(0.05, 0.035, 14.8);
  keeper.rotation.y = Math.PI;
  root.add(bowler, keeper);

  const fielderPositions: [number, number][] = [
    [-19, 10],
    [-26, -6],
    [-16, -24],
    [15, -24],
    [25, -4],
    [22, 16],
    [-50, -32],
    [48, -36],
    [52, 24],
  ];
  for (const [fx, fz] of fielderPositions) {
    const f = createCricketPlayer(0xfacc15, 0x15803d, false, false, geometries, materials);
    f.position.set(fx, 0.02, fz);
    f.lookAt(0, 0.02, 8.5);
    root.add(f);
  }

  const umpireBowler = createCricketPlayer(0xf97316, 0x0f172a, false, false, geometries, materials);
  umpireBowler.position.set(0, 0.035, -11.9);
  const umpireSquare = createCricketPlayer(0xf97316, 0x0f172a, false, false, geometries, materials);
  umpireSquare.position.set(17.5, 0.02, 8.9);
  umpireSquare.lookAt(0, 0.02, 8.9);
  root.add(umpireBowler, umpireSquare);

  // ==========================================================================
  // 3. TWO-TIER ARCHITECTURAL BOWL, CANTILEVER SOFFIT OVERHANG & SUITES
  // ==========================================================================
  const bowlConcreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: 0x3b3836,
    roughness: 0.78,
    metalness: 0.1,
  });
  const clubConcreteMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: 0x45413e,
    roughness: 0.65,
    metalness: 0.18,
  });
  const glassRailMat = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.34,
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

  // AUTHENTIC UPPER-DECK CONCRETE CANTILEVER SOFFIT & BEAMS OVER LOWER BACK ROWS (Matches Photo 2!)
  const soffitGeo = new THREE.RingGeometry(1, 1.13, 72);
  soffitGeo.rotateX(Math.PI / 2); // face downward
  soffitGeo.scale(STADIUM_GEOMETRY.lowerOuterRx - 4.2, 1, STADIUM_GEOMETRY.lowerOuterRz - 4.2);
  const soffitMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    color: 0x3a2e28, // Warm shadowed structural concrete underside matching Photo 2!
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
    emissive: new THREE.Color(0xfffbeb),
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.5,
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
  const steelArchMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.26,
    metalness: 0.78,
  });
  const roofCanopyMat = new THREE.MeshStandardMaterial({
    map: ptfeCanopyTex,
    color: 0xffffff,
    emissive: new THREE.Color(0xe2e8f0),
    emissiveIntensity: 0.24,
    roughness: 0.45,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const ledRingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(0xecfccb), // Crisp halide-LED greenish-white stadium brilliance (Photo 1!)
    emissiveIntensity: 2.8,
    roughness: 0.12,
  });
  materials.push(steelArchMat, roofCanopyMat, ledRingMat);

  // 48 Crisp Structural Radial Roof Ribs (matches Photo 1!)
  const ribCount = 48;
  for (let i = 0; i < ribCount; i++) {
    const theta = (i / ribCount) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cosT * 128, 0, sinT * 132),
      new THREE.Vector3(cosT * 130.5, 25, sinT * 134.5),
      new THREE.Vector3(cosT * 124, 38.5, sinT * 128),
      new THREE.Vector3(
        cosT * STADIUM_GEOMETRY.roofInnerRx,
        STADIUM_GEOMETRY.roofHeightY,
        sinT * STADIUM_GEOMETRY.roofInnerRz
      ),
    ]);
    const ribGeo = new THREE.TubeGeometry(curve, 14, 0.45, 6, false);
    geometries.push(ribGeo);
    root.add(new THREE.Mesh(ribGeo, steelArchMat));
  }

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
  root.add(new THREE.Mesh(roofGeo, roofCanopyMat));

  // Signature Integrated 360° LED Floodlight Ring + 96 Lamp Pods
  const ledRingPts: THREE.Vector3[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ledRingPts.push(
      new THREE.Vector3(
        Math.cos(a) * (STADIUM_GEOMETRY.roofInnerRx - 0.5),
        STADIUM_GEOMETRY.roofHeightY - 0.85,
        Math.sin(a) * (STADIUM_GEOMETRY.roofInnerRz - 0.5)
      )
    );
  }
  const ledRingGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ledRingPts, true), 72, 0.55, 8, true);
  geometries.push(ledRingGeo);
  root.add(new THREE.Mesh(ledRingGeo, ledRingMat));

  const podCount = 96;
  const podGeo = new THREE.BoxGeometry(1.9, 0.85, 0.9);
  const podInst = new THREE.InstancedMesh(podGeo, ledRingMat, podCount);
  geometries.push(podGeo);
  for (let i = 0; i < podCount; i++) {
    const a = (i / podCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(a) * (STADIUM_GEOMETRY.roofInnerRx - 1.15),
      STADIUM_GEOMETRY.roofHeightY - 1.25,
      Math.sin(a) * (STADIUM_GEOMETRY.roofInnerRz - 1.15)
    );
    dummy.lookAt(0, 1.0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    podInst.setMatrixAt(i, dummy.matrix);
  }
  podInst.instanceMatrix.needsUpdate = true;
  podInst.computeBoundingSphere();
  root.add(podInst);

  // Subtle Volumetric Floodlight Light Shafts
  const volumetricBeamsGroup = new THREE.Group();
  const beamGeo = new THREE.CylinderGeometry(1.8, 17, 58, 14, 1, true);
  beamGeo.translate(0, -29, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe6ffd9,
    transparent: true,
    opacity: 0.032,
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
  root.add(volumetricBeamsGroup);

  // Night Floodlight Atmospheric Motes
  const moteCount = 150;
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
    size: 0.42,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  geometries.push(moteGeo);
  materials.push(moteMat);
  const nightMotes = new THREE.Points(moteGeo, moteMat);
  root.add(nightMotes);

  // Two Giant HD Scoreboards mounted on North & South upper fascias (matching Photo 2!)
  const scoreboardScreens: THREE.Mesh[] = [];
  const sbMat = new THREE.MeshStandardMaterial({
    map: scoreboardTex,
    emissiveMap: scoreboardTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 1.0,
    roughness: 0.22,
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
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.32,
    metalness: 0.12,
  });
  geometries.push(seatGeo);
  materials.push(seatMat);

  const seatInstancedMesh = new THREE.InstancedMesh(seatGeo, seatMat, seats.length);
  seatInstancedMesh.castShadow = false;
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
    ledRibbonTex,
    hospitalityMat,
    roofCanopyMat,
    volumetricBeamsGroup,
    nightMotes,
    spidercamGroup,
    scoreboardScreens,
    selectedBeacon,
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
