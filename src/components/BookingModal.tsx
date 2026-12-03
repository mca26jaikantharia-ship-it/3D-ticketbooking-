import type { User as FirebaseUser } from 'firebase/auth';
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  Download,
  Eye,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Ticket,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { STAND_MAP, VENUE_LOCATION, VENUE_NAME } from '../data/stadiumData';
import { stadiumGateGraph } from '../dsa/seatEngine';
import type { BookedTicket, CricketMatch, SeatNode } from '../types/stadium';
import {
  downloadTicketPassPng,
  generateBookingSignature,
  generateTicketQrDataUrl,
} from '../utils/qrTicket';

interface BookingModalProps {
  mode: 'checkout' | 'wallet' | null;
  user: FirebaseUser | null;
  match: CricketMatch;
  selectedSeats: SeatNode[];
  bookedTickets: BookedTicket[];
  onClose: () => void;
  onCompleteBooking: (ticket: BookedTicket) => Promise<void>;
  onCancelTicket: (bookingId: string) => Promise<void>;
  onRemoveSelectedSeat: (seatId: string) => void;
  onPreviewSeatFromCheckout: (seatId: string) => void;
  onRequireSignIn: () => void;
}

export default function BookingModal({
  mode,
  user,
  match,
  selectedSeats,
  bookedTickets,
  onClose,
  onCompleteBooking,
  onCancelTicket,
  onRemoveSelectedSeat,
  onPreviewSeatFromCheckout,
  onRequireSignIn,
}: BookingModalProps) {
  const [holderName, setHolderName] = useState(user?.displayName ?? '');
  const [holderEmail, setHolderEmail] = useState(user?.email ?? '');
  const [holderPhone, setHolderPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [newlyIssuedTicket, setNewlyIssuedTicket] = useState<BookedTicket | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Sync pass holder defaults from signed-in Google account
  useEffect(() => {
    if (user) {
      setHolderName((prev) => prev || user.displayName || '');
      setHolderEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  if (!mode) return null;

  const subtotal = selectedSeats.reduce((acc, s) => acc + s.priceInr, 0);
  const convenienceFee = selectedSeats.length > 0 ? Math.round(subtotal * 0.04) : 0;
  const grandTotal = subtotal + convenienceFee;

  const primaryStand = selectedSeats[0] ? STAND_MAP[selectedSeats[0].standId] : null;
  const gatePreview = primaryStand
    ? stadiumGateGraph.findOptimalGateRoute(primaryStand.id, selectedSeats[0].rowIndex)
    : null;

  const handleClose = () => {
    setNewlyIssuedTicket(null);
    setConfirmCancelId(null);
    setFormError(null);
    onClose();
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (selectedSeats.length === 0) {
      setFormError('Select at least one seat on the 3D stadium to complete your booking.');
      return;
    }
    if (holderName.trim().length < 2) {
      setFormError('Please enter the pass holder’s full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(holderEmail.trim())) {
      setFormError('Please enter a valid email address for your digital pass.');
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const stand = STAND_MAP[selectedSeats[0].standId];
      const bookingId = `NMS-${new Date().getFullYear()}-${Math.random()
        .toString(36)
        .slice(2, 7)
        .toUpperCase()}`;
      const issuedAtIso = new Date().toISOString();
      const seatList = selectedSeats.map((s) => ({
        id: s.id,
        rowLabel: s.rowLabel,
        seatNumber: s.seatNumber,
        priceInr: s.priceInr,
      }));
      const entryGate = stadiumGateGraph.findOptimalGateRoute(stand.id, selectedSeats[0].rowIndex);
      const signatureHash = generateBookingSignature(
        `${bookingId}|${match.id}|${holderName.trim()}|${seatList.map((s) => s.id).join(',')}|${issuedAtIso}`
      );

      const qrPayload = JSON.stringify({
        bookingId,
        venue: VENUE_NAME,
        match: match.shortTitle,
        date: match.dateLabel,
        holder: holderName.trim(),
        stand: stand.shortName,
        block: stand.blockCode,
        seats: seatList.map((s) => `${s.rowLabel}-${s.seatNumber}`),
        gate: entryGate.gateId,
        paidInr: grandTotal,
        sig: signatureHash,
      });

      const qrDataUrl = await generateTicketQrDataUrl(qrPayload);

      const ticket: BookedTicket = {
        bookingId,
        matchId: match.id,
        matchTitle: match.title,
        matchDate: `${match.dateLabel} · ${match.startTime}`,
        venue: `${VENUE_NAME}, ${VENUE_LOCATION}`,
        holderName: holderName.trim(),
        holderEmail: holderEmail.trim(),
        holderPhone: holderPhone.trim() || '+91 98250 00000',
        standId: stand.id,
        standName: stand.name,
        blockCode: stand.blockCode,
        tier: stand.tier,
        seats: seatList,
        totalPaidInr: grandTotal,
        entryGate,
        issuedAtIso,
        qrPayload,
        qrDataUrl,
        signatureHash,
      };

      await onCompleteBooking(ticket);
      setNewlyIssuedTicket(ticket);
    } catch {
      setFormError('Unable to save your booking right now. Please verify your connection and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyBooking = (ticket: BookedTicket) => {
    navigator.clipboard?.writeText(ticket.bookingId);
    setCopiedId(ticket.bookingId);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleExecuteCancel = async (bookingId: string) => {
    setCancellingId(bookingId);
    try {
      await onCancelTicket(bookingId);
      setConfirmCancelId(null);
      if (newlyIssuedTicket?.bookingId === bookingId) {
        setNewlyIssuedTicket(null);
        onClose();
      }
    } finally {
      setCancellingId(null);
    }
  };

  const renderTicketCard = (ticket: BookedTicket) => {
    const isConfirmingCancel = confirmCancelId === ticket.bookingId;
    const isCancelling = cancellingId === ticket.bookingId;

    return (
      <article
        key={ticket.bookingId}
        className="rounded-xl bg-[#121C2E] border border-slate-700/80 overflow-hidden"
      >
        <div className="h-1 bg-amber-500 w-full" />

        <div className="grid grid-cols-1 md:grid-cols-[1fr_216px]">
          <div className="p-6 space-y-5 md:border-r md:border-dashed md:border-slate-700/80">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-xs text-slate-400">
                  {VENUE_NAME} · {VENUE_LOCATION}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-50 mt-1">
                  {ticket.matchTitle}
                </h3>
                <div className="text-xs text-amber-400 font-medium mt-1">
                  {ticket.matchDate} · {ticket.standName}
                </div>
              </div>
              <div className="text-right font-mono-tabular">
                <div className="text-[11px] text-slate-400">Total Paid</div>
                <div className="text-base font-bold text-slate-50">
                  ₹{ticket.totalPaidInr.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-5 gap-y-3 pt-4 border-t border-slate-800/90 text-xs">
              <div>
                <div className="text-slate-400">Pass Holder</div>
                <div className="text-slate-100 font-medium mt-0.5 truncate">
                  {ticket.holderName}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Block &amp; Tier</div>
                <div className="text-slate-100 font-mono-tabular mt-0.5">
                  {ticket.blockCode} · {ticket.tier}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-slate-400">Reserved Seats</div>
                <div className="text-emerald-400 font-mono-tabular font-semibold mt-0.5">
                  {ticket.seats.map((s) => `${s.rowLabel}-${s.seatNumber}`).join(', ')}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800/90 text-xs space-y-1">
              <div className="text-slate-200 font-medium">
                Entry Gate: {ticket.entryGate.gateName}
              </div>
              <div className="text-slate-400 font-mono-tabular text-[11px]">
                Recommended Walk ({ticket.entryGate.totalDistanceM}m · ~
                {ticket.entryGate.estimatedWalkMin} min): {ticket.entryGate.pathNodes.join(' → ')}
              </div>
            </div>

            {isConfirmingCancel ? (
              <div className="pt-3 border-t border-red-900/50 space-y-3">
                <div className="flex items-start gap-2.5 text-xs text-red-200">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>
                    Cancel pass <strong className="font-mono-tabular">{ticket.bookingId}</strong>?
                    All {ticket.seats.length} seat{ticket.seats.length > 1 ? 's' : ''} will be
                    immediately released back to the stadium inventory.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isCancelling}
                    onClick={() => void handleExecuteCancel(ticket.bookingId)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                  </button>
                  <button
                    type="button"
                    disabled={isCancelling}
                    onClick={() => setConfirmCancelId(null)}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap"
                  >
                    Keep Pass
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800/90">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTicketPassPng(ticket)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Pass PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyBooking(ticket)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap font-mono-tabular"
                  >
                    {copiedId === ticket.bookingId ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied ID
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        {ticket.bookingId}
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setConfirmCancelId(ticket.bookingId)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-red-300 hover:text-red-200 hover:bg-red-950/60 border border-red-900/50 transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Cancel Ticket
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center justify-center p-6 bg-[#0B111B] space-y-3">
            <div className="bg-slate-50 p-2.5 rounded-lg">
              <img
                src={ticket.qrDataUrl}
                alt={`Turnstile QR code for booking ${ticket.bookingId}`}
                className="w-36 h-36 block"
              />
            </div>
            <div className="text-center space-y-0.5">
              <div className="text-xs font-mono-tabular font-semibold text-slate-100">
                {ticket.bookingId}
              </div>
              <div className="text-[11px] text-emerald-400 font-medium">Verified Turnstile QR</div>
              <div className="text-[10px] font-mono-tabular text-slate-500">
                {ticket.signatureHash}
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'wallet' ? 'My Digital Stadium Passes' : 'Booking Preview & Checkout'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-[#0D1524] border border-slate-700/80 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 bg-[#0B111B]">
          <div className="flex items-center gap-3 min-w-0">
            {mode === 'wallet' || newlyIssuedTicket ? (
              <QrCode className="w-5 h-5 text-amber-400 shrink-0" />
            ) : (
              <Ticket className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-50 truncate">
                {mode === 'wallet'
                  ? `My Digital Passes (${bookedTickets.length})`
                  : newlyIssuedTicket
                    ? 'Booking Confirmed — Digital QR Pass Issued'
                    : 'Booking Preview & Checkout'}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {VENUE_NAME} · {VENUE_LOCATION}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close booking dialog"
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 stadium-scroll">
          {mode === 'wallet' ? (
            bookedTickets.length === 0 ? (
              <div className="py-16 text-center space-y-2.5 max-w-sm mx-auto">
                <Ticket className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-200">No active stadium passes</p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Tap any stand on the 3D Narendra Modi Stadium, choose your seats, and complete
                  checkout to generate your scannable QR matchday pass.
                </p>
              </div>
            ) : (
              <div className="space-y-5">{bookedTickets.map((t) => renderTicketCard(t))}</div>
            )
          ) : newlyIssuedTicket ? (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4 text-xs text-emerald-200 bg-emerald-950/45 border border-emerald-800/60 rounded-lg px-4 py-3">
                <span>
                  Your seats are confirmed and saved to your account. Present this QR pass at{' '}
                  <strong>{newlyIssuedTicket.entryGate.gateName}</strong> on matchday.
                </span>
              </div>
              {renderTicketCard(newlyIssuedTicket)}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-slate-800 text-slate-100 hover:bg-slate-700 transition-colors"
                >
                  Return to 3D Stadium
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleConfirmPurchase}
              className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-8 items-start"
            >
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-amber-400">Match Summary</div>
                  <h3 className="font-display text-xl font-bold text-slate-50 leading-snug">
                    {match.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      {match.dateLabel} · {match.startTime}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{match.format}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      Selected Seats ({selectedSeats.length})
                    </span>
                    {primaryStand && (
                      <span className="text-slate-400 font-mono-tabular">
                        {primaryStand.blockCode} · {primaryStand.tier}
                      </span>
                    )}
                  </div>

                  {selectedSeats.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-lg">
                      No seats selected yet. Return to the 3D bowl and tap seats to add them.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-[#111A2B] max-h-52 overflow-y-auto stadium-scroll">
                      {selectedSeats.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-100 truncate">
                              {STAND_MAP[s.standId]?.shortName} · Row {s.rowLabel} · Seat{' '}
                              {s.seatNumber}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                              {s.distanceToPitchM}m to pitch · Elev {s.elevationM}m
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono-tabular font-semibold text-amber-400">
                              ₹{s.priceInr.toLocaleString('en-IN')}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                handleClose();
                                onPreviewSeatFromCheckout(s.id);
                              }}
                              title="Preview view from this seat"
                              aria-label={`Preview view from Row ${s.rowLabel} Seat ${s.seatNumber}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSelectedSeat(s.id)}
                              title="Remove seat"
                              aria-label={`Remove Row ${s.rowLabel} Seat ${s.seatNumber}`}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {gatePreview && (
                  <div className="pt-4 border-t border-slate-800 flex items-start gap-3 text-xs">
                    <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-medium text-slate-100">
                        Recommended Entry: {gatePreview.gateName}
                      </div>
                      <div className="text-slate-400 font-mono-tabular text-[11px]">
                        {gatePreview.totalDistanceM}m walk (~{gatePreview.estimatedWalkMin} min) ·{' '}
                        {gatePreview.landmark}
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-4 border-t border-slate-800 space-y-2 text-xs font-mono-tabular">
                  <div className="flex justify-between text-slate-400">
                    <span>
                      Seat Subtotal ({selectedSeats.length}{' '}
                      {selectedSeats.length === 1 ? 'ticket' : 'tickets'})
                    </span>
                    <span>₹{subtotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Stadium Facility &amp; Ticketing Fee (4%)</span>
                    <span>₹{convenienceFee.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between items-baseline text-sm font-bold text-slate-50 pt-2.5 border-t border-slate-800">
                    <span>Total Payable</span>
                    <span className="text-lg text-amber-400">
                      ₹{grandTotal.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:pl-7 lg:border-l lg:border-slate-800 space-y-5">
                {!user ? (
                  <div className="space-y-4 py-4">
                    <div className="flex items-center gap-2 text-amber-400">
                      <Lock className="w-4 h-4" />
                      <h3 className="text-sm font-semibold">Sign In Required to Book</h3>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      You are browsing in Guest Mode. Sign in with Google to confirm your selected
                      seats and issue verified QR stadium passes.
                    </p>
                    <button
                      type="button"
                      onClick={onRequireSignIn}
                      className="w-full py-3 px-4 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
                    >
                      Sign In with Google to Continue
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-amber-400" />
                      <h3 className="text-sm font-semibold text-slate-100">Pass Holder Details</h3>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="pass-holder-name"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Full Name (as on Photo ID)
                        </label>
                        <input
                          id="pass-holder-name"
                          type="text"
                          required
                          maxLength={120}
                          value={holderName}
                          onChange={(e) => setHolderName(e.target.value)}
                          placeholder="e.g. Aarav Patel"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#121C2E] border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="pass-holder-email"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="pass-holder-email"
                          type="email"
                          required
                          maxLength={200}
                          value={holderEmail}
                          onChange={(e) => setHolderEmail(e.target.value)}
                          placeholder="aarav.patel@example.com"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#121C2E] border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="pass-holder-phone"
                          className="block text-xs font-medium text-slate-300 mb-1.5"
                        >
                          Mobile Number
                        </label>
                        <input
                          id="pass-holder-phone"
                          type="tel"
                          maxLength={32}
                          value={holderPhone}
                          onChange={(e) => setHolderPhone(e.target.value)}
                          placeholder="+91 98250 12345"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#121C2E] border border-slate-700 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                        />
                      </div>
                    </div>

                    {formError && (
                      <div className="text-xs text-red-200 bg-red-950/50 border border-red-800/70 rounded-lg px-3.5 py-2.5">
                        {formError}
                      </div>
                    )}

                    <div className="pt-1 space-y-3">
                      <button
                        type="submit"
                        disabled={submitting || selectedSeats.length === 0}
                        className="w-full py-3 px-4 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-45 transition-colors font-mono-tabular"
                      >
                        {submitting
                          ? 'Issuing Verified QR Pass...'
                          : `Confirm & Issue QR Pass · ₹${grandTotal.toLocaleString('en-IN')}`}
                      </button>

                      <div className="flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
                        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>
                          Instant scannable QR pass saved to your account. Cancel anytime from{' '}
                          <strong className="text-slate-300 font-medium">My Passes</strong> to
                          release your seats immediately.
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
