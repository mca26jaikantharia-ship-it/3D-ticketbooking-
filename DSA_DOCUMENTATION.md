# Data Structures & Algorithms (DSA) Documentation — CricPass

**Project:** CricPass — Interactive 3D WebGL Cricket Ticket Booking System  
**Venue Simulation:** Narendra Modi Stadium, Motera, Ahmedabad, Gujarat  
**Core DSA Engine Module:** `src/dsa/seatEngine.ts` (integrated seamlessly into `src/App.tsx`, `src/components/SeatFinderDrawer.tsx`, `src/components/StandSeatDrawer.tsx`, `src/components/BookingModal.tsx`, and `src/components/StadiumViewport.tsx`)

---

## 1. Architectural Summary

Instead of exposing technical jargon to matchday spectators, CricPass runs **six production Data Structures & Algorithms** directly behind its everyday booking workflows — stand autocomplete search, best-seat ranking, contiguous group-seat booking, shortest gate-to-stand walking directions, instant seat locking/cancellation, and WebGL 3D raycast picking across 2,400 modeled seats.

| # | Data Structure / Algorithm | Source Location | Time Complexity | Space Complexity | Real Feature Powered |
|---|---|---|---|---|---|
| 1 | **Hash Map (`Map<string, SeatNode>`)** | `src/App.tsx` | `O(1)` average lookup | `O(N)` | Instant seat lookup on 3D tap, selection toggle, checkout lock, and ticket cancellation release |
| 2 | **Binary Min-Heap Priority Queue** | `src/dsa/seatEngine.ts` (`BinaryMinHeap`, `findTopOptimalSeatsMinHeap`) | `O(N log N)` build · `O(K log N)` Top-K extract | `O(N)` | **Best Seats** finder ranking seats by budget, pitch-axis sightline, distance, and roof shade |
| 3 | **Fixed-Size Sliding Window** | `src/dsa/seatEngine.ts` (`findBestContiguousGroup`) | `O(R × C)` linear row sweep | `O(N)` | **Group Seats** finder locating `k` (`2–6`) consecutive available seats together in one row |
| 4 | **Prefix Trie (Multi-Token)** | `src/dsa/seatEngine.ts` (`StandPrefixTrie`) | `O(L)` per query (`L` = prefix length) | `O(T × M)` | Instant autocomplete search in **Stand Map** across stand names, blocks, wings, tiers, and views |
| 5 | **Weighted Graph + Multi-Source Dijkstra** | `src/dsa/seatEngine.ts` (`StadiumGateGraph`) | `O((V + E) log V)` | `O(V + E)` | **Entry Gate** guide and automatic optimal gate & concourse route printed on every QR pass |
| 6 | **Instanced Array Indexing & FNV-1a Hashing** | `src/components/StadiumViewport.tsx`, `src/utils/qrTicket.ts` | `O(1)` pick · `O(S)` hash | `O(N)` | Single draw-call 3D seat picking (`instanceId -> SeatNode`) and deterministic QR ticket verification signatures |

---

## 2. Detailed Breakdown of Each Data Structure & Algorithm

### 2.1 Hash Map (`Map<string, SeatNode>`) & `Set<string>` State Indexing
- **Where used:** `src/App.tsx` (`seatHashMap`), `src/components/StadiumViewport.tsx`, `src/components/StandSeatDrawer.tsx`.
- **Why chosen:** With 12 stands × 10 rows × 20 seats = **2,400 seats** per fixture, linear scans (`Array.find`) on every hover, click, or first-person row/seat step would degrade interactivity.
- **How it works:**
  - Each seat has a deterministic unique key: `${standId}-${rowLabel}-${seatNumber.padStart(2, '0')}` (for example, `NORTH-L-D-10`).
  - `seatHashMap` indexes all seats in `O(N)` once per fixture update, giving **`O(1)` lookup** for:
    - Toggling a seat on 3D tap or 2D grid click.
    - Stepping left/right (`seatNumber ± 1`) or up/down (`rowIndex ± 1`) inside First-Person Seat View.
    - Locking seats (`status: 'booked'`) upon purchase and immediately restoring them (`status: 'available'`) upon **Cancel Ticket**.
  - Selected and recommended seat IDs are stored in `Set<string>` inside rendering loops for `O(1)` membership tests during 3D instanced color updates.

---

### 2.2 Binary Min-Heap Priority Queue (`BinaryMinHeap<T>`)
- **Where used:** `src/dsa/seatEngine.ts` lines 14–68 & 306–385; powers **Seat Finder → Best Seats** (`src/components/SeatFinderDrawer.tsx`) and acts as the priority queue inside Dijkstra's algorithm.
- **Implementation Details:**
  - Array-backed complete binary tree using bit-shift parent calculation `(idx - 1) >> 1` and children `2 * idx + 1`, `2 * idx + 2`.
  - `push(value, priority)` appends to the array and runs `bubbleUp` in **`O(log N)`**.
  - `pop()` returns the minimum-cost root, swaps the last element to index `0`, and restores the heap invariant via `sinkDown` in **`O(log N)`**.
- **Multi-Factor Seat Cost Function:**
  For every available seat within the user's budget, a scalar cost score (lower = better) is computed:
  $$\text{cost} = 0.75 \cdot d_{\text{norm}} + 0.55 \cdot p_{\text{norm}} + w_{\text{axis}}(1 - \text{pitchAlignment}) + w_{\text{shade}}(1 - \text{shadeFactor}) + 0.04 \cdot |r - 3.5| + 0.025 \cdot |s - 10.5|$$
  - Extracting the top `K = 6` diverse seats runs in `O(K log N)` and avoids clustering all recommendations into a single row by tracking `usedStandRows` in a `Set<string>`.

