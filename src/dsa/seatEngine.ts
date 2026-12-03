import { STADIUM_GATES, STADIUM_STANDS, STAND_MAP } from '../data/stadiumData';
import type {
  ContiguousGroupResult,
  DsaOperationLog,
  GateRouteResult,
  ScoredSeatResult,
  SeatNode,
  StandInfo,
} from '../types/stadium';

// ============================================================================
// 1. BINARY MIN-HEAP PRIORITY QUEUE — O(log N) push/pop, O(N log K) Best Seats
// ============================================================================
export class BinaryMinHeap<T> {
  private items: { priority: number; value: T }[] = [];

  get size(): number {
    return this.items.length;
  }

  push(value: T, priority: number): void {
    this.items.push({ value, priority });
    this.bubbleUp(this.items.length - 1);
  }

  pop(): { priority: number; value: T } | undefined {
    if (this.items.length === 0) return undefined;
    const min = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      this.sinkDown(0);
    }
    return min;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (this.items[idx].priority >= this.items[parent].priority) break;
      const tmp = this.items[idx];
      this.items[idx] = this.items[parent];
      this.items[parent] = tmp;
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const n = this.items.length;
    while (true) {
      let smallest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;

      if (left < n && this.items[left].priority < this.items[smallest].priority) {
        smallest = left;
      }
      if (right < n && this.items[right].priority < this.items[smallest].priority) {
        smallest = right;
      }
      if (smallest === idx) break;
      const tmp = this.items[idx];
      this.items[idx] = this.items[smallest];
      this.items[smallest] = tmp;
      idx = smallest;
    }
  }
}

// ============================================================================
// 2. PREFIX TRIE — O(L) Autocomplete across Stands, Blocks, Wings & Sightlines
// ============================================================================
interface TrieNode {
  children: Map<string, TrieNode>;
  standIds: Set<string>;
}

export class StandPrefixTrie {
  private root: TrieNode = { children: new Map(), standIds: new Set() };

  constructor(stands: StandInfo[]) {
    for (const stand of stands) {
      const tokens = [
        stand.name,
        stand.shortName,
        stand.blockCode,
        stand.wing,
        stand.tier,
        stand.sightlineTag,
        ...stand.name.split(/[\s·-]+/),
        ...stand.sightlineTag.split(/[\s&]+/),
      ];
      for (const token of tokens) {
        const clean = token.trim().toLowerCase();
        if (clean.length > 0) {
          this.insert(clean, stand.id);
        }
      }
    }
  }

  private insert(word: string, standId: string): void {
    let curr = this.root;
    curr.standIds.add(standId);
    for (const ch of word) {
      if (!curr.children.has(ch)) {
        curr.children.set(ch, { children: new Map(), standIds: new Set() });
      }
      curr = curr.children.get(ch)!;
      curr.standIds.add(standId);
    }
  }

  searchPrefix(query: string): { stands: StandInfo[]; nodesVisited: number; runtimeMs: number } {
    const t0 = performance.now();
    const clean = query.trim().toLowerCase();
    if (!clean) {
      return {
        stands: STADIUM_STANDS,
        nodesVisited: 1,
        runtimeMs: Number((performance.now() - t0).toFixed(3)),
      };
    }

    let curr: TrieNode | undefined = this.root;
    let visited = 1;
    for (const ch of clean) {
      curr = curr.children.get(ch);
      visited++;
      if (!curr) {
        return {
          stands: [],
          nodesVisited: visited,
          runtimeMs: Number((performance.now() - t0).toFixed(3)),
        };
      }
    }

    const stands = Array.from(curr.standIds)
      .map((id) => STAND_MAP[id])
      .filter(Boolean);

    return {
      stands,
      nodesVisited: visited,
      runtimeMs: Number((performance.now() - t0).toFixed(3)),
    };
  }
}

// ============================================================================
// 3. WEIGHTED CONCOURSE GRAPH + DIJKSTRA SHORTEST PATH — Gate to Stand Routing
// ============================================================================
interface GraphEdge {
  to: string;
  weightM: number;
}

export class StadiumGateGraph {
  private adj = new Map<string, GraphEdge[]>();
  private labels = new Map<string, string>();

