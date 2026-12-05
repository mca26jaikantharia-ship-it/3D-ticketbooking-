import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { STADIUM_STANDS, STAND_MAP } from '../data/stadiumData';
import {
  buildNarendraModiStadium,
  getStandOverviewCameraPose,
  getStandWorldCenter,
  writeRealMoteraSeatColor,
  type BuiltStadiumHandles,
} from '../scene/stadiumBuilder';
import { createDroneFireworksShow } from '../scene/droneFireworksShow';
import {
  createScoreboardTexture,
  createShowBlackoutSkyTexture,
  createSkyDomeTexture,
} from '../scene/textures';
import type { CameraMode, LightingPreset, SeatNode } from '../types/stadium';

interface StadiumViewportProps {
  seats: SeatNode[];
  matchShortTitle: string;
  cameraMode: CameraMode;
  activeStandId: string | null;
  selectedSeatIds: string[];
  recommendedSeatIds: string[];
  focusedSeatId: string | null;
  lightingPreset: LightingPreset;
  droneShowEnabled: boolean;
  onSelectStand: (standId: string) => void;
  onToggleSeat: (seatId: string) => void;
  onHoverStand: (standId: string | null) => void;
  onHoverSeat: (seat: SeatNode | null) => void;
  onEnterSeatView: (seatId: string) => void;
}

// Reusable scratch math objects (zero GC in render loop)
const _tmpColor = new THREE.Color();
const _desiredPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _seatLookDir = new THREE.Vector3();
const _seatRight = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _projVec = new THREE.Vector3();

