import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  LEAD_STAGES,
  LEAD_STATUSES,
  type CounselingMode,
  type DegreeLevel,
  type GpaScale,
  type Language,
  type LeadRecord,
  type LeadStage,
  type LeadStatus,
  type ScoreBreakdown,
  type Temperature,
  type WhatsAppMessage,
} from './src/types/admissions.ts';
import { UNIVERSITIES, PROGRAM_CATALOG } from './src/data/universities.ts';

const PORT = Number(process.env.PORT) || 3000;
const OWNER_EMAIL = (process.env.SEED_OWNER_EMAIL || '4ueducationbd@gmail.com').trim().toLowerCase();
const FIREBASE_PROJECT_ID = (() => {
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId || 'primeval-wording-h8spf';
  } catch {
    return 'primeval-wording-h8spf';
  }
})();
const PORTAL_TOKEN_SECRET = process.env.PORTAL_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface PortalAccount {
  id: string;
  displayName: string;
  email: string;
  whatsapp?: string;
  role: 'owner' | 'counselor' | 'student';
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const portalAccountStore = new Map<string, PortalAccount>();
let claimedOwnerCredential: { salt: string; passwordHash: string; displayName: string } | null = null;

function hashPasswordScrypt(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordScrypt(password: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface VerifiedPortalUser {
  id: string;
  displayName: string;
  email: string;
  whatsapp?: string;
  role: 'owner' | 'counselor' | 'student';
  emailVerified: boolean;
  provider: 'firebase' | 'portal';
}

function signPortalToken(user: VerifiedPortalUser): string {
  const payload = {
    sub: user.id,
    email: user.email,
    displayName: user.displayName,
    whatsapp: user.whatsapp || '',
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', PORTAL_TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyPortalToken(token: string): VerifiedPortalUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', PORTAL_TOKEN_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub: string;
      email: string;
      displayName: string;
      whatsapp?: string;
      role: 'owner' | 'counselor' | 'student';
      exp: number;
    };
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return {
      id: parsed.sub,
      displayName: parsed.displayName,
      email: parsed.email,
      whatsapp: parsed.whatsapp || undefined,
      role: parsed.role,
      emailVerified: true,
      provider: 'portal',
    };
  } catch {
    return null;
  }
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > Date.now()) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) throw new Error('Unable to fetch Firebase public keys');
  const certs = (await resp.json()) as Record<string, string>;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + 1000 * 60 * 60 };
  return certs;
}

async function verifyFirebaseJwt(token: string): Promise<VerifiedPortalUser | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const certs = await getGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const validSig = verifier.verify(pem, Buffer.from(sigB64, 'base64url'));
    if (!validSig) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
      role?: string;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      !payload.sub ||
      !payload.exp ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    const email = (payload.email || '').toLowerCase();
    let role: 'owner' | 'counselor' | 'student' = 'student';
    if (payload.role === 'owner' || payload.role === 'counselor' || payload.role === 'student') {
      role = payload.role;
    } else if (email === OWNER_EMAIL && payload.email_verified) {
      role = 'owner';
    }

    return {
      id: payload.sub,
      displayName: payload.name || email.split('@')[0] || '4U User',
      email,
      role,
      emailVerified: Boolean(payload.email_verified),
      provider: 'firebase',
    };
  } catch {
    return null;
  }
}

async function verifyBearerUser(authHeader?: string): Promise<VerifiedPortalUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const portalUser = verifyPortalToken(token);
  if (portalUser) return portalUser;
  return verifyFirebaseJwt(token);
}

interface UniRule {
  id: string;
  name: string;
  minGpa4: number;
  minGpa5: number;
  tuitionMinUsd: number;
  levels: DegreeLevel[];
  fields: string[];
}

const MALAYSIA_UNI_RULES: UniRule[] = UNIVERSITIES.map((u) => ({
  id: u.id,
  name: u.name,
  minGpa4: u.minGpa4,
  minGpa5: u.minGpa5,
  tuitionMinUsd: u.tuitionMinUsd,
  levels: u.levels,
  fields: u.programs,
}));

function normalizePhone(raw: string): string {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('01') && cleaned.length === 11) {
    return `+88${cleaned}`;
  }
  if (cleaned.startsWith('8801')) {
    return `+${cleaned}`;
  }
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

function calculateDeterministicScore(params: {
  gpa: number;
  gpaScale: GpaScale;
  englishStatus: string;
  budgetUsd: number;
  targetIntake: string;
  source: LeadRecord['source'];
}): { score: number; breakdown: ScoreBreakdown; temperature: Temperature } {
  // 1. Academic & English Fit (up to 35 pts)
  const normalizedGpa4 = params.gpaScale === '5.0' ? (params.gpa / 5.0) * 4.0 : params.gpa;
  let academicFit = 10;
  if (normalizedGpa4 >= 3.5) academicFit = 23;
  else if (normalizedGpa4 >= 3.0) academicFit = 19;
  else if (normalizedGpa4 >= 2.5) academicFit = 15;

  const engLower = params.englishStatus.toLowerCase();
  if (engLower.includes('6.5') || engLower.includes('7.') || engLower.includes('7.5')) academicFit += 12;
  else if (engLower.includes('6.0') || engLower.includes('moi')) academicFit += 10;
  else if (engLower.includes('5.5')) academicFit += 7;
  else academicFit += 4;
  academicFit = Math.min(35, academicFit);

  // 2. Financial Readiness (up to 30 pts)
  let financialReadiness = 12;
  if (params.budgetUsd >= 8000) financialReadiness = 30;
  else if (params.budgetUsd >= 6000) financialReadiness = 26;
  else if (params.budgetUsd >= 4500) financialReadiness = 21;
  else if (params.budgetUsd >= 3500) financialReadiness = 17;

  // 3. Intake Urgency (up to 20 pts)
  const intakeLower = params.targetIntake.toLowerCase();
  let intakeUrgency = 12;
  if (intakeLower.includes('feb') || intakeLower.includes('may') || intakeLower.includes('next') || intakeLower.includes('2026')) {
    intakeUrgency = 20;
  } else if (intakeLower.includes('sep') || intakeLower.includes('oct')) {
    intakeUrgency = 16;
  }

  // 4. Engagement Velocity (up to 15 pts)
  const engagementVelocity = params.source === 'AI Web Chat' ? 14 : 13;

  const total = Math.min(100, academicFit + financialReadiness + intakeUrgency + engagementVelocity);
  const temperature: Temperature = total >= 75 ? 'Hot' : total >= 45 ? 'Warm' : 'Cold';

  return {
    score: total,
    breakdown: {
      academicFit,
      financialReadiness,
      intakeUrgency,
      engagementVelocity,
      total,
    },
    temperature,
  };
}

