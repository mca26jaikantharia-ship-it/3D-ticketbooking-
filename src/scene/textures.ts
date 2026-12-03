import * as THREE from 'three';
import type { LightingPreset } from '../types/stadium';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Photorealistic 2048px Narendra Modi Stadium mowed outfield turf
 * Luminous chartreuse-emerald floodlit mowing lanes, 5-strip central clay table,
 * crisp 30-yard oval, and dark boundary apron track
 */
export function createOutfieldGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Authentic sunlit/floodlit Motera lush chartreuse-emerald turf base
  ctx.fillStyle = '#4c8c19';
  ctx.fillRect(0, 0, size, size);

  // Crisp alternating mower lanes running parallel to the pitch (matches Photo 1 & 2)
  const stripeCount = 30;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#5ea622' : '#437e16';
    ctx.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Subtle cross-mow transverse sheen bands
  const hStripes = 22;
  const hStripeH = size / hStripes;
  for (let j = 0; j < hStripes; j++) {
    ctx.fillStyle = j % 2 === 0 ? 'rgba(217, 249, 157, 0.06)' : 'rgba(20, 56, 8, 0.06)';
    ctx.fillRect(0, j * hStripeH, size, hStripeH);
  }

  // Soft radial floodlight brilliance toward the center of the oval
  const cx = size / 2;
  const cy = size / 2;
  const floodHighlight = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.48);
  floodHighlight.addColorStop(0, 'rgba(217, 249, 157, 0.14)');
  floodHighlight.addColorStop(0.65, 'rgba(163, 230, 53, 0.04)');
  floodHighlight.addColorStop(1, 'rgba(10, 32, 8, 0.34)');
  ctx.fillStyle = floodHighlight;
  ctx.fillRect(0, 0, size, size);

  // Fine organic grass blade micro-grain
  for (let i = 0; i < 20000; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * size;
    const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * size;
    ctx.fillStyle =
      i % 3 === 0 ? 'rgba(236, 252, 203, 0.08)' : 'rgba(20, 48, 8, 0.09)';
    ctx.fillRect(px, py, 2, 3);
  }

  // Central Motera multi-pitch square table (7 parallel rolled clay practice/match strips)
  ctx.fillStyle = '#8d9b58';
  ctx.fillRect(cx - 146, cy - 178, 292, 356);
  for (let s = -3; s <= 3; s++) {
    if (s === 0) continue; // Main match strip rendered as elevated 3D clay mesh
    ctx.fillStyle = s % 2 === 0 ? '#c9b88e' : '#b7aa78';
    ctx.fillRect(cx + s * 38 - 13, cy - 166, 26, 332);
  }

  // Subtle painted outfield turf brand rectangles on either side of pitch (authentic cricket ground detail)
  ctx.save();
  ctx.fillStyle = 'rgba(248, 250, 252, 0.14)';
  ctx.fillRect(cx - 380, cy - 28, 120, 56);
  ctx.fillRect(cx + 260, cy - 28, 120, 56);
  ctx.restore();

  // Crisp white 30-yard fielding restriction oval
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 5;
  ctx.setLineDash([22, 18]);
  const r30 = size * 0.186;
  const pitchOffset = size * 0.066;
  ctx.beginPath();
  ctx.arc(cx, cy - pitchOffset, r30, Math.PI, 0, false);
  ctx.lineTo(cx + r30, cy + pitchOffset);
  ctx.arc(cx, cy + pitchOffset, r30, 0, Math.PI, false);
  ctx.closePath();
  ctx.stroke();

  // Subtle inner 15-yard catching arcs
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 16]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy - pitchOffset, r30 * 0.52, Math.PI, 0, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + pitchOffset, r30 * 0.52, 0, Math.PI, false);
  ctx.stroke();
  ctx.restore();

  // Darker perimeter apron grass outside boundary cushion
  const apronGrad = ctx.createRadialGradient(cx, cy, size * 0.445, cx, cy, size * 0.5);
  apronGrad.addColorStop(0, 'rgba(0,0,0,0)');
  apronGrad.addColorStop(0.55, 'rgba(18, 42, 12, 0.28)');
  apronGrad.addColorStop(1, 'rgba(10, 24, 10, 0.65)');
  ctx.fillStyle = apronGrad;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Authentic rolled Ahmedabad Motera red-soil & alluvial clay 22-yard cricket pitch
 */
