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

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  // Linear/NoColorSpace for normal & roughness data maps
  tex.colorSpace = THREE.NoColorSpace;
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
 * Generates a tileable tangent-space normal map from a procedural height function
 */
function buildNormalMapCanvas(
  size: number,
  strength: number,
  heightFn: (x: number, y: number, s: number) => number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightFn(x, y, size);
    }
  }

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const nx = -dx / len;
      const ny = -dy / len;
      const nz = 1 / len;
      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Photorealistic 2048px Narendra Modi Stadium mowed outfield turf
 * Deep stadium emerald grass, razor-crisp alternating mower lanes,
 * golden-ochre 9-strip central pitch table, 30-yard oval & recessed apron
 */
export function createOutfieldGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Natural broadcast-TV stadium turf base (rich, calm chlorophyll green — zero neon glare)
  ctx.fillStyle = '#244f1a';
  ctx.fillRect(0, 0, size, size);

  // Subtle alternating mower lanes parallel to the pitch (authentic gentle reflectance shift)
  const stripeCount = 34;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2d5e20' : '#214817';
    ctx.fillRect(i * stripeW, 0, stripeW, size);
  }

  // Subtle concentric circular mower bands layered over linear lanes (classic international cricket outfield!)
  const cx = size / 2;
  const cy = size / 2;
  for (let r = 180; r < size * 0.5; r += 64) {
    ctx.strokeStyle =
      Math.floor(r / 64) % 2 === 0
        ? 'rgba(163, 212, 108, 0.045)'
        : 'rgba(10, 28, 8, 0.055)';
    ctx.lineWidth = 32;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft natural vignette toward the shaded stand apron
  const shadeGrad = ctx.createRadialGradient(cx, cy, 80, cx, cy, size * 0.5);
  shadeGrad.addColorStop(0, 'rgba(180, 218, 120, 0.06)');
  shadeGrad.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
  shadeGrad.addColorStop(0.88, 'rgba(8, 22, 7, 0.22)');
  shadeGrad.addColorStop(1, 'rgba(5, 15, 5, 0.48)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, size, size);

  // Dense fine organic grass blade texture (55,000 micro-strokes)
  for (let i = 0; i < 55000; i++) {
    const px = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1) * size;
    const py = Math.abs((Math.sin(i * 78.233) * 43758.5453) % 1) * size;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(192, 222, 134, 0.06)'
        : i % 2 === 0
          ? 'rgba(12, 34, 9, 0.09)'
          : 'rgba(64, 102, 40, 0.07)';
    ctx.fillRect(px, py, 2, 3);
  }

  // Feathered central Motera multi-pitch square table (soft grass-to-clay transition)
  const sqGrad = ctx.createRadialGradient(cx, cy, 90, cx, cy, 240);
  sqGrad.addColorStop(0, 'rgba(124, 126, 68, 0.85)');
  sqGrad.addColorStop(0.75, 'rgba(92, 110, 52, 0.62)');
  sqGrad.addColorStop(1, 'rgba(42, 86, 30, 0)');
  ctx.fillStyle = sqGrad;
  ctx.fillRect(cx - 210, cy - 215, 420, 430);

  // 9 parallel rolled alluvial/red-soil strips across the central square
  for (let s = -4; s <= 4; s++) {
    if (s === 0) continue; // Main match strip rendered as elevated 3D clay mesh
    const stripX = cx + s * 36 - 11;
    const stripGrad = ctx.createLinearGradient(stripX, cy - 166, stripX + 22, cy - 166);
    if (Math.abs(s) <= 2) {
      stripGrad.addColorStop(0, 'rgba(130, 124, 68, 0.72)');
      stripGrad.addColorStop(0.5, 'rgba(182, 162, 102, 0.82)');
      stripGrad.addColorStop(1, 'rgba(130, 124, 68, 0.72)');
    } else {
      stripGrad.addColorStop(0, 'rgba(96, 110, 56, 0.65)');
      stripGrad.addColorStop(0.5, 'rgba(144, 138, 84, 0.72)');
      stripGrad.addColorStop(1, 'rgba(96, 110, 56, 0.65)');
    }
    ctx.fillStyle = stripGrad;
    ctx.fillRect(stripX, cy - 164, 22, 328);
  }

  // Realistic bowler's run-up turf wear patches beyond both ends of the main pitch
  const drawRunupWear = (wy: number) => {
    const wg = ctx.createRadialGradient(cx, wy, 4, cx, wy, 48);
    wg.addColorStop(0, 'rgba(148, 124, 78, 0.45)');
    wg.addColorStop(0.6, 'rgba(116, 104, 64, 0.2)');
    wg.addColorStop(1, 'rgba(42, 86, 30, 0)');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(cx, wy, 18, 56, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawRunupWear(cy - 208);
  drawRunupWear(cy + 208);

  // Authentic painted white 30-yard fielding restriction oval (painted turf discs + dashed arc)
  ctx.save();
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.76)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([16, 18]);
  const r30 = size * 0.186;
  const pitchOffset = size * 0.066;
  ctx.beginPath();
  ctx.arc(cx, cy - pitchOffset, r30, Math.PI, 0, false);
  ctx.lineTo(cx + r30, cy + pitchOffset);
  ctx.arc(cx, cy + pitchOffset, r30, 0, Math.PI, false);
  ctx.closePath();
  ctx.stroke();

  // White fielding circle markers around the 30-yard ring
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 11) * Math.PI;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r30, cy - pitchOffset - Math.sin(a) * r30, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r30, cy + pitchOffset + Math.sin(a) * r30, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle 15-yard catching arcs
  ctx.lineWidth = 2.2;
  ctx.setLineDash([6, 16]);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.36)';
  ctx.beginPath();
  ctx.arc(cx, cy - pitchOffset, r30 * 0.52, Math.PI, 0, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + pitchOffset, r30 * 0.52, 0, Math.PI, false);
  ctx.stroke();
  ctx.restore();

  // Dark boundary apron track & drainage gutter shading outside boundary cushions
  const apronGrad = ctx.createRadialGradient(cx, cy, size * 0.442, cx, cy, size * 0.5);
  apronGrad.addColorStop(0, 'rgba(0,0,0,0)');
  apronGrad.addColorStop(0.45, 'rgba(14, 30, 12, 0.32)');
  apronGrad.addColorStop(1, 'rgba(8, 16, 8, 0.72)');
  ctx.fillStyle = apronGrad;
  ctx.fillRect(0, 0, size, size);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Procedural normal map for stadium grass blades & mower striping
 */