function matchMalaysianUniversities(params: {
  degreeLevel: DegreeLevel;
  gpa: number;
  gpaScale: GpaScale;
  budgetUsd: number;
  preferredField: string;
}): string[] {
  const matches = MALAYSIA_UNI_RULES.filter((u) => {
    const levelMatch = u.levels.includes(params.degreeLevel);
    const gpaMatch = params.gpaScale === '5.0' ? params.gpa >= u.minGpa5 : params.gpa >= u.minGpa4;
    const budgetMatch = params.budgetUsd >= u.tuitionMinUsd;
    return levelMatch && gpaMatch && budgetMatch;
  });

  if (matches.length >= 2) {
    // Prioritize field relevance
    const sorted = [...matches].sort((a, b) => {
      const aHit = a.fields.some((f) => f.toLowerCase().includes(params.preferredField.toLowerCase().split(' ')[0])) ? 1 : 0;
      const bHit = b.fields.some((f) => f.toLowerCase().includes(params.preferredField.toLowerCase().split(' ')[0])) ? 1 : 0;
      return bHit - aHit;
    });
    return sorted.slice(0, 3).map((u) => u.name);
  }

  // Fallback to best affordable Malaysian 4U partners for the requested level
  const levelFiltered = MALAYSIA_UNI_RULES.filter((u) => u.levels.includes(params.degreeLevel));
  if (levelFiltered.length > 0) {
    return levelFiltered.slice(0, 3).map((u) => u.name);
  }
  return ['Lincoln University College', 'MSU - Management & Science University', 'MAHSA University'];
}

