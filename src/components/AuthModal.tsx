import type { User } from 'firebase/auth';
import { Lock, LogOut, ShieldCheck, Ticket, UserCheck, X } from 'lucide-react';
import { useState } from 'react';
import { signInWithGoogle, signOutAccount } from '../firebase';

interface AuthModalProps {
  isOpen: boolean;
  user: User | null;
  reason: 'account' | 'booking-required' | 'passes-required';
  selectedSeatCount: number;
  activePassCount: number;
  onClose: () => void;
  onContinueAsGuest: () => void;
  onAuthSuccess: (user: User) => void;
  onOpenPasses: () => void;
}

export default function AuthModal({
  isOpen,
  user,
  reason,
  selectedSeatCount,
  activePassCount,
  onClose,
  onContinueAsGuest,
  onAuthSuccess,
  onOpenPasses,
}: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      onAuthSuccess(signedInUser);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      if (msg.includes('firebase-not-configured')) {
        setErrorMsg(
          'Firebase is not configured for this deployment yet. Add the VITE_FIREBASE_* environment variables in Vercel Project Settings and redeploy.'
        );
      } else if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in window was closed before completing.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Browser blocked the sign-in popup. Please allow popups and try again.');
      } else if (msg.includes('unauthorized-domain')) {
        setErrorMsg(
          'This domain is not authorized for Google Sign-In yet. Add this Vercel domain under Firebase Console → Authentication → Settings → Authorized domains.'
        );
      } else {
        setErrorMsg('Sign-in failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      await signOutAccount();
      onContinueAsGuest();
    } catch {
      setErrorMsg('Could not sign out right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={user ? 'Account Settings' : 'Sign In or Guest Mode'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-md bg-[#0D1524] border border-slate-700/80 rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 bg-[#0B111B]">
          <div className="flex items-center gap-2.5">
            {user ? (
              <UserCheck className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400 shrink-0" />
            )}
            <h2 className="font-display text-base font-bold text-slate-50">
              {user
                ? 'Account & Passes'
                : reason === 'booking-required'
                  ? 'Sign In to Book Tickets'
                  : reason === 'passes-required'
                    ? 'Sign In to View Passes'
                    : 'Sign In to CricPass'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {user ? (
            <>
              <div className="flex items-center gap-3.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? 'User avatar'}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full border border-slate-700 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-sm font-bold text-amber-300 shrink-0">
                    {(user.displayName ?? user.email ?? 'U').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {user.displayName || 'Verified Spectator'}
                  </div>
                  <div className="text-xs text-slate-400 truncate">{user.email}</div>
                  <div className="text-[11px] text-emerald-400 mt-0.5">
                    Signed in · Ticket booking enabled
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-400">Active Digital Stadium Passes</span>
                <span className="font-mono-tabular font-semibold text-slate-100">
                  {activePassCount}
                </span>
              </div>

              {errorMsg && (
                <div className="text-xs text-red-200 bg-red-950/50 border border-red-800/70 rounded-lg px-3.5 py-2.5">
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPasses();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  <Ticket className="w-4 h-4" />
                  Open My Digital Passes ({activePassCount})
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-50 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {loading ? 'Signing out...' : 'Sign Out & Switch to Guest Mode'}
                </button>
              </div>
            </>
          ) : (
            <>
              {reason === 'booking-required' ? (
                <div className="text-xs text-amber-200 bg-amber-950/40 border border-amber-700/50 rounded-lg px-4 py-3 leading-relaxed">
                  You are currently browsing in <strong>Guest Mode</strong>. Sign in with Google to
                  book{' '}
                  {selectedSeatCount > 0
                    ? `your ${selectedSeatCount} selected seat${selectedSeatCount > 1 ? 's' : ''}`
                    : 'tickets'}{' '}
                  and generate verified QR stadium passes. Your selected seats will be kept ready.
                </div>
              ) : reason === 'passes-required' ? (
                <div className="text-xs text-slate-300 bg-[#131E31] border border-slate-700/70 rounded-lg px-4 py-3 leading-relaxed">
                  Sign in with Google to view, download, or cancel your saved Narendra Modi Stadium
                  digital QR passes across devices.
                </div>
              ) : (
                <p className="text-xs text-slate-300 leading-relaxed">
                  Sign in with Google to reserve seats, issue scannable QR matchday passes, and
                  manage cancellations. Or continue in Guest Mode to explore the 3D stadium freely.
                </p>
              )}

              {errorMsg && (
                <div className="text-xs text-red-200 bg-red-950/50 border border-red-800/70 rounded-lg px-3.5 py-2.5">
                  {errorMsg}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-semibold rounded-lg bg-white text-slate-950 hover:bg-slate-100 disabled:opacity-55 transition-colors"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  {loading ? 'Signing in...' : 'Continue with Google'}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={onContinueAsGuest}
                  className="w-full py-2.5 px-4 text-xs font-medium rounded-lg bg-[#141F32] border border-slate-700/80 text-slate-200 hover:bg-[#1B2942] hover:text-white transition-colors"
                >
                  Continue as Guest (Explore &amp; Preview Only)
                </button>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Guest Mode lets you explore all 12 stands and preview 3D seat sightlines. Booking
                  and QR pass issuance require a signed-in account.
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