export function createGrassNormalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = buildNormalMapCanvas(512, 2.4, (x, y, s) => {
    const lane = Math.sin((x / s) * Math.PI * 16) * 0.2;
    const micro = Math.sin(x * 2.1 + Math.sin(y * 1.9) * 2.2) * 0.38;
    const grain = Math.sin(x * 12.9898 + y * 78.233) * 0.3;
    return lane + micro + grain;
  });
  return finalizeDataTexture(canvas, maxAnisotropy, 8, 8);
}

/**
 * Procedural normal map for rolled clay cricket pitch grain & bowler footmarks
 */
export function createPitchNormalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = buildNormalMapCanvas(256, 1.8, (x, y, s) => {
    const crack = Math.sin((x / s) * Math.PI * 14 + Math.sin((y / s) * 18)) * 0.16;
    const pebble = Math.sin(x * 17.3 + y * 31.1) * 0.32;
    return crack + pebble;
  });
  return finalizeDataTexture(canvas, maxAnisotropy, 2, 4);
}

/**
 * Authentic rolled Ahmedabad Motera red-soil & golden alluvial clay 22-yard pitch
 */
export function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#5a6d2e');
  grad.addColorStop(0.06, '#a99158');
  grad.addColorStop(0.24, '#c7b074');
  grad.addColorStop(0.5, '#d7c288');
  grad.addColorStop(0.76, '#c7b074');
  grad.addColorStop(0.94, '#a99158');
  grad.addColorStop(1, '#5a6d2e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine compacted dry-clay & sparse dried-grass fibers
  for (let i = 0; i < 8000; i++) {
    const px = Math.abs((Math.sin(i * 91.7) * 43758.5) % 1) * w;
    const py = Math.abs((Math.sin(i * 41.3) * 43758.5) % 1) * h;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(104, 72, 38, 0.18)'
        : i % 3 === 0
          ? 'rgba(84, 102, 46, 0.12)'
          : 'rgba(245, 234, 202, 0.14)';
    ctx.fillRect(px, py, 2, 5);
  }

  // Bowler footmarks & good-length rough wear patches
  ctx.fillStyle = 'rgba(102, 68, 36, 0.32)';
  ctx.beginPath();
  ctx.ellipse(w * 0.66, h * 0.15, 32, 58, 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.34, h * 0.85, 32, 58, -0.12, 0, Math.PI * 2);
  ctx.fill();

  // Subtle good-length ball-pitching scuff marks
  ctx.fillStyle = 'rgba(92, 62, 32, 0.2)';
  ctx.beginPath();
  ctx.ellipse(w * 0.48, h * 0.31, 22, 44, 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.52, h * 0.69, 22, 44, -0.05, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#f8fafc';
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
 * Printed padded triangular boundary cushion texture (authentic cricket toblerones!)
 */
export function createBoundaryCushionTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f1c36';
  ctx.fillRect(0, 0, w, h);

  const segs = 4;
  const segW = w / segs;
  const labels = ['CRICPASS', 'MOTERA STADIUM', 'GCA AHMEDABAD', 'LIVE MATCHDAY'];
  ctx.font = '700 36px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < segs; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#10203a' : '#182c4d';
    ctx.fillRect(i * segW + 2, 4, segW - 4, h - 8);
    ctx.fillStyle = i % 2 === 0 ? '#e59a24' : '#e2e8f0';
    ctx.fillText(labels[i], i * segW + segW / 2, h / 2 + 2);
    ctx.fillStyle = '#060a12';
    ctx.fillRect(i * segW, 0, 4, h);
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 16, 1);
}

