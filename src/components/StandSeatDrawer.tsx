import { Eye, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { STADIUM_STANDS, STAND_MAP } from '../data/stadiumData';
import { standSearchTrie } from '../dsa/seatEngine';
import type { SeatNode } from '../types/stadium';

interface StandSeatDrawerProps {
  isOpen: boolean;
  activeStandId: string | null;
  seats: SeatNode[];
  selectedSeatIds: string[];
  recommendedSeatIds: string[];
  onClose: () => void;
  onSelectStand: (standId: string) => void;
  onToggleSeat: (seatId: string) => void;
  onEnterSeatView: (seatId: string) => void;
}

export default function StandSeatDrawer({
  isOpen,
  activeStandId,
  seats,
  selectedSeatIds,
  recommendedSeatIds,
  onClose,
  onSelectStand,
  onToggleSeat,
  onEnterSeatView,
}: StandSeatDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const trieResult = useMemo(() => {
    return standSearchTrie.searchPrefix(searchQuery);
  }, [searchQuery]);

  const activeStand = activeStandId ? STAND_MAP[activeStandId] : STADIUM_STANDS[0];

  const standSeatsByRow = useMemo(() => {
    const rows = new Map<string, SeatNode[]>();
    if (!activeStand) return rows;
    for (const s of seats) {
      if (s.standId !== activeStand.id) continue;
      let list = rows.get(s.rowLabel);
      if (!list) {
        list = [];
        rows.set(s.rowLabel, list);
      }
      list.push(s);
    }
    for (const [, list] of rows) {
      list.sort((a, b) => a.seatNumber - b.seatNumber);
    }
    return rows;
  }, [seats, activeStand]);

  const standStats = useMemo(() => {
    let available = 0;
    let total = 0;
    let minPrice = Infinity;
    let maxPrice = 0;
    for (const s of seats) {
      if (s.standId !== activeStand?.id) continue;
      total++;
      if (s.status === 'available') available++;
      if (s.priceInr < minPrice) minPrice = s.priceInr;
      if (s.priceInr > maxPrice) maxPrice = s.priceInr;
    }
    return {
      available,
      total,
      minPrice: Number.isFinite(minPrice) ? minPrice : 0,
      maxPrice,
    };
  }, [seats, activeStand]);

  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);
  const recommendedSet = useMemo(() => new Set(recommendedSeatIds), [recommendedSeatIds]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
  };

  if (!isOpen) return null;

  const focusedSelectedSeat =
    seats.find((s) => s.standId === activeStand.id && selectedSet.has(s.id)) ??
    seats.find((s) => s.standId === activeStand.id && s.status === 'available');

  return (
    <aside
      aria-label="Stand and Seat Selector"
      className="fixed top-[68px] right-4 bottom-24 z-30 w-[min(440px,calc(100vw-2rem))] bg-[#0F1726] border border-slate-700/75 rounded-xl shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-100 truncate">
            {activeStand.name}
          </h2>
          <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 font-mono-tabular">
            <span>{activeStand.tier}</span>
            <span aria-hidden="true">·</span>
            <span>{standStats.available}/{standStats.total} open</span>
            <span aria-hidden="true">·</span>
            <span>₹{standStats.minPrice.toLocaleString('en-IN')}–₹{standStats.maxPrice.toLocaleString('en-IN')}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close seat map panel"
          className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Stand Search & Switcher */}
      <div className="px-5 py-3 border-b border-slate-800/80 space-y-2.5 bg-[#0C1320]">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search stands, blocks, or views (e.g. North, Adani, VIP)..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-[#152033] border border-slate-700/80 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1 stadium-scroll">
          {trieResult.stands.map((stand) => {
            const active = stand.id === activeStand.id;
            return (
              <button
                key={stand.id}
                type="button"
                onClick={() => onSelectStand(stand.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'bg-[#162134] text-slate-300 hover:text-white hover:bg-[#1E2C45]'
                }`}
              >
                {stand.shortName}
              </button>
            );
          })}
          {trieResult.stands.length === 0 && (
            <span className="text-xs text-slate-400 py-1">No matching stands found.</span>
          )}
        </div>
      </div>

      {/* Interactive 2D Row/Seat Map synced with 3D WebGL */}
      <div className="flex-1 overflow-y-auto px-5 py-4 stadium-scroll space-y-4">
        <p className="text-xs text-slate-300 leading-relaxed">
          {activeStand.vantageSummary}
        </p>

        {/* Pitch Direction Indicator */}
        <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800 pb-2">
          <span>Front rows closest to boundary rope</span>
          <span className="font-mono-tabular text-emerald-400">Pitch Direction ↓</span>
        </div>

        {/* Rows Grid (Row A at bottom toward pitch, back rows at top) */}
        <div className="space-y-1.5">
          {[...activeStand.rowLabels].reverse().map((rowLabel) => {
            const rowSeats = standSeatsByRow.get(rowLabel) ?? [];
            const rowPrice = rowSeats[0]?.priceInr ?? activeStand.basePriceInr;
            return (
              <div key={rowLabel} className="flex items-center gap-2">
                <span className="w-5 text-[11px] font-mono-tabular text-slate-400 shrink-0">
                  {rowLabel}
                </span>
                <div className="grid grid-cols-20 gap-0.5 flex-1">
                  {rowSeats.map((seat) => {
                    const isSelected = selectedSet.has(seat.id);
                    const isBooked = seat.status === 'booked';
                    const isRec = recommendedSet.has(seat.id) && !isBooked;

                    let seatClass = 'bg-orange-500/85 hover:bg-orange-400 text-white';
                    if (isBooked) {
                      seatClass = 'bg-slate-800 text-slate-600 cursor-not-allowed';
                    } else if (isSelected) {
                      seatClass = 'bg-emerald-500 text-slate-950 font-bold ring-1 ring-emerald-200';
                    } else if (isRec) {
                      seatClass = 'bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold';
                    }

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={isBooked}
                        onClick={() => onToggleSeat(seat.id)}
                        title={`Row ${seat.rowLabel} · Seat ${seat.seatNumber} · ₹${seat.priceInr.toLocaleString('en-IN')} · ${seat.distanceToPitchM}m to pitch · ${isBooked ? 'Booked' : 'Available'}`}
                        className={`h-5 rounded-[3px] text-[9px] font-mono-tabular flex items-center justify-center transition-colors ${seatClass}`}
                      >
                        {seat.seatNumber}
                      </button>
                    );
                  })}
                </div>
                <span className="w-12 text-right text-[10px] font-mono-tabular text-slate-500 shrink-0">
                  ₹{rowPrice}
                </span>
              </div>
            );
          })}
        </div>

        {/* Boundary / Pitch Visual Cue */}
        <div className="py-2 text-center border border-emerald-800/60 bg-emerald-950/40 rounded-lg text-xs text-emerald-300">
          Outfield Boundary &amp; 22-Yard Motera Pitch
        </div>

        {/* Explicit Text + Swatch Legend (Color-blind accessible) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 pt-1">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-orange-500 inline-block" />
            Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" />
            Selected
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-sky-400 inline-block" />
            Recommended
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-slate-800 border border-slate-700 inline-block" />
            Reserved
          </span>
        </div>
      </div>

      {/* Footer Quick Action: Preview Seat View */}
      <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0C1320] flex items-center justify-between gap-3">
        <div className="text-xs text-slate-400 truncate">
          {selectedSeatIds.length > 0
            ? `${selectedSeatIds.length} seat(s) selected · Click eye to preview`
            : 'Tap any 3D or grid seat to reserve'}
        </div>
        {focusedSelectedSeat && (
          <button
            type="button"
            onClick={() => onEnterSeatView(focusedSelectedSeat.id)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5" />
            View from {focusedSelectedSeat.rowLabel}-{focusedSelectedSeat.seatNumber}
          </button>
        )}
      </div>
    </aside>
  );
}