export function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#809b44');
  grad.addColorStop(0.06, '#cbb48b');
  grad.addColorStop(0.24, '#e0cca5');
  grad.addColorStop(0.5, '#ebdab7');
  grad.addColorStop(0.76, '#e0cca5');
  grad.addColorStop(0.94, '#cbb48b');
  grad.addColorStop(1, '#809b44');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 4800; i++) {
    const px = Math.abs((Math.sin(i * 91.7) * 43758.5) % 1) * w;
    const py = Math.abs((Math.sin(i * 41.3) * 43758.5) % 1) * h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 86, 52, 0.14)' : 'rgba(255, 250, 238, 0.15)';
    ctx.fillRect(px, py, 2, 5);
  }

  // Bowler footmarks & good-length wear
  ctx.fillStyle = 'rgba(122, 90, 56, 0.24)';
  ctx.beginPath();
  ctx.ellipse(w * 0.66, h * 0.15, 28, 52, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.34, h * 0.85, 28, 52, -0.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;

  const drawEndCrease = (yStump: number, dir: 1 | -1) => {
    const yPop = yStump + dir * 58;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, yStump);
    ctx.lineTo(w * 0.86, yStump);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.05, yPop);
    ctx.lineTo(w * 0.95, yPop);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.14, yPop);
    ctx.lineTo(w * 0.14, yStump - dir * 58);
    ctx.moveTo(w * 0.86, yPop);
    ctx.lineTo(w * 0.86, yStump - dir * 58);
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w * 0.22, yPop);
    ctx.lineTo(w * 0.22, yStump);
    ctx.moveTo(w * 0.78, yPop);
    ctx.lineTo(w * 0.78, yStump);
    ctx.stroke();
    ctx.lineWidth = 8;
  };

  drawEndCrease(h * 0.085, 1);
  drawEndCrease(h * 0.915, -1);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Motera Dusk Urban Surrounding Ground Texture (Ahmedabad city grid, roads,
 * adjacent practice cricket ground, warm street lamps & approach plazas)
 */
export function createMoteraCityGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Dusk earth & urban asphalt base
  ctx.fillStyle = '#11161f';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Urban Ahmedabad arterial road grid
  ctx.strokeStyle = '#1e2636';
  ctx.lineWidth = 8;
  for (let i = 0; i <= 18; i++) {
    const p = (i / 18) * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p + 120, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p - 90);
    ctx.stroke();
  }

  // Urban building footprints outside the stadium complex
  for (let i = 0; i < 1600; i++) {
    const rx = Math.abs((Math.sin(i * 43.17) * 43758.5) % 1) * size;
    const ry = Math.abs((Math.sin(i * 97.31) * 43758.5) % 1) * size;
    const dist = Math.hypot(rx - cx, ry - cy);
    if (dist < size * 0.23) continue; // Keep stadium plaza clear

    const bw = 10 + (i % 5) * 6;
    const bh = 10 + ((i * 3) % 5) * 5;
    ctx.fillStyle = i % 3 === 0 ? '#1b2230' : '#161c28';
    ctx.fillRect(rx, ry, bw, bh);

    // Warm Ahmedabad evening sodium streetlights & lit rooftops
    if (i % 4 === 0) {
      ctx.fillStyle = i % 8 === 0 ? 'rgba(251, 191, 36, 0.55)' : 'rgba(226, 232, 240, 0.35)';
      ctx.fillRect(rx + 2, ry + 2, 3, 3);
    }
  }

  // Adjacent GCA Practice Cricket Ground B (right side, matching Photo 1!)
  ctx.save();
  ctx.translate(cx + 465, cy - 30);
  ctx.fillStyle = '#24301f';
  ctx.beginPath();
  ctx.ellipse(0, 0, 125, 110, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#4e4736';
  ctx.fillRect(-16, -24, 32, 48);
  ctx.restore();

  // Elevated Motera Metro Corridor diagonal line (upper-left, matching Photo 1!)
  ctx.save();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(0, cy - 360);
  ctx.lineTo(cx + 120, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 24]);
  ctx.beginPath();
  ctx.moveTo(0, cy - 360);
  ctx.lineTo(cx + 120, 0);
  ctx.stroke();
  ctx.restore();

  // Clean paved concentric stadium approach apron right around the bowl
  const plazaGrad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.24);
  plazaGrad.addColorStop(0, '#2a3342');
  plazaGrad.addColorStop(0.75, '#1e2634');
  plazaGrad.addColorStop(1, 'rgba(17, 22, 31, 0)');
  ctx.fillStyle = plazaGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
  ctx.fill();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Illuminated 360-degree LED stadium ribbon
 */
