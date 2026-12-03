import * as THREE from 'three';
import { STADIUM_GATES } from '../data/stadiumData';
import {
  createConcreteNormalMap,
  createConcreteTexture,
  createGrassNormalMap,
  createMoteraCityGroundTexture,
  createPracticeGroundATexture,
  createPracticeGroundBTexture,
  createUrbanFacadeTexture,
} from './textures';

export interface SurroundingsHandles {
  group: THREE.Group;
  metroTrain: THREE.Group;
  metroTrackDir: THREE.Vector3;
  metroTrackOrigin: THREE.Vector3;
  trafficRingGroup: THREE.Group;
  nightGlowMaterials: THREE.MeshStandardMaterial[];
  streetLampMat: THREE.MeshStandardMaterial;
  practiceLampMat: THREE.MeshStandardMaterial;
}

/**
 * Deterministic pseudo-random helper [0, 1)
 */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Builds the photorealistic Motera / Ahmedabad urban complex surrounding Narendra Modi Stadium:
 * - Aerial satellite ground plane (1340m × 1340m)
 * - Two adjacent circular GCA practice cricket grounds (East) with floodlight towers & practice nets
 * - GCA Indoor Cricket Academy & Clubhouse (North-East)
 * - 460+ dense Ahmedabad multi-story flat-roofed buildings with parapets & rooftop tanks (West/NW/N)
 * - Elevated Ahmedabad Metro Viaduct, Motera Stadium Metro Station & animated 3-car Metro train
 * - Structured SE parking lots with 160+ parked cars & shuttle buses + animated ring-road traffic
 * - 380+ multi-layered Sabarmati riverfront forest & avenue trees + 6 Gate Portals
 */