/**
 * Photorealistic Aerial Motera / Ahmedabad Satellite Ground Texture (2048px)
 * Matches the real geography around Narendra Modi Stadium:
 * - Warm sandstone Grand Approach Plaza (NW & N)
 * - Dense Ahmedabad urban street grid & lanes (West & NW)
 * - Elevated Motera Metro arterial corridor (far NW)
 * - Two adjacent circular GCA practice cricket grounds & access loops (East)
 * - Structured sandstone parking complex & bus bays (South-East)
 * - Lush Sabarmati riverfront forest belt (far SE)
 */
export function createMoteraCityGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Natural warm dry-earth & urban concrete base (responds authentically to day/twilight/night lights!)
  ctx.fillStyle = '#3c3934';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Subtle large-scale soil & terrain color variation
  for (let i = 0; i < 18000; i++) {
    const px = Math.abs((Math.sin(i * 19.71) * 43758.5) % 1) * size;
    const py = Math.abs((Math.sin(i * 67.13) * 43758.5) % 1) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 120, 96, 0.08)' : 'rgba(24, 28, 34, 0.1)';
    ctx.fillRect(px, py, 6, 6);
  }

  // Sabarmati Riverfront dark-emerald greenbelt along South-East edge (bottom-right of photo)
  const forestGrad = ctx.createRadialGradient(
    size * 0.96,
    size * 0.92,
    40,
    size * 0.92,
    size * 0.88,
    size * 0.36
  );
  forestGrad.addColorStop(0, '#142c17');
  forestGrad.addColorStop(0.55, '#1d3a1e');
  forestGrad.addColorStop(1, 'rgba(30, 52, 28, 0)');
  ctx.fillStyle = forestGrad;
  ctx.fillRect(0, 0, size, size);

  // Sabarmati River water strip in the far SE corner
  ctx.save();
  ctx.fillStyle = '#193244';
  ctx.beginPath();
  ctx.moveTo(size * 0.84, size);
  ctx.quadraticCurveTo(size * 0.92, size * 0.88, size, size * 0.78);
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Dense Ahmedabad / Motera neighborhood street grid on the West & North-West side
  ctx.save();
  ctx.fillStyle = '#47433f';
  ctx.fillRect(0, 0, size * 0.34, size);
  ctx.strokeStyle = '#2b2e34';
  ctx.lineWidth = 6;
  for (let i = -4; i <= 22; i++) {
    const x = i * 54;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 210, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * 62);
    ctx.lineTo(size * 0.44, i * 62 - 140);
    ctx.stroke();
  }
  ctx.restore();

  // Grand North-West Interlocking Sandstone Pedestrian Approach Plaza (top-left of stadium in photo)
  ctx.save();
  ctx.fillStyle = '#8b7257';
  ctx.beginPath();
  ctx.moveTo(cx - 420, cy - 520);
  ctx.lineTo(cx - 20, cy - 520);
  ctx.lineTo(cx + 120, cy - 290);
  ctx.lineTo(cx - 280, cy - 110);
  ctx.lineTo(cx - 460, cy - 220);
  ctx.closePath();
  ctx.fill();

  // Interlocking paver tile seams & pedestrian plaza bays
  ctx.strokeStyle = 'rgba(54, 42, 32, 0.35)';
  ctx.lineWidth = 2;
  for (let gx = cx - 450; gx <= cx + 100; gx += 26) {
    ctx.beginPath();
    ctx.moveTo(gx, cy - 520);
    ctx.lineTo(gx, cy - 110);
    ctx.stroke();
  }
  for (let gy = cy - 520; gy <= cy - 110; gy += 26) {
    ctx.beginPath();
    ctx.moveTo(cx - 450, gy);
    ctx.lineTo(cx + 100, gy);
    ctx.stroke();
  }
  ctx.restore();

  // North-East Plaza Apron leading to GCA Indoor Academy
  ctx.save();
  ctx.fillStyle = '#7e6c5b';
  ctx.beginPath();
  ctx.moveTo(cx + 130, cy - 480);
  ctx.lineTo(cx + 380, cy - 480);
  ctx.lineTo(cx + 340, cy - 220);
  ctx.lineTo(cx + 120, cy - 230);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Structured South-East Sandstone Parking Complex (bottom-right of photo!)
  ctx.save();
  ctx.translate(cx + 360, cy + 365);
  ctx.rotate(-0.62);
  ctx.fillStyle = '#92795c';
  ctx.fillRect(-190, -105, 380, 210);
  // Asphalt parking aisles & white bay divider lines
  ctx.fillStyle = '#32363d';
  for (let row = -80; row <= 80; row += 42) {
    ctx.fillRect(-178, row, 356, 14);
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.38)';
    ctx.lineWidth = 1.5;
    for (let bay = -170; bay <= 170; bay += 14) {
      ctx.beginPath();
      ctx.moveTo(bay, row - 12);
      ctx.lineTo(bay, row);
      ctx.moveTo(bay, row + 14);
      ctx.lineTo(bay, row + 26);
      ctx.stroke();
    }
  }
  ctx.restore();

  // South Oval Parking Loop & Forecourt (bottom-center of photo)
  ctx.save();
  ctx.translate(cx + 95, cy + 440);
  ctx.fillStyle = '#8b7359';
  ctx.beginPath();
  ctx.ellipse(0, 0, 148, 86, 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2d323b';
  ctx.lineWidth = 18;
  ctx.stroke();
  ctx.restore();

  // Curved Perimeter Asphalt Ring Road encircling the entire stadium + practice grounds
  ctx.save();
  ctx.strokeStyle = '#252930';
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 326, 336, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Dashed lane markings on stadium ring road
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.36)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([16, 18]);
  ctx.beginPath();
  ctx.ellipse(cx, cy, 326, 336, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Outer Eastern Bypass Arterial Road (curves around the two practice grounds & SE parking)
  ctx.strokeStyle = '#242830';
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(cx + 620, 0);
  ctx.quadraticCurveTo(cx + 680, cy + 60, cx + 530, cy + 440);
  ctx.lineTo(cx + 260, size);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.34)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 16]);
  ctx.beginPath();
  ctx.moveTo(cx + 620, 0);
  ctx.quadraticCurveTo(cx + 680, cy + 60, cx + 530, cy + 440);
  ctx.lineTo(cx + 260, size);
  ctx.stroke();
  ctx.setLineDash([]);

  // Elevated Motera Metro Arterial Highway Corridor (diagonal top-left)
  ctx.strokeStyle = '#2a303a';
  ctx.lineWidth = 42;
  ctx.beginPath();
  ctx.moveTo(0, cy - 350);
  ctx.lineTo(cx - 80, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 20]);
  ctx.beginPath();
  ctx.moveTo(0, cy - 350);
  ctx.lineTo(cx - 80, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Clean paved concentric stadium concourse apron right around the bowl
  const plazaGrad = ctx.createRadialGradient(cx, cy, size * 0.11, cx, cy, size * 0.165);
  plazaGrad.addColorStop(0, '#6a5d4f');
  plazaGrad.addColorStop(0.72, '#5a524a');
  plazaGrad.addColorStop(1, 'rgba(37, 41, 48, 0)');
  ctx.fillStyle = plazaGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.165, 0, Math.PI * 2);
  ctx.fill();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Photorealistic Practice Cricket Ground A (North-East golden sandy/red-clay oval + lush turf center square!)
 */