export function createLedRibbonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 2048;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#07101f');
  grad.addColorStop(0.25, '#112240');
  grad.addColorStop(0.5, '#07101f');
  grad.addColorStop(0.75, '#16294a');
  grad.addColorStop(1, '#07101f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 0, w, 8);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, h - 8, w, 8);

  ctx.font = '700 40px "Outfit", sans-serif';
  ctx.textBaseline = 'middle';

  const messages = [
    'NARENDRA MODI STADIUM · AHMEDABAD',
    'GUJARAT CRICKET ASSOCIATION',
    'WORLD’S LARGEST CRICKET STADIUM · 132,000',
    'MOTERA LIVE MATCHDAY',
  ];

  const slotW = w / messages.length;
  messages.forEach((msg, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#fbbf24';
    ctx.fillText(msg, idx * slotW + 26, h / 2 + 2);
  });

  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 3, 1);
}

/**
 * Illuminated Corporate Hospitality Suites & Clubhouse Glass Gallery (matches Photo 2!)
 */
export function createHospitalitySuitesTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark concrete & anodized architectural fascia
  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, w, h);

  const suiteCount = 14;
  const suiteW = w / suiteCount;
  for (let i = 0; i < suiteCount; i++) {
    const x = i * suiteW + 5;
    const sw = suiteW - 10;

    // Bright recessed hospitality windows (warm gallery interiors like Photo 2)
    const g = ctx.createLinearGradient(x, 32, x, h - 32);
    if (i % 4 === 0) {
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.35, '#cbd5e1');
      g.addColorStop(0.75, '#475569');
      g.addColorStop(1, '#1e293b');
    } else {
      g.addColorStop(0, '#fffbeb');
      g.addColorStop(0.32, '#f59e0b');
      g.addColorStop(0.72, '#78350f');
      g.addColorStop(1, '#1c1917');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, 34, sw, h - 72);

    // Bright interior ceiling strips
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillRect(x + sw * 0.15, 38, sw * 0.22, 6);
    ctx.fillRect(x + sw * 0.62, 38, sw * 0.22, 6);

    // Structural dark vertical mullions
    ctx.fillStyle = '#0f141d';
    ctx.fillRect(x + sw * 0.34, 34, 3, h - 72);
    ctx.fillRect(x + sw * 0.67, 34, 3, h - 72);

    // Clear terrace rail line
    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.fillRect(x, h - 54, sw, 3);
  }

  // Concrete horizontal ledges above & below suites
  ctx.fillStyle = '#3b4252';
  ctx.fillRect(0, 0, w, 20);
  ctx.fillRect(0, h - 22, w, 22);

  return finalizeColorTexture(canvas, maxAnisotropy, 6, 1);
}

/**
 * Luminous White Tensioned PTFE Canopy Fabric with 48 radial scalloped bays (matches Photo 1!)
 */
export function createPtfeCanopyTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, '#f1f5f9');
  grad.addColorStop(0.85, '#dbe3ec');
  grad.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const panels = 16;
  const pw = w / panels;
  for (let i = 0; i < panels; i++) {
    // Crisp structural rib shadow along seam
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.34)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(i * pw, 0);
    ctx.lineTo(i * pw, h);
    ctx.stroke();

    // Taut pillow shading across each scalloped fabric bay
    const bayG = ctx.createLinearGradient(i * pw, 0, (i + 1) * pw, 0);
    bayG.addColorStop(0, 'rgba(30, 41, 59, 0.14)');
    bayG.addColorStop(0.5, 'rgba(255, 255, 255, 0.24)');
    bayG.addColorStop(1, 'rgba(30, 41, 59, 0.14)');
    ctx.fillStyle = bayG;
    ctx.fillRect(i * pw, 0, pw, h);
  }

  // Concentric steel purlin cables
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.22)';
  ctx.lineWidth = 2.5;
  for (let y = 76; y < h; y += 92) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 3, 1);
}

/**
 * Broadcast-grade giant HD stadium scoreboard screen texture
 */