  constructor() {
    // Gate nodes
    for (const g of STADIUM_GATES) {
      this.labels.set(g.id, g.name.split('·')[0].trim());
    }

    // Ring concourse plazas (6 outer concourse hubs + 6 upper ramp lobbies)
    const hubs = [
      ['CONC-N', 'North Concourse Plaza'],
      ['CONC-NE', 'East Adani Plaza'],
      ['CONC-SE', 'South-East Concourse'],
      ['CONC-S', 'South Pavilion Promenade'],
      ['CONC-SW', 'West Reliance Concourse'],
      ['CONC-NW', 'North-West Skybridge'],
    ] as const;

    for (const [id, label] of hubs) {
      this.labels.set(id, label);
    }

    // Connect Gates to their primary Concourse Plazas
    this.addUndirected('GATE-1', 'CONC-N', 65);
    this.addUndirected('GATE-2', 'CONC-NE', 70);
    this.addUndirected('GATE-3', 'CONC-SE', 72);
    this.addUndirected('GATE-4', 'CONC-S', 68);
    this.addUndirected('GATE-5', 'CONC-SW', 64);
    this.addUndirected('GATE-6', 'CONC-NW', 66);

    // Connect perimeter concourse ring (110m arc between neighboring sectors)
    const ringOrder = ['CONC-N', 'CONC-NE', 'CONC-SE', 'CONC-S', 'CONC-SW', 'CONC-NW'];
    for (let i = 0; i < ringOrder.length; i++) {
      const a = ringOrder[i];
      const b = ringOrder[(i + 1) % ringOrder.length];
      this.addUndirected(a, b, 115);
    }

    // Connect Concourse Plazas to Lower & Upper stands (upper includes escalator/ramp vertical run)
    const wingToHub: Record<StandInfo['wing'], string> = {
      North: 'CONC-N',
      'North-East': 'CONC-NE',
      'South-East': 'CONC-SE',
      South: 'CONC-S',
      'South-West': 'CONC-SW',
      'North-West': 'CONC-NW',
    };

    for (const stand of STADIUM_STANDS) {
      this.labels.set(stand.id, stand.shortName);
      const hub = wingToHub[stand.wing];
      if (stand.level === 1) {
        this.addUndirected(hub, stand.id, 42);
      } else {
        const rampId = `RAMP-${stand.id}`;
        this.labels.set(rampId, `Upper Escalator ${stand.blockCode}`);
        this.addUndirected(hub, rampId, 48);
        this.addUndirected(rampId, stand.id, 55);
      }
    }
  }

  private addUndirected(u: string, v: string, weightM: number): void {
    if (!this.adj.has(u)) this.adj.set(u, []);
    if (!this.adj.has(v)) this.adj.set(v, []);
    this.adj.get(u)!.push({ to: v, weightM });
    this.adj.get(v)!.push({ to: u, weightM });
  }

  findOptimalGateRoute(standId: string, rowIndex = 0): GateRouteResult {
    const t0 = performance.now();
    // Run multi-source Dijkstra starting from all 6 stadium gates simultaneously
    const dist = new Map<string, number>();
    const prev = new Map<string, string | null>();
    const originGate = new Map<string, string>();
    const pq = new BinaryMinHeap<string>();

    for (const node of this.adj.keys()) {
      dist.set(node, Infinity);
    }

    for (const gate of STADIUM_GATES) {
      dist.set(gate.id, 0);
      prev.set(gate.id, null);
      originGate.set(gate.id, gate.id);
      pq.push(gate.id, 0);
    }

    while (pq.size > 0) {
      const curr = pq.pop()!;
      const u = curr.value;
      if (curr.priority > (dist.get(u) ?? Infinity)) continue;
      if (u === standId) break;

      const neighbors = this.adj.get(u) ?? [];
      for (const edge of neighbors) {
        const alt = curr.priority + edge.weightM;
        if (alt < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, alt);
          prev.set(edge.to, u);
          originGate.set(edge.to, originGate.get(u)!);
          pq.push(edge.to, alt);
        }
      }
    }

    const bestGateId = originGate.get(standId) ?? 'GATE-1';
    const gateObj = STADIUM_GATES.find((g) => g.id === bestGateId) ?? STADIUM_GATES[0];
    const aisleExtraM = Math.round(rowIndex * 2.4);
    const totalDistanceM = Math.round((dist.get(standId) ?? 120) + aisleExtraM);

