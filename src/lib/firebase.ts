import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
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

const USERNAME_DOMAIN = 'akun.tanihitung.id';

export function normalizeAuthAccountInput(usernameOrEmail: string): {
  email: string;
  username: string;
} {
  const raw = usernameOrEmail.trim().toLowerCase();
  if (!raw) {
    throw new Error('Username wajib diisi.');
  }

  if (raw.includes('@')) {
    if (raw.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
      throw new Error('Format email tidak valid.');
    }
    return {
      email: raw,
      username: raw.split('@')[0] || 'petani',
    };
  }

  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(raw)) {
    throw new Error(
      'Username harus 3-32 karakter, diawali huruf/angka, dan hanya boleh huruf kecil, angka, titik, garis bawah, atau tanda hubung.'
    );
  }

  return {
    email: `${raw}@${USERNAME_DOMAIN}`,
    username: raw,
  };
}

export async function signInWithUsernamePassword(
  usernameOrEmail: string,
  password: string
): Promise<User> {
  const { email } = normalizeAuthAccountInput(usernameOrEmail);
  if (!password || password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function registerWithUsernamePassword(
  usernameOrEmail: string,
  password: string,
  fullName?: string
): Promise<User> {
  const { email, username } = normalizeAuthAccountInput(usernameOrEmail);
  if (!password || password.length < 6) {
    throw new Error('Password minimal 6 karakter.');
  }
  const result = await createUserWithEmailAndPassword(auth, email, password);
  const displayName = (fullName?.trim() || username).slice(0, 120);
  await updateProfile(result.user, { displayName }).catch(() => undefined);
  return result.user;
}

async function probeEndpoint(
  url: string,
  options: RequestInit = { mode: 'no-cors', cache: 'no-store' },
  timeoutMs = 4500
): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (options.mode === 'cors') {
      return res.ok;
    }
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function diagnoseAuthNetworkFailure(): Promise<{
  identityToolkit: boolean;
}> {
  const identityToolkit = await probeEndpoint(
    `https://identitytoolkit.googleapis.com/v1/projects?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      mode: 'cors',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
    }
  );
  return { identityToolkit };
}

export async function signOutFirebase(): Promise<void> {
  await firebaseSignOut(auth);
}
