export type CameraMode = 'arrival' | 'player-pov' | 'overview' | 'stand' | 'seat-view';

export type LightingPreset = 'floodlights' | 'twilight' | 'daylight';

export type StandTier = 'Lower Bowl' | 'Upper Bowl' | 'Club Pavilion' | 'VIP Pavilion';

export type SeatStatus = 'available' | 'booked' | 'selected';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface StandInfo {
  id: string;
  name: string;
  shortName: string;
  blockCode: string;
  wing: 'North' | 'North-East' | 'South-East' | 'South' | 'South-West' | 'North-West';
  tier: StandTier;
  level: 1 | 2;
  angleStartDeg: number;
  angleEndDeg: number;
  centerAngleDeg: number;
  basePriceInr: number;
  rowPriceStepInr: number;
  accentHex: string;
  vantageSummary: string;
  sightlineTag: string;
  nearestGateId: string;
  shadeScore: number; // 0 to 1
  rows: number;
  seatsPerRow: number;
  rowLabels: string[];
}

export interface SeatNode {
  id: string; // e.g., "NORTH-L-A-08"
  instanceIndex: number; // index in InstancedMesh
  standId: string;
  blockCode: string;
  rowIndex: number; // 0-based (0 = frontmost)
  rowLabel: string; // e.g., "A", "B"...
  seatNumber: number; // 1-based (1..20)
  position: Vec3;
  eyePosition: Vec3; // exact 1st-person camera eye height
  lookTarget: Vec3; // pitch focus target from this seat
  azimuthRad: number;
  distanceToPitchM: number;
  elevationM: number;
  pitchAxisAlignment: number; // 0..1 (1 = straight down pitch, 0.5 = square)
  priceInr: number;
  status: SeatStatus;
  shadeFactor: number; // 0..1
  viewQualityScore: number; // 0..100 computed score
}

export interface CricketMatch {
  id: string;
  title: string;
  shortTitle: string;
  format: 'T20I' | 'IPL' | 'Day-Night Test';
  teams: [string, string];
  dateLabel: string;
  startTime: string;
  defaultLighting: LightingPreset;
  priceMultiplier: number;
  occupancySeed: number;
}

export interface GateNode {
  id: string;
  name: string;
  landmark: string;
  position: Vec3;
}

export interface GateRouteResult {
  gateId: string;
  gateName: string;
  landmark: string;
  pathNodes: string[];
  totalDistanceM: number;
  estimatedWalkMin: number;
  algorithm: string;
  runtimeMs: number;
}

export interface ScoredSeatResult {
  seat: SeatNode;
  costScore: number;
  matchReason: string;
}

export interface ContiguousGroupResult {
  standId: string;
  standName: string;
  rowLabel: string;
  seats: SeatNode[];
  totalPriceInr: number;
  averageViewScore: number;
  windowScore: number;
  runtimeMs: number;
}

export interface DsaOperationLog {
  id: string;
  timestamp: string;
  algorithm: string;
  complexity: string;
  summary: string;
  runtimeMs: number;
  nodesInspected: number;
}

export interface BookedTicket {
  bookingId: string;
  matchId: string;
  matchTitle: string;
  matchDate: string;
  venue: string;
  holderName: string;
  holderEmail: string;
  holderPhone: string;
  standId: string;
  standName: string;
  blockCode: string;
  tier: StandTier;
  seats: {
    id: string;
    rowLabel: string;
    seatNumber: number;
    priceInr: number;
  }[];
  totalPaidInr: number;
  entryGate: GateRouteResult;
  issuedAtIso: string;
  qrPayload: string;
  qrDataUrl: string;
  signatureHash: string;
}
