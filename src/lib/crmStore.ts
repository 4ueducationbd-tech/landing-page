import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  LEAD_STAGES,
  LEAD_STATUSES,
  type AuditLogRecord,
  type LeadActivity,
  type LeadActivityType,
  type LeadPiiRecord,
  type LeadRecord,
  type LeadStage,
  type LeadStatus,
  type UserProfileRecord,
  type UserRole,
  type WhatsAppMessage,
} from '../types/admissions';

function safeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return cleaned.length >= 2 ? cleaned : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clampString(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).trim();
  if (!s) return undefined;
  return s.slice(0, maxLen);
}

/**
 * Produces a masked passport display string (e.g., A12345678 -> ****5678).
 * Raw passport numbers are NEVER stored on /leads/{leadId}.
 */
export function maskPassportNumber(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = String(raw).replace(/\s+/g, '').trim();
  if (!cleaned) return undefined;
  if (cleaned.length <= 4) return '****';
  return `****${cleaned.slice(-4)}`.slice(0, 20);
}

/**
 * Strips undefined/unknown keys (and raw passport_no) so every Firestore write passes isValidLeadRecord() strictly.
 */
export function sanitizeLeadPayload(lead: Partial<LeadRecord>, ownerUid: string): LeadRecord {
  const now = new Date().toISOString();
  const id = safeId(lead.id || `LD-4U-${Date.now().toString().slice(-6)}`, 'LD-4U');
  const stage: LeadStage =
    lead.lead_stage && (LEAD_STAGES as readonly string[]).includes(lead.lead_stage)
      ? lead.lead_stage
      : 'New Application';
  const status: LeadStatus =
    lead.lead_status && (LEAD_STATUSES as readonly string[]).includes(lead.lead_status)
      ? lead.lead_status
      : 'Ongoing process';

  const whatsappRaw = String(lead.whatsapp || '+8801700000000').replace(/[^\d+]/g, '');
  const whatsapp = (whatsappRaw.length >= 8 ? whatsappRaw : '+8801700000000').slice(0, 25);

  const recommended = Array.isArray(lead.recommended_universities)
    ? lead.recommended_universities
        .map((u) => String(u).trim().slice(0, 120))
        .filter(Boolean)
        .slice(0, 10)
    : [];

  const record: LeadRecord = {
    id,
    tenant_id: clampString(lead.tenant_id, 64) || '4u-education-bd',
    ownerUid: safeId(lead.ownerUid || ownerUid, 'USR'),
    full_name: clampString(lead.full_name, 100) || 'Unnamed Applicant',
    whatsapp,
    target_country: 'Malaysia',
    degree_level: (['Foundation', 'Diploma', 'Bachelor', 'Master', 'PhD'] as const).includes(
      lead.degree_level as LeadRecord['degree_level']
    )
      ? (lead.degree_level as LeadRecord['degree_level'])
      : 'Bachelor',
    gpa: Number.isFinite(Number(lead.gpa)) ? Math.min(5, Math.max(0, Number(lead.gpa))) : 4.0,
    gpa_scale: lead.gpa_scale === '4.0' ? '4.0' : '5.0',
    english_status: clampString(lead.english_status, 60) || 'IELTS Equivalent',
    budget_usd: Number.isFinite(Number(lead.budget_usd))
      ? Math.min(200000, Math.max(0, Number(lead.budget_usd)))
      : 5500,
    target_intake: clampString(lead.target_intake, 40) || 'September 2026',
    preferred_field: clampString(lead.preferred_field, 80) || 'Computer Science & AI',
    counseling_mode:
      lead.counseling_mode === 'Khulna Office Visit'
        ? 'Khulna Office Visit'
        : 'Online WhatsApp Consultation',
    preferred_language: lead.preferred_language === 'bn' ? 'bn' : 'en',
    utm_source: clampString(lead.utm_source, 80) || 'direct',
    utm_campaign: clampString(lead.utm_campaign, 120) || 'malaysia_2026',
    source: clampString(lead.source, 60) || 'Website Form',
    score: Number.isFinite(Number(lead.score)) ? Math.min(100, Math.max(0, Number(lead.score))) : 72,
    score_breakdown: lead.score_breakdown || {
      academicFit: 25,
      financialReadiness: 22,
      intakeUrgency: 13,
      engagementVelocity: 12,
      total: 72,
    },
    temperature:
      lead.temperature === 'Hot' || lead.temperature === 'Warm' || lead.temperature === 'Cold'
        ? lead.temperature
        : 'Warm',
    lead_stage: stage,
    lead_status: status,
    recommended_universities: recommended,
    assignedTo: clampString(lead.assignedTo, 128) || 'unassigned',
    created_at: clampString(lead.created_at, 40) || now,
    updated_at: clampString(lead.updated_at, 40) || now,
  };

  // Optional fields strictly matching firestore.rules allowlist (passport_masked only; never raw passport_no)
  const optionalStrings: Array<[keyof LeadRecord, number]> = [
    ['owner_email', 150],
    ['alt_phone', 25],
    ['email', 150],
    ['nationality', 80],
    ['passport_masked', 20],
    ['address', 300],
    ['city', 80],
    ['district', 80],
    ['contact_method', 60],
    ['highest_qualification', 100],
    ['fields_of_study', 120],
    ['intake_months', 60],
    ['intake_year', 10],
    ['study_gap', 60],
    ['source_detail', 160],
    ['lost_reason', 250],
    ['assignedToName', 100],
    ['nextFollowUpAt', 40],
    ['notes', 2000],
    ['aiSummary', 2000],
    ['created_by', 128],
  ];

  for (const [key, maxLen] of optionalStrings) {
    const v = clampString(lead[key], maxLen);
    if (v !== undefined) {
      (record as unknown as Record<string, unknown>)[key] = v;
    }
  }

  if (lead.extra && typeof lead.extra === 'object' && !Array.isArray(lead.extra)) {
    record.extra = lead.extra;
  }

  return record;
}