---

### 2.3 Fixed-Size Sliding Window (`findBestContiguousGroup`)
- **Where used:** `src/dsa/seatEngine.ts` lines 390–501; powers **Seat Finder → Group Seats** (`src/components/SeatFinderDrawer.tsx`).
- **Problem Solved:** Friends or families booking `k` tickets (`2 ≤ k ≤ 6`) want adjacent seats together in the same row under a per-seat price cap, with the best possible viewing score.
- **How it works:**
  1. **Row Bucketing (`O(N)`):** Groups seats into a `Map<string, SeatNode[]>` keyed by `standId::rowIndex` and orders each row by `seatNumber`.
  2. **Sliding Window Sweep (`O(R × C)`):** For each row, maintains three running aggregates across a window of exact length `k`:
     - `availableCount` — count of seats in the current window that are `available` and `≤ maxPerSeatInr`.
     - `sumView` — cumulative view quality score of valid seats in the window.
     - `sumPrice` — cumulative ticket price of valid seats in the window.
  3. As pointer `i` advances by 1, the entering seat `rowSeats[i]` is added and the exiting seat `rowSeats[i - k]` is subtracted in **`O(1)` per step** (no nested re-scanning).
  4. Whenever `availableCount === k`, the contiguous block is scored by average sightline, center-of-row bonus, and price efficiency, then top distinct stand/row options are returned.

---

### 2.4 Multi-Token Prefix Trie (`StandPrefixTrie`)
- **Where used:** `src/dsa/seatEngine.ts` lines 73–149; powers live stand search in **Stand Map** (`src/components/StandSeatDrawer.tsx`).
- **Structure:**
  - Each `TrieNode` holds `children: Map<string, TrieNode>` and `standIds: Set<string>`.
  - At initialization, all 12 Narendra Modi Stadium stands are tokenized across `name`, `shortName`, `blockCode` (`A1–F2`), `wing` (`North`, `South-East`, etc.), `tier`, and `sightlineTag` (`Straight Pitch`, `VIP Hospitality`, etc.) and inserted into the Trie.
- **Query Complexity:**
  - Typing any prefix (e.g., `"ada"`, `"nor"`, `"vip"`, `"b1"`) walks exactly `L` characters down from the root in **`O(L)` time**, independent of total stand/token count, and immediately returns the matching `standIds` set without scanning or regex-filtering every stand on each keystroke.

---

### 2.5 Weighted Concourse Graph & Multi-Source Dijkstra (`StadiumGateGraph`)
- **Where used:** `src/dsa/seatEngine.ts` lines 154–293; powers **Seat Finder → Entry Gate**, the checkout entry gate preview (`src/components/BookingModal.tsx`), and the walking route printed on every issued QR pass (`src/utils/qrTicket.ts`).
- **Graph Model (`G = (V, E)`):**
  - **Vertices (`V`):**
    - 6 real Narendra Modi Stadium entry gates (`GATE-1` through `GATE-6`, including Motera Metro Station and Sabarmati Riverfront access points).
    - 6 perimeter concourse plaza hubs (`CONC-N`, `CONC-NE`, `CONC-SE`, `CONC-S`, `CONC-SW`, `CONC-NW`) linked in a circular ring.
    - 6 upper-tier escalator/ramp lobbies (`RAMP-*`) for Level 2 upper stands.
    - 12 destination stands (`NORTH-L`, `ADANI-E-U`, `RELIANCE-W-L`, etc.).
  - **Weighted Edges (`E`):** Undirected walking distances in meters (64–72m gate-to-plaza, 115m inter-plaza ring arcs, 42m lower-bowl concourse access, and 48m + 55m upper-tier escalator runs), plus dynamic row aisle walk (`rowIndex × 2.4m`).
- **Multi-Source Dijkstra Algorithm:**
  - Seeds **all 6 gates simultaneously** into `BinaryMinHeap` with distance `0` and tracks `originGate` + `prev` parent pointers.
  - Relaxes edges in `O((V + E) log V)` until the target `standId` is settled, guaranteeing the globally shortest entry gate and exact turn-by-turn concourse path reconstructed via parent pointer backtracking.

---

### 2.6 Spatial Coordinate Mapping, Instanced WebGL Indexing & FNV-1a Hashing
- **Elliptical 3D Stadium Projection (`src/data/stadiumData.ts`):**
  - Maps every `(stand, rowIndex, seatNumber)` tuple onto Motera's elliptical lower and upper tiers (`rx`, `rz`, tiered elevation `y`) and precomputes pitch Euclidean distance, pitch-axis alignment cosine, and PTFE canopy shade factor in `O(N)`.
- **`O(1)` GPU Instanced Seat Picking (`src/components/StadiumViewport.tsx`):**
  - All 2,400 contoured 3D seats render in a single `THREE.InstancedMesh` draw call. Raycasting returns an integer `instanceId`, which directly indexes `seats[instanceId]` in **`O(1)`** with zero mesh-traversal overhead.
- **Deterministic Booking Verification Hash (`src/utils/qrTicket.ts`):**
  - `generateBookingSignature` computes a dual 32-bit FNV-1a / Murmur-mixed hexadecimal signature over `bookingId | matchId | holderName | seatIds | timestamp` in `O(S)` and embeds it inside the scannable QR code JSON payload.
