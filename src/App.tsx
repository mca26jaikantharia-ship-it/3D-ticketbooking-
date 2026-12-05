import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Eye,
  Grid2x2,
  Home,
  Lock,
  Moon,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Ticket,
  UserRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AuthModal from './components/AuthModal';
import BookingModal from './components/BookingModal';
import SeatFinderDrawer from './components/SeatFinderDrawer';
import StadiumHomeScreen from './components/StadiumHomeScreen';
import StadiumViewport from './components/StadiumViewport';
import StandSeatDrawer from './components/StandSeatDrawer';
import {
  CRICKET_MATCHES,
  STADIUM_STANDS,
  STAND_MAP,
  generateStadiumSeats,
} from './data/stadiumData';
import {
  auth,
  cancelBookingInFirestore,
  saveBookingToFirestore,
  subscribeUserBookings,
  syncUserProfile,
} from './firebase';
import type {
  BookedTicket,
  CameraMode,
  LightingPreset,
  SeatNode,
} from './types/stadium';

const MAX_SEATS_PER_BOOKING = 6;

export default function App() {
  // Firebase Authentication & Guest Mode state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<
    'account' | 'booking-required' | 'passes-required'
  >('account');
  const [pendingPostAuthAction, setPendingPostAuthAction] = useState<
    'checkout' | 'wallet' | null
  >(null);

  // Active Match & Base Seat Inventory
  const [matchId, setMatchId] = useState<string>(CRICKET_MATCHES[0].id);
  const currentMatch = useMemo(
    () => CRICKET_MATCHES.find((m) => m.id === matchId) ?? CRICKET_MATCHES[0],
    [matchId]
  );

  // Base generated inventory per match (deterministic)
  const baseSeatsByMatch = useMemo(() => {
    const map: Record<string, SeatNode[]> = {};
    for (const m of CRICKET_MATCHES) {
      map[m.id] = generateStadiumSeats(m);
    }
    return map;
  }, []);

  // Firestore-synced confirmed passes for the signed-in user
  const [bookedTickets, setBookedTickets] = useState<BookedTicket[]>([]);

  // Derived seats for current match with user's confirmed bookings overlaid
  const seats = useMemo(() => {
    const base = baseSeatsByMatch[matchId] ?? [];
    const userBookedSeatIds = new Set(
      bookedTickets
        .filter((t) => t.matchId === matchId)
        .flatMap((t) => t.seats.map((s) => s.id))
    );
    if (userBookedSeatIds.size === 0) return base;
    return base.map((s) =>
      userBookedSeatIds.has(s.id) ? { ...s, status: 'booked' as const } : s
    );
  }, [baseSeatsByMatch, matchId, bookedTickets]);

  // O(1) Hash Map index for instant seat lookup by ID
  const seatHashMap = useMemo(() => {
    const map = new Map<string, SeatNode>();
    for (const s of seats) map.set(s.id, s);
    return map;
  }, [seats]);

  // Camera, Home Screen entry & Lighting states
  const [cameraMode, setCameraMode] = useState<CameraMode>('arrival');
  const [homeOverlayVisible, setHomeOverlayVisible] = useState(true);
  const [homeExiting, setHomeExiting] = useState(false);
  const homeExitTimerRef = useRef<number | null>(null);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>(
    CRICKET_MATCHES[0].defaultLighting
  );
  const [activeStandId, setActiveStandId] = useState<string | null>('NORTH-L');
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [recommendedSeatIds, setRecommendedSeatIds] = useState<string[]>([]);
  const [focusedSeatId, setFocusedSeatId] = useState<string | null>(null);

  // Hover state from 3D raycasting
  const [hoveredStandId, setHoveredStandId] = useState<string | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<SeatNode | null>(null);

  // UI overlays & collapsible dock state
  const [dockExpanded, setDockExpanded] = useState(true);
  const [seatDrawerOpen, setSeatDrawerOpen] = useState(false);
  const [finderDrawerOpen, setFinderDrawerOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'checkout' | 'wallet' | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Seat View T20 World Cup Drone & Fireworks Show (floodlights turn off automatically on View Seat)
  const [droneShowEnabled, setDroneShowEnabled] = useState(true);

  // Dual Stadium Audio System:
  // 1) Entry MP3 (/assets/aistudio/1204_de183188.MP3 — 1204) plays while entering the stadium (tunnel -> Player POV -> Whole Stadium)
  // 2) Seat View MP3 (/assets/aistudio/1204_1__e11e1dbb.MP3 — 1204(1)) plays whenever user taps "Seat View" while booking
  const entryAudioRef = useRef<HTMLAudioElement | null>(null);
  const seatViewAudioRef = useRef<HTMLAudioElement | null>(null);
  const entryFadeTimerRef = useRef<number | null>(null);
  const seatViewFadeTimerRef = useRef<number | null>(null);
  const entryMutedRef = useRef(false);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  cameraModeRef.current = cameraMode;

  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);

  const stopEntryFade = useCallback(() => {
    if (entryFadeTimerRef.current !== null) {
      window.clearInterval(entryFadeTimerRef.current);
      entryFadeTimerRef.current = null;
    }
  }, []);

  const stopSeatViewFade = useCallback(() => {
    if (seatViewFadeTimerRef.current !== null) {
      window.clearInterval(seatViewFadeTimerRef.current);
      seatViewFadeTimerRef.current = null;
    }
  }, []);

  const fadeOutSeatViewAudio = useCallback(() => {
    const audio = seatViewAudioRef.current;
    if (!audio || audio.paused) return;
    stopSeatViewFade();
    seatViewFadeTimerRef.current = window.setInterval(() => {
      if (!seatViewAudioRef.current) {
        stopSeatViewFade();
        return;
      }
      const nextVol = Math.max(0, seatViewAudioRef.current.volume - 0.12);
      seatViewAudioRef.current.volume = nextVol;
      if (nextVol <= 0.01) {
        seatViewAudioRef.current.pause();
        seatViewAudioRef.current.currentTime = 0;
        seatViewAudioRef.current.volume = 0.95;
        stopSeatViewFade();
      }
    }, 50);
  }, [stopSeatViewFade]);

  const startEntryAudio = useCallback(
    async (restartFromBeginning = false) => {
      const audio = entryAudioRef.current;
      if (!audio) return false;
      stopEntryFade();
      stopSeatViewFade();
      seatViewAudioRef.current?.pause();
      if (restartFromBeginning) {
        audio.currentTime = 0;
      }
      audio.volume = 0.85;
      audio.muted = false;
      try {
        await audio.play();
        setAudioPlaying(true);
        setAudioMuted(false);
        entryMutedRef.current = false;
        return true;
      } catch {
        setAudioPlaying(false);
        return false;
      }
    },
    [stopEntryFade, stopSeatViewFade]
  );

  const startSeatViewAudio = useCallback(
    async (restartFromBeginning = true) => {
      const audio = seatViewAudioRef.current;
      if (!audio) return false;
      stopEntryFade();
      stopSeatViewFade();
      entryAudioRef.current?.pause();
      if (restartFromBeginning) {
        audio.currentTime = 0;
      }
      audio.volume = 0.95;
      audio.muted = false;
      try {
        await audio.play();
        setAudioPlaying(true);
        setAudioMuted(false);
        return true;
      } catch {
        setAudioPlaying(false);
        return false;
      }
    },
    [stopEntryFade, stopSeatViewFade]
  );

  const toggleStadiumAudio = useCallback(() => {
    const isSeatView = cameraModeRef.current === 'seat-view';
    const activeAudio = isSeatView ? seatViewAudioRef.current : entryAudioRef.current;
    if (!activeAudio) return;

    if (!activeAudio.paused && !audioMuted) {
      stopEntryFade();
      stopSeatViewFade();
      entryAudioRef.current?.pause();
      seatViewAudioRef.current?.pause();
      if (!isSeatView) {
        entryMutedRef.current = true;
      }
      setAudioPlaying(false);
      setAudioMuted(true);
    } else {
      setAudioMuted(false);
      if (isSeatView) {
        void startSeatViewAudio(false);
      } else {
        entryMutedRef.current = false;
        void startEntryAudio(false);
      }
    }
  }, [audioMuted, startEntryAudio, startSeatViewAudio, stopEntryFade, stopSeatViewFade]);

  // Initialize both MP3 tracks once on mount
  useEffect(() => {
    const entryAudio = new Audio('/assets/aistudio/1204_de183188.MP3');
    entryAudio.loop = true;
    entryAudio.preload = 'auto';
    entryAudio.volume = 0.85;
    entryAudioRef.current = entryAudio;

    const seatViewAudio = new Audio('/assets/aistudio/1204_1__e11e1dbb.MP3');
    seatViewAudio.loop = true;
    seatViewAudio.preload = 'auto';
    seatViewAudio.volume = 0.95;
    seatViewAudioRef.current = seatViewAudio;

    const syncPlayingState = () => {
      const playing = !entryAudio.paused || !seatViewAudio.paused;
      setAudioPlaying(playing);
    };

    entryAudio.addEventListener('play', syncPlayingState);
    entryAudio.addEventListener('pause', syncPlayingState);
    seatViewAudio.addEventListener('play', syncPlayingState);
    seatViewAudio.addEventListener('pause', syncPlayingState);

    return () => {
      stopEntryFade();
      stopSeatViewFade();
      if (homeExitTimerRef.current !== null) {
        window.clearTimeout(homeExitTimerRef.current);
        homeExitTimerRef.current = null;
      }
      entryAudio.removeEventListener('play', syncPlayingState);
      entryAudio.removeEventListener('pause', syncPlayingState);
      seatViewAudio.removeEventListener('play', syncPlayingState);
      seatViewAudio.removeEventListener('pause', syncPlayingState);
      entryAudio.pause();
      seatViewAudio.pause();
      entryAudio.src = '';
      seatViewAudio.src = '';
      entryAudioRef.current = null;
      seatViewAudioRef.current = null;
    };
  }, [stopEntryFade, stopSeatViewFade]);

  // Smoothly fade out Seat View audio (1204(1)) whenever exiting Seat View
  useEffect(() => {
    if (cameraMode !== 'seat-view') {
      fadeOutSeatViewAudio();
    }
  }, [cameraMode, fadeOutSeatViewAudio]);

  const handleEnterStadium = useCallback(
    (targetMode: 'player-pov' | 'overview' | 'stand' = 'player-pov') => {
      if (homeExitTimerRef.current !== null) {
        window.clearTimeout(homeExitTimerRef.current);
        homeExitTimerRef.current = null;
      }
      setCameraMode(targetMode);
      if (homeOverlayVisible) {
        setHomeExiting(true);
        homeExitTimerRef.current = window.setTimeout(() => {
          setHomeOverlayVisible(false);
          setHomeExiting(false);
          homeExitTimerRef.current = null;
        }, 680);
      }
      // Play 1204 audio while entering the stadium (unless explicitly muted by user)
      if (!entryMutedRef.current) {
        void startEntryAudio(false);
      }
    },
    [homeOverlayVisible, startEntryAudio]
  );

  const handleReturnHome = useCallback(() => {
    if (homeExitTimerRef.current !== null) {
      window.clearTimeout(homeExitTimerRef.current);
      homeExitTimerRef.current = null;
    }
    setSeatDrawerOpen(false);
    setFinderDrawerOpen(false);
    setCameraMode('arrival');
    setHomeOverlayVisible(true);
    setHomeExiting(false);
    fadeOutSeatViewAudio();
  }, [fadeOutSeatViewAudio]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      setUser(null);
      return;
    }
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void syncUserProfile(firebaseUser).catch(() => {
          // Non-blocking background profile sync
        });
      } else {
        setBookedTickets([]);
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time booking sync — ONLY active when authenticated (zero reads in Guest Mode)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeUserBookings(
      user.uid,
      (tickets) => setBookedTickets(tickets),
      () => {
        showNotice('Unable to sync saved passes right now.');
      }
    );
    return () => unsub();
  }, [authReady, user, showNotice]);

  // Keyboard shortcuts: 'H' toggles bottom dock, 'Esc' exits Seat View or Player POV
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'h' || e.key === 'H') {
        setDockExpanded((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (cameraMode === 'seat-view') {
          setCameraMode('stand');
        } else if (cameraMode === 'player-pov') {
          setCameraMode('overview');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cameraMode]);

  const handleSwitchMatch = (newMatchId: string) => {
    const m = CRICKET_MATCHES.find((item) => item.id === newMatchId);
    if (!m) return;
    setMatchId(newMatchId);
    setSelectedSeatIds([]);
    setRecommendedSeatIds([]);
    setFocusedSeatId(null);
    setLightingPreset(m.defaultLighting);
  };

  const handleSelectStand = useCallback((standId: string) => {
    setActiveStandId(standId);
    setHoveredStandId(null);
    setCameraMode('stand');
  }, []);

  const handleToggleSeat = useCallback(
    (seatId: string) => {
      const seat = seatHashMap.get(seatId);
      if (!seat || seat.status === 'booked') return;

      setFocusedSeatId(seatId);
      setActiveStandId(seat.standId);

      setSelectedSeatIds((prev) => {
        if (prev.includes(seatId)) {
          return prev.filter((id) => id !== seatId);
        }
        if (prev.length > 0) {
          const firstSeat = seatHashMap.get(prev[0]);
          if (firstSeat && firstSeat.standId !== seat.standId) {
            showNotice(`Switched selection to ${STAND_MAP[seat.standId]?.shortName}.`);
            return [seatId];
          }
        }
        if (prev.length >= MAX_SEATS_PER_BOOKING) {
          showNotice(`Maximum ${MAX_SEATS_PER_BOOKING} seats per digital pass.`);
          return prev;
        }
        return [...prev, seatId];
      });
    },
    [seatHashMap, showNotice]
  );

  const handleEnterSeatView = useCallback(
    (seatId: string) => {
      const seat = seatHashMap.get(seatId);
      if (!seat) return;
      setActiveStandId(seat.standId);
      setFocusedSeatId(seat.id);
      setSeatDrawerOpen(false);
      setFinderDrawerOpen(false);
      setDroneShowEnabled(true);
      setCameraMode('seat-view');
      // Always start 1204(1) audio fresh from the beginning when entering Seat View while booking
      void startSeatViewAudio(true);
    },
    [seatHashMap, startSeatViewAudio]
  );

  const handleEnterDefaultSeatView = () => {
    const targetId =
      focusedSeatId ??
      selectedSeatIds[selectedSeatIds.length - 1] ??
      seats.find(
        (s) =>
          s.standId === (activeStandId ?? 'NORTH-L') && s.rowIndex === 3 && s.seatNumber === 10
      )?.id ??
      seats[0]?.id;
    if (targetId) handleEnterSeatView(targetId);
  };

  const handleStepSeatInView = (delta: -1 | 1) => {
    if (!focusedSeatId) return;
    const curr = seatHashMap.get(focusedSeatId);
    if (!curr) return;
    const nextNum = curr.seatNumber + delta;
    if (nextNum < 1 || nextNum > 20) return;
    const nextId = `${curr.standId}-${curr.rowLabel}-${String(nextNum).padStart(2, '0')}`;
    if (seatHashMap.has(nextId)) {
      setFocusedSeatId(nextId);
    }
  };

  const handleStepRowInView = (delta: -1 | 1) => {
    if (!focusedSeatId) return;
    const curr = seatHashMap.get(focusedSeatId);
    if (!curr) return;
    const stand = STAND_MAP[curr.standId];
    if (!stand) return;
    const nextRowIdx = curr.rowIndex + delta;
    if (nextRowIdx < 0 || nextRowIdx >= stand.rowLabels.length) return;
    const nextRowLabel = stand.rowLabels[nextRowIdx];
    const nextId = `${curr.standId}-${nextRowLabel}-${String(curr.seatNumber).padStart(2, '0')}`;
    if (seatHashMap.has(nextId)) {
      setFocusedSeatId(nextId);
    }
  };

  // Enforce Guest Mode booking gate
  const handleRequestCheckout = () => {
    if (!user) {
      setPendingPostAuthAction('checkout');
      setAuthModalReason('booking-required');
      setAuthModalOpen(true);
      return;
    }
    setModalMode('checkout');
  };

  const handleRequestWallet = () => {
    if (!user) {
      setPendingPostAuthAction('wallet');
      setAuthModalReason('passes-required');
      setAuthModalOpen(true);
      return;
    }
    setModalMode('wallet');
  };

  const handleCompleteBooking = async (ticket: BookedTicket) => {
    if (!user) {
      throw new Error('Authentication required to book tickets.');
    }
    await saveBookingToFirestore(user, ticket);
    setSelectedSeatIds([]);
    setRecommendedSeatIds([]);
    showNotice(`Booking ${ticket.bookingId} confirmed and saved to My Passes.`);
  };

  const handleCancelTicket = async (bookingId: string) => {
    const target = bookedTickets.find((t) => t.bookingId === bookingId);
    await cancelBookingInFirestore(bookingId);
    if (target) {
      showNotice(
        `Booking ${target.bookingId} cancelled · ${target.seats.length} seat${
          target.seats.length > 1 ? 's' : ''
        } released back to stadium.`
      );
    }
  };

  const selectedSeats = useMemo(
    () =>
      selectedSeatIds.map((id) => seatHashMap.get(id)).filter((s): s is SeatNode => Boolean(s)),
    [selectedSeatIds, seatHashMap]
  );

  const selectedTotalInr = useMemo(
    () => selectedSeats.reduce((acc, s) => acc + s.priceInr, 0),
    [selectedSeats]
  );

  const focusedSeat = focusedSeatId ? seatHashMap.get(focusedSeatId) ?? null : null;
  const activeStand = activeStandId ? STAND_MAP[activeStandId] ?? null : null;
  const hoveredStand = hoveredStandId ? STAND_MAP[hoveredStandId] ?? null : null;

  const hoveredStandAvailable = useMemo(() => {
    if (!hoveredStandId) return 0;
    let count = 0;
    for (const s of seats) {
      if (s.standId === hoveredStandId && s.status === 'available') count++;
    }
    return count;
  }, [hoveredStandId, seats]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B111B] select-none">
      {/* FULL-VIEWPORT 3D WEBGL NARENDRA MODI STADIUM */}
      <StadiumViewport
        seats={seats}
        matchShortTitle={currentMatch.shortTitle}
        cameraMode={cameraMode}
        activeStandId={activeStandId}
        selectedSeatIds={selectedSeatIds}
        recommendedSeatIds={recommendedSeatIds}
        focusedSeatId={focusedSeatId}
        lightingPreset={lightingPreset}
        droneShowEnabled={droneShowEnabled}
        onSelectStand={handleSelectStand}
        onToggleSeat={handleToggleSeat}
        onHoverStand={setHoveredStandId}
        onHoverSeat={setHoveredSeat}
        onEnterSeatView={handleEnterSeatView}
      />

      {/* TOP BAR CONTRACT: 1 ROW, 3 ZONES SEPARATED BY GAP-8 */}
      <header className="fixed top-0 left-0 right-0 z-40 h-14 px-6 bg-[#0B111B]/95 border-b border-slate-800/90 flex items-center justify-between gap-8">
        {/* Zone 1: Single Wordmark (returns to Home Entry) */}
        <button
          type="button"
          onClick={handleReturnHome}
          className="font-display text-lg font-bold tracking-tight text-slate-50 hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
        >
          CricPass
        </button>

        {/* Zone 2: 5 Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={() => {
              setSeatDrawerOpen(false);
              setFinderDrawerOpen(false);
              if (cameraMode === 'arrival') {
                handleEnterStadium('overview');
              } else {
                setCameraMode('overview');
              }
            }}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === 'overview' && !seatDrawerOpen && !finderDrawerOpen
                ? 'border-amber-400 text-white'
                : 'border-transparent hover:text-white'
            }`}
          >
            Stadium Bowl
          </button>
          <button
            type="button"
            onClick={() => {
              if (cameraMode === 'arrival') handleEnterStadium('stand');
              setFinderDrawerOpen(false);
              setSeatDrawerOpen((prev) => !prev);
            }}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              seatDrawerOpen ? 'border-amber-400 text-white' : 'border-transparent hover:text-white'
            }`}
          >
            Stand Map
          </button>
          <button
            type="button"
            onClick={() => {
              if (cameraMode === 'arrival') handleEnterStadium('overview');
              setSeatDrawerOpen(false);
              setFinderDrawerOpen((prev) => !prev);
            }}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              finderDrawerOpen
                ? 'border-amber-400 text-white'
                : 'border-transparent hover:text-white'
            }`}
          >
            Seat Finder
          </button>
          <button
            type="button"
            onClick={handleRequestWallet}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              modalMode === 'wallet'
                ? 'border-amber-400 text-white'
                : 'border-transparent hover:text-white'
            }`}
          >
            My Passes{user && bookedTickets.length > 0 ? ` (${bookedTickets.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => {
              setPendingPostAuthAction(null);
              setAuthModalReason('account');
              setAuthModalOpen(true);
            }}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              authModalOpen ? 'border-amber-400 text-white' : 'border-transparent hover:text-white'
            }`}
          >
            {user ? user.displayName?.split(' ')[0] || 'Account' : 'Sign In'}
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action Button */}
        <div className="flex items-center shrink-0">
          {selectedSeats.length > 0 ? (
            <button
              type="button"
              onClick={handleRequestCheckout}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 font-mono-tabular"
            >
              {!user && <Lock className="w-3.5 h-3.5" />}
              {user
                ? `Book ${selectedSeats.length} Seat${selectedSeats.length > 1 ? 's' : ''} · ₹${selectedTotalInr.toLocaleString('en-IN')}`
                : `Sign In to Book (${selectedSeats.length})`}
            </button>
          ) : (
            <button
              type="button"
              data-enter-stadium={cameraMode === 'arrival' ? 'true' : undefined}
              onClick={() => {
                if (cameraMode === 'arrival') {
                  handleEnterStadium('player-pov');
                } else if (cameraMode === 'player-pov') {
                  setCameraMode('overview');
                } else if (cameraMode === 'seat-view') {
                  setCameraMode('stand');
                } else {
                  setSeatDrawerOpen(false);
                  setFinderDrawerOpen(true);
                }
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              {cameraMode === 'arrival'
                ? 'Enter Stadium'
                : cameraMode === 'player-pov'
                  ? 'Select Seats'
                  : cameraMode === 'seat-view'
                    ? 'Exit Seat View'
                    : 'Find Best Seats'}
            </button>
          )}
        </div>
      </header>

      {/* FULL-BLEED PLAYER WALKOUT TUNNEL HOME SCREEN */}
      <StadiumHomeScreen
        visible={homeOverlayVisible}
        exiting={homeExiting}
        matches={CRICKET_MATCHES}
        currentMatch={currentMatch}
        user={user}
        audioPlaying={audioPlaying}
        onSelectMatch={handleSwitchMatch}
        onEnterPlayerPov={() => handleEnterStadium('player-pov')}
        onEnterWholeStadium={() => handleEnterStadium('overview')}
        onOpenSignIn={() => {
          setPendingPostAuthAction(null);
          setAuthModalReason('account');
          setAuthModalOpen(true);
        }}
        onToggleAudio={toggleStadiumAudio}
      />

      {/* PLAYER POV INSIDE THE STADIUM HUD */}
      {cameraMode === 'player-pov' && (
        <>
          <div className="fixed top-[68px] left-5 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={handleReturnHome}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0E1624]/95 border border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-800 shadow-xl transition-colors whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5" />
              Home
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('overview')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white shadow-xl transition-colors whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5" />
              Whole Stadium
            </button>
          </div>

          <div className="fixed inset-x-0 bottom-5 z-30 flex flex-col items-center gap-2 px-4 pointer-events-none">
            <div className="pointer-events-auto max-w-full bg-[#0E1624]/95 border border-slate-700/80 rounded-xl px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2">
              <div className="flex items-center gap-2 text-xs">
                <UserRound className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-semibold text-slate-50 whitespace-nowrap">
                  Player Walkout POV
                </span>
                <span className="text-slate-500 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-300 whitespace-nowrap hidden sm:inline">
                  {currentMatch.shortTitle} · Motera Outfield
                </span>
              </div>

              <div className="h-5 w-px bg-slate-800 hidden md:block" />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCameraMode('overview')}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                >
                  <Compass className="w-3.5 h-3.5" />
                  Whole Stadium &amp; Select Seats
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeStandId) setActiveStandId('NORTH-L');
                    setCameraMode('stand');
                    setSeatDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#141F32] border border-slate-700/70 text-slate-200 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Grid2x2 className="w-3.5 h-3.5" />
                  Stand Map
                </button>
                <button
                  type="button"
                  data-anthem-toggle="true"
                  onClick={toggleStadiumAudio}
                  title={audioPlaying ? 'Mute stadium audio' : 'Play stadium audio'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    audioPlaying
                      ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                      : 'bg-[#141F32] border-slate-700/70 text-slate-300 hover:text-white'
                  }`}
                >
                  {audioPlaying ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  {audioPlaying ? 'Sound On' : 'Sound Off'}
                </button>
              </div>
            </div>

            <div className="pointer-events-none text-[11px] text-slate-300 bg-[#0B111B]/85 border border-slate-800/80 rounded-md px-3 py-1 whitespace-nowrap">
              Drag to look 360° around the stadium · Tap Whole Stadium &amp; Select Seats to book
            </div>
          </div>
        </>
      )}

      {/* TOP-LEFT CONTEXTUAL NAVIGATION ANCHOR (Clean Corner Placement) */}
      {cameraMode === 'overview' && !finderDrawerOpen && (
        <div className="fixed top-[68px] left-5 z-20 pointer-events-none max-w-[calc(100vw-2.5rem)] bg-[#0E1624]/92 border border-slate-700/75 rounded-lg px-3.5 py-2 shadow-lg text-xs text-slate-200 whitespace-nowrap truncate">
          Tap any stand on the 3D bowl to pick seats · Drag anytime to rotate
        </div>
      )}

      {cameraMode === 'stand' && activeStand && !finderDrawerOpen && (
        <div className="fixed top-[68px] left-5 z-20 max-w-[calc(100vw-2.5rem)] bg-[#0E1624]/95 border border-slate-700/80 rounded-xl px-3 py-2 shadow-xl flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSeatDrawerOpen(false);
              setCameraMode('overview');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Stands
          </button>

          <div className="min-w-0 pr-1">
            <div className="text-xs font-semibold text-slate-50 truncate">{activeStand.name}</div>
            <div className="text-[11px] text-slate-400 whitespace-nowrap">
              Tap 3D seats to reserve · Double-tap for Seat View
            </div>
          </div>

          <button
            type="button"
            onClick={handleEnterDefaultSeatView}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            Seat View
          </button>
        </div>
      )}

      {cameraMode === 'seat-view' && focusedSeat && (
        <div className="fixed top-[68px] left-5 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCameraMode('stand')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-100 text-slate-950 hover:bg-white shadow-xl transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Pick Another Seat
          </button>
          <button
            type="button"
            onClick={() => setCameraMode('overview')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#0E1624]/95 border border-slate-700/80 text-slate-200 hover:text-white hover:bg-slate-800 shadow-xl transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            All Stands
          </button>
        </div>
      )}

      {/* TOP-RIGHT COMPACT FIXTURE SWITCHER + GUEST MODE INDICATOR */}
      {(cameraMode === 'overview' || cameraMode === 'stand') && !seatDrawerOpen && (
        <div className="hidden lg:flex fixed top-[68px] right-5 z-20 items-center gap-3 bg-[#0E1624]/92 border border-slate-700/75 rounded-lg px-3.5 py-2 shadow-lg">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-400 whitespace-nowrap">Match</span>
            <select
              aria-label="Switch cricket match fixture"
              value={currentMatch.id}
              onChange={(e) => handleSwitchMatch(e.target.value)}
              className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer pr-1"
            >
              {CRICKET_MATCHES.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#0F1726] text-slate-100">
                  {m.shortTitle} · {m.dateLabel}
                </option>
              ))}
            </select>
          </div>
          {!user && (
            <>
              <div className="h-3.5 w-px bg-slate-700" />
              <button
                type="button"
                onClick={() => {
                  setPendingPostAuthAction(null);
                  setAuthModalReason('account');
                  setAuthModalOpen(true);
                }}
                className="text-[11px] text-amber-400 hover:text-amber-300 font-medium whitespace-nowrap"
              >
                Guest Mode · Sign In
              </button>
            </>
          )}
        </div>
      )}

      {/* NON-INTRUSIVE HOVER TELEMETRY READOUT (Bottom-Left above Dock) */}
      {cameraMode === 'overview' && hoveredStand && !finderDrawerOpen && (
        <div className="fixed left-5 bottom-24 z-20 pointer-events-none bg-[#0E1624]/95 border border-slate-700/80 rounded-lg px-4 py-3 max-w-xs space-y-1 shadow-xl">
          <div className="text-sm font-semibold text-slate-50">{hoveredStand.name}</div>
          <div className="text-xs text-slate-300 font-mono-tabular">
            {hoveredStand.tier} · {hoveredStandAvailable} open · From ₹
            {hoveredStand.basePriceInr.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-amber-400">
            {hoveredStand.sightlineTag} · Tap to view 3D seats
          </div>
        </div>
      )}

      {cameraMode === 'stand' && hoveredSeat && !finderDrawerOpen && (
        <div className="fixed left-5 bottom-24 z-20 pointer-events-none bg-[#0E1624]/95 border border-slate-700/80 rounded-lg px-4 py-3 max-w-xs space-y-1 shadow-xl">
          <div className="text-sm font-semibold text-slate-50 font-mono-tabular">
            {STAND_MAP[hoveredSeat.standId]?.shortName} · Row {hoveredSeat.rowLabel} · Seat{' '}
            {hoveredSeat.seatNumber}
          </div>
          <div className="text-xs text-slate-300 font-mono-tabular">
            ₹{hoveredSeat.priceInr.toLocaleString('en-IN')} · {hoveredSeat.distanceToPitchM}m to
            pitch · Elev {hoveredSeat.elevationM}m
          </div>
          <div className="text-xs text-slate-400">
            {hoveredSeat.status === 'booked'
              ? 'Already Reserved'
              : 'Tap to toggle selection · Double-tap for Seat View'}
          </div>
        </div>
      )}

      {/* TRANSIENT NOTICE TOAST */}
      {statusNotice && (
        <div className="fixed top-[68px] right-5 z-40 bg-[#152236] border border-amber-500/60 text-slate-100 text-xs px-4 py-2.5 rounded-lg shadow-xl max-w-sm">
          {statusNotice}
        </div>
      )}

      {/* DEDICATED BOTTOM-CENTER FIRST-PERSON SEAT VIEW BAR (Always Centered, Never Clipped) */}
      {cameraMode === 'seat-view' && focusedSeat && (
        <div className="fixed inset-x-0 bottom-5 z-30 flex flex-col items-center gap-2 px-4 pointer-events-none">
          <div className="pointer-events-auto max-w-full bg-[#0E1624]/95 border border-slate-700/80 rounded-xl px-4 py-2.5 shadow-2xl flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {/* Current Seat Info */}
            <div className="flex items-center gap-2 text-xs">
              <Eye className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-semibold text-slate-50 whitespace-nowrap">
                {STAND_MAP[focusedSeat.standId]?.shortName} · Row {focusedSeat.rowLabel} · Seat{' '}
                {focusedSeat.seatNumber}
              </span>
              <span className="text-slate-500 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-tabular text-slate-300 whitespace-nowrap">
                {focusedSeat.distanceToPitchM}m to pitch · ₹
                {focusedSeat.priceInr.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="h-5 w-px bg-slate-800 hidden md:block" />

            {/* Row & Seat Comparison Steppers */}
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-0.5 bg-[#141F32] p-0.5 rounded-lg border border-slate-700/70">
                <button
                  type="button"
                  onClick={() => handleStepRowInView(-1)}
                  title="Move one row closer to pitch"
                  aria-label="Move one row closer to pitch"
                  className="px-2 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors inline-flex items-center gap-0.5 whitespace-nowrap"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                  Row
                </button>
                <button
                  type="button"
                  onClick={() => handleStepRowInView(1)}
                  title="Move one row higher"
                  aria-label="Move one row higher"
                  className="px-2 py-1 rounded-md text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors inline-flex items-center gap-0.5 whitespace-nowrap"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                  Row
                </button>
              </div>

              <div className="inline-flex items-center gap-0.5 bg-[#141F32] p-0.5 rounded-lg border border-slate-700/70">
                <button
                  type="button"
                  onClick={() => handleStepSeatInView(-1)}
                  title="Previous seat in row"
                  aria-label="Previous seat in row"
                  className="p-1.5 rounded-md text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepSeatInView(1)}
                  title="Next seat in row"
                  aria-label="Next seat in row"
                  className="p-1.5 rounded-md text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {focusedSeat.status !== 'booked' ? (
                <button
                  type="button"
                  onClick={() => handleToggleSeat(focusedSeat.id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    selectedSeatIds.includes(focusedSeat.id)
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  }`}
                >
                  {selectedSeatIds.includes(focusedSeat.id) ? 'Seat Selected' : 'Select This Seat'}
                </button>
              ) : (
                <span className="px-2.5 py-1 text-xs font-medium text-slate-400 whitespace-nowrap">
                  Already Reserved
                </span>
              )}
              <button
                type="button"
                onClick={() => setDroneShowEnabled((prev) => !prev)}
                title={
                  droneShowEnabled
                    ? 'Turn stadium floodlights back on'
                    : 'Turn off floodlights & start T20 World Cup Drone & Fireworks Show'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  droneShowEnabled
                    ? 'bg-sky-500/15 border-sky-400/60 text-sky-300'
                    : 'bg-[#141F32] border-slate-700/70 text-slate-300 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {droneShowEnabled ? 'Drone Show' : 'Match Lights'}
              </button>
              <button
                type="button"
                data-anthem-toggle="true"
                onClick={toggleStadiumAudio}
                title={audioPlaying ? 'Mute Stadium Audio' : 'Play Stadium Audio'}
                aria-label={audioPlaying ? 'Mute stadium audio' : 'Play stadium audio'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  audioPlaying
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                    : 'bg-[#141F32] border-slate-700/70 text-slate-300 hover:text-white'
                }`}
              >
                {audioPlaying ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {audioPlaying ? 'Sound On' : 'Sound Off'}
              </button>
            </div>
          </div>

          <div className="pointer-events-none text-[11px] text-slate-300 bg-[#0B111B]/85 border border-slate-800/80 rounded-md px-3 py-1 whitespace-nowrap">
            Drag to look 360° · Press Esc to exit seat view
          </div>
        </div>
      )}

      {/* PROPERLY CENTERED, LABELED BOTTOM CONTROL DOCK (Overview & Stand Modes Only) */}
      {(cameraMode === 'overview' || cameraMode === 'stand') && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 pointer-events-none">
          {dockExpanded ? (
            <div className="pointer-events-auto max-w-full overflow-x-auto stadium-scroll bg-[#0E1624]/95 border border-slate-700/80 rounded-xl px-4 py-2.5 shadow-2xl flex items-center gap-4">
              {/* Group 1: Camera View */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
                  View
                </span>
                <div className="flex items-center gap-1 p-1 bg-[#141F32] rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setSeatDrawerOpen(false);
                      setFinderDrawerOpen(false);
                      setCameraMode('player-pov');
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <UserRound className="w-3.5 h-3.5" />
                    Player POV
                  </button>
                  <button
                    type="button"
                    onClick={() => setCameraMode('overview')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      cameraMode === 'overview'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    Whole Stadium
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!activeStandId) setActiveStandId('NORTH-L');
                      setCameraMode('stand');
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      cameraMode === 'stand'
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Grid2x2 className="w-3.5 h-3.5" />
                    Stand Seats
                  </button>
                  <button
                    type="button"
                    onClick={handleEnterDefaultSeatView}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-300 hover:text-white transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Seat View
                  </button>
                </div>
              </div>

              <div className="h-6 w-px bg-slate-800 shrink-0" />

              {/* Group 2: Stand Switcher */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
                  Stand
                </span>
                <select
                  aria-label="Select stadium stand"
                  value={activeStandId ?? 'NORTH-L'}
                  onChange={(e) => handleSelectStand(e.target.value)}
                  className="px-3 py-1.5 text-xs bg-[#141F32] border border-slate-700/80 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500 max-w-[195px]"
                >
                  {STADIUM_STANDS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shortName} · ₹{s.basePriceInr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="h-6 w-px bg-slate-800 shrink-0" />

              {/* Group 3: Stadium Lighting */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-medium text-slate-400 hidden sm:inline">
                  Light
                </span>
                <div className="flex items-center gap-1 p-1 bg-[#141F32] rounded-lg">
                  <button
                    type="button"
                    onClick={() => setLightingPreset('floodlights')}
                    title="Night LED Floodlights"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                      lightingPreset === 'floodlights'
                        ? 'bg-slate-700 text-white font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    Night
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightingPreset('twilight')}
                    title="Evening Twilight"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                      lightingPreset === 'twilight'
                        ? 'bg-slate-700 text-white font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Sunset className="w-3.5 h-3.5" />
                    Twilight
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightingPreset('daylight')}
                    title="Afternoon Daylight"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                      lightingPreset === 'daylight'
                        ? 'bg-slate-700 text-white font-medium'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    Day
                  </button>
                </div>
              </div>

              <div className="h-6 w-px bg-slate-800 shrink-0" />

              {/* Group 4: Stadium Audio Toggle */}
              <button
                type="button"
                data-anthem-toggle="true"
                onClick={toggleStadiumAudio}
                title={audioPlaying ? 'Mute stadium audio' : 'Play stadium audio'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  audioPlaying
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                    : 'bg-[#141F32] border-slate-700/80 text-slate-300 hover:text-white'
                }`}
              >
                {audioPlaying ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {audioPlaying ? 'Sound On' : 'Sound Off'}
              </button>

              {/* Mobile-Only Quick Access */}
              <div className="flex md:hidden items-center gap-1.5 pl-2 border-l border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setFinderDrawerOpen(false);
                    setSeatDrawerOpen((prev) => !prev);
                  }}
                  aria-label="Open 2D Stand Map"
                  className="p-2 rounded-lg bg-[#141F32] text-slate-200 hover:text-white"
                >
                  <Grid2x2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSeatDrawerOpen(false);
                    setFinderDrawerOpen((prev) => !prev);
                  }}
                  aria-label="Open Seat Finder"
                  className="p-2 rounded-lg bg-[#141F32] text-slate-200 hover:text-white"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRequestWallet}
                  aria-label="Open My Passes"
                  className="p-2 rounded-lg bg-[#141F32] text-slate-200 hover:text-white"
                >
                  <Ticket className="w-4 h-4" />
                </button>
              </div>

              {/* Inline Collapse Control */}
              <button
                type="button"
                onClick={() => setDockExpanded(false)}
                title="Hide Controls (H)"
                aria-label="Hide stadium controls"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDockExpanded(true)}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-100 hover:text-white bg-[#0E1624]/95 border border-slate-700/80 rounded-xl shadow-2xl transition-colors whitespace-nowrap"
            >
              <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
              Stadium Controls (H)
            </button>
          )}
        </div>
      )}

      {/* ON-DEMAND DRAWERS & MODALS */}
      <StandSeatDrawer
        isOpen={seatDrawerOpen}
        activeStandId={activeStandId}
        seats={seats}
        selectedSeatIds={selectedSeatIds}
        recommendedSeatIds={recommendedSeatIds}
        onClose={() => setSeatDrawerOpen(false)}
        onSelectStand={handleSelectStand}
        onToggleSeat={handleToggleSeat}
        onEnterSeatView={handleEnterSeatView}
      />

      <SeatFinderDrawer
        isOpen={finderDrawerOpen}
        seats={seats}
        activeStandId={activeStandId}
        onClose={() => setFinderDrawerOpen(false)}
        onHighlightRecommended={(ids) => {
          setRecommendedSeatIds(ids);
          if (ids.length > 0) {
            const first = seatHashMap.get(ids[0]);
            if (first) {
              setFocusedSeatId(first.id);
              setActiveStandId(first.standId);
              setCameraMode('stand');
            }
          }
        }}
        onApplySeatSelection={(ids, standId) => {
          setActiveStandId(standId);
          setSelectedSeatIds(ids);
          setFocusedSeatId(ids[0] ?? null);
          setCameraMode('stand');
          setFinderDrawerOpen(false);
          showNotice(`Selected ${ids.length} seat(s) in ${STAND_MAP[standId]?.shortName}.`);
        }}
        onPreviewSeatView={(seatId, standId) => {
          setActiveStandId(standId);
          handleEnterSeatView(seatId);
        }}
      />

      <BookingModal
        mode={modalMode}
        user={user}
        match={currentMatch}
        selectedSeats={selectedSeats}
        bookedTickets={bookedTickets}
        onClose={() => setModalMode(null)}
        onCompleteBooking={handleCompleteBooking}
        onCancelTicket={handleCancelTicket}
        onRemoveSelectedSeat={(seatId) =>
          setSelectedSeatIds((prev) => prev.filter((id) => id !== seatId))
        }
        onPreviewSeatFromCheckout={handleEnterSeatView}
        onRequireSignIn={() => {
          setModalMode(null);
          setPendingPostAuthAction('checkout');
          setAuthModalReason('booking-required');
          setAuthModalOpen(true);
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        user={user}
        reason={authModalReason}
        selectedSeatCount={selectedSeats.length}
        activePassCount={bookedTickets.length}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingPostAuthAction(null);
        }}
        onContinueAsGuest={() => {
          setAuthModalOpen(false);
          setPendingPostAuthAction(null);
          if (cameraMode === 'arrival') handleEnterStadium('overview');
          showNotice('Browsing in Guest Mode · Sign in anytime to book tickets.');
        }}
        onAuthSuccess={(signedInUser) => {
          setAuthModalOpen(false);
          showNotice(`Signed in as ${signedInUser.displayName || signedInUser.email}.`);
          if (pendingPostAuthAction === 'checkout') {
            setModalMode('checkout');
          } else if (pendingPostAuthAction === 'wallet') {
            setModalMode('wallet');
          } else if (cameraMode === 'arrival') {
            handleEnterStadium('overview');
          }
          setPendingPostAuthAction(null);
        }}
        onOpenPasses={() => setModalMode('wallet')}
      />
    </div>
  );
}
