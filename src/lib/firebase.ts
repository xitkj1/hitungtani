import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const profileSyncInFlight = new Map<string, Promise<void>>();

export async function ensureFirebaseUserProfile(user: User): Promise<void> {
  const existingPromise = profileSyncInFlight.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const syncTask = (async () => {
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const cleanName = (user.displayName || user.email?.split('@')[0] || 'Petani').slice(0, 120);
    const cleanEmail = (user.email || 'petani@tanihitung.id').slice(0, 160);

    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          full_name: cleanName,
          email: cleanEmail,
          role_type: 'petani_mandiri',
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        await updateDoc(userRef, {
          full_name: cleanName,
          email: cleanEmail,
          updated_at: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    } finally {
      profileSyncInFlight.delete(user.uid);
    }
  })();

  profileSyncInFlight.set(user.uid, syncTask);
  return syncTask;
}

export async function signInWithFirebaseGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithFirebaseGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function consumeFirebaseRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  return result?.user ?? null;
}

async function probeEndpoint(url: string, timeoutMs = 4500): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export function warmUpFirebaseAuthConnections(): void {
  if (typeof window === 'undefined') return;
  const authHost = firebaseConfig.authDomain;
  void fetch('https://apis.google.com/js/api.js', { mode: 'no-cors' }).catch(() => undefined);
  void fetch(`https://${authHost}/__/auth/iframe`, { mode: 'no-cors' }).catch(() => undefined);
}

export async function diagnoseAuthNetworkFailure(): Promise<{
  apisGoogle: boolean;
  firebaseAuthHost: boolean;
  identityToolkit: boolean;
}> {
  const authHost = firebaseConfig.authDomain;
  const [apisGoogle, firebaseAuthHost, identityToolkit] = await Promise.all([
    probeEndpoint('https://apis.google.com/js/api.js'),
    probeEndpoint(`https://${authHost}/__/auth/iframe`),
    probeEndpoint(
      `https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=${encodeURIComponent(firebaseConfig.apiKey)}`
    ),
  ]);
  return { apisGoogle, firebaseAuthHost, identityToolkit };
}

export async function signOutFirebase(): Promise<void> {
  await firebaseSignOut(auth);
}