export function createPracticeGroundATexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Golden-ochre Ahmedabad sandy/clay practice outfield matching the attached aerial photo
  const radGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.5);
  radGrad.addColorStop(0, '#c69e4d');
  radGrad.addColorStop(0.7, '#b58d3e');
  radGrad.addColorStop(1, '#8c6b30');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  // Organic compacted soil & grass-tuft mottling
  for (let i = 0; i < 9000; i++) {
    const px = Math.abs((Math.sin(i * 33.1) * 43758.5) % 1) * size;
    const py = Math.abs((Math.sin(i * 81.7) * 43758.5) % 1) * size;
    const d = Math.hypot(px - cx, py - cy);
    if (d > size * 0.47) continue;
    ctx.fillStyle =
      i % 5 === 0
        ? 'rgba(72, 92, 42, 0.28)'
        : i % 2 === 0
          ? 'rgba(222, 186, 108, 0.16)'
          : 'rgba(92, 68, 32, 0.18)';
    ctx.fillRect(px, py, 6 + (i % 6), 5 + (i % 5));
  }

  // Lush deep-emerald rectangular central turf practice square (exactly like photo!)
  ctx.fillStyle = '#225216';
  ctx.fillRect(cx - 110, cy - 115, 220, 230);
  for (let s = -2; s <= 2; s++) {
    ctx.fillStyle = s % 2 === 0 ? '#2f6b1e' : '#1e4813';
    ctx.fillRect(cx + s * 36 - 18, cy - 115, 36, 230);
  }
  // Practice turf strips
  ctx.fillStyle = '#8b8347';
  for (let p = -1; p <= 1; p++) {
    ctx.fillRect(cx + p * 44 - 7, cy - 92, 14, 184);
  }

  // Concrete perimeter curb
  ctx.strokeStyle = '#736d65';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.485, 0, Math.PI * 2);
  ctx.stroke();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Photorealistic Practice Cricket Ground B (South-East dark-soil & warm ochre conditioning oval!)
 */