export async function writeAuditLog(
  actor: User,
  action: string,
  targetId: string,
  summary: string
): Promise<void> {
  const id = safeId(`AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'AUD');
  const payload: AuditLogRecord = {
    id,
    action: action.slice(0, 80),
    byUid: actor.uid,
    byEmail: (actor.email || '').slice(0, 150),
    targetId: targetId.slice(0, 128),
    summary: summary.slice(0, 500),
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'auditLogs', id), payload);
  } catch (error) {
    console.warn('Audit log write warning:', error);
  }
}

/**
 * Stores raw passport_no ONLY in the private subcollection `/leads/{leadId}/private/pii`
 * (accessible only to Owner or the specifically assigned Counselor) and stores a masked preview on the lead.
 */
export async function saveLeadPassportToPrivatePii(
  leadId: string,
  rawPassport: string,
  actor: User
): Promise<string> {
  const cleanLeadId = safeId(leadId, 'LD');
  const cleanPassport = rawPassport.trim().slice(0, 40);
  if (cleanPassport.length < 3) {
    throw new Error('Passport number must be at least 3 characters.');
  }

  const now = new Date().toISOString();
  const masked = maskPassportNumber(cleanPassport) || '****';
  const piiPayload: LeadPiiRecord = {
    leadId: cleanLeadId,
    passport_no: cleanPassport,
    updatedAt: now,
    updatedBy: actor.uid,
  };

  const piiPath = `leads/${cleanLeadId}/private/pii`;
  try {
    await setDoc(doc(db, 'leads', cleanLeadId, 'private', 'pii'), piiPayload);
    await updateDoc(doc(db, 'leads', cleanLeadId), {
      passport_masked: masked,
      updated_at: now,
    });
    await writeAuditLog(
      actor,
      'PASSPORT_UPDATE',
      cleanLeadId,
      `Updated private passport record (${masked})`
    );
    return masked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, piiPath);
  }
}

/**
 * Reads raw passport_no from `/leads/{leadId}/private/pii` (enforced by Firestore rules:
 * Owner or specifically assigned Counselor ONLY) and logs a PASSPORT_REVEAL audit entry.
 */
export async function revealLeadPassport(
  leadId: string,
  actor: User
): Promise<string | null> {
  const cleanLeadId = safeId(leadId, 'LD');
  const piiPath = `leads/${cleanLeadId}/private/pii`;
  try {
    const snap = await getDoc(doc(db, 'leads', cleanLeadId, 'private', 'pii'));
    await writeAuditLog(
      actor,
      'PASSPORT_REVEAL',
      cleanLeadId,
      `Revealed private passport record for lead ${cleanLeadId}`
    );
    if (!snap.exists()) return null;
    const data = snap.data() as LeadPiiRecord;
    return data.passport_no || null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, piiPath);
  }
}

export async function saveLeadToFirestore(
  lead: Partial<LeadRecord>,
  actor: User
): Promise<LeadRecord> {
  const sanitized = sanitizeLeadPayload(
    {
      ...lead,
      ownerUid: lead.ownerUid || actor.uid,
      owner_email: lead.owner_email || actor.email || undefined,
      created_by: lead.created_by || actor.uid,
    },
    actor.uid
  );
  const path = `leads/${sanitized.id}`;
  try {
    await setDoc(doc(db, 'leads', sanitized.id), sanitized);
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addLeadActivity(
  leadId: string,
  type: LeadActivityType,
  text: string,
  actor: User
): Promise<LeadActivity> {
  const cleanLeadId = safeId(leadId, 'LD');
  const id = safeId(`ACT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'ACT');
  const payload: LeadActivity = {
    id,
    leadId: cleanLeadId,
    type,
    text: text.trim().slice(0, 2000),
    byUid: actor.uid,
    byName: (actor.displayName || actor.email?.split('@')[0] || 'Staff').slice(0, 100),
    createdAt: new Date().toISOString(),
  };
  const path = `leads/${cleanLeadId}/activities/${id}`;
  try {
    await setDoc(doc(db, 'leads', cleanLeadId, 'activities', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLeadInFirestore(
  currentLead: LeadRecord,
  patch: Partial<LeadRecord>,
  actor: User
): Promise<LeadRecord> {
  const now = new Date().toISOString();
  const nextStage = patch.lead_stage ?? currentLead.lead_stage;
  let nextStatus = patch.lead_status ?? currentLead.lead_status;
  if (patch.lead_stage === 'Fly to MY' && !patch.lead_status) {
    nextStatus = 'Fly';
  }

  const merged = sanitizeLeadPayload(
    {
      ...currentLead,
      ...patch,
      lead_stage: nextStage,
      lead_status: nextStatus,
      id: currentLead.id,
      ownerUid: currentLead.ownerUid || actor.uid,
      created_at: currentLead.created_at,
      updated_at: now,
    },
    currentLead.ownerUid || actor.uid
  );

  const updatePayload: Record<string, unknown> = { updated_at: now };
  const candidateKeys = Object.keys(patch) as Array<keyof LeadRecord>;
  for (const k of candidateKeys) {
    if (k === 'id' || k === 'ownerUid' || k === 'created_at') continue;
    const val = merged[k];
    if (val !== undefined) {
      updatePayload[k] = val;
    }
  }
  if (nextStatus !== currentLead.lead_status) {
    updatePayload.lead_status = nextStatus;
  }

  const path = `leads/${currentLead.id}`;
  try {
    await updateDoc(doc(db, 'leads', currentLead.id), updatePayload);

    if (patch.lead_stage && patch.lead_stage !== currentLead.lead_stage) {
      await addLeadActivity(
        currentLead.id,
        'stage_change',
        `Stage moved from "${currentLead.lead_stage}" to "${nextStage}" (${nextStatus}).`,
        actor
      ).catch(() => undefined);
    } else if (patch.lead_status && patch.lead_status !== currentLead.lead_status) {
      await addLeadActivity(
        currentLead.id,
        'stage_change',
        `Status changed to "${nextStatus}"${patch.lost_reason ? ` — Reason: ${patch.lost_reason}` : ''}.`,
        actor
      ).catch(() => undefined);
    }

    if (patch.assignedTo && patch.assignedTo !== currentLead.assignedTo) {
      await addLeadActivity(
        currentLead.id,
        'assignment',
        `Lead assigned to ${patch.assignedToName || patch.assignedTo}.`,
        actor
      ).catch(() => undefined);
    }

    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLeadInFirestore(leadId: string, actor: User): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'leads', leadId, 'private', 'pii')).catch(() => undefined);
    await deleteDoc(doc(db, 'leads', leadId));
    await writeAuditLog(actor, 'DELETE_LEAD', leadId, `Deleted lead ${leadId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeLeadsForUser(
  user: User,
  role: UserRole,
  onData: (leads: LeadRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const sortNewest = (items: LeadRecord[]) =>
    [...items].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));

  if (role === 'owner') {
    const q = query(collection(db, 'leads'), limit(150));
    return onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => d.data() as LeadRecord);
        onData(sortNewest(rows));
      },
      (error) => {
        onError?.(error);
        console.error('Owner leads listener error:', error);
      }
    );
  }

  if (role === 'counselor') {
    let assignedMap = new Map<string, LeadRecord>();
    let unassignedMap = new Map<string, LeadRecord>();
    const emit = () => {
      const merged = new Map<string, LeadRecord>([...unassignedMap, ...assignedMap]);
      onData(sortNewest(Array.from(merged.values())));
    };

    const qAssigned = query(
      collection(db, 'leads'),
      where('assignedTo', '==', user.uid),
      limit(100)
    );
    const qUnassigned = query(
      collection(db, 'leads'),
      where('assignedTo', '==', 'unassigned'),
      limit(50)
    );

    const unsub1 = onSnapshot(
      qAssigned,
      (snap) => {
        assignedMap = new Map(snap.docs.map((d) => [d.id, d.data() as LeadRecord]));
        emit();
      },
      (error) => onError?.(error)
    );
    const unsub2 = onSnapshot(
      qUnassigned,
      (snap) => {
        unassignedMap = new Map(snap.docs.map((d) => [d.id, d.data() as LeadRecord]));
        emit();
      },
      (error) => onError?.(error)
    );
    return () => {
      unsub1();
      unsub2();
    };
  }

  // Student sees only their own leads
  const qStudent = query(
    collection(db, 'leads'),
    where('ownerUid', '==', user.uid),
    limit(50)
  );
  return onSnapshot(
    qStudent,
    (snap) => {
      const rows = snap.docs.map((d) => d.data() as LeadRecord);
      onData(sortNewest(rows));
    },
    (error) => onError?.(error)
  );
}

export function subscribeLeadActivities(
  leadId: string,
  onData: (activities: LeadActivity[]) => void
): () => void {
  const q = query(collection(db, 'leads', leadId, 'activities'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as LeadActivity)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(rows);
    },
    (error) => {
      console.error('Lead activities listener error:', error);
    }
  );
}

export function subscribeTeamUsers(
  onData: (users: UserProfileRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'users'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as UserProfileRecord)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(list);
    },
    (error) => onError?.(error)
  );
}

export async function updateTeamMemberRole(
  targetUser: UserProfileRecord,
  nextRole: UserRole,
  nextActive: boolean,
  actor: User
): Promise<void> {
  const path = `users/${targetUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', targetUser.uid), {
      role: nextRole,
      active: nextActive,
      updatedAt: new Date().toISOString(),
    });
    await writeAuditLog(
      actor,
      'UPDATE_USER_ROLE',
      targetUser.uid,
      `Set ${targetUser.email} role=${nextRole}, active=${String(nextActive)}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAuditLogs(
  onData: (logs: AuditLogRecord[]) => void
): () => void {
  const q = query(collection(db, 'auditLogs'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as AuditLogRecord)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(list);
    },
    (error) => console.error('Audit logs listener error:', error)
  );
}

/**
 * Per-counselor isolated WhatsApp subscription:
 * - Owner reads all counselor threads (up to 200 messages)
 * - Counselor reads ONLY messages scoped to their own counselorUid (zero cross-counselor visibility)
 */
export function subscribeWhatsAppMessages(
  user: User,
  role: UserRole,
  onData: (msgs: WhatsAppMessage[]) => void
): () => void {
  const sortAsc = (items: WhatsAppMessage[]) =>
    [...items].sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || ''));

  if (role === 'owner') {
    const q = query(collection(db, 'whatsapp_messages'), limit(200));
    return onSnapshot(
      q,
      (snap) => onData(sortAsc(snap.docs.map((d) => d.data() as WhatsAppMessage))),
      (error) => console.error('Owner WhatsApp listener error:', error)
    );
  }

  const qOwn = query(
    collection(db, 'whatsapp_messages'),
    where('counselorUid', '==', user.uid),
    limit(150)
  );
  return onSnapshot(
    qOwn,
    (snap) => onData(sortAsc(snap.docs.map((d) => d.data() as WhatsAppMessage))),
    (error) => console.error('Counselor WhatsApp listener error:', error)
  );
}

export async function logWhatsAppMessageToFirestore(params: {
  leadId: string;
  phone: string;
  sender: 'student' | 'counselor';
  body: string;
  deliveryStatus: WhatsAppMessage['deliveryStatus'];
  counselorUid: string;
  actor: User;
}): Promise<WhatsAppMessage> {
  const cleanCounselorUid = safeId(params.counselorUid, 'USR');
  if (cleanCounselorUid === 'shared') {
    throw new Error('WhatsApp threads must be scoped to a specific counselor UID.');
  }

  const id = safeId(`WA-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'WA');
  const payload: WhatsAppMessage = {
    id,
    leadId: safeId(params.leadId, 'LD'),
    phone: params.phone.slice(0, 25),
    sender: params.sender,
    body: params.body.trim().slice(0, 2000),
    counselorUid: cleanCounselorUid,
    counselorName: (params.actor.displayName || params.actor.email?.split('@')[0] || 'Counselor').slice(0, 100),
    byUid: params.actor.uid,
    deliveryStatus: params.deliveryStatus,
    timestamp: new Date().toISOString(),
  };
  const path = `whatsapp_messages/${id}`;
  try {
    await setDoc(doc(db, 'whatsapp_messages', id), payload);
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedSampleLeadsToFirestore(actor: User): Promise<number> {
  const now = Date.now();
  const samples: Partial<LeadRecord>[] = [
    {
      id: 'LD-4U-101',
      full_name: 'Tanvir Ahmed',
      whatsapp: '+8801711234567',
      email: 'tanvir.khulna@gmail.com',
      nationality: 'Bangladeshi',
      city: 'Khulna',
      district: 'Khulna',
      degree_level: 'Bachelor',
      highest_qualification: 'HSC Science',
      gpa: 4.83,
      gpa_scale: '5.0',
      english_status: 'IELTS 6.5',
      budget_usd: 6500,
      target_intake: 'May 2026',
      preferred_field: 'Computer Science & AI',
      counseling_mode: 'Khulna Office Visit',
      preferred_language: 'bn',
      source: 'Website Form',
      score: 88,
      temperature: 'Hot',
      lead_stage: 'LOE Released / Offer Letter',
      lead_status: 'Ongoing process',
      recommended_universities: ['Asia Pacific University (APU)', 'Sunway University', 'Universiti Teknologi Malaysia (UTM)'],
      assignedTo: 'unassigned',
      nextFollowUpAt: new Date(now + 86400000).toISOString().slice(0, 10),
      notes: 'Strong HSC GPA 4.83 + IELTS 6.5. Offer Letter issued by APU; preparing EMGS medical & passport copy.',
      created_at: new Date(now - 86400000 * 6).toISOString(),
      updated_at: new Date(now - 86400000 * 1).toISOString(),
    },
    {
      id: 'LD-4U-102',
      full_name: 'Sadia Afrin',
      whatsapp: '+8801819876543',
      email: 'sadia.afrin@gmail.com',
      nationality: 'Bangladeshi',
      city: 'Dhaka',
      district: 'Dhaka',
      degree_level: 'Master',
      highest_qualification: 'BBA Honors',
      gpa: 3.45,
      gpa_scale: '4.0',
      english_status: 'MOI Certificate',
      budget_usd: 8200,
      target_intake: 'September 2026',
      preferred_field: 'Business & MBA',
      counseling_mode: 'Online WhatsApp Consultation',
      preferred_language: 'en',
      source: 'AI Web Chat',
      score: 85,
      temperature: 'Hot',
      lead_stage: 'SEV (Single Entry Visa) Submission',
      lead_status: 'Ongoing process',
      recommended_universities: ["Taylor's University", 'Sunway University', 'Management & Science University (MSU)'],
      assignedTo: 'unassigned',
      nextFollowUpAt: new Date(now + 86400000 * 2).toISOString().slice(0, 10),
      notes: 'eVAL approved. Passport submitted to VFS Dhaka for Single Entry Visa stamping.',
      created_at: new Date(now - 86400000 * 12).toISOString(),
      updated_at: new Date(now - 86400000 * 2).toISOString(),
    },
    {
      id: 'LD-4U-103',
      full_name: 'Mahmudul Hasan',
      whatsapp: '+8801912349876',
      nationality: 'Bangladeshi',
      city: 'Khulna',
      district: 'Khulna',
      degree_level: 'Bachelor',
      highest_qualification: 'HSC Science',
      gpa: 4.9,
      gpa_scale: '5.0',
      english_status: 'IELTS 6.5',
      budget_usd: 9500,
      target_intake: 'February 2026',
      preferred_field: 'Engineering',
      counseling_mode: 'Khulna Office Visit',
      preferred_language: 'bn',
      source: 'Website Form',
      score: 94,
      temperature: 'Hot',
      lead_stage: 'Fly to MY',
      lead_status: 'Fly',
      recommended_universities: ['Monash University Malaysia', 'Universiti Teknologi Malaysia (UTM)', "Taylor's University"],
      assignedTo: 'unassigned',
      notes: 'Arrived in Kuala Lumpur. Airport pickup completed.',
      created_at: new Date(now - 86400000 * 28).toISOString(),
      updated_at: new Date(now - 86400000 * 3).toISOString(),
    },
    {
      id: 'LD-4U-104',
      full_name: 'Farhana Yasmin',
      whatsapp: '+8801675432109',
      nationality: 'Bangladeshi',
      city: 'Jessore',
      district: 'Jessore',
      degree_level: 'Bachelor',
      highest_qualification: 'HSC Science',
      gpa: 4.25,
      gpa_scale: '5.0',
      english_status: 'Planning IELTS',
      budget_usd: 4500,
      target_intake: 'September 2026',
      preferred_field: 'Biotechnology',
      counseling_mode: 'Online WhatsApp Consultation',
      preferred_language: 'bn',
      source: 'Website Form',
      score: 65,
      temperature: 'Warm',
      lead_stage: 'File Submitted',
      lead_status: 'Need Followup',
      recommended_universities: ['UCSI University', 'Management & Science University (MSU)'],
      assignedTo: 'unassigned',
      nextFollowUpAt: new Date(now).toISOString().slice(0, 10),
      notes: 'Waiting on attested HSC transcript and MOI letter from college.',
      created_at: new Date(now - 86400000 * 4).toISOString(),
      updated_at: new Date(now - 3600000 * 10).toISOString(),
    },
  ];

  for (const sample of samples) {
    await saveLeadToFirestore(sample, actor);
  }
  await writeAuditLog(actor, 'SEED_SAMPLE_LEADS', 'batch', `Seeded ${samples.length} sample Malaysia leads`);
  return samples.length;
}

/**
 * Exports leads to CSV with passport_masked ONLY (never exports raw passport numbers).
 */
export function exportLeadsToCsv(leads: LeadRecord[], actor?: User | null): void {
  const headers = [
    'lead_id',
    'student_id',
    'agent_id',
    'full_name',
    'whatsapp',
    'email',
    'nationality',
    'passport_masked',
    'city',
    'target_country',
    'degree_level',
    'gpa',
    'gpa_scale',
    'english_status',
    'budget_usd',
    'target_intake',
    'preferred_field',
    'counseling_mode',
    'source',
    'score',
    'temperature',
    'lead_stage',
    'lead_status',
    'lost_reason',
    'assignedToName',
    'nextFollowUpAt',
    'notes',
    'created_at',
  ];

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = leads.map((l) =>
    [
      l.id,
      l.student_id || '',
      l.agent_id || '',
      l.full_name,
      l.whatsapp,
      l.email || '',
      l.nationality || '',
      l.passport_masked || '',
      l.city || '',
      l.target_country || 'Malaysia',
      l.degree_level,
      l.gpa,
      l.gpa_scale,
      l.english_status,
      l.budget_usd,
      l.target_intake,
      l.preferred_field,
      l.counseling_mode,
      l.source,
      l.score,
      l.temperature,
      l.lead_stage,
      l.lead_status,
      l.lost_reason || '',
      l.assignedToName || l.assignedTo || 'Unassigned',
      l.nextFollowUpAt || '',
      l.notes || '',
      l.created_at,
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `4u-education-crm-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  if (actor) {
    void writeAuditLog(actor, 'EXPORT_CSV', 'leads', `Exported ${leads.length} leads to CSV (passports masked)`);
  }
}

export function parseCsvText(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = vals[idx] || '';
    });
    return obj;
  });
}

export async function importCsvRowsToFirestore(
  rows: Array<Record<string, string>>,
  actor: User
): Promise<{ imported: number; skipped: number }> {
  let imported = 0;
  let skipped = 0;

  const pick = (row: Record<string, string>, keys: string[]): string | undefined => {
    const lowerMap = new Map(Object.entries(row).map(([k, v]) => [k.toLowerCase().trim(), v]));
    for (const k of keys) {
      const v = lowerMap.get(k);
      if (v && v.trim()) return v.trim();
    }
    return undefined;
  };

  const knownLower = new Set([
    'name', 'full_name', 'full name', 'student name',
    'phone', 'whatsapp', 'mobile', 'contact',
    'email', 'nationality', 'passport', 'passport_no', 'passport_masked',
    'city', 'district', 'address', 'degree', 'degree_level',
    'gpa', 'cgpa', 'english', 'ielts', 'english_status',
    'budget', 'budget_usd', 'intake', 'target_intake',
    'field', 'preferred_field', 'subject', 'stage', 'lead_stage',
    'status', 'lead_status', 'notes', 'source', 'study_gap',
  ]);

  for (const row of rows.slice(0, 100)) {
    const fullName = pick(row, ['full_name', 'full name', 'student name', 'name']);
    const whatsapp = pick(row, ['whatsapp', 'phone', 'mobile', 'contact']);
    if (!fullName || !whatsapp) {
      skipped += 1;
      continue;
    }

    const extra: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      if (v && !knownLower.has(k.toLowerCase().trim())) {
        extra[k.slice(0, 60)] = v.slice(0, 200);
      }
    }

    const rawGpa = Number(pick(row, ['gpa', 'cgpa']) || 4.0);
    const gpaScale = rawGpa > 4.0 ? '5.0' : '4.0';
    const rawPassport = pick(row, ['passport_no', 'passport']);
    const leadId = `LD-IMP-${Date.now().toString().slice(-6)}-${imported}`;

    await saveLeadToFirestore(
      {
        id: leadId,
        full_name: fullName,
        whatsapp,
        email: pick(row, ['email']),
        nationality: pick(row, ['nationality']) || 'Bangladeshi',
        passport_masked: maskPassportNumber(rawPassport),
        city: pick(row, ['city']) || 'Bangladesh',
        district: pick(row, ['district']),
        address: pick(row, ['address']),
        degree_level: (pick(row, ['degree_level', 'degree']) as LeadRecord['degree_level']) || 'Bachelor',
        gpa: Number.isFinite(rawGpa) ? rawGpa : 4.0,
        gpa_scale: gpaScale,
        english_status: pick(row, ['english_status', 'ielts', 'english']) || 'IELTS Equivalent',
        budget_usd: Number(pick(row, ['budget_usd', 'budget']) || 5500),
        target_intake: pick(row, ['target_intake', 'intake']) || 'September 2026',
        preferred_field: pick(row, ['preferred_field', 'field', 'subject']) || 'Computer Science & AI',
        lead_stage: (pick(row, ['lead_stage', 'stage']) as LeadStage) || 'New Application',
        lead_status: (pick(row, ['lead_status', 'status']) as LeadStatus) || 'Ongoing process',
        study_gap: pick(row, ['study_gap']),
        notes: pick(row, ['notes']),
        source: pick(row, ['source']) || 'Excel / CSV Import',
        extra: Object.keys(extra).length > 0 ? extra : undefined,
        assignedTo: 'unassigned',
      },
      actor
    );

    // Store raw passport exclusively in /leads/{leadId}/private/pii if provided in CSV
    if (rawPassport && rawPassport.trim().length >= 3) {
      await saveLeadPassportToPrivatePii(leadId, rawPassport, actor).catch(() => undefined);
    }

    imported += 1;
  }

  await writeAuditLog(
    actor,
    'IMPORT_CSV',
    'leads',
    `Imported ${imported} leads from CSV (${skipped} skipped)`
  );
  return { imported, skipped };
}
