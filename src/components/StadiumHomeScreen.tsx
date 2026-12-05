import type { User } from 'firebase/auth';
import { ArrowRight, Compass, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';
import { VENUE_CAPACITY, VENUE_LOCATION, VENUE_NAME } from '../data/stadiumData';
import type { CricketMatch } from '../types/stadium';

interface StadiumHomeScreenProps {
  visible: boolean;
  exiting: boolean;
  matches: CricketMatch[];
  currentMatch: CricketMatch;
  user: User | null;
  audioPlaying: boolean;
  onSelectMatch: (matchId: string) => void;
  onEnterPlayerPov: () => void;
  onEnterWholeStadium: () => void;
  onOpenSignIn: () => void;
  onToggleAudio: () => void;
}

export default function StadiumHomeScreen({
  visible,
  exiting,
  matches,
  currentMatch,
  user,
  audioPlaying,
  onSelectMatch,
  onEnterPlayerPov,
  onEnterWholeStadium,
  onOpenSignIn,
  onToggleAudio,
}: StadiumHomeScreenProps) {
  const [imageFailed, setImageFailed] = useState(false);

  if (!visible) return null;

  return (
    <section
      aria-label="Narendra Modi Stadium Entry Home Screen"
      className={`fixed inset-0 top-14 z-30 overflow-hidden bg-[#060a12] transition-opacity duration-700 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
      }`}
    >
      {/* Full-Bleed Player Walkout Tunnel Entry Photograph */}
      <div
        className={`absolute inset-0 transition-transform duration-700 ease-out will-change-transform ${
          exiting ? 'scale-110' : 'scale-100'
        }`}
      >
        {!imageFailed ? (
          <img
            src="/assets/aistudio/image_752efff8.png"
            alt="Player walkout tunnel view into Narendra Modi Stadium, Motera, Ahmedabad"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-b from-[#0b1322] via-[#0e1c2b] to-[#060a12]" />
        )}

        {/* Measured cinema scrims: keep tunnel, pitch, stands & floodlights open while guaranteeing crisp text contrast */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#050912]/95 via-[#050912]/35 to-[#050912]/35" />
        <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-[#050912]/95 via-[#050912]/72 to-transparent" />
      </div>

      {/* Bottom Editorial Matchday Entry Stage */}
      <div className="relative z-10 h-full max-w-6xl mx-auto px-6 pb-8 pt-6 flex flex-col justify-end">
        <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-8 items-end">
          {/* Left Column: Venue Context, Headline & Primary Walkout Action */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300">
              <span className="text-amber-400 font-semibold">{VENUE_NAME}</span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span>{VENUE_LOCATION}</span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="font-mono-tabular">{VENUE_CAPACITY} Seats</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-slate-50 leading-[1.1] tracking-tight text-balance max-w-xl">
              Step out through the player tunnel into Motera
            </h1>

            <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
              Walk onto the outfield in Player POV, inspect the full 132,000-seat 3D bowl at your
              own pace, and preview every sightline before reserving your seat.
            </p>

            {/* Primary & Secondary Entry Actions */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-enter-stadium="true"
                onClick={onEnterPlayerPov}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors shadow-xl whitespace-nowrap"
              >
                Enter Stadium (Player POV)
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                data-enter-stadium="true"
                onClick={onEnterWholeStadium}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium rounded-lg bg-[#10192b]/90 border border-slate-600/80 text-slate-100 hover:bg-[#192742] hover:border-slate-500 transition-colors whitespace-nowrap"
              >
                <Compass className="w-4 h-4 text-amber-400" />
                Whole Stadium &amp; Seats
              </button>

              <button
                type="button"
                data-anthem-toggle="true"
                onClick={onToggleAudio}
                title={audioPlaying ? 'Mute stadium crowd audio' : 'Play stadium crowd audio'}
                className={`inline-flex items-center gap-1.5 px-3.5 py-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  audioPlaying
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                    : 'bg-[#10192b]/90 border-slate-700/80 text-slate-300 hover:text-white'
                }`}
              >
                {audioPlaying ? (
                  <Volume2 className="w-4 h-4" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
                {audioPlaying ? 'Audio On' : 'Audio Off'}
              </button>
            </div>
          </div>

          {/* Right Column: Clean Match Fixture Selector */}
          <div className="space-y-3 lg:pl-6 lg:border-l lg:border-slate-700/60">
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="font-medium text-slate-300">Upcoming Motera Fixtures</span>
              {!user ? (
                <button
                  type="button"
                  onClick={onOpenSignIn}
                  className="text-amber-400 hover:text-amber-300 font-medium transition-colors whitespace-nowrap"
                >
                  Guest Mode · Sign In
                </button>
              ) : (
                <span className="text-slate-400 truncate max-w-[180px]">
                  {user.displayName || user.email}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              {matches.map((m) => {
                const active = m.id === currentMatch.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatch(m.id)}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#142238]/95 border-amber-500/80 text-slate-50'
                        : 'bg-[#0b1322]/85 border-slate-800/90 text-slate-300 hover:border-slate-600/80 hover:text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{m.title}</div>
                      <div className="text-[11px] text-slate-400 font-mono-tabular mt-0.5">
                        {m.dateLabel} · {m.startTime}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-amber-400 shrink-0">
                      {m.format}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