export function createPracticeGroundBTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#7d6234';
  ctx.fillRect(0, 0, size, size);

  // Dark rich black-cotton Gujarat topsoil patches + warm ochre edges (matching photo!)
  const patchGrad = ctx.createRadialGradient(cx - 70, cy - 60, 30, cx - 40, cy - 30, size * 0.38);
  patchGrad.addColorStop(0, '#2a2623');
  patchGrad.addColorStop(0.58, '#41382c');
  patchGrad.addColorStop(1, 'rgba(125, 98, 52, 0)');
  ctx.fillStyle = patchGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 8500; i++) {
    const px = Math.abs((Math.sin(i * 47.3) * 43758.5) % 1) * size;
    const py = Math.abs((Math.sin(i * 29.1) * 43758.5) % 1) * size;
    ctx.fillStyle =
      i % 4 === 0
        ? 'rgba(54, 72, 34, 0.22)'
        : i % 2 === 0
          ? 'rgba(176, 134, 66, 0.16)'
          : 'rgba(26, 22, 18, 0.22)';
    ctx.fillRect(px, py, 7, 6);
  }

  ctx.strokeStyle = '#6c665f';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.485, 0, Math.PI * 2);
  ctx.stroke();

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Realistic Indian urban residential / commercial building facade texture (daytime concrete/stucco + warm lit windows)
 */
