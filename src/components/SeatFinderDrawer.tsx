import { Compass, Eye, Route, SlidersHorizontal, Users, X } from 'lucide-react';
import { useState } from 'react';
import { STAND_MAP } from '../data/stadiumData';
import {
  findBestContiguousGroup,
  findTopOptimalSeatsMinHeap,
  stadiumGateGraph,
} from '../dsa/seatEngine';
import type {
  ContiguousGroupResult,
  GateRouteResult,
  ScoredSeatResult,
  SeatNode,
} from '../types/stadium';

interface SeatFinderDrawerProps {
  isOpen: boolean;
  seats: SeatNode[];
  activeStandId: string | null;
  onClose: () => void;
  onHighlightRecommended: (seatIds: string[]) => void;
  onApplySeatSelection: (seatIds: string[], standId: string) => void;
  onPreviewSeatView: (seatId: string, standId: string) => void;
}

export default function SeatFinderDrawer({
  isOpen,
  seats,
  activeStandId,
  onClose,
  onHighlightRecommended,
  onApplySeatSelection,
  onPreviewSeatView,
}: SeatFinderDrawerProps) {
  const [tab, setTab] = useState<'best' | 'group' | 'gate'>('best');

  // Best Seat Finder controls (backed by Binary Min-Heap)
  const [maxBudget, setMaxBudget] = useState(5000);
  const [preferPitchAxis, setPreferPitchAxis] = useState(true);
  const [preferShade, setPreferShade] = useState(false);
  const [bestResults, setBestResults] = useState<ScoredSeatResult[]>([]);
  const [hasSearchedBest, setHasSearchedBest] = useState(false);

  // Group Seats controls (backed by Sliding Window)
  const [groupSize, setGroupSize] = useState(4);
  const [groupBudget, setGroupBudget] = useState(4500);
  const [groupResults, setGroupResults] = useState<ContiguousGroupResult[]>([]);
  const [hasSearchedGroup, setHasSearchedGroup] = useState(false);

  // Entry Gate Guide (backed by Multi-Source Dijkstra Concourse Graph)
  const [routeStandId, setRouteStandId] = useState<string>(activeStandId ?? 'NORTH-L');
  const [gateRoute, setGateRoute] = useState<GateRouteResult>(() =>
    stadiumGateGraph.findOptimalGateRoute(activeStandId ?? 'NORTH-L', 3)
  );

  if (!isOpen) return null;

  const runBestSeatSearch = () => {
    const { results } = findTopOptimalSeatsMinHeap(seats, {
      maxBudgetInr: maxBudget,
      preferPitchAxis,
      preferShade,
      topK: 6,
    });
    setBestResults(results);
    setHasSearchedBest(true);
    onHighlightRecommended(results.map((r) => r.seat.id));
  };

  const runGroupSearch = () => {
    const { best, alternatives } = findBestContiguousGroup(seats, groupSize, groupBudget);
    const list = best ? [best, ...alternatives] : [];
    setGroupResults(list);
    setHasSearchedGroup(true);
    if (best) {
      onHighlightRecommended(best.seats.map((s) => s.id));
    }
  };

  const handleRouteStandChange = (targetStandId: string) => {
    setRouteStandId(targetStandId);
    const result = stadiumGateGraph.findOptimalGateRoute(targetStandId, 4);
    setGateRoute(result);
  };

  return (
    <aside
      aria-label="Smart Seat Finder"
      className="fixed top-[68px] left-4 bottom-24 z-30 w-[min(420px,calc(100vw-2rem))] bg-[#0F1726] border border-slate-700/75 rounded-xl shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Seat Finder</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Find top sightlines, group blocks, and fastest entry gates
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close seat finder"
          className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Tabs */}
      <div className="px-5 py-3 border-b border-slate-800 bg-[#0C1320]">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#141F32] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('best')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'best'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Best Seats
          </button>
          <button
            type="button"
            onClick={() => setTab('group')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'group'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Group Seats
          </button>
          <button
            type="button"
            onClick={() => setTab('gate')}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'gate'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            Entry Gate
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 stadium-scroll space-y-5">
        {tab === 'best' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              Match your budget and viewing preferences across all 12 stands to highlight the best
              available seats directly on the 3D stadium.
            </p>

            <div className="space-y-3.5 pt-1">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300">Maximum Budget per Seat</span>
                  <span className="font-mono-tabular text-amber-400 font-semibold">
                    ₹{maxBudget.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  type="range"
                  min={1500}
                  max={12000}
                  step={250}
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
                <div className="flex justify-between text-[11px] font-mono-tabular text-slate-500 mt-1">
                  <span>₹1,500</span>
                  <span>₹12,000</span>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferPitchAxis}
                  onChange={(e) => setPreferPitchAxis(e.target.checked)}
                  className="rounded accent-amber-500 w-4 h-4"
                />
                Prioritize straight-down-the-pitch sightline (North/South)
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={preferShade}
                  onChange={(e) => setPreferShade(e.target.checked)}
                  className="rounded accent-amber-500 w-4 h-4"
                />
                Prioritize covered roof shade &amp; low sunset glare
              </label>

              <button
                type="button"
                onClick={runBestSeatSearch}
                className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Find Best Available Seats
              </button>
            </div>

            {hasSearchedBest && bestResults.length === 0 && (
              <div className="pt-3 border-t border-slate-800 text-xs text-slate-400">
                No seats available under ₹{maxBudget.toLocaleString('en-IN')}. Increase your budget
                slider to see more options.
              </div>
            )}

            {bestResults.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-slate-800">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Top {bestResults.length} Recommended Seats</span>
                  <span className="text-sky-400">Highlighted on 3D bowl</span>
                </div>
                {bestResults.map((item, idx) => {
                  const stand = STAND_MAP[item.seat.standId];
                  return (
                    <div
                      key={item.seat.id}
                      className="p-3.5 rounded-lg bg-[#141F33] border border-slate-700/60 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-slate-100">
                            {idx + 1}. {stand?.shortName} · Row {item.seat.rowLabel} · Seat{' '}
                            {item.seat.seatNumber}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {item.matchReason} · {item.seat.distanceToPitchM}m to wicket
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular shrink-0">
                          <div className="text-xs font-semibold text-amber-400">
                            ₹{item.seat.priceInr.toLocaleString('en-IN')}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPreviewSeatView(item.seat.id, item.seat.standId)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Seat View
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onApplySeatSelection([item.seat.id], item.seat.standId)
                          }
                          className="flex-1 py-2 px-3 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                        >
                          Select Seat
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'group' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              Automatically locate consecutive adjacent seats together in the same row with clear
              outfield sightlines.
            </p>

            <div className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300">Seats Together</span>
                  <span className="font-mono-tabular text-amber-400 font-semibold">
                    {groupSize} Adjacent Seats
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setGroupSize(n)}
                      className={`py-2 text-xs font-mono-tabular rounded-md border transition-colors ${
                        groupSize === n
                          ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                          : 'bg-[#141F33] border-slate-700 text-slate-300 hover:text-white'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300">Max Price per Seat</span>
                  <span className="font-mono-tabular text-amber-400 font-semibold">
                    ₹{groupBudget.toLocaleString('en-IN')}
                  </span>
                </div>
                <input
                  type="range"
                  min={1500}
                  max={11000}
                  step={250}
                  value={groupBudget}
                  onChange={(e) => setGroupBudget(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>

              <button
                type="button"
                onClick={runGroupSearch}
                className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Find Seats Together
              </button>
            </div>

            {hasSearchedGroup && groupResults.length === 0 && (
              <div className="pt-3 border-t border-slate-800 text-xs text-slate-400">
                No {groupSize} consecutive seats available under ₹
                {groupBudget.toLocaleString('en-IN')}. Try raising the per-seat budget or choosing a
                smaller group size.
              </div>
            )}

            {groupResults.length > 0 && (
              <div className="space-y-2.5 pt-3 border-t border-slate-800">
                <div className="text-xs text-slate-400">Best Matching Adjacent Blocks</div>
                {groupResults.map((grp, idx) => (
                  <div
                    key={`${grp.standId}-${grp.rowLabel}-${idx}`}
                    className="p-3.5 rounded-lg bg-[#141F33] border border-slate-700/60 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-100">
                          {grp.standName}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5">
                          Row {grp.rowLabel} · Seats {grp.seats[0].seatNumber}–
                          {grp.seats[grp.seats.length - 1].seatNumber}
                        </div>
                      </div>
                      <div className="text-xs font-mono-tabular font-semibold text-amber-400 shrink-0">
                        ₹{grp.totalPriceInr.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewSeatView(
                            grp.seats[Math.floor(grp.seats.length / 2)].id,
                            grp.standId
                          )
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-md bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview Center
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onApplySeatSelection(
                            grp.seats.map((s) => s.id),
                            grp.standId
                          )
                        }
                        className="flex-1 py-2 px-3 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                      >
                        Select All {grp.seats.length}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'gate' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              Check the closest Narendra Modi Stadium entrance gate and concourse walking directions
              for any stand before matchday.
            </p>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Destination Stand</label>
              <select
                value={routeStandId}
                onChange={(e) => handleRouteStandChange(e.target.value)}
                className="w-full px-3 py-2.5 text-xs bg-[#141F33] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500"
              >
                {Object.values(STAND_MAP).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-4 rounded-lg bg-[#141F33] border border-slate-700/60 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-amber-400">
                    {gateRoute.gateName}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{gateRoute.landmark}</div>
                </div>
                <Compass className="w-4 h-4 text-slate-400 shrink-0" />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-slate-800 font-mono-tabular">
                <div>
                  <div className="text-[11px] text-slate-400">Walking Distance</div>
                  <div className="text-sm font-semibold text-slate-100 mt-0.5">
                    {gateRoute.totalDistanceM} m
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-400">Est. Walk Time</div>
                  <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                    {gateRoute.estimatedWalkMin} min
                  </div>
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-800">
                <div className="text-[11px] text-slate-400 mb-1">Concourse Directions</div>
                <div className="text-xs text-slate-200 leading-relaxed">
                  {gateRoute.pathNodes.join(' → ')}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