const COLOR_SELECTED = new THREE.Color('#10b981');
const COLOR_RECOMMENDED = new THREE.Color('#38bdf8');
const COLOR_HOVERED = new THREE.Color('#ffffff');
const COLOR_DARKEN = new THREE.Color('#0c121e');

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export default function StadiumViewport({
  seats,
  matchShortTitle,
  cameraMode,
  activeStandId,
  selectedSeatIds,
  recommendedSeatIds,
  focusedSeatId,
  lightingPreset,
  droneShowEnabled,
  onSelectStand,
  onToggleSeat,
  onHoverStand,
  onHoverSeat,
  onEnterSeatView,
}: StadiumViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pinRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    seats,
    cameraMode,
    activeStandId,
    selectedSeatIds,
    recommendedSeatIds,
    focusedSeatId,
    lightingPreset,
    droneShowEnabled,
    onSelectStand,
    onToggleSeat,
    onHoverStand,
    onHoverSeat,
    onEnterSeatView,
  });

  stateRef.current = {
    seats,
    cameraMode,
    activeStandId,
    selectedSeatIds,
    recommendedSeatIds,
    focusedSeatId,
    lightingPreset,
    droneShowEnabled,
    onSelectStand,
    onToggleSeat,
    onHoverStand,
    onHoverSeat,
    onEnterSeatView,
  };

  const sceneApiRef = useRef<{
    updateSeatColors: () => void;
    applyLighting: (preset: LightingPreset) => void;
    triggerCameraTransition: () => void;
    updateScoreboard: (shortTitle: string) => void;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#070d17', 0.00072);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.4, 2200);
    camera.position.set(178, 114, 178);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Enable clean touch gestures on mobile/tablet without native page scroll interference
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    // GPU-only whisper-subtle post-processing (high threshold eliminates harsh floodlight glare)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(width, height);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, width / 2), Math.max(1, height / 2)),
        0.09, // eye-comfortable subtle highlight bloom
        0.22, // tight glow radius without haze
        1.3 // strict threshold so roof, turf & seats never flash
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    }

    const skyTextures: Record<LightingPreset, THREE.CanvasTexture> = {
      floodlights: createSkyDomeTexture('floodlights'),
      twilight: createSkyDomeTexture('twilight'),
      daylight: createSkyDomeTexture('daylight'),
    };
    const showBlackoutSkyTex = createShowBlackoutSkyTexture();
    scene.background = skyTextures.floodlights;

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    // Balanced broadcast stadium lighting rig (crisp turf, players & seats without glare)
    const hemiLight = new THREE.HemisphereLight(0xbfe0ff, 0x263520, 0.78);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.5);
    keyLight.position.set(110, 155, 90);
    keyLight.castShadow = !isSoftwareGl;
    const shadowRes = isSoftwareGl ? 1024 : 4096;
    keyLight.shadow.mapSize.width = shadowRes;
    keyLight.shadow.mapSize.height = shadowRes;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 750;
    const d = 310;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.00045;
    keyLight.shadow.normalBias = 0.035;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.64);
    rimLight.position.set(-130, 88, -110);
    scene.add(rimLight);

    const pitchGlowLight = new THREE.PointLight(0xf6f3e4, 0.98, 260, 0.55);
    pitchGlowLight.position.set(0, 56, 0);
    scene.add(pitchGlowLight);

    const warmBowlFill = new THREE.PointLight(0xfde68a, 0.45, 220, 0.65);
    warmBowlFill.position.set(0, 26, 0);
    scene.add(warmBowlFill);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const stadium: BuiltStadiumHandles = buildNarendraModiStadium(
      stateRef.current.seats,
      matchShortTitle,
      maxAnisotropy
    );
    scene.add(stadium.root);

    // Seat View Spectacle: Synchronized T20 World Cup + India Map 3D Drone Show & Roof-Rim Fireworks
    const droneFireworksShow = createDroneFireworksShow();
    scene.add(droneFireworksShow.root);

    // Precompute 3D world centers for all 12 stand floating interactive hotspots
    const standWorldCenters = STADIUM_STANDS.map((s) => ({
      id: s.id,
      pos: getStandWorldCenter(s),
    }));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.478;
    controls.minPolarAngle = 0.1;
    controls.minDistance = 22;
    controls.maxDistance = 460;
    controls.target.set(0, 8, 0);

    let isTransitioning = false;
    let seatYawOffset = 0;
    let seatPitchOffset = 0;
    let playerYawOffset = 0;
    let playerPitchOffset = 0;
    let isDraggingFirstPerson = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let hoveredSeatInstance: number | null = null;
    let hoveredStandId: string | null = null;

    const targetCamPos = new THREE.Vector3(162, 134, 166);
    const targetLookAt = new THREE.Vector3(0, 6, 0);
    let desiredFov = 48;

    // Baseline lighting targets saved per preset so Seat View floodlights-off blackout interpolates cleanly
    const baseLighting = {
      hemiIntensity: 0.78,
      keyIntensity: 1.48,
      rimIntensity: 0.64,
      pitchGlowIntensity: 0.98,
      warmBowlIntensity: 0.45,
      ledRingEmissive: 0.92,
      ledWallEmissive: 0.38,
      hospitalityEmissive: 0.56,
      scoreboardEmissive: 0.62,
      roofEmissive: 0.06,
      bloomStrength: 0.09,
      bloomThreshold: 1.3,
      exposure: 0.96,
      fogHex: 0x080e1a,
      fogDensity: 0.00068,
    };
    const ledRingLitColor = new THREE.Color(0xfaf7ee);
    const ledRingOffColor = new THREE.Color(0x1e293b);
    const fogBaseColor = new THREE.Color(0x080e1a);
    const fogBlackoutColor = new THREE.Color(0x02040a);
    let showBlackoutFactor = 0;
    let wasShowActive = false;

    const applyLighting = (preset: LightingPreset) => {
      const showActiveNow =
        stateRef.current.cameraMode === 'seat-view' && stateRef.current.droneShowEnabled;
      scene.background = showActiveNow ? showBlackoutSkyTex : skyTextures[preset];
      const { surroundings } = stadium;

      if (preset === 'daylight') {
        baseLighting.fogHex = 0xc3ddf2;
        baseLighting.fogDensity = 0.00046;
        baseLighting.hemiIntensity = 1.05;
        baseLighting.keyIntensity = 1.85;
        baseLighting.rimIntensity = 0.52;
        baseLighting.pitchGlowIntensity = 0.08;
        baseLighting.warmBowlIntensity = 0.12;
        baseLighting.ledRingEmissive = 0.16;
        baseLighting.ledWallEmissive = 0.24;
        baseLighting.hospitalityEmissive = 0.16;
        baseLighting.scoreboardEmissive = 0.46;
        baseLighting.roofEmissive = 0.02;
        baseLighting.bloomStrength = 0.03;
        baseLighting.bloomThreshold = 1.4;
        baseLighting.exposure = 0.94;

        hemiLight.color.setHex(0xe8f5ff);
        hemiLight.groundColor.setHex(0x4b473a);
        keyLight.color.setHex(0xfff9e6);
        keyLight.position.set(170, 185, 85);
        rimLight.color.setHex(0xbfdbfe);
        stadium.roofCanopyMat.emissive.setHex(0xcbd5e1);
        stadium.volumetricBeamsGroup.visible = false;
        stadium.nightMotes.visible = false;
        surroundings.streetLampMat.emissiveIntensity = 0.1;
        surroundings.practiceLampMat.emissiveIntensity = 0.15;
        surroundings.nightGlowMaterials.forEach((m) => {
          m.emissiveIntensity = 0.06;
        });
      } else if (preset === 'twilight') {
        // Golden-Hour Ahmedabad raking sunlight without blinding glare
        baseLighting.fogHex = 0x241d2e;
        baseLighting.fogDensity = 0.00062;
        baseLighting.hemiIntensity = 0.82;
        baseLighting.keyIntensity = 1.72;
        baseLighting.rimIntensity = 0.65;
        baseLighting.pitchGlowIntensity = 0.65;
        baseLighting.warmBowlIntensity = 0.36;
        baseLighting.ledRingEmissive = 0.72;
        baseLighting.ledWallEmissive = 0.34;
        baseLighting.hospitalityEmissive = 0.5;
        baseLighting.scoreboardEmissive = 0.56;
        baseLighting.roofEmissive = 0.06;
        baseLighting.bloomStrength = 0.07;
        baseLighting.bloomThreshold = 1.32;
        baseLighting.exposure = 0.95;

        hemiLight.color.setHex(0xfed7aa);
        hemiLight.groundColor.setHex(0x302721);
        keyLight.color.setHex(0xfba14b);
        keyLight.position.set(-220, 74, 65);
        rimLight.color.setHex(0x93c5fd);
        stadium.roofCanopyMat.emissive.setHex(0xe5cfa0);
        stadium.volumetricBeamsGroup.visible = false;
        stadium.nightMotes.visible = true;
        surroundings.streetLampMat.emissiveIntensity = 0.68;
        surroundings.practiceLampMat.emissiveIntensity = 0.65;
        surroundings.nightGlowMaterials.forEach((m) => {
          m.emissiveIntensity = 0.28;
        });
      } else {
        // Calm, natural night match lighting — crisp turf, seats & players with zero eye-hurting flash
        baseLighting.fogHex = 0x080e1a;
        baseLighting.fogDensity = 0.00068;
        baseLighting.hemiIntensity = 0.78;
        baseLighting.keyIntensity = 1.48;
        baseLighting.rimIntensity = 0.64;
        baseLighting.pitchGlowIntensity = 0.98;
        baseLighting.warmBowlIntensity = 0.45;
        baseLighting.ledRingEmissive = 0.92;
        baseLighting.ledWallEmissive = 0.38;
        baseLighting.hospitalityEmissive = 0.56;
        baseLighting.scoreboardEmissive = 0.62;
        baseLighting.roofEmissive = 0.06;
        baseLighting.bloomStrength = 0.09;
        baseLighting.bloomThreshold = 1.3;
        baseLighting.exposure = 0.96;

        hemiLight.color.setHex(0xbfe0ff);
        hemiLight.groundColor.setHex(0x1f2b20);
        keyLight.color.setHex(0xf8fafc);
        keyLight.position.set(95, 165, 95);
        rimLight.color.setHex(0x60a5fa);
        stadium.roofCanopyMat.emissive.setHex(0xcbd5e1);
        stadium.volumetricBeamsGroup.visible = false;
        stadium.nightMotes.visible = true;
        surroundings.streetLampMat.emissiveIntensity = 0.85;
        surroundings.practiceLampMat.emissiveIntensity = 0.82;
        surroundings.nightGlowMaterials.forEach((m) => {
          m.emissiveIntensity = 0.36;
        });
      }

      fogBaseColor.setHex(baseLighting.fogHex);
      if (!showActiveNow && showBlackoutFactor < 0.01) {
        scene.fog = new THREE.FogExp2(baseLighting.fogHex, baseLighting.fogDensity);
        hemiLight.intensity = baseLighting.hemiIntensity;
        keyLight.intensity = baseLighting.keyIntensity;
        rimLight.intensity = baseLighting.rimIntensity;
        pitchGlowLight.intensity = baseLighting.pitchGlowIntensity;
        warmBowlFill.intensity = baseLighting.warmBowlIntensity;
        stadium.ledRingMat.color.copy(ledRingLitColor);
        stadium.ledRingMat.emissiveIntensity = baseLighting.ledRingEmissive;
        stadium.ledWallMat.emissiveIntensity = baseLighting.ledWallEmissive;
        stadium.hospitalityMat.emissiveIntensity = baseLighting.hospitalityEmissive;
        stadium.scoreboardMat.emissiveIntensity = baseLighting.scoreboardEmissive;
        stadium.roofCanopyMat.emissiveIntensity = baseLighting.roofEmissive;
        if (bloomPass) {
          bloomPass.strength = baseLighting.bloomStrength;
          bloomPass.threshold = baseLighting.bloomThreshold;
        }
        renderer.toneMappingExposure = baseLighting.exposure;
      }
    };

    const updateSeatColors = () => {
      const {
        seats: currSeats,
        activeStandId: currStand,
        selectedSeatIds: currSelected,
        recommendedSeatIds: currRecommended,
        focusedSeatId: currFocused,
        cameraMode: currMode,
      } = stateRef.current;

      const selectedSet = new Set(currSelected);
      const recSet = new Set(currRecommended);

      for (let i = 0; i < currSeats.length; i++) {
        const s = currSeats[i];
        const isInActiveStand =
          !currStand ||
          s.standId === currStand ||
          currMode === 'overview' ||
          currMode === 'arrival' ||
          currMode === 'player-pov' ||
          currMode === 'seat-view';

        if (hoveredSeatInstance === i && s.status !== 'booked') {
          _tmpColor.copy(COLOR_HOVERED);
        } else if (selectedSet.has(s.id)) {
          _tmpColor.copy(COLOR_SELECTED);
        } else if (recSet.has(s.id) && s.status === 'available') {
          _tmpColor.copy(COLOR_RECOMMENDED);
        } else {
          // Authentic Narendra Modi Stadium Saffron-Orange Lower + Navy/Orange/Gold Chevron Upper Mosaic!
          writeRealMoteraSeatColor(s, _tmpColor);

          if (s.status === 'booked') {
            // Subtle darker tone for reserved seats in Stand mode, while preserving real mosaic look in Aerial/Seat View!
            if (currMode === 'stand' && s.standId === currStand) {
              _tmpColor.lerp(COLOR_DARKEN, 0.72);
            } else {
              _tmpColor.lerp(COLOR_DARKEN, 0.26);
            }
          } else if (!isInActiveStand) {
            _tmpColor.lerp(COLOR_DARKEN, 0.45);
          }
        }
        stadium.seatInstancedMesh.setColorAt(i, _tmpColor);
      }
      if (stadium.seatInstancedMesh.instanceColor) {
        stadium.seatInstancedMesh.instanceColor.needsUpdate = true;
      }

      stadium.standHighlightRings.forEach((mesh, standId) => {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (standId === currStand && currMode === 'stand') {
          mat.emissiveIntensity = 1.05;
        } else if (standId === hoveredStandId) {
          mat.emissiveIntensity = 0.9;
        } else {
          mat.emissiveIntensity = 0.18;
        }
      });

      const beaconTargetId = currFocused ?? currSelected[currSelected.length - 1] ?? null;
      if (beaconTargetId && currMode !== 'seat-view' && currMode !== 'player-pov' && currMode !== 'arrival') {
        const seatObj = currSeats.find((s) => s.id === beaconTargetId);
        if (seatObj) {
          stadium.selectedBeacon.position.set(
            seatObj.position.x,
            seatObj.position.y + 0.5,
            seatObj.position.z
          );
          stadium.selectedBeacon.visible = true;
        } else {
          stadium.selectedBeacon.visible = false;
        }
      } else {
        stadium.selectedBeacon.visible = false;
      }
    };

    const triggerCameraTransition = () => {
      const {
        cameraMode: mode,
        activeStandId: standId,
        focusedSeatId: focusId,
        selectedSeatIds: selIds,
        seats: currSeats,
      } = stateRef.current;

      if (mode === 'overview') {
        controls.enabled = true;
        controls.minDistance = 42;
        controls.maxDistance = 460;
        targetCamPos.set(162, 134, 166);
        targetLookAt.set(0, 6, 0);
        desiredFov = 46;
        isTransitioning = true;
      } else if (mode === 'stand' && standId) {
        const stand = STAND_MAP[standId];
        if (stand) {
          controls.enabled = true;
          controls.minDistance = 14;
          controls.maxDistance = 180;
          const pose = getStandOverviewCameraPose(stand);
          targetCamPos.copy(pose.position);
          targetLookAt.copy(pose.target);
          desiredFov = 44;
          isTransitioning = true;
        }
      } else if (mode === 'seat-view') {
        const targetSeatId = focusId ?? selIds[selIds.length - 1] ?? null;
        const seatObj =
          currSeats.find((s) => s.id === targetSeatId) ??
          currSeats.find((s) => s.standId === standId && s.rowIndex === 5 && s.seatNumber === 10) ??
          currSeats[0];

        if (seatObj) {
          controls.enabled = false;
          seatYawOffset = 0;
          seatPitchOffset = 0;
          targetCamPos.set(seatObj.eyePosition.x, seatObj.eyePosition.y, seatObj.eyePosition.z);
          if (stateRef.current.droneShowEnabled) {
            // Frame both the 22-yard cricket pitch below AND the opposite roof fireworks + India/T20 Drone Show above!
            const showLookY = Math.min(34, seatObj.eyePosition.y + 18);
            targetLookAt.set(0, showLookY, 0);
            desiredFov = 64;
          } else {
            targetLookAt.set(seatObj.lookTarget.x, seatObj.lookTarget.y, seatObj.lookTarget.z);
            desiredFov = 60;
          }
          isTransitioning = true;
        }
      } else if (mode === 'player-pov') {
        // Player Walkout POV: start right inside the West Player Tunnel opening and stride smoothly onto the green outfield!
        controls.enabled = false;
        playerYawOffset = 0;
        playerPitchOffset = 0.09; // Slight heroic upward gaze to take in pitch + towering Motera stands + floodlights
        // Start immediately at the tunnel mouth if arriving from the Home Screen image so it feels like walking straight out of the photo
        if (camera.position.y > 40 || camera.position.distanceToSquared(_desiredPos.set(-80, 2.0, 0)) > 4500) {
          camera.position.set(-79, 2.05, 0);
          controls.target.set(10, 7.5, 0);
        }
        // Settle right near the midfield/outfield edge facing the 22-yard wicket, batters & entire 360-degree stadium
        targetCamPos.set(-24, 1.85, 5.5);
        targetLookAt.set(18, 9.5, 0);
        desiredFov = 62;
        isTransitioning = true;
      } else if (mode === 'arrival') {
        // Keep the 3D scene quietly parked at the player tunnel mouth behind the Home Screen (zero automatic moving!)
        controls.enabled = false;
        camera.position.set(-79, 2.05, 0);
        controls.target.set(12, 7.5, 0);
        targetCamPos.set(-79, 2.05, 0);
        targetLookAt.set(12, 7.5, 0);
        desiredFov = 58;
        isTransitioning = false;
      }
    };

    const updateScoreboard = (shortTitle: string) => {
      const newTex = createScoreboardTexture(shortTitle, maxAnisotropy);
      stadium.disposables.textures.push(newTex);
      for (const screen of stadium.scoreboardScreens) {
        const mat = screen.material as THREE.MeshStandardMaterial;
        mat.map = newTex;
        mat.emissiveMap = newTex;
        mat.needsUpdate = true;
      }
    };

    sceneApiRef.current = {
      updateSeatColors,
      applyLighting,
      triggerCameraTransition,
      updateScoreboard,
    };

    applyLighting(stateRef.current.lightingPreset);
    updateSeatColors();
    triggerCameraTransition();

    const onControlsStart = () => {
      if (stateRef.current.cameraMode === 'overview' || stateRef.current.cameraMode === 'stand') {
        isTransitioning = false;
      }
    };
    controls.addEventListener('start', onControlsStart);

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let lastHoverTime = 0;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownX = ev.clientX;
      pointerDownY = ev.clientY;
      const mode = stateRef.current.cameraMode;
      if (mode === 'seat-view' || mode === 'player-pov') {
        isDraggingFirstPerson = true;
        dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        renderer.domElement.style.cursor = 'grabbing';
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const mode = stateRef.current.cameraMode;
      if (mode === 'seat-view' || mode === 'player-pov') {
        if (isDraggingFirstPerson) {
          const dx = ev.clientX - dragStartX;
          const dy = ev.clientY - dragStartY;
          dragStartX = ev.clientX;
          dragStartY = ev.clientY;
          if (mode === 'seat-view') {
            seatYawOffset = THREE.MathUtils.clamp(seatYawOffset - dx * 0.0044, -1.55, 1.55);
            seatPitchOffset = THREE.MathUtils.clamp(seatPitchOffset - dy * 0.0034, -0.55, 0.92);
          } else {
            // Full 360-degree unrestricted yaw & high upward sky/roof gaze from Player POV on the pitch!
            playerYawOffset -= dx * 0.0048;
            playerPitchOffset = THREE.MathUtils.clamp(playerPitchOffset - dy * 0.0036, -0.22, 0.88);
          }
        } else {
          renderer.domElement.style.cursor = 'grab';
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverTime < 40) return;
      lastHoverTime = now;

      updatePointer(ev);
      raycaster.setFromCamera(pointerNdc, camera);

      if (mode === 'overview') {
        const hits = raycaster.intersectObjects(stadium.standHitMeshes, false);
        const newStandId = hits.length > 0 ? (hits[0].object.userData.standId as string) : null;
        if (newStandId !== hoveredStandId) {
          hoveredStandId = newStandId;
          renderer.domElement.style.cursor = newStandId ? 'pointer' : 'grab';
          stateRef.current.onHoverStand(newStandId);
          updateSeatColors();
        }
      } else if (mode === 'stand') {
        const seatHits = raycaster.intersectObject(stadium.seatInstancedMesh, false);
        let nextHoverIdx: number | null = null;
        if (seatHits.length > 0 && seatHits[0].instanceId !== undefined) {
          const idx = seatHits[0].instanceId;
          const seatObj = stateRef.current.seats[idx];
          if (seatObj && seatObj.standId === stateRef.current.activeStandId) {
            nextHoverIdx = idx;
          }
        }
        if (nextHoverIdx !== hoveredSeatInstance) {
          hoveredSeatInstance = nextHoverIdx;
          const seatObj = nextHoverIdx !== null ? stateRef.current.seats[nextHoverIdx] : null;
          renderer.domElement.style.cursor =
            seatObj && seatObj.status !== 'booked' ? 'pointer' : 'grab';
          stateRef.current.onHoverSeat(seatObj);
          updateSeatColors();
        }
      }
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const mode = stateRef.current.cameraMode;
      if (mode === 'seat-view' || mode === 'player-pov') {
        isDraggingFirstPerson = false;
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      // Generous 12px tap tolerance so touch/hand taps on mobile/tablet feel instant and accurate!
      const moveDist = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
      if (moveDist > 12) return;

      updatePointer(ev);
      raycaster.setFromCamera(pointerNdc, camera);

      if (mode === 'overview') {
        const hits = raycaster.intersectObjects(stadium.standHitMeshes, false);
        if (hits.length > 0) {
          const standId = hits[0].object.userData.standId as string;
          if (standId) stateRef.current.onSelectStand(standId);
        }
      } else if (mode === 'stand') {
        const seatHits = raycaster.intersectObject(stadium.seatInstancedMesh, false);
        if (seatHits.length > 0 && seatHits[0].instanceId !== undefined) {
          const seatObj = stateRef.current.seats[seatHits[0].instanceId];
          if (
            seatObj &&
            seatObj.standId === stateRef.current.activeStandId &&
            seatObj.status !== 'booked'
          ) {
            stateRef.current.onToggleSeat(seatObj.id);
          }
        }
      }
    };

    const handleDoubleClick = (ev: MouseEvent) => {
      if (stateRef.current.cameraMode !== 'stand') return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const seatHits = raycaster.intersectObject(stadium.seatInstancedMesh, false);
      if (seatHits.length > 0 && seatHits[0].instanceId !== undefined) {
        const seatObj = stateRef.current.seats[seatHits[0].instanceId];
        if (seatObj && seatObj.standId === stateRef.current.activeStandId) {
          stateRef.current.onEnterSeatView(seatObj.id);
        }
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(Math.max(1, w / 2), Math.max(1, h / 2));
      }
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 90);
      }
    };

    const projectStandPins = () => {
      const showPins = stateRef.current.cameraMode === 'overview';
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;

      for (const item of standWorldCenters) {
        const el = pinRefs.current[item.id];
        if (!el) continue;
        if (!showPins) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        _projVec.copy(item.pos).project(camera);
        if (_projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;
        // Hide pins that overlap header or dock
        const inSafeZone = sx > 44 && sx < w - 44 && sy > 72 && sy < h - 104;
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = inSafeZone ? '1' : '0';
        el.style.pointerEvents = inSafeZone ? 'auto' : 'none';
      }
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const mode = stateRef.current.cameraMode;

      stadium.ledRibbonTex.offset.x = (stadium.ledRibbonTex.offset.x + dt * 0.032) % 1;

      // Animate Ahmedabad Metro train smoothly along the elevated NW viaduct
      const metroOffset = ((elapsed * 22) % 520) - 260;
      stadium.surroundings.metroTrain.position
        .copy(stadium.surroundings.metroTrackOrigin)
        .addScaledVector(stadium.surroundings.metroTrackDir, metroOffset);

      // Gentle flowing ring-road matchday traffic around Motera stadium complex
      stadium.surroundings.trafficRingGroup.rotation.y = elapsed * 0.045;

      stadium.spidercamGroup.position.set(
        Math.sin(elapsed * 0.22) * 28,
        22 + Math.sin(elapsed * 0.45) * 3.5,
        Math.sin(elapsed * 0.44) * 18
      );
      stadium.spidercamGroup.lookAt(0, 1.0, 0);

      if (stadium.nightMotes.visible) {
        stadium.nightMotes.rotation.y = elapsed * 0.025;
      }

      // Seat View Floodlights-Off Blackout + Synchronized T20 World Cup / India Map Drone & Fireworks Show
      const isShowActive = mode === 'seat-view' && stateRef.current.droneShowEnabled;
      if (isShowActive !== wasShowActive) {
        wasShowActive = isShowActive;
        if (isShowActive) {
          droneFireworksShow.resetShow();
          scene.background = showBlackoutSkyTex;
        } else {
          scene.background = skyTextures[stateRef.current.lightingPreset];
        }
      }

      const targetBlackout = isShowActive ? 1 : 0;
      if (Math.abs(showBlackoutFactor - targetBlackout) > 0.002 || isShowActive) {
        showBlackoutFactor = THREE.MathUtils.damp(showBlackoutFactor, targetBlackout, 2.5, dt);
        const b = showBlackoutFactor;

        // Smoothly switch off stadium floodlights & dim bowl into dramatic night-show blackout
        hemiLight.intensity = THREE.MathUtils.lerp(baseLighting.hemiIntensity, 0.16, b);
        keyLight.intensity = THREE.MathUtils.lerp(baseLighting.keyIntensity, 0.16, b);
        rimLight.intensity = THREE.MathUtils.lerp(baseLighting.rimIntensity, 0.14, b);
        pitchGlowLight.intensity = THREE.MathUtils.lerp(baseLighting.pitchGlowIntensity, 0.1, b);
        warmBowlFill.intensity = THREE.MathUtils.lerp(baseLighting.warmBowlIntensity, 0.06, b);

        stadium.ledRingMat.color.copy(ledRingLitColor).lerp(ledRingOffColor, b);
        stadium.ledRingMat.emissiveIntensity = THREE.MathUtils.lerp(
          baseLighting.ledRingEmissive,
          0.015,
          b
        );
        stadium.ledWallMat.emissiveIntensity = THREE.MathUtils.lerp(
          baseLighting.ledWallEmissive,
          0.1,
          b
        );
        stadium.hospitalityMat.emissiveIntensity = THREE.MathUtils.lerp(
          baseLighting.hospitalityEmissive,
          0.12,
          b
        );
        stadium.scoreboardMat.emissiveIntensity = THREE.MathUtils.lerp(
          baseLighting.scoreboardEmissive,
          0.22,
          b
        );
        stadium.roofCanopyMat.emissiveIntensity = THREE.MathUtils.lerp(
          baseLighting.roofEmissive,
          0.008,
          b
        );

        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.copy(fogBaseColor).lerp(fogBlackoutColor, b);
          scene.fog.density = THREE.MathUtils.lerp(baseLighting.fogDensity, 0.00052, b);
        }
        if (bloomPass) {
          bloomPass.strength = THREE.MathUtils.lerp(baseLighting.bloomStrength, 0.34, b);
          bloomPass.threshold = THREE.MathUtils.lerp(baseLighting.bloomThreshold, 0.78, b);
        }
        renderer.toneMappingExposure = THREE.MathUtils.lerp(baseLighting.exposure, 1.06, b);
      }

      droneFireworksShow.update(dt, elapsed, isShowActive, isShowActive ? targetCamPos : null);

      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 5.5, dt);
        camera.updateProjectionMatrix();
      }

      if (stadium.selectedBeacon.visible) {
        stadium.selectedBeacon.rotation.y = elapsed * 1.4;
        stadium.selectedBeacon.children[0].position.y = 2.65 + Math.sin(elapsed * 3.5) * 0.28;
      }

      if (mode === 'arrival') {
        // Static tunnel-threshold framing behind Home Screen — zero automatic camera motion
        camera.lookAt(controls.target);
      } else if (mode === 'player-pov') {
        // Smooth one-time player walkout stride from tunnel mouth onto the outfield, then hold steady for 360° manual look
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 1.85, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 2.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 1.85, dt);

        _seatLookDir.subVectors(targetLookAt, targetCamPos).normalize();
        _seatLookDir.applyAxisAngle(_upVec, playerYawOffset);
        _seatRight.crossVectors(_seatLookDir, _upVec).normalize();
        _seatLookDir.applyAxisAngle(_seatRight, playerPitchOffset);

        _desiredTarget.copy(camera.position).addScaledVector(_seatLookDir, 60);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 7.5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 7.5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 7.5, dt);
        camera.lookAt(controls.target);
      } else if (mode === 'seat-view') {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 5.8, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 5.8, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 5.8, dt);

        _seatLookDir.subVectors(targetLookAt, targetCamPos).normalize();
        _seatLookDir.applyAxisAngle(_upVec, seatYawOffset);
        _seatRight.crossVectors(_seatLookDir, _upVec).normalize();
        _seatLookDir.applyAxisAngle(_seatRight, seatPitchOffset);

        _desiredTarget.copy(camera.position).addScaledVector(_seatLookDir, 60);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _desiredTarget.x, 8, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _desiredTarget.y, 8, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _desiredTarget.z, 8, dt);
        camera.lookAt(controls.target);
      } else {
        if (isTransitioning) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 5.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 5.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 5.2, dt);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookAt.x, 5.2, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookAt.y, 5.2, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookAt.z, 5.2, dt);

          if (
            camera.position.distanceToSquared(targetCamPos) < 0.08 &&
            controls.target.distanceToSquared(targetLookAt) < 0.08
          ) {
            isTransitioning = false;
          }
        }
        controls.update();
      }

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      projectStandPins();

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointerup', handlePointerUp);
      controls.removeEventListener('start', onControlsStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('dblclick', handleDoubleClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      composer?.dispose();
      envRT.dispose();
      showBlackoutSkyTex.dispose();
      droneFireworksShow.dispose();
      Object.values(skyTextures).forEach((t) => t.dispose());
      stadium.disposables.geometries.forEach((g) => g.dispose());
      stadium.disposables.materials.forEach((m) => m.dispose());
      stadium.disposables.textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneApiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneApiRef.current?.updateSeatColors();
  }, [seats, activeStandId, selectedSeatIds, recommendedSeatIds, focusedSeatId, cameraMode]);

  useEffect(() => {
    sceneApiRef.current?.applyLighting(lightingPreset);
  }, [lightingPreset]);

  useEffect(() => {
    sceneApiRef.current?.triggerCameraTransition();
  }, [cameraMode, activeStandId, focusedSeatId, droneShowEnabled]);

  useEffect(() => {
    sceneApiRef.current?.updateScoreboard(matchShortTitle);
  }, [matchShortTitle]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      {/* Direct 3D-Projected Stand Selection Hotspots (Click with Mouse or Tap with Hand/Finger!) */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
        {STADIUM_STANDS.map((stand) => (
          <button
            key={stand.id}
            ref={(el) => {
              pinRefs.current[stand.id] = el;
            }}
            type="button"
            onClick={() => onSelectStand(stand.id)}
            onMouseEnter={() => onHoverStand(stand.id)}
            onMouseLeave={() => onHoverStand(null)}
            style={{ opacity: 0, pointerEvents: 'none' }}
            className="absolute top-0 left-0 px-2.5 py-1.5 rounded-lg bg-[#0B111B]/90 hover:bg-amber-500 text-slate-100 hover:text-slate-950 border border-slate-600/80 hover:border-amber-300 shadow-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="text-[11px] font-semibold block leading-tight">
              {stand.shortName}
            </span>
            <span className="text-[10px] font-mono-tabular opacity-80 block leading-tight">
              ₹{stand.basePriceInr.toLocaleString('en-IN')}+
            </span>
          </button>
        ))}
      </div>

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B111B] text-slate-200 z-20">
          <div className="max-w-md text-center px-6 py-8 border border-slate-800 rounded-xl bg-[#121A29]">
            <h2 className="text-lg font-semibold mb-2">WebGL Rendering Paused</h2>
            <p className="text-sm text-slate-400">
              Your browser temporarily released the 3D graphics context. Reload or wait a moment to
              restore the Narendra Modi Stadium viewport.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