export function createUrbanFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#a89f93';
  ctx.fillRect(0, 0, w, h);

  // Horizontal floor slab bands & balconies
  const floors = 8;
  const floorH = h / floors;
  for (let f = 0; f < floors; f++) {
    const y = f * floorH;
    ctx.fillStyle = '#8b8277';
    ctx.fillRect(0, y, w, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(0, y + 6, w, 3);

    // Windows across each floor
    const cols = 8;
    const colW = w / cols;
    for (let c = 0; c < cols; c++) {
      const wx = c * colW + 10;
      const wy = y + 16;
      const hash = Math.abs(Math.sin(f * 31.7 + c * 17.3));
      if (hash > 0.68) {
        ctx.fillStyle = '#f8d58c'; // Warm interior light
      } else if (hash > 0.35) {
        ctx.fillStyle = '#2d3748'; // Shaded glass
      } else {
        ctx.fillStyle = '#1f2937'; // Deep recess
      }
      ctx.fillRect(wx, wy, colW - 20, floorH - 26);

      // Subtle window frame sill
      ctx.fillStyle = '#6f675e';
      ctx.fillRect(wx - 2, wy + floorH - 26, colW - 16, 4);
    }
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 1, 1);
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
 * Illuminated Corporate Hospitality Suites & Clubhouse Glass Gallery
 */
export function createHospitalitySuitesTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181e29';
  ctx.fillRect(0, 0, w, h);

  const suiteCount = 14;
  const suiteW = w / suiteCount;
  for (let i = 0; i < suiteCount; i++) {
    const x = i * suiteW + 5;
    const sw = suiteW - 10;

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

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillRect(x + sw * 0.15, 38, sw * 0.22, 6);
    ctx.fillRect(x + sw * 0.62, 38, sw * 0.22, 6);

    ctx.fillStyle = '#0f141d';
    ctx.fillRect(x + sw * 0.34, 34, 3, h - 72);
    ctx.fillRect(x + sw * 0.67, 34, 3, h - 72);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.fillRect(x, h - 54, sw, 3);
  }

  ctx.fillStyle = '#3b4252';
  ctx.fillRect(0, 0, w, 20);
  ctx.fillRect(0, h - 22, w, 22);

  return finalizeColorTexture(canvas, maxAnisotropy, 6, 1);
}

/**
 * Luminous White Tensioned PTFE Canopy Fabric with crisp scalloped bays & structural rib seams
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
  grad.addColorStop(0.38, '#f4f6f9');
  grad.addColorStop(0.82, '#e2e8f0');
  grad.addColorStop(1, '#cfd8e3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const panels = 16;
  const pw = w / panels;
  for (let i = 0; i < panels; i++) {
    // Deep pillow shading across each scalloped fabric bay (matches the aerial photo's crisp white petals!)
    const bayG = ctx.createLinearGradient(i * pw, 0, (i + 1) * pw, 0);
    bayG.addColorStop(0, 'rgba(30, 41, 59, 0.22)');
    bayG.addColorStop(0.22, 'rgba(148, 163, 184, 0.06)');
    bayG.addColorStop(0.5, 'rgba(255, 255, 255, 0.32)');
    bayG.addColorStop(0.78, 'rgba(148, 163, 184, 0.06)');
    bayG.addColorStop(1, 'rgba(30, 41, 59, 0.22)');
    ctx.fillStyle = bayG;
    ctx.fillRect(i * pw, 0, pw, h);

    // Structural radial steel valley seam
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(i * pw, 0);
    ctx.lineTo(i * pw, h);
    ctx.stroke();
  }

  // Concentric tensioning cables
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.24)';
  ctx.lineWidth = 2.5;
  for (let y = 72; y < h; y += 88) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  return finalizeColorTexture(canvas, maxAnisotropy, 3, 1);
}

/**
 * Normal map for tensioned PTFE membrane scalloped fabric bays
 */
export function createPtfeCanopyNormalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = buildNormalMapCanvas(512, 3.2, (x, y, s) => {
    const bayPhase = ((x / s) * 16) % 1;
    const pillow = Math.sin(bayPhase * Math.PI);
    const purlin = Math.abs(Math.sin((y / s) * Math.PI * 5)) < 0.04 ? -0.3 : 0;
    return pillow * 0.85 + purlin;
  });
  return finalizeDataTexture(canvas, maxAnisotropy, 3, 1);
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
 * Architectural cast concrete texture for risers, overhang beams, plazas & soffits
 */
