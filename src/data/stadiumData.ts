import type { CricketMatch, GateNode, SeatNode, StandInfo } from '../types/stadium';

export const VENUE_NAME = 'Narendra Modi Stadium';
export const VENUE_LOCATION = 'Motera, Ahmedabad, Gujarat';
export const VENUE_CAPACITY = '132,000';

// Oval radius constants (in meters, 1 unit = 1m)
export const STADIUM_GEOMETRY = {
  pitchLength: 20.12,
  pitchWidth: 3.05,
  boundaryRx: 72,
  boundaryRz: 76,
  outfieldRx: 78,
  outfieldRz: 82,
  lowerInnerRx: 81.5,
  lowerInnerRz: 85.5,
  lowerOuterRx: 96.5,
  lowerOuterRz: 100.5,
  lowerStartY: 2.8,
  lowerEndY: 11.4,
  upperInnerRx: 102.5,
  upperInnerRz: 106.5,
  upperOuterRx: 118.5,
  upperOuterRz: 122.5,
  upperStartY: 17.8,
  upperEndY: 28.2,
  roofOuterRx: 126,
  roofOuterRz: 130,
  roofInnerRx: 94,
  roofInnerRz: 98,
  roofHeightY: 41.5,
};

export const CRICKET_MATCHES: CricketMatch[] = [
  {
    id: 'ind-aus-t20',
    title: 'India vs Australia · 5th T20I',
    shortTitle: 'IND vs AUS · T20I',
    format: 'T20I',
    teams: ['India', 'Australia'],
    dateLabel: 'Sun, 14 Dec 2026',
    startTime: '7:00 PM IST',
    defaultLighting: 'floodlights',
    priceMultiplier: 1.0,
    occupancySeed: 4201,
  },
  {
    id: 'gt-mi-ipl',
    title: 'Gujarat Titans vs Mumbai Indians',
    shortTitle: 'GT vs MI · Clash',
    format: 'IPL',
    teams: ['Gujarat Titans', 'Mumbai Indians'],
    dateLabel: 'Sat, 18 Apr 2027',
    startTime: '7:30 PM IST',
    defaultLighting: 'floodlights',
    priceMultiplier: 1.15,
    occupancySeed: 7789,
  },
  {
    id: 'ind-eng-test',
    title: 'India vs England · Pink-Ball Test',
    shortTitle: 'IND vs ENG · Test',
    format: 'Day-Night Test',
    teams: ['India', 'England'],
    dateLabel: 'Thu, 24 Feb 2027',
    startTime: '2:00 PM IST',
    defaultLighting: 'twilight',
    priceMultiplier: 0.78,
    occupancySeed: 1903,
  },
];

