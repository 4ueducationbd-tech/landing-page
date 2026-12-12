import { initializeApp } from 'firebase/app';
import { getAuth, type User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserRole } from '../types/admissions';

export const ADMIN_EMAIL = '4ueducationbd@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// NOTE: Direct client Firestore reads/writes for private collections (/leads, /users,
// /leadActivities, /settings, /auditLogs) have been intentionally removed.
// All CRM & lead reads/writes go exclusively through the Express API using Firebase ID tokens.

export async function getUserRoleFromClaims(user: User | null): Promise<UserRole | null> {
  if (!user) return null;
  try {
    const tokenResult = await user.getIdTokenResult();
    const claimRole = tokenResult.claims.role;
    if (claimRole === 'owner' || claimRole === 'counselor' || claimRole === 'student') {
      return claimRole;
    }
    if (
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
    ) {
      return 'owner';
    }
    return null;
  } catch {
    return null;
  }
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
