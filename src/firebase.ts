import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { BookedTicket, StandTier } from './types/stadium';
import { generateTicketQrDataUrl } from './utils/qrTicket';

interface FirebaseAppletConfig {
  apiKey?: string;
  authDomain?: string;
  projectId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId?: string;
  firestoreDatabaseId?: string;
}

// Optional local AI Studio config: resolved at build time if present, safely empty on Vercel if omitted
const localConfigModules = import.meta.glob<{ default: FirebaseAppletConfig }>(
  '../firebase-applet-config.json',
  { eager: true }
);
const defaultFirebaseConfig: FirebaseAppletConfig =
  Object.values(localConfigModules)[0]?.default ?? {};

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || defaultFirebaseConfig.apiKey || '',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || defaultFirebaseConfig.authDomain || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || defaultFirebaseConfig.projectId || '',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || defaultFirebaseConfig.storageBucket || '',
  messagingSenderId:
    env.VITE_FIREBASE_MESSAGING_SENDER_ID || defaultFirebaseConfig.messagingSenderId || '',
  appId: env.VITE_FIREBASE_APP_ID || defaultFirebaseConfig.appId || '',
};
const firestoreDatabaseId =
  env.VITE_FIREBASE_DATABASE_ID || defaultFirebaseConfig.firestoreDatabaseId || '(default)';

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
export let db: Firestore | null = null;
export let auth: Auth | null = null;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app, firestoreDatabaseId);
  auth = getAuth(app);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export async function syncUserProfile(user: User): Promise<void> {
  if (!db) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampStr(user.displayName || user.email?.split('@')[0] || 'Stadium Guest', 120);
  const email = clampStr(user.email || 'user@example.com', 200);
  const photoUrl = user.photoURL ? clampStr(user.photoURL, 500) : '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        ...(photoUrl ? { photoUrl } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        ...(photoUrl ? { photoUrl } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function signInWithGoogle(): Promise<User> {
  if (!auth) {
    throw new Error('firebase-not-configured');
  }
  const result = await signInWithPopup(auth, googleProvider);
  await syncUserProfile(result.user);
  return result.user;
}

export async function signOutAccount(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export async function saveBookingToFirestore(user: User, ticket: BookedTicket): Promise<void> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const path = `bookings/${ticket.bookingId}`;
  const seats = ticket.seats.slice(0, 6);
  const entryPath = ticket.entryGate.pathNodes.slice(0, 10).map((n) => clampStr(n, 120));

  const payload = {
    bookingId: clampStr(ticket.bookingId, 64),
    userId: user.uid,
    matchId: clampStr(ticket.matchId, 64),
    matchTitle: clampStr(ticket.matchTitle, 160),
    matchDate: clampStr(ticket.matchDate, 80),
    venue: clampStr(ticket.venue, 160),
    holderName: clampStr(ticket.holderName, 120),
    holderEmail: clampStr(ticket.holderEmail, 200),
    holderPhone: clampStr(ticket.holderPhone || '+91 98250 00000', 32),
    standId: clampStr(ticket.standId, 64),
    standName: clampStr(ticket.standName, 120),
    blockCode: clampStr(ticket.blockCode, 32),
    tier: clampStr(ticket.tier, 48),
    seatIds: seats.map((s) => clampStr(s.id, 64)),
    seatLabels: seats.map((s) => clampStr(`${s.rowLabel}-${s.seatNumber}`, 32)),
    seatPrices: seats.map((s) => Math.max(1, Math.round(s.priceInr))),
    totalPaidInr: Math.max(1, Math.min(500000, Math.round(ticket.totalPaidInr))),
    entryGateId: clampStr(ticket.entryGate.gateId, 32),
    entryGateName: clampStr(ticket.entryGate.gateName, 120),
    entryGateLandmark: clampStr(ticket.entryGate.landmark, 160),
    entryGateDistanceM: Math.max(1, Math.min(5000, Math.round(ticket.entryGate.totalDistanceM))),
    entryGateWalkMin: Math.max(1, Math.min(60, Math.round(ticket.entryGate.estimatedWalkMin))),
    entryGatePath: entryPath.length > 0 ? entryPath : ['Main Concourse'],
    signatureHash: clampStr(ticket.signatureHash, 64),
    qrPayload: clampStr(ticket.qrPayload, 2000),
    status: 'confirmed' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'bookings', ticket.bookingId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelBookingInFirestore(bookingId: string): Promise<void> {
  if (!db) {
    throw new Error('firebase-not-configured');
  }
  const path = `bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserBookings(
  userId: string,
  onTickets: (tickets: BookedTicket[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!db) {
    onTickets([]);
    return () => {};
  }
  const path = 'bookings';
  const q = query(collection(db, path), where('userId', '==', userId));

  return onSnapshot(
    q,
    async (snapshot) => {
      const confirmedDocs = snapshot.docs
        .map((d) => d.data())
        .filter((d) => d.status === 'confirmed');

      const hydrated: BookedTicket[] = await Promise.all(
        confirmedDocs.map(async (d) => {
          const seatIds: string[] = Array.isArray(d.seatIds) ? d.seatIds : [];
          const seatLabels: string[] = Array.isArray(d.seatLabels) ? d.seatLabels : [];
          const seatPrices: number[] = Array.isArray(d.seatPrices) ? d.seatPrices : [];
          const qrPayload = typeof d.qrPayload === 'string' ? d.qrPayload : '{}';
          const qrDataUrl = await generateTicketQrDataUrl(qrPayload);

          const seats = seatIds.map((id, idx) => {
            const label = seatLabels[idx] ?? 'A-1';
            const [rowLabel = 'A', seatNumStr = '1'] = label.split('-');
            return {
              id,
              rowLabel,
              seatNumber: Number(seatNumStr) || 1,
              priceInr: Number(seatPrices[idx]) || 0,
            };
          });

          const createdMs =
            d.createdAt && typeof d.createdAt.toMillis === 'function'
              ? d.createdAt.toMillis()
              : Date.now();

          return {
            bookingId: String(d.bookingId ?? ''),
            matchId: String(d.matchId ?? ''),
            matchTitle: String(d.matchTitle ?? ''),
            matchDate: String(d.matchDate ?? ''),
            venue: String(d.venue ?? ''),
            holderName: String(d.holderName ?? ''),
            holderEmail: String(d.holderEmail ?? ''),
            holderPhone: String(d.holderPhone ?? ''),
            standId: String(d.standId ?? ''),
            standName: String(d.standName ?? ''),
            blockCode: String(d.blockCode ?? ''),
            tier: (d.tier as StandTier) ?? 'Lower Bowl',
            seats,
            totalPaidInr: Number(d.totalPaidInr) || 0,
            entryGate: {
              gateId: String(d.entryGateId ?? 'GATE-1'),
              gateName: String(d.entryGateName ?? 'Gate 1'),
              landmark: String(d.entryGateLandmark ?? 'Motera Main Entrance'),
              pathNodes: Array.isArray(d.entryGatePath) ? d.entryGatePath : [],
              totalDistanceM: Number(d.entryGateDistanceM) || 120,
              estimatedWalkMin: Number(d.entryGateWalkMin) || 2,
              algorithm: 'Shortest Concourse Path',
              runtimeMs: 0,
            },
            issuedAtIso: new Date(createdMs).toISOString(),
            qrPayload,
            qrDataUrl,
            signatureHash: String(d.signatureHash ?? ''),
          };
        })
      );

      hydrated.sort(
        (a, b) => new Date(b.issuedAtIso).getTime() - new Date(a.issuedAtIso).getTime()
      );
      onTickets(hydrated);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}