export function createConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#605a52';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const px = Math.abs((Math.sin(i * 19.1) * 43758.5) % 1) * size;
    const py = Math.abs((Math.sin(i * 63.7) * 43758.5) % 1) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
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
 * Normal map for cast architectural concrete panels & paver seams
 */
export function createConcreteNormalMap(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = buildNormalMapCanvas(256, 2.0, (x, y, s) => {
    const seamX = x % 64 < 2 ? -0.55 : 0;
    const seamY = y % 64 < 2 ? -0.55 : 0;
    const speckle = Math.sin(x * 13.7 + y * 29.3) * 0.14;
    return seamX + seamY + speckle;
  });
  return finalizeDataTexture(canvas, maxAnisotropy, 6, 6);
}

/**
 * Iconic South Stand "G C A" gold-on-navy banner texture (visible from aerial view like the photo!)
 */
export function createGcaSignageTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e2c52';
  ctx.fillRect(0, 0, w, h);

  // Crisp gold border trim
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, h - 12, w, 12);

  ctx.font = '800 148px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('G  C  A', w / 2, h / 2 + 6);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Atmospheric Sky Dome equirectangular texture for Night, Golden-Hour Twilight & Daylight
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
    grad.addColorStop(0.0, '#2c6eb5');
    grad.addColorStop(0.28, '#6da9df');
    grad.addColorStop(0.46, '#d6e8f7');
    grad.addColorStop(0.54, '#f8fafc');
    grad.addColorStop(1.0, '#96b4cf');
  } else if (preset === 'twilight') {
    grad.addColorStop(0.0, '#101830');
    grad.addColorStop(0.22, '#273056');
    grad.addColorStop(0.4, '#7a4459');
    grad.addColorStop(0.48, '#df762d');
    grad.addColorStop(0.54, '#f8be5c');
    grad.addColorStop(0.64, '#242231');
    grad.addColorStop(1.0, '#12141e');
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
    for (let i = 0; i < 420; i++) {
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
    cityGlow.addColorStop(0.5, 'rgba(249, 115, 22, 0.18)');
    cityGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = cityGlow;
    ctx.fillRect(0, h * 0.46, w, h * 0.1);
  } else if (preset === 'twilight') {
    const sunGrad = ctx.createRadialGradient(w * 0.25, h * 0.49, 8, w * 0.25, h * 0.49, 190);
    sunGrad.addColorStop(0, 'rgba(255, 249, 220, 0.98)');
    sunGrad.addColorStop(0.35, 'rgba(251, 146, 60, 0.54)');
    sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, h * 0.18, w, h * 0.44);
  } else {
    for (let i = 0; i < 28; i++) {
      const cx = (i * 113) % w;
      const cy = h * (0.16 + (i % 6) * 0.045);
      const rw = 80 + (i % 5) * 52;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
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

/**
 * Deep velvet midnight-black night sky for the Seat View floodlights-off T20 World Cup Drone & Fireworks Show
 */
export function createShowBlackoutSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#010206');
  grad.addColorStop(0.36, '#03060f');
  grad.addColorStop(0.49, '#090e1c');
  grad.addColorStop(0.55, '#12131f');
  grad.addColorStop(0.68, '#05070e');
  grad.addColorStop(1.0, '#020307');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Crisp subtle night stars
  for (let i = 0; i < 360; i++) {
    const x = Math.abs((Math.sin(i * 127.1) * 43758.5) % 1) * w;
    const y = Math.abs((Math.sin(i * 311.7) * 43758.5) % 1) * (h * 0.44);
    const r = i % 9 === 0 ? 1.35 : 0.75;
    ctx.fillStyle = `rgba(226, 232, 240, ${0.14 + (i % 5) * 0.08})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Faint warm Ahmedabad city horizon glow
  const horizonGlow = ctx.createLinearGradient(0, h * 0.47, 0, h * 0.56);
  horizonGlow.addColorStop(0, 'rgba(245, 158, 11, 0)');
  horizonGlow.addColorStop(0.5, 'rgba(217, 119, 6, 0.09)');
  horizonGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, h * 0.47, w, h * 0.09);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}

