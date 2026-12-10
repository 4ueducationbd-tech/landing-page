import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { Language, LeadRecord, LeadStage, LeadStatus } from '../types/admissions';

export const ADMIN_EMAIL = '4ueducationbd@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client is offline.');
    }
  }
}

void testConnection();

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || `LD-${Date.now()}`;
}

export async function upsertUserProfile(
  user: User,
  preferredLanguage: Language,
  whatsapp?: string
): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 100);
    const cleanPhone = whatsapp ? whatsapp.trim().slice(0, 25) : undefined;

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email: (user.email || 'student@4ueducation.com').slice(0, 150),
        role: 'student',
        preferredLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanPhone) {
        payload.whatsapp = cleanPhone;
      }
      await setDoc(ref, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        preferredLanguage,
        updatedAt: serverTimestamp(),
      };
      if (cleanPhone) {
        updatePayload.whatsapp = cleanPhone;
      }
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLeadToFirestore(lead: LeadRecord, user: User): Promise<void> {
  if (!user.emailVerified) return;
  const safeId = sanitizeId(lead.id);
  const path = `leads/${safeId}`;
  const ref = doc(db, 'leads', safeId);

  try {
    const existingSnap = await getDoc(ref).catch(() => null);
    if (existingSnap && existingSnap.exists()) {
      await updateDoc(ref, {
        whatsapp: lead.whatsapp.slice(0, 25),
        counseling_mode: lead.counseling_mode,
        preferred_language: lead.preferred_language,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const payload: Record<string, unknown> = {
      id: safeId,
      ownerUid: sanitizeId(user.uid),
      full_name: lead.full_name.trim().slice(0, 100),
      whatsapp: lead.whatsapp.trim().slice(0, 25),
      target_country: 'Malaysia',
      degree_level: lead.degree_level,
      gpa: Number(lead.gpa),
      gpa_scale: lead.gpa_scale,
      english_status: lead.english_status.trim().slice(0, 60),
      budget_usd: Math.min(50000, Math.max(2000, Number(lead.budget_usd) || 6000)),
      target_intake: lead.target_intake.trim().slice(0, 40),
      preferred_field: lead.preferred_field.trim().slice(0, 80),
      counseling_mode: lead.counseling_mode,
      preferred_language: lead.preferred_language,
      source: lead.source,
      score: Math.min(100, Math.max(0, Number(lead.score) || 70)),
      temperature: lead.temperature,
      lead_stage: 'New Application',
      lead_status: 'Ongoing process',
      recommended_universities: (lead.recommended_universities || [])
        .slice(0, 5)
        .map((u) => String(u).slice(0, 120)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (lead.email) {
      payload.email = lead.email.trim().slice(0, 150);
    }

    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateLeadInFirestore(
  leadId: string,
  payload: { lead_stage?: LeadStage; lead_status?: LeadStatus; lost_reason?: string }
): Promise<void> {
  const safeId = sanitizeId(leadId);
  const path = `leads/${safeId}`;
  const ref = doc(db, 'leads', safeId);

  try {
    const updateObj: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (payload.lead_stage) updateObj.lead_stage = payload.lead_stage;
    if (payload.lead_status) updateObj.lead_status = payload.lead_status;
    if (payload.lead_stage === 'Fly to MY' && !payload.lead_status) {
      updateObj.lead_status = 'Fly';
    }
    if (payload.lost_reason !== undefined) {
      updateObj.lost_reason = payload.lost_reason.trim().slice(0, 250);
    }
    await updateDoc(ref, updateObj);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserLeadsFromFirestore(user: User): Promise<LeadRecord[]> {
  const admin = isAdminUser(user);
  const path = 'leads';
  try {
    const q = admin
      ? query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50))
      : query(
          collection(db, path),
          where('ownerUid', '==', user.uid),
          limit(25)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAt =
        data.createdAt && typeof data.createdAt.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedAt =
        data.updatedAt && typeof data.updatedAt.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdAt;

      return {
        id: String(data.id || d.id),
        tenant_id: '4u-education-bd',
        full_name: String(data.full_name || ''),
        whatsapp: String(data.whatsapp || ''),
        email: data.email ? String(data.email) : undefined,
        target_country: 'Malaysia',
        degree_level: data.degree_level,
        gpa: Number(data.gpa || 0),
        gpa_scale: data.gpa_scale === '4.0' ? '4.0' : '5.0',
        english_status: String(data.english_status || ''),
        budget_usd: Number(data.budget_usd || 0),
        target_intake: String(data.target_intake || ''),
        preferred_field: String(data.preferred_field || ''),
        counseling_mode: data.counseling_mode,
        preferred_language: data.preferred_language === 'bn' ? 'bn' : 'en',
        utm_source: 'firebase',
        utm_campaign: 'portal',
        source: data.source || 'Website Form',
        score: Number(data.score || 0),
        score_breakdown: {
          academicFit: 25,
          financialReadiness: 25,
          intakeUrgency: 15,
          engagementVelocity: 13,
          total: Number(data.score || 78),
        },
        temperature: data.temperature || 'Warm',
        lead_stage: data.lead_stage,
        lead_status: data.lead_status,
        lost_reason: data.lost_reason ? String(data.lost_reason) : undefined,
        recommended_universities: Array.isArray(data.recommended_universities)
          ? data.recommended_universities.map(String)
          : [],
        created_at: createdAt,
        updated_at: updatedAt,
      } satisfies LeadRecord;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