export function createScoreboardTexture(
  matchShortTitle: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#050c17');
  bgGrad.addColorStop(1, '#0b182c');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0f213a';
  ctx.fillRect(0, 0, w, 68);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 68, w, 5);

  ctx.font = '600 26px "Outfit", sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('NARENDRA MODI STADIUM · MOTERA, GUJARAT', 36, 44);

  ctx.fillStyle = '#fbbf24';
  ctx.textAlign = 'right';
  ctx.fillText(matchShortTitle.toUpperCase(), w - 36, 44);

  ctx.textAlign = 'left';
  ctx.font = '700 92px "JetBrains Mono", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('186/3', 40, 194);

  ctx.font = '600 32px "JetBrains Mono", monospace';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('OVERS 17.4  ·  CRR 10.52', 44, 256);

  ctx.fillStyle = '#11223a';
  ctx.fillRect(584, 100, 404, 182);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(584, 100, 404, 182);

  ctx.font = '600 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('SURFACE: MOTERA RED SOIL', 610, 150);
  ctx.fillStyle = '#4ade80';
  ctx.fillText('RING FLOODLIGHTS: 2,800 LUX', 610, 198);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('CAPACITY: 132,000 SEATS', 610, 246);

  ctx.fillStyle = '#0c1627';
  ctx.fillRect(0, h - 56, w, 56);
  ctx.font = '500 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('TAP ANY STAND OR SEAT IN 3D TO PREVIEW YOUR EXACT VIEW', 36, h - 20);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Architectural cast concrete texture for risers, overhang beams & soffits
 */
export function createConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4a4540';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4800; i++) {
    const px = Math.abs((Math.sin(i * 19.1) * 43758.5) % 1) * size;
    const py = Math.abs((Math.sin(i * 63.7) * 43758.5) % 1) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(px, py, 3, 3);
  }

  ctx.strokeStyle = 'rgba(20, 18, 16, 0.34)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= size; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 6, 6);
}

/**
 * Atmospheric Sky Dome equirectangular texture for Night, Twilight & Daylight
 */
export function createSkyDomeTexture(preset: LightingPreset): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (preset === 'daylight') {
    grad.addColorStop(0.0, '#3b82c4');
    grad.addColorStop(0.28, '#89b9e6');
    grad.addColorStop(0.46, '#e2eef8');
    grad.addColorStop(0.54, '#f8fafc');
    grad.addColorStop(1.0, '#9cb8d4');
  } else if (preset === 'twilight') {
    grad.addColorStop(0.0, '#0f162b');
    grad.addColorStop(0.24, '#242c4c');
    grad.addColorStop(0.42, '#693c5c');
    grad.addColorStop(0.49, '#d96b27');
    grad.addColorStop(0.54, '#f5b041');
    grad.addColorStop(0.64, '#1b1d2e');
    grad.addColorStop(1.0, '#0e111b');
  } else {
    grad.addColorStop(0.0, '#030711');
    grad.addColorStop(0.32, '#0a1426');
    grad.addColorStop(0.47, '#16253d');
    grad.addColorStop(0.53, '#222d40');
    grad.addColorStop(0.64, '#0c121e');
    grad.addColorStop(1.0, '#060a12');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (preset === 'floodlights') {
    for (let i = 0; i < 380; i++) {
      const x = Math.abs((Math.sin(i * 127.1) * 43758.5) % 1) * w;
      const y = Math.abs((Math.sin(i * 311.7) * 43758.5) % 1) * (h * 0.42);
      const r = i % 7 === 0 ? 1.5 : 0.9;
      ctx.fillStyle = `rgba(226, 232, 240, ${0.25 + (i % 5) * 0.12})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const cityGlow = ctx.createLinearGradient(0, h * 0.46, 0, h * 0.56);
    cityGlow.addColorStop(0, 'rgba(249, 115, 22, 0)');
    cityGlow.addColorStop(0.5, 'rgba(249, 115, 22, 0.14)');
    cityGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = cityGlow;
    ctx.fillRect(0, h * 0.46, w, h * 0.1);
  } else if (preset === 'twilight') {
    const sunGrad = ctx.createRadialGradient(w * 0.25, h * 0.49, 8, w * 0.25, h * 0.49, 170);
    sunGrad.addColorStop(0, 'rgba(255, 247, 214, 0.95)');
    sunGrad.addColorStop(0.35, 'rgba(251, 146, 60, 0.48)');
    sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, h * 0.2, w, h * 0.4);
  } else {
    for (let i = 0; i < 24; i++) {
      const cx = (i * 113) % w;
      const cy = h * (0.18 + (i % 6) * 0.045);
      const rw = 80 + (i % 5) * 50;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
