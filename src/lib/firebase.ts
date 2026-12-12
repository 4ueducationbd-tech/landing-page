import { initializeApp } from 'firebase/app';
import { getAuth, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserProfileRecord, UserRole } from '../types/admissions';

export const ADMIN_EMAIL = '4ueducationbd@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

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

export async function ensureUserProfileAndRole(user: User | null): Promise<{
  role: UserRole | null;
  profile: UserProfileRecord | null;
}> {
  if (!user) return { role: null, profile: null };

  const isBootstrappedOwner =
    user.emailVerified &&
    (user.email || '').toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const userDocPath = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfileRecord;
      const effectiveRole: UserRole = isBootstrappedOwner
        ? 'owner'
        : data.active
        ? data.role
        : 'student';
      return { role: effectiveRole, profile: { ...data, role: effectiveRole } };
    }

    if (user.emailVerified) {
      const now = new Date().toISOString();
      const newProfile: UserProfileRecord = {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || '4U User').slice(0, 100),
        email: (user.email || '').slice(0, 150),
        role: isBootstrappedOwner ? 'owner' : 'student',
        active: true,
        preferredLanguage: 'en',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(ref, newProfile);
      return { role: newProfile.role, profile: newProfile };
    }
  } catch (error) {
    console.warn('User profile sync fallback:', error, userDocPath);
  }

  return {
    role: isBootstrappedOwner ? 'owner' : 'student',
    profile: null,
  };
}

export async function getUserRoleFromClaims(user: User | null): Promise<UserRole | null> {
  const { role } = await ensureUserProfileAndRole(user);
  return role;
}

export async function getFreshIdToken(user: User | null, forceRefresh = false): Promise<string | null> {
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

export function isStaffRole(role: UserRole | null): boolean {
  return role === 'owner' || role === 'counselor';
}