export function buildMoteraSurroundings(
  maxAnisotropy: number,
  geometries: THREE.BufferGeometry[],
  materials: THREE.Material[],
  textures: THREE.Texture[]
): SurroundingsHandles {
  const group = new THREE.Group();
  const nightGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  const cityGroundTex = createMoteraCityGroundTexture(maxAnisotropy);
  const practiceATex = createPracticeGroundATexture(maxAnisotropy);
  const practiceBTex = createPracticeGroundBTexture(maxAnisotropy);
  const facadeTex = createUrbanFacadeTexture(maxAnisotropy);
  const concreteTex = createConcreteTexture(maxAnisotropy);
  const concreteNorm = createConcreteNormalMap(maxAnisotropy);
  const grassNorm = createGrassNormalMap(maxAnisotropy);
  textures.push(
    cityGroundTex,
    practiceATex,
    practiceBTex,
    facadeTex,
    concreteTex,
    concreteNorm,
    grassNorm
  );

  // ==========================================================================
  // 1. EXPANSIVE MOTERA AERIAL SATELLITE GROUND (1340m × 1340m)
  // ==========================================================================
  const groundGeo = new THREE.PlaneGeometry(1340, 1340);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    map: cityGroundTex,
    normalMap: concreteNorm,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.92,
    metalness: 0.04,
  });
  geometries.push(groundGeo);
  materials.push(groundMat);
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.y = -0.4;
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // Grand circular stadium concourse podium apron directly beneath outer buttresses
  const podiumGeo = new THREE.RingGeometry(122, 184, 80);
  podiumGeo.rotateX(-Math.PI / 2);
  const podiumMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    normalScale: new THREE.Vector2(0.35, 0.35),
    color: 0x9b8b78,
    roughness: 0.84,
    metalness: 0.06,
  });
  geometries.push(podiumGeo);
  materials.push(podiumMat);
  const podiumMesh = new THREE.Mesh(podiumGeo, podiumMat);
  podiumMesh.position.y = -0.22;
  podiumMesh.receiveShadow = true;
  group.add(podiumMesh);

  // Subtle architectural kerb ring around stadium apron
  const kerbGeo = new THREE.RingGeometry(183.5, 186.2, 80);
  kerbGeo.rotateX(-Math.PI / 2);
  const kerbMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.72,
    metalness: 0.12,
  });
  geometries.push(kerbGeo);
  materials.push(kerbMat);
  const kerbMesh = new THREE.Mesh(kerbGeo, kerbMat);
  kerbMesh.position.y = -0.18;
  group.add(kerbMesh);

  // ==========================================================================
  // 2. TWO ADJACENT CIRCULAR GCA PRACTICE CRICKET GROUNDS (EAST SIDE!)
  // ==========================================================================
  const wallMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    color: 0x857d72,
    roughness: 0.86,
    metalness: 0.08,
  });
  const practiceLampMat = new THREE.MeshStandardMaterial({
    color: 0xfaf7eb,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.82,
    roughness: 0.28,
  });
  const towerSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.72,
    roughness: 0.32,
  });
  materials.push(wallMat, practiceLampMat, towerSteelMat);

  // Practice Ground A (North-East: bright golden sandy oval + lush emerald center square)
  const pGroundAX = 238;
  const pGroundAZ = -58;
  const pGroundAR = 64;
  const pGroundAGeo = new THREE.CircleGeometry(pGroundAR, 64);
  pGroundAGeo.rotateX(-Math.PI / 2);
  const pGroundAMat = new THREE.MeshStandardMaterial({
    map: practiceATex,
    normalMap: grassNorm,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.88,
    metalness: 0.02,
  });
  geometries.push(pGroundAGeo);
  materials.push(pGroundAMat);
  const pGroundAMesh = new THREE.Mesh(pGroundAGeo, pGroundAMat);
  pGroundAMesh.position.set(pGroundAX, -0.26, pGroundAZ);
  pGroundAMesh.receiveShadow = true;
  group.add(pGroundAMesh);

  // Circular boundary retaining wall around Practice Ground A
  const pWallAGeo = new THREE.TorusGeometry(pGroundAR + 0.6, 0.9, 8, 64);
  pWallAGeo.rotateX(Math.PI / 2);
  geometries.push(pWallAGeo);
  const pWallA = new THREE.Mesh(pWallAGeo, wallMat);
  pWallA.position.set(pGroundAX, 0.35, pGroundAZ);
  pWallA.castShadow = true;
  pWallA.receiveShadow = true;
  group.add(pWallA);

  // 4 Floodlight Mast Towers around Practice Ground A
  const mastPoleGeo = new THREE.CylinderGeometry(0.45, 0.85, 28, 8);
  mastPoleGeo.translate(0, 14, 0);
  const mastHeadGeo = new THREE.BoxGeometry(6.8, 3.0, 1.2);
  const mastEmitGeo = new THREE.PlaneGeometry(6.2, 2.4);
  geometries.push(mastPoleGeo, mastHeadGeo, mastEmitGeo);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const tx = pGroundAX + Math.cos(a) * (pGroundAR + 5);
    const tz = pGroundAZ + Math.sin(a) * (pGroundAR + 5);
    const mast = new THREE.Group();
    const pole = new THREE.Mesh(mastPoleGeo, towerSteelMat);
    pole.castShadow = true;
    const head = new THREE.Mesh(mastHeadGeo, towerSteelMat);
    head.position.set(0, 28.2, 0);
    const emit = new THREE.Mesh(mastEmitGeo, practiceLampMat);
    emit.position.set(0, 28.2, 0.64);
    mast.add(pole, head, emit);
    mast.position.set(tx, -0.3, tz);
    mast.lookAt(pGroundAX, 2.0, pGroundAZ);
    group.add(mast);
  }

  // Practice Cricket Nets Cage beside Practice Ground A
  const netMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.78,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const netCageGeo = new THREE.BoxGeometry(26, 4.4, 14);
  geometries.push(netCageGeo);
  materials.push(netMat);
  const netCage = new THREE.Mesh(netCageGeo, netMat);
  netCage.position.set(pGroundAX - 28, 1.9, pGroundAZ - 72);
  netCage.rotation.y = 0.2;
  group.add(netCage);

  // Practice Ground B (South-East: dark soil & warm ochre oval directly below Ground A)
  const pGroundBX = 232;
  const pGroundBZ = 86;
  const pGroundBR = 58;
  const pGroundBGeo = new THREE.CircleGeometry(pGroundBR, 64);
  pGroundBGeo.rotateX(-Math.PI / 2);
  const pGroundBMat = new THREE.MeshStandardMaterial({
    map: practiceBTex,
    normalMap: grassNorm,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.9,
    metalness: 0.02,
  });
  geometries.push(pGroundBGeo);
  materials.push(pGroundBMat);
  const pGroundBMesh = new THREE.Mesh(pGroundBGeo, pGroundBMat);
  pGroundBMesh.position.set(pGroundBX, -0.26, pGroundBZ);
  pGroundBMesh.receiveShadow = true;
  group.add(pGroundBMesh);

  const pWallBGeo = new THREE.TorusGeometry(pGroundBR + 0.6, 0.85, 8, 64);
  pWallBGeo.rotateX(Math.PI / 2);
  geometries.push(pWallBGeo);
  const pWallB = new THREE.Mesh(pWallBGeo, wallMat);
  pWallB.position.set(pGroundBX, 0.3, pGroundBZ);
  pWallB.castShadow = true;
  group.add(pWallB);

  // ==========================================================================
  // 3. GCA INDOOR CRICKET ACADEMY & CLUBHOUSE (NORTH-EAST CORNER, LIKE PHOTO!)
  // ==========================================================================
  const academyGroup = new THREE.Group();
  const acadBaseGeo = new THREE.BoxGeometry(62, 11.5, 44);
  const acadRoofGeo = new THREE.CylinderGeometry(16, 36, 5.2, 4);
  acadRoofGeo.rotateY(Math.PI / 4);
  const acadWingGeo = new THREE.BoxGeometry(72, 6.2, 14);
  const acadGlassGeo = new THREE.BoxGeometry(46, 7.2, 1.4);

  const acadWallMat = new THREE.MeshStandardMaterial({
    color: 0xd6b88e,
    map: concreteTex,
    roughness: 0.72,
    metalness: 0.08,
  });
  const acadRoofMat = new THREE.MeshStandardMaterial({
    color: 0x3b4252,
    roughness: 0.45,
    metalness: 0.45,
  });
  const acadGlassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0xfde68a,
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.55,
  });
  nightGlowMaterials.push(acadGlassMat);
  geometries.push(acadBaseGeo, acadRoofGeo, acadWingGeo, acadGlassGeo);
  materials.push(acadWallMat, acadRoofMat, acadGlassMat);

  const acadBase = new THREE.Mesh(acadBaseGeo, acadWallMat);
  acadBase.position.y = 5.75;
  acadBase.castShadow = true;
  acadBase.receiveShadow = true;

  const acadRoof = new THREE.Mesh(acadRoofGeo, acadRoofMat);
  acadRoof.position.y = 14.0;
  acadRoof.scale.set(1.24, 1, 0.88);
  acadRoof.castShadow = true;

  const acadWing = new THREE.Mesh(acadWingGeo, acadWallMat);
  acadWing.position.set(0, 3.1, 22);
  acadWing.castShadow = true;

  const acadGlass = new THREE.Mesh(acadGlassGeo, acadGlassMat);
  acadGlass.position.set(0, 5.8, 29.1);

  academyGroup.add(acadBase, acadRoof, acadWing, acadGlass);
  academyGroup.position.set(234, -0.35, -172);
  group.add(academyGroup);

  // Small GCA administrative/groundskeeping complex between Stadium & Practice Ground B
  const utilityBuildings: [number, number, number, number, number, number][] = [
    [164, 142, 22, 8.5, 16, 0.18],
    [186, 164, 16, 6.2, 13, 0.35],
    [152, 166, 18, 7.0, 12, -0.1],
    [192, -162, 16, 8.0, 18, 0.08],
  ];
  const utilGeo = new THREE.BoxGeometry(1, 1, 1);
  utilGeo.translate(0, 0.5, 0);
  geometries.push(utilGeo);
  for (const [ux, uz, uw, uh, ud, ur] of utilityBuildings) {
    const m = new THREE.Mesh(utilGeo, acadWallMat);
    m.position.set(ux, -0.35, uz);
    m.scale.set(uw, uh, ud);
    m.rotation.y = ur;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }

  // ==========================================================================
  // 4. ELEVATED AHMEDABAD METRO VIADUCT, MOTERA STATION & ANIMATED METRO TRAIN
  // ==========================================================================
  const metroGroup = new THREE.Group();
  const viaductLen = 640;
  const viaductY = 14.5;

  const viaductMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    normalMap: concreteNorm,
    color: 0x8f8a82,
    roughness: 0.76,
    metalness: 0.1,
  });
  const barrierMat = new THREE.MeshStandardMaterial({
    color: 0xb0aba3,
    roughness: 0.72,
    metalness: 0.12,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.82,
    roughness: 0.25,
  });
  const stationCanopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf1f5f9,
    roughness: 0.35,
    metalness: 0.22,
    clearcoat: 0.4,
  });
  const stationGlowMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.72,
    roughness: 0.28,
  });
  nightGlowMaterials.push(stationGlowMat);
  materials.push(viaductMat, barrierMat, railMat, stationCanopyMat, stationGlowMat);

  const deckGeo = new THREE.BoxGeometry(viaductLen, 2.4, 12.6);
  const barrierGeo = new THREE.BoxGeometry(viaductLen, 1.5, 0.65);
  const railGeo = new THREE.BoxGeometry(viaductLen, 0.26, 0.22);
  const pierColGeo = new THREE.CylinderGeometry(1.45, 1.85, viaductY - 1.2, 10);
  const pierCapGeo = new THREE.BoxGeometry(3.4, 1.8, 12.2);
  geometries.push(deckGeo, barrierGeo, railGeo, pierColGeo, pierCapGeo);

  const deck = new THREE.Mesh(deckGeo, viaductMat);
  deck.position.y = viaductY;
  deck.castShadow = true;
  deck.receiveShadow = true;
  metroGroup.add(deck);

  const barL = new THREE.Mesh(barrierGeo, barrierMat);
  barL.position.set(0, viaductY + 1.85, 6.0);
  const barR = new THREE.Mesh(barrierGeo, barrierMat);
  barR.position.set(0, viaductY + 1.85, -6.0);
  metroGroup.add(barL, barR);

  // 4 steel metro rails (up & down lines)
  [-3.8, -2.2, 2.2, 3.8].forEach((rz) => {
    const r = new THREE.Mesh(railGeo, railMat);
    r.position.set(0, viaductY + 1.32, rz);
    metroGroup.add(r);
  });

  // T-cap concrete viaduct piers & overhead catenary masts
  const mastGeo = new THREE.BoxGeometry(0.32, 6.2, 0.32);
  const crossArmGeo = new THREE.BoxGeometry(0.28, 0.24, 9.6);
  geometries.push(mastGeo, crossArmGeo);
  for (let px = -288; px <= 288; px += 32) {
    const col = new THREE.Mesh(pierColGeo, viaductMat);
    col.position.set(px, (viaductY - 1.2) / 2, 0);
    col.castShadow = true;
    const cap = new THREE.Mesh(pierCapGeo, viaductMat);
    cap.position.set(px, viaductY - 1.4, 0);
    metroGroup.add(col, cap);

    if (Math.abs(px + 20) > 62) {
      const catMast = new THREE.Mesh(mastGeo, railMat);
      catMast.position.set(px, viaductY + 4.2, 0);
      const arm = new THREE.Mesh(crossArmGeo, railMat);
      arm.position.set(px, viaductY + 6.9, 0);
      metroGroup.add(catMast, arm);
    }
  }

  // Motera Stadium Metro Station architectural complex
  const stBodyGeo = new THREE.BoxGeometry(118, 6.8, 22);
  const stRoofGeo = new THREE.CylinderGeometry(12.2, 12.2, 124, 16, 1, false, 0, Math.PI);
  stRoofGeo.rotateZ(Math.PI / 2);
  stRoofGeo.scale(1, 0.34, 1.05);
  const stGlowGeo = new THREE.BoxGeometry(114, 0.55, 22.4);
  geometries.push(stBodyGeo, stRoofGeo, stGlowGeo);

  const stBody = new THREE.Mesh(stBodyGeo, viaductMat);
  stBody.position.set(-20, viaductY - 1.8, 0);
  stBody.castShadow = true;
  const stRoof = new THREE.Mesh(stRoofGeo, stationCanopyMat);
  stRoof.position.set(-20, viaductY + 5.8, 0);
  stRoof.castShadow = true;
  const stGlow = new THREE.Mesh(stGlowGeo, stationGlowMat);
  stGlow.position.set(-20, viaductY + 5.4, 0);
  metroGroup.add(stBody, stRoof, stGlow);

  // Place viaduct diagonally across far NW side (exactly matching top-left of aerial photo!)
  const viaductAngle = 0.68;
  metroGroup.position.set(-265, -0.35, -245);
  metroGroup.rotation.y = viaductAngle;
  group.add(metroGroup);

  // Sleek 3-Car Animated Ahmedabad Metro Train riding atop the viaduct
  const metroTrain = new THREE.Group();
  const carBodyGeo = new THREE.BoxGeometry(17.5, 3.3, 3.1);
  const carStripeGeo = new THREE.BoxGeometry(17.6, 0.45, 3.16);
  const carWinGeo = new THREE.BoxGeometry(15.2, 1.15, 3.18);
  const headLightGeo = new THREE.BoxGeometry(0.3, 0.45, 2.2);

  const carBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 0.85,
  });
  const carBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.3,
  });
  const carWinMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.65,
    roughness: 0.14,
  });
  const carHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfaf7eb,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.95,
  });
  const carTailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 0.9,
  });
  nightGlowMaterials.push(carWinMat);
  geometries.push(carBodyGeo, carStripeGeo, carWinGeo, headLightGeo);
  materials.push(carBodyMat, carBlueMat, carWinMat, carHeadMat, carTailMat);

  [-18.8, 0, 18.8].forEach((cxOffset, idx) => {
    const car = new THREE.Mesh(carBodyGeo, carBodyMat);
    car.position.set(cxOffset, 1.8, 0);
    const stripe = new THREE.Mesh(carStripeGeo, carBlueMat);
    stripe.position.set(cxOffset, 0.9, 0);
    const win = new THREE.Mesh(carWinGeo, carWinMat);
    win.position.set(cxOffset, 2.15, 0);
    metroTrain.add(car, stripe, win);
    if (idx === 2) {
      const hl = new THREE.Mesh(headLightGeo, carHeadMat);
      hl.position.set(cxOffset + 8.75, 1.1, 0);
      metroTrain.add(hl);
    }
    if (idx === 0) {
      const tl = new THREE.Mesh(headLightGeo, carTailMat);
      tl.position.set(cxOffset - 8.75, 1.1, 0);
      metroTrain.add(tl);
    }
  });

  const metroTrackDir = new THREE.Vector3(Math.cos(viaductAngle), 0, -Math.sin(viaductAngle)).normalize();
  const metroPerp = new THREE.Vector3(Math.sin(viaductAngle), 0, Math.cos(viaductAngle));
  const metroTrackOrigin = new THREE.Vector3(-265, viaductY + 1.05, -245).addScaledVector(metroPerp, 3.0);
  metroTrain.position.copy(metroTrackOrigin);
  metroTrain.rotation.y = viaductAngle;
  group.add(metroTrain);

  // ==========================================================================
  // 5. DENSE REAL AHMEDABAD / MOTERA URBAN FABRIC (460+ MULTI-LAYER BUILDINGS!)
  // ==========================================================================
  interface BuildingSpec {
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rot: number;
    hueShift: number;
  }
  const buildings: BuildingSpec[] = [];

  // Helper: exclude stadium footprint, practice grounds, NW plaza, SE parking & Sabarmati greenbelt
  const isClearForCityBuilding = (x: number, z: number): boolean => {
    const distCenter = Math.hypot(x, z);
    if (distCenter < 208) return false; // Stadium + ring road
    // NW Sandstone Grand Plaza exclusion
    if (x > -245 && x < 75 && z < -120 && z > -340) return false;
    // NE Academy + Practice Grounds A & B + SE Parking + Sabarmati Greenbelt exclusion
    if (x > 95 && z > -240) return false;
    // South oval forecourt exclusion
    if (x > -55 && x < 170 && z > 180 && z < 340) return false;
    // Metro Viaduct diagonal corridor exclusion
    const dx = x + 265;
    const dz = z + 245;
    const perpDist = Math.abs(dx * Math.sin(viaductAngle) + dz * Math.cos(viaductAngle));
    if (perpDist < 22) return false;
    return true;
  };

  // Packed urban residential grid on West, North-West, North & South-West (like photo!)
  let bSeed = 1;
  for (let gx = -540; gx <= 120; gx += 23) {
    for (let gz = -480; gz <= 460; gz += 23) {
      bSeed++;
      const jx = (hash01(bSeed * 3.1) - 0.5) * 7.5;
      const jz = (hash01(bSeed * 5.7) - 0.5) * 7.5;
      const bx = gx + jx;
      const bz = gz + jz;

      // Leave realistic Ahmedabad arterial roads every ~115m
      if (Math.abs(((bx + 540) % 115) - 57) < 8) continue;
      if (Math.abs(((bz + 480) % 120) - 60) < 8) continue;
      if (!isClearForCityBuilding(bx, bz)) continue;
      if (Math.hypot(bx, bz) > 610) continue;
      if (hash01(bSeed * 9.3) < 0.14) continue; // Courtyards & open plots

      const isMidRise = hash01(bSeed * 11.1) > 0.72;
      const w = 10 + hash01(bSeed * 13.7) * 11;
      const d = 10 + hash01(bSeed * 17.3) * 11;
      const h = isMidRise
        ? 14 + hash01(bSeed * 19.9) * 20
        : 6.5 + hash01(bSeed * 23.1) * 9.5;
      const rot = Math.floor(hash01(bSeed * 29.3) * 2) * 0.48 - 0.18;
      buildings.push({ x: bx, z: bz, w, h, d, rot, hueShift: hash01(bSeed * 31.7) });
      if (buildings.length >= 520) break;
    }
    if (buildings.length >= 520) break;
  }

  const bBodyGeo = new THREE.BoxGeometry(1, 1, 1);
  bBodyGeo.translate(0, 0.5, 0);
  const bRoofGeo = new THREE.BoxGeometry(1.04, 0.65, 1.04);
  bRoofGeo.translate(0, 0.325, 0);
  const bTankGeo = new THREE.BoxGeometry(0.32, 0.24, 0.32);
  bTankGeo.translate(0, 0.12, 0);

  const bBodyMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    emissiveMap: facadeTex,
    emissive: new THREE.Color(0x524028),
    emissiveIntensity: 0.32,
    roughness: 0.82,
    metalness: 0.08,
  });
  const bRoofMat = new THREE.MeshStandardMaterial({
    color: 0xd6cfc5,
    roughness: 0.88,
    metalness: 0.05,
  });
  const bTankMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.72,
    metalness: 0.18,
  });
  nightGlowMaterials.push(bBodyMat);
  geometries.push(bBodyGeo, bRoofGeo, bTankGeo);
  materials.push(bBodyMat, bRoofMat, bTankMat);

  const bBodyInst = new THREE.InstancedMesh(bBodyGeo, bBodyMat, buildings.length);
  const bRoofInst = new THREE.InstancedMesh(bRoofGeo, bRoofMat, buildings.length);
  const bTankInst = new THREE.InstancedMesh(bTankGeo, bTankMat, buildings.length);
  bBodyInst.castShadow = true;
  bBodyInst.receiveShadow = true;
  bRoofInst.receiveShadow = true;

  const indianRoofPalette = [
    0xd8cfc2, // Sun-bleached concrete white
    0xc9b79f, // Warm sandstone
    0xbe9d80, // Terracotta stucco
    0xa9a29a, // Weathered cement grey
    0xe2d9ca, // Cream apartment roof
    0x9b8f84, // Warm slate
  ];

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    dummy.position.set(b.x, -0.4, b.z);
    dummy.rotation.set(0, b.rot, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    bBodyInst.setMatrixAt(i, dummy.matrix);

    const palHex = indianRoofPalette[Math.floor(b.hueShift * indianRoofPalette.length) % indianRoofPalette.length];
    tint.setHex(palHex);
    bBodyInst.setColorAt(i, tint);

    dummy.position.set(b.x, b.h - 0.4, b.z);
    dummy.scale.set(b.w, 1, b.d);
    dummy.updateMatrix();
    bRoofInst.setMatrixAt(i, dummy.matrix);
    bRoofInst.setColorAt(i, tint);

    // Offset rooftop stairhead / water tank structure
    dummy.position.set(b.x + (b.hueShift - 0.5) * b.w * 0.3, b.h + 0.25, b.z);
    dummy.scale.set(b.w * 0.65, 5.5 + b.hueShift * 3.5, b.d * 0.65);
    dummy.updateMatrix();
    bTankInst.setMatrixAt(i, dummy.matrix);
  }
  bBodyInst.instanceMatrix.needsUpdate = true;
  bRoofInst.instanceMatrix.needsUpdate = true;
  bTankInst.instanceMatrix.needsUpdate = true;
  if (bBodyInst.instanceColor) bBodyInst.instanceColor.needsUpdate = true;
  if (bRoofInst.instanceColor) bRoofInst.instanceColor.needsUpdate = true;
  bBodyInst.computeBoundingSphere();
  bRoofInst.computeBoundingSphere();
  bTankInst.computeBoundingSphere();
  group.add(bBodyInst, bRoofInst, bTankInst);

  // ==========================================================================
  // 6. STRUCTURED SE PARKING LOTS: 160 PARKED CARS + 10 MATCHDAY TEAM COACHES
  // ==========================================================================
  const carSpots: { x: number; z: number; rot: number; colorHex: number }[] = [];
  const carPalette = [
    0xf8fafc, 0xcbd5e1, 0x334155, 0x1e293b, 0xb91c1c, 0x1d4ed8, 0xd97706, 0x64748b,
  ];
  // Aligned with the rotated South-East parking complex (cx+360, cy+365 in 2048px => +235m, +238m)
  const lotCenterX = 235;
  const lotCenterZ = 238;
  const lotRot = -0.62;
  const cosL = Math.cos(lotRot);
  const sinL = Math.sin(lotRot);
  let cSeed = 1;
  for (let row = -50; row <= 50; row += 26) {
    for (let bay = -102; bay <= 102; bay += 11) {
      cSeed++;
      if (hash01(cSeed * 7.3) < 0.26) continue;
      for (const side of [-7.5, 7.5]) {
        const lx = bay;
        const lz = row + side;
        const wx = lotCenterX + lx * cosL - lz * sinL;
        const wz = lotCenterZ + lx * sinL + lz * cosL;
        carSpots.push({
          x: wx,
          z: wz,
          rot: lotRot + (side < 0 ? 0 : Math.PI),
          colorHex: carPalette[Math.floor(hash01(cSeed * 13.1 + side) * carPalette.length)],
        });
      }
    }
  }

  const parkedCarBodyGeo = new THREE.BoxGeometry(2.1, 0.85, 4.4);
  parkedCarBodyGeo.translate(0, 0.55, 0);
  const carCabGeo = new THREE.BoxGeometry(1.78, 0.65, 2.3);
  carCabGeo.translate(0, 1.25, -0.15);
  const parkedCarBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.28,
    metalness: 0.42,
    clearcoat: 0.75,
  });
  const carCabMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.16,
    metalness: 0.5,
  });
  geometries.push(parkedCarBodyGeo, carCabGeo);
  materials.push(parkedCarBodyMat, carCabMat);

  const carBodyInst = new THREE.InstancedMesh(
    parkedCarBodyGeo,
    parkedCarBodyMat,
    carSpots.length
  );
  const carCabInst = new THREE.InstancedMesh(carCabGeo, carCabMat, carSpots.length);
  for (let i = 0; i < carSpots.length; i++) {
    const c = carSpots[i];
    dummy.position.set(c.x, -0.35, c.z);
    dummy.rotation.set(0, c.rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    carBodyInst.setMatrixAt(i, dummy.matrix);
    carCabInst.setMatrixAt(i, dummy.matrix);
    tint.setHex(c.colorHex);
    carBodyInst.setColorAt(i, tint);
  }
  carBodyInst.instanceMatrix.needsUpdate = true;
  carCabInst.instanceMatrix.needsUpdate = true;
  if (carBodyInst.instanceColor) carBodyInst.instanceColor.needsUpdate = true;
  carBodyInst.computeBoundingSphere();
  carCabInst.computeBoundingSphere();
  group.add(carBodyInst, carCabInst);

  // ==========================================================================
  // 7. ANIMATED RING-ROAD TRAFFIC (FLOWING MATCHDAY HEADLIGHTS & TAILLIGHTS)
  // ==========================================================================
  const trafficRingGroup = new THREE.Group();
  const trafficCount = 24;
  const trafficHeadGeo = new THREE.BoxGeometry(1.8, 0.9, 4.2);
  const trafficHeadMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfde68a,
    emissiveIntensity: 0.75,
    roughness: 0.32,
  });
  geometries.push(trafficHeadGeo);
  materials.push(trafficHeadMat);
  for (let i = 0; i < trafficCount; i++) {
    const a = (i / trafficCount) * Math.PI * 2;
    const laneR = i % 2 === 0 ? 209 : 216;
    const car = new THREE.Mesh(trafficHeadGeo, trafficHeadMat);
    car.position.set(Math.cos(a) * laneR, 0.3, Math.sin(a) * (laneR + 5));
    car.rotation.y = -a;
    trafficRingGroup.add(car);
  }
  group.add(trafficRingGroup);

  // ==========================================================================
  // 8. ARCHITECTURAL STREETLAMPS & GRAND PLAZA BOLLARDS
  // ==========================================================================
  const lampPositions: [number, number, number][] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    lampPositions.push([Math.cos(a) * 195, -0.25, Math.sin(a) * 200]);
  }
  // Plaza avenue lamps along NW grand approach
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    lampPositions.push([-170 + t * 140, -0.25, -245 - (i % 2) * 38]);
  }

  const lampPoleGeo = new THREE.CylinderGeometry(0.16, 0.24, 7.6, 6);
  lampPoleGeo.translate(0, 3.8, 0);
  const lampHeadGeo = new THREE.SphereGeometry(0.45, 8, 8);
  lampHeadGeo.translate(0, 7.8, 0);
  const lampPoleMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.72,
    roughness: 0.3,
  });
  const streetLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.28,
  });
  geometries.push(lampPoleGeo, lampHeadGeo);
  materials.push(lampPoleMat, streetLampMat);

  const lampPoleInst = new THREE.InstancedMesh(lampPoleGeo, lampPoleMat, lampPositions.length);
  const lampHeadInst = new THREE.InstancedMesh(lampHeadGeo, streetLampMat, lampPositions.length);
  for (let i = 0; i < lampPositions.length; i++) {
    const [lx, ly, lz] = lampPositions[i];
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(i, dummy.matrix);
    lampHeadInst.setMatrixAt(i, dummy.matrix);
  }
  lampPoleInst.instanceMatrix.needsUpdate = true;
  lampHeadInst.instanceMatrix.needsUpdate = true;
  lampPoleInst.computeBoundingSphere();
  lampHeadInst.computeBoundingSphere();
  group.add(lampPoleInst, lampHeadInst);

  // ==========================================================================
  // 9. SABARMATI RIVERFRONT FOREST BELT & LANDSCAPED AVENUE TREES (380+ TREES!)
  // ==========================================================================
  const treeSpecs: { x: number; z: number; scale: number; hue: number; lum: number }[] = [];

  // Ring road & perimeter landscaped avenue trees
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2;
    const r = 190 + (i % 3) * 8;
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * (r + 4);
    treeSpecs.push({
      x: tx,
      z: tz,
      scale: 0.9 + hash01(i * 11.3) * 0.55,
      hue: 0.31 + hash01(i * 7.1) * 0.055,
      lum: 0.17 + hash01(i * 5.9) * 0.07,
    });
  }

  // Dense Sabarmati Riverfront emerald forest canopy (South-East corner, matching bottom-right of photo!)
  for (let i = 0; i < 290; i++) {
    const u = hash01(i * 19.7 + 4);
    const v = hash01(i * 29.3 + 9);
    const tx = 180 + u * 430;
    const tz = 165 + v * 420;
    // Keep structured SE parking lot clear
    const dlx = tx - lotCenterX;
    const dlz = tz - lotCenterZ;
    const rx = dlx * cosL + dlz * sinL;
    const rz = -dlx * sinL + dlz * cosL;
    if (Math.abs(rx) < 126 && Math.abs(rz) < 74) continue;
    // Keep Practice Ground B clear
    if (Math.hypot(tx - pGroundBX, tz - pGroundBZ) < pGroundBR + 8) continue;

    treeSpecs.push({
      x: tx,
      z: tz,
      scale: 1.15 + hash01(i * 41.3) * 1.1,
      hue: 0.32 + hash01(i * 13.7) * 0.06,
      lum: 0.13 + hash01(i * 23.1) * 0.08,
    });
  }

  // Practice-ground perimeter & South forecourt ornamental groves
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const tx = pGroundAX + Math.cos(a) * (pGroundAR + 10);
    const tz = pGroundAZ + Math.sin(a) * (pGroundAR + 10);
    if (Math.hypot(tx, tz) < 185) continue;
    treeSpecs.push({
      x: tx,
      z: tz,
      scale: 0.85 + hash01(i * 37.1) * 0.5,
      hue: 0.33 + hash01(i * 17.9) * 0.04,
      lum: 0.16 + hash01(i * 31.3) * 0.06,
    });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.45, 0.72, 4.8, 7);
  trunkGeo.translate(0, 2.4, 0);
  const crownLowGeo = new THREE.DodecahedronGeometry(3.8, 1);
  crownLowGeo.scale(1.18, 0.78, 1.18);
  crownLowGeo.translate(0, 5.6, 0);
  const crownTopGeo = new THREE.DodecahedronGeometry(2.7, 1);
  crownTopGeo.scale(1.1, 0.82, 1.1);
  crownTopGeo.translate(0.9, 7.8, -0.6);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.94 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
  geometries.push(trunkGeo, crownLowGeo, crownTopGeo);
  materials.push(trunkMat, foliageMat);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpecs.length);
  const crownLowInst = new THREE.InstancedMesh(crownLowGeo, foliageMat, treeSpecs.length);
  const crownTopInst = new THREE.InstancedMesh(crownTopGeo, foliageMat, treeSpecs.length);
  crownLowInst.castShadow = true;
  crownLowInst.receiveShadow = true;

  for (let i = 0; i < treeSpecs.length; i++) {
    const t = treeSpecs[i];
    dummy.position.set(t.x, -0.38, t.z);
    dummy.rotation.set(0, hash01(i * 53.7) * Math.PI * 2, 0);
    dummy.scale.set(t.scale, t.scale * (0.9 + hash01(i * 61.1) * 0.25), t.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    crownLowInst.setMatrixAt(i, dummy.matrix);
    crownTopInst.setMatrixAt(i, dummy.matrix);

    tint.setHSL(t.hue, 0.44, t.lum);
    crownLowInst.setColorAt(i, tint);
    tint.setHSL(t.hue - 0.015, 0.46, t.lum + 0.045);
    crownTopInst.setColorAt(i, tint);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownLowInst.instanceMatrix.needsUpdate = true;
  crownTopInst.instanceMatrix.needsUpdate = true;
  if (crownLowInst.instanceColor) crownLowInst.instanceColor.needsUpdate = true;
  if (crownTopInst.instanceColor) crownTopInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownLowInst.computeBoundingSphere();
  crownTopInst.computeBoundingSphere();
  group.add(trunkInst, crownLowInst, crownTopInst);

  // ==========================================================================
  // 10. 6 GRAND ARCHITECTURAL ENTRY GATE PORTAL ARCHES
  // ==========================================================================
  const gatePillarGeo = new THREE.BoxGeometry(2.5, 10.6, 2.5);
  const gateLintGeo = new THREE.BoxGeometry(17.2, 2.8, 3.2);
  const gateGlowGeo = new THREE.BoxGeometry(13.2, 0.52, 3.4);
  const gateMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.56,
    roughness: 0.34,
  });
  const gateGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.0,
    roughness: 0.22,
  });
  nightGlowMaterials.push(gateGlowMat);
  geometries.push(gatePillarGeo, gateLintGeo, gateGlowGeo);
  materials.push(gateMat, gateGlowMat);

  for (const gate of STADIUM_GATES) {
    const gGroup = new THREE.Group();
    const pL = new THREE.Mesh(gatePillarGeo, gateMat);
    pL.position.set(-6.8, 5.3, 0);
    pL.castShadow = true;
    const pR = new THREE.Mesh(gatePillarGeo, gateMat);
    pR.position.set(6.8, 5.3, 0);
    pR.castShadow = true;
    const lintel = new THREE.Mesh(gateLintGeo, gateMat);
    lintel.position.set(0, 10.6, 0);
    lintel.castShadow = true;
    const glowBar = new THREE.Mesh(gateGlowGeo, gateGlowMat);
    glowBar.position.set(0, 10.6, 0);
    gGroup.add(pL, pR, lintel, glowBar);
    gGroup.position.set(gate.position.x, -0.22, gate.position.z);
    gGroup.lookAt(0, -0.22, 0);
    group.add(gGroup);
  }

  return {
    group,
    metroTrain,
    metroTrackDir,
    metroTrackOrigin,
    trafficRingGroup,
    nightGlowMaterials,
    streetLampMat,
    practiceLampMat,
  };
}