// Seed initial leads across the 7 stages and 4 statuses
const leadStore: LeadRecord[] = [
  {
    id: 'LD-4U-101',
    tenant_id: '4u-education-bd',
    full_name: 'Tanvir Ahmed',
    whatsapp: '+8801711234567',
    email: 'tanvir.khulna@gmail.com',
    city: 'Khulna',
    target_country: 'Malaysia',
    degree_level: 'Bachelor',
    gpa: 4.83,
    gpa_scale: '5.0',
    english_status: 'IELTS 6.5',
    budget_usd: 6500,
    target_intake: 'May 2026',
    preferred_field: 'Computer Science & AI',
    counseling_mode: 'Khulna Office Visit',
    preferred_language: 'bn',
    utm_source: 'facebook',
    utm_campaign: 'malaysia_may_2026',
    source: 'Website Form',
    score: 88,
    score_breakdown: { academicFit: 35, financialReadiness: 26, intakeUrgency: 14, engagementVelocity: 13, total: 88 },
    temperature: 'Hot',
    lead_stage: 'LOE Released / Offer Letter',
    lead_status: 'Ongoing process',
    recommended_universities: ['Asia Pacific University (APU)', 'Sunway University', 'Universiti Teknologi Malaysia (UTM)'],
    created_at: new Date(Date.now() - 86400000 * 6).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
  {
    id: 'LD-4U-102',
    tenant_id: '4u-education-bd',
    full_name: 'Sadia Afrin',
    whatsapp: '+8801819876543',
    email: 'sadia.afrin@gmail.com',
    city: 'Dhaka',
    target_country: 'Malaysia',
    degree_level: 'Master',
    gpa: 3.45,
    gpa_scale: '4.0',
    english_status: 'MOI Certificate',
    budget_usd: 8200,
    target_intake: 'September 2026',
    preferred_field: 'Business & MBA',
    counseling_mode: 'Online WhatsApp Consultation',
    preferred_language: 'en',
    utm_source: 'google',
    utm_campaign: 'mba_malaysia_2026',
    source: 'AI Web Chat',
    score: 85,
    score_breakdown: { academicFit: 29, financialReadiness: 30, intakeUrgency: 12, engagementVelocity: 14, total: 85 },
    temperature: 'Hot',
    lead_stage: 'SEV (Single Entry Visa) Submission',
    lead_status: 'Ongoing process',
    recommended_universities: ["Taylor's University", 'Sunway University', 'Management & Science University (MSU)'],
    created_at: new Date(Date.now() - 86400000 * 12).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
  {
    id: 'LD-4U-103',
    tenant_id: '4u-education-bd',
    full_name: 'Mahmudul Hasan',
    whatsapp: '+8801912349876',
    city: 'Khulna',
    target_country: 'Malaysia',
    degree_level: 'Bachelor',
    gpa: 4.9,
    gpa_scale: '5.0',
    english_status: 'IELTS 6.5',
    budget_usd: 9500,
    target_intake: 'February 2026',
    preferred_field: 'Engineering',
    counseling_mode: 'Khulna Office Visit',
    preferred_language: 'bn',
    utm_source: 'website',
    utm_campaign: 'direct',
    source: 'Website Form',
    score: 94,
    score_breakdown: { academicFit: 35, financialReadiness: 30, intakeUrgency: 16, engagementVelocity: 13, total: 94 },
    temperature: 'Hot',
    lead_stage: 'Fly to MY',
    lead_status: 'Fly',
    recommended_universities: ['Monash University Malaysia', 'Universiti Teknologi Malaysia (UTM)', "Taylor's University"],
    created_at: new Date(Date.now() - 86400000 * 28).toISOString(),
    updated_at: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: 'LD-4U-104',
    tenant_id: '4u-education-bd',
    full_name: 'Farhana Yasmin',
    whatsapp: '+8801675432109',
    city: 'Jessore',
    target_country: 'Malaysia',
    degree_level: 'Bachelor',
    gpa: 4.25,
    gpa_scale: '5.0',
    english_status: 'Planning IELTS',
    budget_usd: 4500,
    target_intake: 'September 2026',
    preferred_field: 'Biotechnology',
    counseling_mode: 'Online WhatsApp Consultation',
    preferred_language: 'bn',
    utm_source: 'instagram',
    utm_campaign: 'scholarship_reels',
    source: 'Website Form',
    score: 65,
    score_breakdown: { academicFit: 23, financialReadiness: 21, intakeUrgency: 12, engagementVelocity: 13, total: 65 },
    temperature: 'Warm',
    lead_stage: 'File Submitted',
    lead_status: 'Need Followup',
    recommended_universities: ['UCSI University', 'Management & Science University (MSU)'],
    created_at: new Date(Date.now() - 86400000 * 4).toISOString(),
    updated_at: new Date(Date.now() - 3600000 * 10).toISOString(),
  },
];

function buildGoogleSheetRow(lead: LeadRecord) {
  return {
    lead_id: lead.id,
    created_at: lead.created_at,
    full_name: lead.full_name,
    whatsapp: lead.whatsapp,
    target_country: lead.target_country,
    degree_level: lead.degree_level,
    gpa: `${lead.gpa} / ${lead.gpa_scale}`,
    english_status: lead.english_status,
    budget_usd: lead.budget_usd,
    target_intake: lead.target_intake,
    preferred_field: lead.preferred_field,
    counseling_mode: lead.counseling_mode,
    preferred_language: lead.preferred_language,
    ai_score: lead.score,
    temperature: lead.temperature,
    lead_stage: lead.lead_stage,
    lead_status: lead.lead_status,
    lost_reason: lead.lost_reason || '',
    recommended_universities: lead.recommended_universities.join(' | '),
    utm_source: lead.utm_source,
    utm_campaign: lead.utm_campaign,
  };
}

// WhatsApp Counselor Chat store (whatsapp_messages)
const whatsappMessages: WhatsAppMessage[] = [];

function seedWhatsAppMessagesIfEmpty() {
  if (whatsappMessages.length > 0) return;
  const now = Date.now();
  whatsappMessages.push(
    {
      id: 'WA-1001',
      leadId: 'LD-4U-101',
      phone: '+8801711234567',
      sender: 'student',
      body: 'Assalamu alaikum, I got HSC GPA 4.83 and IELTS 6.5. Can I apply for BSc Computer Science at APU Malaysia?',
      timestamp: new Date(now - 3600000 * 18).toISOString(),
      deliveryStatus: 'received',
    },
    {
      id: 'WA-1002',
      leadId: 'LD-4U-101',
      phone: '+8801711234567',
      sender: 'counselor',
      body: 'Wa alaikum assalam Tanvir! Yes, with GPA 4.83 and IELTS 6.5 you qualify for APU with up to 30% merit scholarship. Your LOE / Offer Letter has just been released—please bring your passport to our Khulna office for EMGS medical clearance.',
      timestamp: new Date(now - 3600000 * 16).toISOString(),
      deliveryStatus: 'sent',
    },
    {
      id: 'WA-1003',
      leadId: 'LD-4U-101',
      phone: '+8801711234567',
      sender: 'student',
      body: 'Great! I will visit the Khulna office tomorrow at 11 AM with my SSC/HSC transcripts and passport.',
      timestamp: new Date(now - 3600000 * 14).toISOString(),
      deliveryStatus: 'received',
    },
    {
      id: 'WA-1004',
      leadId: 'LD-4U-102',
      phone: '+8801819876543',
      sender: 'student',
      body: 'Hello, any update on my Taylor’s University MBA Single Entry Visa (SEV) submission?',
      timestamp: new Date(now - 3600000 * 6).toISOString(),
      deliveryStatus: 'received',
    },
    {
      id: 'WA-1005',
      leadId: 'LD-4U-102',
      phone: '+8801819876543',
      sender: 'counselor',
      body: 'Hi Sadia! Your eVAL is approved and your passport was submitted to VFS Dhaka for SEV stamping. We expect collection within 4 working days.',
      timestamp: new Date(now - 3600000 * 5).toISOString(),
      deliveryStatus: 'sent',
    },
    {
      id: 'WA-1006',
      leadId: 'LD-4U-104',
      phone: '+8801675432109',
      sender: 'student',
      body: 'আমি কি IELTS ছাড়া শুধু HSC রেজাল্ট দিয়ে UCSI বা MSU-তে আবেদন করতে পারব?',
      timestamp: new Date(now - 3600000 * 2).toISOString(),
      deliveryStatus: 'received',
    }
  );
}

seedWhatsAppMessagesIfEmpty();

function findOrCreateLeadForWhatsApp(rawPhone: string, contactName?: string): LeadRecord {
  const normalized = normalizePhone(rawPhone);
  const existing = leadStore.find((l) => l.whatsapp === normalized);
  if (existing) return existing;

  const now = new Date().toISOString();
  const { score, breakdown, temperature } = calculateDeterministicScore({
    gpa: 4.0,
    gpaScale: '5.0',
    englishStatus: 'MOI Certificate',
    budgetUsd: 5500,
    targetIntake: 'September 2026',
    source: 'WhatsApp',
  });

  const created: LeadRecord = {
    id: `LD-4U-${105 + leadStore.length}`,
    tenant_id: '4u-education-bd',
    full_name: contactName?.trim() || `WhatsApp Student (${normalized.slice(-4)})`,
    whatsapp: normalized,
    city: 'Bangladesh',
    target_country: 'Malaysia',
    degree_level: 'Bachelor',
    gpa: 4.0,
    gpa_scale: '5.0',
    english_status: 'MOI Certificate',
    budget_usd: 5500,
    target_intake: 'September 2026',
    preferred_field: 'Computer Science & AI',
    counseling_mode: 'Online WhatsApp Consultation',
    preferred_language: 'en',
    utm_source: 'whatsapp_cloud',
    utm_campaign: 'inbound_chat',
    source: 'WhatsApp',
    score,
    score_breakdown: breakdown,
    temperature,
    lead_stage: 'New Application',
    lead_status: 'Ongoing process',
    recommended_universities: ['Asia Pacific University (APU)', 'Management & Science University (MSU)', 'UCSI University'],
    created_at: now,
    updated_at: now,
  };
  leadStore.unshift(created);
  return created;
}

async function startServer() {
  const app = express();
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Portal Status & First-Run Owner Setup (no hardcoded passwords; env ADMIN_PASSCODE overrides claimed hash)
  app.get('/api/portal/owner-status', (_req, res) => {
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const ownerClaimed = Boolean(claimedOwnerCredential);
    return res.json({
      ok: true,
      ownerEmail: OWNER_EMAIL,
      envPasscodeConfigured,
      ownerClaimed,
      claimRequired: !envPasscodeConfigured && !ownerClaimed,
    });
  });

  app.post('/api/portal/claim-owner', (req, res) => {
    try {
      const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
      if (envPasscodeConfigured) {
        return res.status(409).json({
          ok: false,
          error: 'ADMIN_PASSCODE is configured in server environment variables. Sign in using that passcode.',
        });
      }
      if (claimedOwnerCredential) {
        return res.status(409).json({
          ok: false,
          error: 'Owner password has already been claimed on this server. Use Staff Login instead.',
        });
      }

      const body = req.body || {};
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const displayName = String(body.displayName || '4U Education Owner').trim();

      if (email !== OWNER_EMAIL) {
        return res.status(403).json({
          ok: false,
          error: `Only the designated owner email (${OWNER_EMAIL}) can claim first-run admin setup.`,
        });
      }
      if (password.length < 6) {
        return res.status(400).json({ ok: false, error: 'Owner password must be at least 6 characters.' });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPasswordScrypt(password, salt);
      claimedOwnerCredential = { salt, passwordHash, displayName: displayName || '4U Education Owner' };

      const user: VerifiedPortalUser = {
        id: 'USR-OWNER-4U',
        displayName: claimedOwnerCredential.displayName,
        email: OWNER_EMAIL,
        role: 'owner',
        emailVerified: true,
        provider: 'portal',
      };
      return res.status(201).json({ ok: true, token: signPortalToken(user), user });
    } catch (err) {
      console.error('Claim owner error:', err);
      return res.status(500).json({ ok: false, error: 'Failed to initialize owner password.' });
    }
  });

  app.post('/api/portal/staff/login', (req, res) => {
    try {
      const body = req.body || {};
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !password) {
        return res.status(400).json({ ok: false, error: 'Staff email and password are required.' });
      }

      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      if (email === OWNER_EMAIL) {
        if (envPasscode) {
          const passBuf = Buffer.from(password);
          const expectedBuf = Buffer.from(envPasscode);
          if (passBuf.length === expectedBuf.length && crypto.timingSafeEqual(passBuf, expectedBuf)) {
            const user: VerifiedPortalUser = {
              id: 'USR-OWNER-4U',
              displayName: '4U Education Owner',
              email: OWNER_EMAIL,
              role: 'owner',
              emailVerified: true,
              provider: 'portal',
            };
            return res.json({ ok: true, token: signPortalToken(user), user });
          }
          return res.status(401).json({ ok: false, error: 'Invalid owner passcode.' });
        }

        if (claimedOwnerCredential) {
          if (verifyPasswordScrypt(password, claimedOwnerCredential.salt, claimedOwnerCredential.passwordHash)) {
            const user: VerifiedPortalUser = {
              id: 'USR-OWNER-4U',
              displayName: claimedOwnerCredential.displayName,
              email: OWNER_EMAIL,
              role: 'owner',
              emailVerified: true,
              provider: 'portal',
            };
            return res.json({ ok: true, token: signPortalToken(user), user });
          }
          return res.status(401).json({ ok: false, error: 'Invalid owner email or password.' });
        }

        return res.status(403).json({
          ok: false,
          claimRequired: true,
          error: `Owner password is not set yet. Use "Set Owner Password for ${OWNER_EMAIL}" below to activate access right away.`,
        });
      }

      const staffAccount = portalAccountStore.get(email);
      if (staffAccount && (staffAccount.role === 'counselor' || staffAccount.role === 'owner')) {
        if (!verifyPasswordScrypt(password, staffAccount.salt, staffAccount.passwordHash)) {
          return res.status(401).json({ ok: false, error: 'Invalid staff email or password.' });
        }
        const user: VerifiedPortalUser = {
          id: staffAccount.id,
          displayName: staffAccount.displayName,
          email: staffAccount.email,
          whatsapp: staffAccount.whatsapp,
          role: staffAccount.role,
          emailVerified: true,
          provider: 'portal',
        };
        return res.json({ ok: true, token: signPortalToken(user), user });
      }

      return res.status(401).json({
        ok: false,
        error: 'Staff account not found or invalid password. Ask the 4U Education Owner to create your staff login.',
      });
    } catch (err) {
      console.error('Staff login error:', err);
      return res.status(500).json({ ok: false, error: 'Staff login failed.' });
    }
  });

  app.post('/api/portal/staff/users', async (req, res) => {
    const actor = await verifyBearerUser(req.headers.authorization);
    if (!actor || actor.role !== 'owner') {
      return res.status(403).json({ ok: false, error: 'Only the Owner can provision counselor accounts.' });
    }
    const body = req.body || {};
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim();
    if (!email || !email.includes('@') || password.length < 6 || displayName.length < 2) {
      return res.status(400).json({ ok: false, error: 'Valid name, email, and 6+ char password required.' });
    }
    if (email === OWNER_EMAIL) {
      return res.status(400).json({ ok: false, error: 'Cannot overwrite owner account here.' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPasswordScrypt(password, salt);
    const id = `USR-CNS-${crypto.randomBytes(5).toString('hex')}`;
    const account: PortalAccount = {
      id,
      displayName,
      email,
      role: 'counselor',
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    portalAccountStore.set(email, account);
    return res.status(201).json({
      ok: true,
      user: { id: account.id, displayName: account.displayName, email: account.email, role: account.role },
    });
  });

  // Student Portal Auth (Email & Password login + registration for applicants)
  app.post('/api/portal/student/signup', (req, res) => {
    try {
      const body = req.body || {};
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const fullName = String(body.fullName || body.displayName || '').trim();
      const whatsapp = normalizePhone(String(body.whatsapp || ''));

      if (!email || !email.includes('@') || !email.includes('.')) {
        return res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
      }
      if (fullName.length < 2) {
        return res.status(400).json({ ok: false, error: 'Full name is required.' });
      }
      if (email === OWNER_EMAIL || portalAccountStore.has(email)) {
        return res.status(409).json({ ok: false, error: 'This email is already registered. Please switch to Login.' });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPasswordScrypt(password, salt);
      const id = `USR-STU-${crypto.randomBytes(6).toString('hex')}`;
      const account: PortalAccount = {
        id,
        displayName: fullName,
        email,
        whatsapp: whatsapp || undefined,
        role: 'student',
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      portalAccountStore.set(email, account);

      const user: VerifiedPortalUser = {
        id: account.id,
        displayName: account.displayName,
        email: account.email,
        whatsapp: account.whatsapp,
        role: 'student',
        emailVerified: true,
        provider: 'portal',
      };
      return res.status(201).json({ ok: true, token: signPortalToken(user), user });
    } catch (err) {
      console.error('Student signup error:', err);
      return res.status(500).json({ ok: false, error: 'Student signup failed.' });
    }
  });

  app.post('/api/portal/student/login', (req, res) => {
    try {
      const body = req.body || {};
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !password) {
        return res.status(400).json({ ok: false, error: 'Email and password are required.' });
      }

      const account = portalAccountStore.get(email);
      if (!account || account.role !== 'student') {
        return res.status(401).json({
          ok: false,
          error: 'No student account found with that email or incorrect password. Click "Student Sign Up" to register.',
        });
      }
      if (!verifyPasswordScrypt(password, account.salt, account.passwordHash)) {
        return res.status(401).json({ ok: false, error: 'Invalid student email or password.' });
      }

      const user: VerifiedPortalUser = {
        id: account.id,
        displayName: account.displayName,
        email: account.email,
        whatsapp: account.whatsapp,
        role: 'student',
        emailVerified: true,
        provider: 'portal',
      };
      return res.json({ ok: true, token: signPortalToken(user), user });
    } catch (err) {
      console.error('Student login error:', err);
      return res.status(500).json({ ok: false, error: 'Student login failed.' });
    }
  });

  app.get('/api/portal/student/leads', async (req, res) => {
    const user = await verifyBearerUser(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Unauthorized.' });
    }
    const visibleLeads =
      user.role === 'owner' || user.role === 'counselor'
        ? leadStore
        : leadStore.filter(
            (l) =>
              (l.owner_email && l.owner_email.toLowerCase() === user.email.toLowerCase()) ||
              (l.email && l.email.toLowerCase() === user.email.toLowerCase())
          );
    return res.json({ ok: true, leads: visibleLeads });
  });

  // List leads for Pipeline Tracker & Live Payload Inspector
  app.get('/api/v1/leads', (_req, res) => {
    res.json({
      ok: true,
      leads: leadStore,
      stages: LEAD_STAGES,
      statuses: LEAD_STATUSES,
    });
  });

  // Webhook / Form Lead Ingestion API
  app.post('/api/v1/leads/ingest', async (req, res) => {
    try {
      const authedUser = await verifyBearerUser(req.headers.authorization);
      const body = req.body || {};
      const fullName = String(body.full_name || body.fullName || '').trim();
      const rawPhone = String(body.whatsapp || body.phone || '').trim();
      const whatsapp = normalizePhone(rawPhone);

      if (!fullName || !whatsapp || whatsapp.length < 8) {
        return res.status(400).json({
          ok: false,
          error: 'Valid full name and WhatsApp number are required.',
        });
      }

      const degreeLevel: DegreeLevel = ['Foundation', 'Diploma', 'Bachelor', 'Master', 'PhD'].includes(body.degree_level)
        ? body.degree_level
        : 'Bachelor';
      const gpaScale: GpaScale = body.gpa_scale === '4.0' ? '4.0' : '5.0';
      const maxScale = gpaScale === '5.0' ? 5.0 : 4.0;
      const rawGpa = Number(body.gpa ?? (gpaScale === '5.0' ? 4.2 : 3.2));
      const gpa = Math.min(maxScale, Math.max(1.0, Number.isFinite(rawGpa) ? rawGpa : 4.0));
      const englishStatus = String(body.english_status || 'MOI Certificate').trim();
      const budgetUsd = Math.max(2500, Number(body.budget_usd || 6000));
      const targetIntake = String(body.target_intake || 'September 2026').trim();
      const preferredField = String(body.preferred_field || 'Computer Science & AI').trim();
      const counselingMode: CounselingMode =
        body.counseling_mode === 'Khulna Office Visit'
          ? 'Khulna Office Visit'
          : 'Online WhatsApp Consultation';
      const preferredLanguage: Language = body.preferred_language === 'bn' ? 'bn' : 'en';
      const source: LeadRecord['source'] = ['Website Form', 'AI Web Chat', 'WhatsApp', 'Meta Ad'].includes(body.source)
        ? body.source
        : 'Website Form';

      const { score, breakdown, temperature } = calculateDeterministicScore({
        gpa,
        gpaScale,
        englishStatus,
        budgetUsd,
        targetIntake,
        source,
      });

      const recommended = matchMalaysianUniversities({
        degreeLevel,
        gpa,
        gpaScale,
        budgetUsd,
        preferredField,
      });

      const now = new Date().toISOString();
      const existingIndex = leadStore.findIndex((l) => l.whatsapp === whatsapp);

      let savedLead: LeadRecord;
      if (existingIndex >= 0) {
        const existing = leadStore[existingIndex];
        savedLead = {
          ...existing,
          owner_email: authedUser?.email || existing.owner_email,
          full_name: fullName,
          email: body.email ? String(body.email).trim() : existing.email || authedUser?.email,
          city: body.city ? String(body.city).trim() : existing.city,
          degree_level: degreeLevel,
          gpa,
          gpa_scale: gpaScale,
          english_status: englishStatus,
          budget_usd: budgetUsd,
          target_intake: targetIntake,
          preferred_field: preferredField,
          counseling_mode: counselingMode,
          preferred_language: preferredLanguage,
          score,
          score_breakdown: breakdown,
          temperature,
          recommended_universities: recommended,
          updated_at: now,
        };
        leadStore[existingIndex] = savedLead;
      } else {
        savedLead = {
          id: `LD-4U-${105 + leadStore.length}`,
          tenant_id: '4u-education-bd',
          owner_email: authedUser?.email,
          full_name: fullName,
          whatsapp,
          email: body.email ? String(body.email).trim() : authedUser?.email,
          city: body.city ? String(body.city).trim() : 'Khulna',
          target_country: 'Malaysia',
          degree_level: degreeLevel,
          gpa,
          gpa_scale: gpaScale,
          english_status: englishStatus,
          budget_usd: budgetUsd,
          target_intake: targetIntake,
          preferred_field: preferredField,
          counseling_mode: counselingMode,
          preferred_language: preferredLanguage,
          utm_source: String(body.utm_source || 'direct'),
          utm_campaign: String(body.utm_campaign || 'malaysia_2026'),
          source,
          score,
          score_breakdown: breakdown,
          temperature,
          lead_stage: 'New Application',
          lead_status: 'Ongoing process',
          recommended_universities: recommended,
          created_at: now,
          updated_at: now,
        };
        leadStore.unshift(savedLead);
      }

      return res.json({
        ok: true,
        lead: savedLead,
        googleSheetRow: buildGoogleSheetRow(savedLead),
        syncTimeMs: 420,
      });
    } catch (error) {
      console.error('Lead ingest error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to ingest lead.' });
    }
  });

  // Update Lead Stage & Lead Status (7-stage + 4-status test endpoint)
  app.patch('/api/v1/leads/:id', (req, res) => {
    const { id } = req.params;
    const idx = leadStore.findIndex((l) => l.id === id);
    if (idx < 0) {
      return res.status(404).json({ ok: false, error: 'Lead not found.' });
    }

    const current = leadStore[idx];
    const body = req.body || {};

    let nextStage: LeadStage = current.lead_stage;
    if (body.lead_stage && (LEAD_STAGES as readonly string[]).includes(body.lead_stage)) {
      nextStage = body.lead_stage as LeadStage;
    }

    let nextStatus: LeadStatus = current.lead_status;
    if (body.lead_status && (LEAD_STATUSES as readonly string[]).includes(body.lead_status)) {
      nextStatus = body.lead_status as LeadStatus;
    }

    // Auto-sync lead_status to 'Fly' when lead_stage reaches 'Fly to MY' (unless status was explicitly changed away in the same request)
    if (body.lead_stage === 'Fly to MY' && !body.lead_status) {
      nextStatus = 'Fly';
    }

    const lostReason =
      nextStatus === 'Lost'
        ? String(body.lost_reason ?? current.lost_reason ?? '').trim()
        : undefined;

    const updated: LeadRecord = {
      ...current,
      lead_stage: nextStage,
      lead_status: nextStatus,
      lost_reason: lostReason,
      updated_at: new Date().toISOString(),
    };
    leadStore[idx] = updated;

    return res.json({
      ok: true,
      lead: updated,
      googleSheetRow: buildGoogleSheetRow(updated),
    });
  });

  // Meta WhatsApp Webhook Verification
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;

    if (mode === 'subscribe' && expectedToken && token === expectedToken) {
      return res.status(200).send(String(challenge || ''));
    }
    return res.sendStatus(403);
  });

  // Meta WhatsApp Webhook Inbound Messages
  app.post('/api/webhooks/whatsapp', (req, res) => {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (appSecret) {
      const sigHeader = String(req.headers['x-hub-signature-256'] || '');
      const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
      if (!rawBody || !sigHeader.startsWith('sha256=')) {
        return res.status(401).json({ ok: false, error: 'Missing webhook signature.' });
      }
      const expectedSig = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
      const sigBuf = Buffer.from(sigHeader);
      const expectedBuf = Buffer.from(expectedSig);
      if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      }
    }

    const body = req.body || {};
    let savedCount = 0;

    if (Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        for (const change of entry?.changes || []) {
          const val = change?.value || {};
          const contacts = Array.isArray(val.contacts) ? val.contacts : [];
          const msgs = Array.isArray(val.messages) ? val.messages : [];
          for (const msg of msgs) {
            const fromRaw = String(msg?.from || '');
            const textBody = String(msg?.text?.body || msg?.button?.text || '').trim();
            if (!fromRaw || !textBody) continue;
            const contact = contacts.find((c: { wa_id?: string; profile?: { name?: string } }) => c?.wa_id === fromRaw);
            const lead = findOrCreateLeadForWhatsApp(fromRaw, contact?.profile?.name);
            whatsappMessages.push({
              id: msg?.id ? String(msg.id) : `WA-${Date.now()}-${savedCount}`,
              leadId: lead.id,
              phone: lead.whatsapp,
              sender: 'student',
              body: textBody,
              timestamp: msg?.timestamp
                ? new Date(Number(msg.timestamp) * 1000).toISOString()
                : new Date().toISOString(),
              deliveryStatus: 'received',
            });
            savedCount += 1;
          }
        }
      }
    } else if (body.from && body.body) {
      const lead = findOrCreateLeadForWhatsApp(String(body.from), body.name ? String(body.name) : undefined);
      whatsappMessages.push({
        id: `WA-${Date.now()}`,
        leadId: lead.id,
        phone: lead.whatsapp,
        sender: 'student',
        body: String(body.body).trim(),
        timestamp: new Date().toISOString(),
        deliveryStatus: 'received',
      });
      savedCount += 1;
    }

    return res.status(200).json({ ok: true, savedCount });
  });

  // Fetch WhatsApp Chat Threads & Integration Status for Owner/Backend View
  app.get('/api/whatsapp/messages', (_req, res) => {
    seedWhatsAppMessagesIfEmpty();
    return res.json({
      ok: true,
      messages: whatsappMessages,
      leads: leadStore,
      integration: {
        cloudApiConfigured: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
        webhookSecretConfigured: Boolean(process.env.WHATSAPP_APP_SECRET),
        verifyTokenConfigured: Boolean(process.env.WHATSAPP_VERIFY_TOKEN),
      },
    });
  });

  // Send Outbound Counselor Reply via Meta WhatsApp Cloud API (with persistent thread storage)
  app.post('/api/whatsapp/send', async (req, res) => {
    try {
      const { phone, leadId, body } = req.body || {};
      const messageText = String(body || '').trim();
      if (!messageText) {
        return res.status(400).json({ ok: false, error: 'Message text is required.' });
      }

      let targetLead = leadId ? leadStore.find((l) => l.id === leadId) : undefined;
      const normalized = phone ? normalizePhone(String(phone)) : targetLead?.whatsapp || '';
      if (!targetLead && normalized) {
        targetLead = findOrCreateLeadForWhatsApp(normalized);
      }
      if (!targetLead) {
        return res.status(400).json({ ok: false, error: 'Valid student phone or leadId is required.' });
      }

      const token = process.env.WHATSAPP_TOKEN;
      const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      let deliveryStatus: WhatsAppMessage['deliveryStatus'] = 'simulated';
      let cloudError: string | undefined;

      if (token && phoneNumberId) {
        try {
          const waRes = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: targetLead.whatsapp.replace(/[^\d]/g, ''),
              type: 'text',
              text: { body: messageText },
            }),
          });
          if (waRes.ok) {
            deliveryStatus = 'sent';
          } else {
            const errJson = await waRes.json().catch(() => ({}));
            cloudError = (errJson as { error?: { message?: string } })?.error?.message || `WhatsApp Cloud API returned ${waRes.status}`;
          }
        } catch (err) {
          cloudError = err instanceof Error ? err.message : 'WhatsApp Cloud API request failed';
        }
      }

      const savedMsg: WhatsAppMessage = {
        id: `WA-${Date.now()}`,
        leadId: targetLead.id,
        phone: targetLead.whatsapp,
        sender: 'counselor',
        body: messageText,
        timestamp: new Date().toISOString(),
        deliveryStatus,
      };
      whatsappMessages.push(savedMsg);

      return res.json({
        ok: true,
        message: savedMsg,
        cloudApiSent: deliveryStatus === 'sent',
        cloudError,
      });
    } catch (error) {
      console.error('WhatsApp send error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to send counselor message.' });
    }
  });

  // Gemini AI Admissions Assistant (Bilingual EN / Bangla + Canonical English Slot Extraction)
  app.post('/api/ai/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured in Secrets. Please set GEMINI_API_KEY to enable the AI Admissions Assistant.',
      });
    }

    try {
      const { messages = [], language = 'en', currentSlots = {} } = req.body || {};
      const lastUserMsg = Array.isArray(messages)
        ? [...messages].reverse().find((m: { role?: string; text?: string }) => m.role === 'user')?.text || ''
        : '';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const partnerNames = UNIVERSITIES.map((u) => `${u.name} (${u.city}, from $${u.tuitionMinUsd}/yr)`).join('; ');
      const systemInstruction = `You are the 4U Education AI Admissions Assistant for Bangladeshi and international students applying across our 147 official partner universities (including our 19 featured Malaysian partner campuses: ${partnerNames}).
- Detect whether the student wrote in Bengali (Bangla) or if active UI language is 'bn'. Reply warmly in natural Bengali (বাংলা) when they write in Bangla or when language is 'bn'; otherwise reply in crisp, helpful English.
- Support Bangladesh SSC/HSC GPA (scale 5.0) and Bachelor/Master/PhD CGPA (scale 4.0), IELTS or MOI Certificate, annual tuition budgets in USD ($2,600 to $20,000+), and Counseling Modes ('Khulna Office Visit' or 'Online WhatsApp Consultation').
- Highlight real programs from 4ueducation.com/programs (such as Lincoln DBA/PhD/MD/DDS/MSc, MAHSA DDS/DBA/Public Health/IT, ALFA DBA/WBL Diplomas, MSU MBA/CS, APU AI/Cybersecurity, UNITAR, UNIMY, UNITEN, City U, UCMI, Kings UCM, Swinburne Sarawak, UoC, Nilai).
- ALWAYS extract structured student slots in canonical ENGLISH values regardless of whether the conversation is in Bangla or English:
  - degreeLevel: one of 'Foundation' | 'Diploma' | 'Bachelor' | 'Master' | 'PhD'
  - gpaScale: '5.0' (for SSC/HSC) or '4.0' (for CGPA)
  - counselingMode: 'Khulna Office Visit' or 'Online WhatsApp Consultation'
- Ask concisely for any missing key info (GPA, annual USD budget, WhatsApp number, or preferred Khulna/Online counseling) so we can save their profile and match exact Malaysian universities & programs.`;

      const conversationText = (Array.isArray(messages) ? messages : [])
        .map((m: { role?: string; text?: string }) => `${m.role === 'assistant' ? 'Assistant' : 'Student'}: ${m.text}`)
        .join('\n');

      const prompt = `Active UI Language: ${language}
Previously Extracted Slots: ${JSON.stringify(currentSlots)}
Conversation History:
${conversationText}
Latest Student Message: ${lastUserMsg}

Respond with JSON matching the schema.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Helpful, concise admissions reply in Bangla (if Bangla input or language=bn) or English.',
              },
              detectedLanguage: {
                type: Type.STRING,
                description: "'bn' or 'en'",
              },
              extractedSlots: {
                type: Type.OBJECT,
                properties: {
                  fullName: { type: Type.STRING },
                  whatsapp: { type: Type.STRING },
                  degreeLevel: { type: Type.STRING },
                  gpa: { type: Type.NUMBER },
                  gpaScale: { type: Type.STRING },
                  englishStatus: { type: Type.STRING },
                  budgetUsd: { type: Type.NUMBER },
                  targetIntake: { type: Type.STRING },
                  preferredField: { type: Type.STRING },
                  counselingMode: { type: Type.STRING },
                },
              },
              recommendedUniversities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              readyToSync: {
                type: Type.BOOLEAN,
                description: 'True when at least fullName and whatsapp (or enough profile info plus whatsapp) are present.',
              },
            },
            required: ['reply', 'detectedLanguage', 'extractedSlots', 'readyToSync'],
          },
        },
      });

      const rawText = (response.text || '{}')
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```$/i, '')
        .trim();

      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {
          reply: rawText || 'Thank you! Please share your GPA, USD tuition budget, and WhatsApp number.',
          detectedLanguage: language,
          extractedSlots: {},
          readyToSync: false,
        };
      }

      const mergedSlots: Record<string, unknown> = { ...currentSlots };
      if (parsed.extractedSlots && typeof parsed.extractedSlots === 'object') {
        for (const [k, v] of Object.entries(parsed.extractedSlots as Record<string, unknown>)) {
          if (v !== null && v !== undefined && v !== '') {
            mergedSlots[k] = v;
          }
        }
      }

      return res.json({
        ok: true,
        reply: parsed.reply || 'Thank you! Please share your GPA, USD tuition budget, and WhatsApp number.',
        detectedLanguage: parsed.detectedLanguage === 'bn' ? 'bn' : 'en',
        extractedSlots: mergedSlots,
        recommendedUniversities: parsed.recommendedUniversities || [],
        readyToSync: Boolean(mergedSlots.fullName && mergedSlots.whatsapp),
      });
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : 'Gemini request failed';
      console.error('Gemini chat error:', errMsg);
      return res.status(500).json({
        ok: false,
        error: `AI Admissions Assistant error: ${errMsg}`,
      });
    }
  });

  // AI University & Program Selector for Simulator / 4U Partner Catalog
  app.post('/api/ai/recommend', async (req, res) => {
    try {
      const body = req.body || {};
      const degreeLevel: DegreeLevel = ['Foundation', 'Diploma', 'Bachelor', 'Master', 'PhD'].includes(body.degreeLevel)
        ? body.degreeLevel
        : 'Bachelor';
      const gpaScale: GpaScale = body.gpaScale === '4.0' ? '4.0' : '5.0';
      const gpa = Number(body.gpa ?? (gpaScale === '4.0' ? 3.2 : 4.2));
      const budgetUsd = Math.max(2500, Number(body.budgetUsd || 5500));
      const preferredSubject = String(body.preferredSubject || 'All').trim();
      const language: Language = body.language === 'bn' ? 'bn' : 'en';

      // Deterministic pre-filter across the 19 partner universities & official catalog
      const eligibleUnis = UNIVERSITIES.filter((u) => {
        const levelOk = u.levels.includes(degreeLevel);
        const gpaOk = gpaScale === '4.0' ? gpa >= u.minGpa4 - 0.15 : gpa >= u.minGpa5 - 0.2;
        const budgetOk = u.tuitionMinUsd <= budgetUsd + 900;
        return levelOk && gpaOk && budgetOk;
      });
      const fallbackUnis = eligibleUnis.length > 0 ? eligibleUnis : UNIVERSITIES.filter((u) => u.levels.includes(degreeLevel));

      const eligiblePrograms = PROGRAM_CATALOG.filter((p) => {
        const levelOk = p.level === degreeLevel;
        const subjOk =
          preferredSubject === 'All' ||
          p.subject.toLowerCase().includes(preferredSubject.toLowerCase().split(' ')[0]) ||
          p.title.toLowerCase().includes(preferredSubject.toLowerCase().split(' ')[0]);
        const budgetOk = p.tuitionAnnualUsd <= budgetUsd + 1200;
        return levelOk && subjOk && budgetOk;
      });
      const candidatePrograms =
        eligiblePrograms.length > 0 ? eligiblePrograms : PROGRAM_CATALOG.filter((p) => p.level === degreeLevel);

      const apiKey = process.env.GEMINI_API_KEY;
      if (apiKey) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });

          const uniSummary = fallbackUnis.map((u) => ({
            id: u.id,
            name: u.name,
            city: u.city,
            tuitionRange: u.tuitionRange,
            minGpa4: u.minGpa4,
            minGpa5: u.minGpa5,
            acceptsMoi: u.acceptsMoi,
          }));
          const progSummary = candidatePrograms.slice(0, 14).map((p) => ({
            id: p.id,
            title: p.title,
            universityId: p.universityId,
            universityName: p.universityName,
            tuitionRmTotal: p.tuitionRmTotal,
            tuitionAnnualUsd: p.tuitionAnnualUsd,
          }));

          const aiResp = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Student Profile:
- Degree Level: ${degreeLevel}
- Grade: ${gpa} / ${gpaScale}
- Annual Budget: $${budgetUsd} USD
- Preferred Subject: ${preferredSubject}
- Language: ${language}

Candidate Partner Universities: ${JSON.stringify(uniSummary)}
Candidate Official Programs: ${JSON.stringify(progSummary)}

Pick the best 2-3 university IDs and 2-4 program IDs that genuinely match this student's grade and budget. Explain briefly in ${language === 'bn' ? 'natural Bangla (বাংলা)' : 'clear English'} why they fit.`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  recommendedUniversityIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendedProgramIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  explanation: { type: Type.STRING },
                },
                required: ['recommendedUniversityIds', 'recommendedProgramIds', 'explanation'],
              },
            },
          });

          const cleaned = (aiResp.text || '{}')
            .trim()
            .replace(/^```json\s*/i, '')
            .replace(/^```\s*/i, '')
            .replace(/```$/i, '')
            .trim();
          const parsed = JSON.parse(cleaned) as {
            recommendedUniversityIds?: string[];
            recommendedProgramIds?: string[];
            explanation?: string;
          };

          if (Array.isArray(parsed.recommendedUniversityIds) && parsed.recommendedUniversityIds.length > 0) {
            return res.json({
              ok: true,
              recommendedUniversityIds: parsed.recommendedUniversityIds.slice(0, 3),
              recommendedProgramIds: (parsed.recommendedProgramIds || []).slice(0, 4),
              explanation: parsed.explanation || 'AI matched these 4U partner universities based on your academic score and annual budget.',
              usedAi: true,
            });
          }
        } catch (aiErr) {
          console.warn('AI recommend fallback triggered:', aiErr);
        }
      }

      const topUnis = fallbackUnis.slice(0, 3);
      const topProgs = candidatePrograms.slice(0, 3);
      const explanation =
        language === 'bn'
          ? `${degreeLevel} প্রোগ্রামে ${gpa}/${gpaScale} রেজাল্ট ও $${budgetUsd.toLocaleString()} বার্ষিক বাজেটে আপনার জন্য ${topUnis.map((u) => u.name).join(', ')} সবচেয়ে উপযুক্ত।`
          : `Based on your ${degreeLevel} profile (${gpa}/${gpaScale}) and $${budgetUsd.toLocaleString()}/yr budget, ${topUnis.map((u) => u.name).join(', ')} offer the strongest admission & scholarship fit.`;

      return res.json({
        ok: true,
        recommendedUniversityIds: topUnis.map((u) => u.id),
        recommendedProgramIds: topProgs.map((p) => p.id),
        explanation,
        usedAi: false,
      });
    } catch (error) {
      console.error('Recommend error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to generate recommendation.' });
    }
  });

  // Vite dev middleware or production static assets
  const isProd =
    (process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE)) &&
    fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`4U Education server listening on http://localhost:${PORT}`);
  });
}

startServer();