    // Reconstruct path
    const pathIds: string[] = [];
    let cur: string | null | undefined = standId;
    while (cur) {
      pathIds.push(this.labels.get(cur) ?? cur);
      cur = prev.get(cur);
    }
    pathIds.reverse();

    const runtimeMs = Number((performance.now() - t0).toFixed(3));
    return {
      gateId: gateObj.id,
      gateName: gateObj.name,
      landmark: gateObj.landmark,
      pathNodes: pathIds,
      totalDistanceM,
      estimatedWalkMin: Math.max(2, Math.round(totalDistanceM / 62)),
      algorithm: 'Multi-Source Dijkstra Shortest Path · O((V+E) log V)',
      runtimeMs,
    };
  }
}

// ============================================================================
// 4. SEAT OPTIMIZATION ENGINE (HashMap + Min-Heap + Sliding Window + Trie)
// ============================================================================
export interface SeatOptimizationCriteria {
  maxBudgetInr: number;
  preferPitchAxis: boolean; // Prioritize straight behind bowler/keeper
  preferShade: boolean;
  standFilterId?: string | null;
  topK?: number;
}

export function findTopOptimalSeatsMinHeap(
  seats: SeatNode[],
  criteria: SeatOptimizationCriteria
): { results: ScoredSeatResult[]; log: DsaOperationLog } {
  const t0 = performance.now();
  const heap = new BinaryMinHeap<ScoredSeatResult>();
  const topK = criteria.topK ?? 6;
  let inspected = 0;

  for (const seat of seats) {
    if (seat.status !== 'available') continue;
    if (criteria.standFilterId && seat.standId !== criteria.standFilterId) continue;
    if (seat.priceInr > criteria.maxBudgetInr) continue;
    inspected++;

    // Lower cost = better seat for Min-Heap extraction
    const normDist = (seat.distanceToPitchM - 80) / 48; // 0..1
    const normPrice = seat.priceInr / Math.max(criteria.maxBudgetInr, 1000);
    const pitchPenalty = criteria.preferPitchAxis
      ? (1 - seat.pitchAxisAlignment) * 1.45
      : (1 - seat.pitchAxisAlignment) * 0.4;
    const shadePenalty = criteria.preferShade ? (1 - seat.shadeFactor) * 1.15 : (1 - seat.shadeFactor) * 0.2;
    const rowBalancePenalty = Math.abs(seat.rowIndex - 3.5) * 0.04;
    const centerSeatPenalty = Math.abs(seat.seatNumber - 10.5) * 0.025;

    const costScore = Number(
      (
        normDist * 0.75 +
        normPrice * 0.55 +
        pitchPenalty +
        shadePenalty +
        rowBalancePenalty +
        centerSeatPenalty
      ).toFixed(3)
    );

    const reasons: string[] = [];
    if (seat.pitchAxisAlignment >= 0.88) reasons.push('Straight pitch sightline');
    if (seat.shadeFactor >= 0.85) reasons.push('High roof canopy shade');
    if (seat.distanceToPitchM <= 90) reasons.push('Close boundary proximity');
    if (seat.viewQualityScore >= 85) reasons.push(`View score ${seat.viewQualityScore}/100`);
    if (reasons.length === 0) reasons.push('Balanced value & elevation');

    heap.push(
      {
        seat,
        costScore,
        matchReason: reasons.slice(0, 2).join(' · '),
      },
      costScore
    );
  }

  const results: ScoredSeatResult[] = [];
  const usedStandRows = new Set<string>();

  // Extract top K diverse optimal seats from the Min-Heap
  while (heap.size > 0 && results.length < topK) {
    const popped = heap.pop()!;
    const key = `${popped.value.seat.standId}-${popped.value.seat.rowLabel}`;
    // Encourage variety across rows unless stand is heavily filtered
    if (usedStandRows.has(key) && heap.size > topK * 2) continue;
    usedStandRows.add(key);
    results.push(popped.value);
  }

  const runtimeMs = Number((performance.now() - t0).toFixed(3));
  return {
    results,
    log: {
      id: `op-${Date.now()}-heap`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      algorithm: 'Binary Min-Heap Priority Queue',
      complexity: 'O(N log N) build · O(K log N) extract',
      summary: `Ranked ${inspected} available seats under ₹${criteria.maxBudgetInr.toLocaleString('en-IN')}; extracted top ${results.length}.`,
      runtimeMs,
      nodesInspected: inspected,
    },
  };
}