const LOWER_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'K'];
const UPPER_ROWS = ['L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'U', 'V'];

// 12 authentic stands around the 360-degree Motera oval
// Note: Three.js coordinate convention used here:
//   x = Rx * cos(theta), z = Rz * sin(theta)
//   North (-Z) is -90 deg, East (+X) is 0 deg, South (+Z) is +90 deg, West (-X) is 180 deg.
export const STADIUM_STANDS: StandInfo[] = [
  {
    id: 'NORTH-L',
    name: 'North Stand Lower · Block A',
    shortName: 'North Block A',
    blockCode: 'BLK-A',
    wing: 'North',
    tier: 'Lower Bowl',
    level: 1,
    angleStartDeg: -116,
    angleEndDeg: -64,
    centerAngleDeg: -90,
    basePriceInr: 3600,
    rowPriceStepInr: 140,
    accentHex: '#38BDF8',
    vantageSummary: 'Directly behind the bowler’s arm looking straight down the 22-yard wicket.',
    sightlineTag: 'Straight Pitch Axis',
    nearestGateId: 'GATE-1',
    shadeScore: 0.55,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: LOWER_ROWS,
  },
  {
    id: 'NORTH-U',
    name: 'North Stand Upper · Block B',
    shortName: 'North Block B',
    blockCode: 'BLK-B',
    wing: 'North',
    tier: 'Upper Bowl',
    level: 2,
    angleStartDeg: -116,
    angleEndDeg: -64,
    centerAngleDeg: -90,
    basePriceInr: 1650,
    rowPriceStepInr: 70,
    accentHex: '#0EA5E9',
    vantageSummary: 'High-angle straight tactical view of seam movement, swing, and field placements.',
    sightlineTag: 'Elevated Bowler End',
    nearestGateId: 'GATE-1',
    shadeScore: 0.92,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: UPPER_ROWS,
  },
  {
    id: 'ADANI-NE',
    name: 'Adani Pavilion East · Block C',
    shortName: 'Adani Club C',
    blockCode: 'BLK-C',
    wing: 'North-East',
    tier: 'Club Pavilion',
    level: 1,
    angleStartDeg: -56,
    angleEndDeg: -4,
    centerAngleDeg: -30,
    basePriceInr: 6200,
    rowPriceStepInr: 220,
    accentHex: '#F59E0B',
    vantageSummary: 'Premium East club seating overlooking point, gully, and deep third-man boundary.',
    sightlineTag: 'Point & Cover Club',
    nearestGateId: 'GATE-2',
    shadeScore: 0.72,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: LOWER_ROWS,
  },
  {
    id: 'NE-U',
    name: 'North-East Upper · Block D',
    shortName: 'North-East D',
    blockCode: 'BLK-D',
    wing: 'North-East',
    tier: 'Upper Bowl',
    level: 2,
    angleStartDeg: -56,
    angleEndDeg: -4,
    centerAngleDeg: -30,
    basePriceInr: 1850,
    rowPriceStepInr: 65,
    accentHex: '#14B8A6',
    vantageSummary: 'Sweeping panoramic view across the off-side ring and stadium LED floodlight canopy.',
    sightlineTag: 'Off-Side Panorama',
    nearestGateId: 'GATE-2',
    shadeScore: 0.94,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: UPPER_ROWS,
  },
  {
    id: 'ADANI-SE',
    name: 'Adani Pavilion Lounge · Block E',
    shortName: 'Adani Lounge E',
    blockCode: 'BLK-E',
    wing: 'South-East',
    tier: 'Club Pavilion',
    level: 1,
    angleStartDeg: 4,
    angleEndDeg: 56,
    centerAngleDeg: 30,
    basePriceInr: 5800,
    rowPriceStepInr: 200,
    accentHex: '#F59E0B',
    vantageSummary: 'Close-up mid-wicket and cow-corner zone where maximum sixes land during death overs.',
    sightlineTag: 'Six-Hitting Zone',
    nearestGateId: 'GATE-3',
    shadeScore: 0.68,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: LOWER_ROWS,
  },
  {
    id: 'SE-U',
    name: 'South-East Upper · Block F',
    shortName: 'South-East F',
    blockCode: 'BLK-F',
    wing: 'South-East',
    tier: 'Upper Bowl',
    level: 2,
    angleStartDeg: 4,
    angleEndDeg: 56,
    centerAngleDeg: 30,
    basePriceInr: 1750,
    rowPriceStepInr: 65,
    accentHex: '#10B981',
    vantageSummary: 'Budget-friendly shaded upper deck with full 360° stadium atmosphere and scoreboard view.',
    sightlineTag: 'Mid-Wicket Deck',
    nearestGateId: 'GATE-3',
    shadeScore: 0.93,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: UPPER_ROWS,
  },
  {
    id: 'SOUTH-L',
    name: 'South Pavilion Lower · Block J',
    shortName: 'South Block J',
    blockCode: 'BLK-J',
    wing: 'South',
    tier: 'Lower Bowl',
    level: 1,
    angleStartDeg: 64,
    angleEndDeg: 116,
    centerAngleDeg: 90,
    basePriceInr: 4100,
    rowPriceStepInr: 160,
    accentHex: '#38BDF8',
    vantageSummary: 'Classic straight pavilion end next to the team dugouts and players’ walkout tunnel.',
    sightlineTag: 'Dugout & Straight',
    nearestGateId: 'GATE-4',
    shadeScore: 0.58,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: LOWER_ROWS,
  },
  {
    id: 'SOUTH-U',
    name: 'South Pavilion Upper · Block K',
    shortName: 'South Block K',
    blockCode: 'BLK-K',
    wing: 'South',
    tier: 'Upper Bowl',
    level: 2,
    angleStartDeg: 64,
    angleEndDeg: 116,
    centerAngleDeg: 90,
    basePriceInr: 1900,
    rowPriceStepInr: 75,
    accentHex: '#0EA5E9',
    vantageSummary: 'TV-style broadcast sightline directly behind the wicketkeeper looking up the pitch.',
    sightlineTag: 'Broadcast Axis',
    nearestGateId: 'GATE-4',
    shadeScore: 0.95,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: UPPER_ROWS,
  },
  {
    id: 'RELIANCE-SW',
    name: 'Reliance Pavilion VIP · Block L',
    shortName: 'Reliance VIP L',
    blockCode: 'BLK-L',
    wing: 'South-West',
    tier: 'VIP Pavilion',
    level: 1,
    angleStartDeg: 124,
    angleEndDeg: 176,
    centerAngleDeg: 150,
    basePriceInr: 8200,
    rowPriceStepInr: 260,
    accentHex: '#FB923C',
    vantageSummary: 'Cushioned VIP pavilion with evening sunset shade, square-leg closeness, and hospitality access.',
    sightlineTag: 'VIP Square-Leg',
    nearestGateId: 'GATE-5',
    shadeScore: 0.84,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: LOWER_ROWS,
  },
  {
    id: 'SW-U',
    name: 'South-West Upper · Block M',
    shortName: 'South-West M',
    blockCode: 'BLK-M',
    wing: 'South-West',
    tier: 'Upper Bowl',
    level: 2,
    angleStartDeg: 124,
    angleEndDeg: 176,
    centerAngleDeg: 150,
    basePriceInr: 2050,
    rowPriceStepInr: 70,
    accentHex: '#14B8A6',
    vantageSummary: 'Cool western breeze & early twilight shade with unobstructed deep fine-leg panorama.',
    sightlineTag: 'Shaded Leg-Side',
    nearestGateId: 'GATE-5',
    shadeScore: 0.96,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: UPPER_ROWS,
  },
  {
    id: 'RELIANCE-NW',
    name: 'Reliance President Box · Block N',
    shortName: 'President Box N',
    blockCode: 'BLK-N',
    wing: 'North-West',
    tier: 'VIP Pavilion',
    level: 1,
    angleStartDeg: -176,
    angleEndDeg: -124,
    centerAngleDeg: -150,
    basePriceInr: 9200,
    rowPriceStepInr: 300,
    accentHex: '#FB923C',
    vantageSummary: 'Signature Western Pavilion facing away from setting sun with commanding extra-cover sightlines.',
    sightlineTag: 'Presidential Deck',
    nearestGateId: 'GATE-6',
    shadeScore: 0.88,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: LOWER_ROWS,
  },
  {
    id: 'NW-U',
    name: 'North-West Upper · Block P',
    shortName: 'North-West P',
    blockCode: 'BLK-P',
    wing: 'North-West',
    tier: 'Upper Bowl',
    level: 2,
    angleStartDeg: -176,
    angleEndDeg: -124,
    centerAngleDeg: -150,
    basePriceInr: 2150,
    rowPriceStepInr: 75,
    accentHex: '#10B981',
    vantageSummary: 'Zero sun glare for afternoon starts and crisp angle over the batter’s driving arc.',
    sightlineTag: 'Glare-Free Upper',
    nearestGateId: 'GATE-6',
    shadeScore: 0.97,
    rows: 10,
    seatsPerRow: 20,
    rowLabels: UPPER_ROWS,
  },
];

export const STAND_MAP: Record<string, StandInfo> = Object.fromEntries(
  STADIUM_STANDS.map((s) => [s.id, s])
);

// Real Motera entry gates & concourse graph nodes for Dijkstra shortest-path routing
export const STADIUM_GATES: GateNode[] = [
  {
    id: 'GATE-1',
    name: 'Gate 1 · Motera Metro Plaza',
    landmark: 'Direct skywalk from Motera Stadium Metro Station (North)',
    position: { x: 0, y: 0, z: -152 },
  },
  {
    id: 'GATE-2',
    name: 'Gate 2 · Sabarmati Riverfront East',
    landmark: 'Adani Club & East Parking Approach',
    position: { x: 130, y: 0, z: -78 },
  },
  {
    id: 'GATE-3',
    name: 'Gate 3 · Visat Highway South-East',
    landmark: 'East Shuttle Drop & Concourse Ramp C',
    position: { x: 130, y: 0, z: 78 },
  },
  {
    id: 'GATE-4',
    name: 'Gate 4 · Sardar Patel Enclave South',
    landmark: 'Main South Boulevard & Players Arrival Zone',
    position: { x: 0, y: 0, z: 152 },
  },
  {
    id: 'GATE-5',
    name: 'Gate 5 · Reliance VIP West',
    landmark: 'West Hospitality Valet & Elevator Bank',
    position: { x: -130, y: 0, z: 78 },
  },
  {
    id: 'GATE-6',
    name: 'Gate 6 · Koteshwar Plaza North-West',
    landmark: 'Presidential Wing & West Concourse Skybridge',
    position: { x: -130, y: 0, z: -78 },
  },
];

// Deterministic PRNG for consistent initial sold seats per match
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateStadiumSeats(match: CricketMatch): SeatNode[] {
  const rand = mulberry32(match.occupancySeed);
  const seats: SeatNode[] = [];
  let instanceIndex = 0;

  for (const stand of STADIUM_STANDS) {
    const isLower = stand.level === 1;
    const innerRx = isLower ? STADIUM_GEOMETRY.lowerInnerRx : STADIUM_GEOMETRY.upperInnerRx;
    const innerRz = isLower ? STADIUM_GEOMETRY.lowerInnerRz : STADIUM_GEOMETRY.upperInnerRz;
    const outerRx = isLower ? STADIUM_GEOMETRY.lowerOuterRx : STADIUM_GEOMETRY.upperOuterRx;
    const outerRz = isLower ? STADIUM_GEOMETRY.lowerOuterRz : STADIUM_GEOMETRY.upperOuterRz;
    const startY = isLower ? STADIUM_GEOMETRY.lowerStartY : STADIUM_GEOMETRY.upperStartY;
    const endY = isLower ? STADIUM_GEOMETRY.lowerEndY : STADIUM_GEOMETRY.upperEndY;

    const startRad = (stand.angleStartDeg * Math.PI) / 180;
    const endRad = (stand.angleEndDeg * Math.PI) / 180;

    for (let r = 0; r < stand.rows; r++) {
      const rowT = stand.rows > 1 ? r / (stand.rows - 1) : 0;
      const rx = innerRx + (outerRx - innerRx) * rowT;
      const rz = innerRz + (outerRz - innerRz) * rowT;
      const y = startY + (endY - startY) * rowT;

      // Front rows cost slightly more than back rows within each tier
      const rawPrice =
        (stand.basePriceInr + (stand.rows - 1 - r) * stand.rowPriceStepInr) *
        match.priceMultiplier;
      const priceInr = Math.round(rawPrice / 50) * 50;

      // Back rows have higher canopy shade coverage
      const shadeFactor = Math.min(1, stand.shadeScore * (0.78 + rowT * 0.25));

      for (let c = 0; c < stand.seatsPerRow; c++) {
        const colT = stand.seatsPerRow > 1 ? (c + 0.5) / stand.seatsPerRow : 0.5;
        const theta = startRad + (endRad - startRad) * colT;

        const x = rx * Math.cos(theta);
        const z = rz * Math.sin(theta);

        const dist = Math.hypot(x, z);
        // Pitch runs along Z axis; |sin(theta)| = 1 means straight down the pitch!
        const pitchAxisAlignment = Math.abs(Math.sin(theta));

        // Realistic seated eye-level position (+1.18m above seat riser, nudged slightly inward toward pitch)
        const dirToCenterX = -x / dist;
        const dirToCenterZ = -z / dist;
        const eyePosition = {
          x: x + dirToCenterX * 0.45,
          y: y + 1.25,
          z: z + dirToCenterZ * 0.45,
        };

        // Natural look target on the 22-yard cricket pitch
        const lookTarget = {
          x: 0,
          y: 0.9,
          z: 0,
        };

        // View quality score (0..100) combining closeness, pitch alignment, elevation sweet-spot, and shade
        const distScore = Math.max(0, 1 - (dist - 80) / 55); // closer is higher
        const elevSweetSpot = 1 - Math.abs(y - 13.5) / 22; // sweet spot around rows 6-10 lower / front upper
        const centerSeatBonus = 1 - Math.abs(colT - 0.5) * 0.5;
        const viewQualityScore = Math.round(
          Math.min(
            99,
            Math.max(
              58,
              (distScore * 0.34 +
                pitchAxisAlignment * 0.28 +
                elevSweetSpot * 0.22 +
                shadeFactor * 0.08 +
                centerSeatBonus * 0.08) *
                100
            )
          )
        );

        // Realistic clustered occupancy (~36% booked, slightly denser in front-center rows)
        const clusterBias =
          (r < 4 ? 0.12 : 0) + (colT > 0.25 && colT < 0.75 ? 0.08 : 0) + (isLower ? 0.06 : -0.04);
        const isBooked = rand() < 0.30 + clusterBias;

        const rowLabel = stand.rowLabels[r];
        const seatNumber = c + 1;

        seats.push({
          id: `${stand.id}-${rowLabel}-${String(seatNumber).padStart(2, '0')}`,
          instanceIndex,
          standId: stand.id,
          blockCode: stand.blockCode,
          rowIndex: r,
          rowLabel,
          seatNumber,
          position: { x, y, z },
          eyePosition,
          lookTarget,
          azimuthRad: theta,
          distanceToPitchM: Math.round(dist * 10) / 10,
          elevationM: Math.round(y * 10) / 10,
          pitchAxisAlignment: Math.round(pitchAxisAlignment * 100) / 100,
          priceInr,
          status: isBooked ? 'booked' : 'available',
          shadeFactor: Math.round(shadeFactor * 100) / 100,
          viewQualityScore,
        });

        instanceIndex++;
      }
    }
  }

  return seats;
}