// ============================================================================
// 5. SLIDING WINDOW CONTIGUOUS GROUP FINDER — O(R * C) Adjacent Seat Blocks
// ============================================================================
export function findBestContiguousGroup(
  seats: SeatNode[],
  groupSize: number,
  maxPerSeatInr: number,
  standFilterId?: string | null
): { best: ContiguousGroupResult | null; alternatives: ContiguousGroupResult[]; log: DsaOperationLog } {
  const t0 = performance.now();
  const clampedSize = Math.max(2, Math.min(6, groupSize));

  // Bucket seats by standId -> rowIndex (O(N))
  const rowBuckets = new Map<string, SeatNode[]>();
  for (const s of seats) {
    if (standFilterId && s.standId !== standFilterId) continue;
    const key = `${s.standId}::${s.rowIndex}`;
    let arr = rowBuckets.get(key);
    if (!arr) {
      arr = [];
      rowBuckets.set(key, arr);
    }
    arr.push(s);
  }

  const candidates: ContiguousGroupResult[] = [];
  let inspected = 0;

  for (const [, rowSeats] of rowBuckets) {
    // Ensure sorted by seatNumber ascending
    rowSeats.sort((a, b) => a.seatNumber - b.seatNumber);
    const n = rowSeats.length;
    if (n < clampedSize) continue;

    // Sliding window of exact size `clampedSize`
    let availableCount = 0;
    let sumView = 0;
    let sumPrice = 0;

    for (let i = 0; i < n; i++) {
      inspected++;
      const enter = rowSeats[i];
      const enterValid = enter.status === 'available' && enter.priceInr <= maxPerSeatInr;
      if (enterValid) {
        availableCount++;
        sumView += enter.viewQualityScore;
        sumPrice += enter.priceInr;
      }

      if (i >= clampedSize) {
        const exit = rowSeats[i - clampedSize];
        const exitValid = exit.status === 'available' && exit.priceInr <= maxPerSeatInr;
        if (exitValid) {
          availableCount--;
          sumView -= exit.viewQualityScore;
          sumPrice -= exit.priceInr;
        }
      }

      if (i >= clampedSize - 1 && availableCount === clampedSize) {
        const startIdx = i - clampedSize + 1;
        const windowSeats = rowSeats.slice(startIdx, i + 1);
        const avgView = sumView / clampedSize;
        const centerSeatPos = (startIdx + i) / 2;
        const centerBonus = 1 - Math.abs(centerSeatPos - (n - 1) / 2) / (n / 2);
        const windowScore = avgView * 0.78 + centerBonus * 14 - (sumPrice / clampedSize) * 0.0012;
        const stand = STAND_MAP[windowSeats[0].standId];

        candidates.push({
          standId: windowSeats[0].standId,
          standName: stand?.name ?? windowSeats[0].standId,
          rowLabel: windowSeats[0].rowLabel,
          seats: windowSeats,
          totalPriceInr: sumPrice,
          averageViewScore: Math.round(avgView),
          windowScore: Number(windowScore.toFixed(2)),
          runtimeMs: 0,
        });
      }
    }
  }

  candidates.sort((a, b) => b.windowScore - a.windowScore);

  // Deduplicate by stand+row so alternatives show distinct options
  const unique: ContiguousGroupResult[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    const key = `${c.standId}-${c.rowLabel}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
    if (unique.length >= 4) break;
  }

  const runtimeMs = Number((performance.now() - t0).toFixed(3));
  for (const item of unique) item.runtimeMs = runtimeMs;

  return {
    best: unique[0] ?? null,
    alternatives: unique.slice(1),
    log: {
      id: `op-${Date.now()}-window`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      algorithm: 'Sliding Window Contiguous Block',
      complexity: 'O(R × C) linear row sweep',
      summary:
        unique.length > 0
          ? `Found ${candidates.length} adjacent ${clampedSize}-seat blocks; best in ${unique[0].standName} Row ${unique[0].rowLabel}.`
          : `No adjacent ${clampedSize}-seat blocks found under ₹${maxPerSeatInr.toLocaleString('en-IN')}.`,
      runtimeMs,
      nodesInspected: inspected,
    },
  };
}

// Singleton helpers for Trie & Concourse Dijkstra Graph
export const standSearchTrie = new StandPrefixTrie(STADIUM_STANDS);
export const stadiumGateGraph = new StadiumGateGraph();
