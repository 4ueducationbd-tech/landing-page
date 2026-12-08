import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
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

const PORT = 3000;

interface UniRule {
  name: string;
  minGpa4: number;
  minGpa5: number;
  tuitionMinUsd: number;
  levels: DegreeLevel[];
  fields: string[];
}

const MALAYSIA_UNI_RULES: UniRule[] = [
  {
    name: 'Asia Pacific University (APU)',
    minGpa4: 2.5,
    minGpa5: 3.5,
    tuitionMinUsd: 5500,
    levels: ['Foundation', 'Diploma', 'Bachelor', 'Master'],
    fields: ['Computer Science & AI', 'Cyber Security', 'Business & MBA', 'Engineering'],
  },
  {
    name: "Taylor's University",
    minGpa4: 3.0,
    minGpa5: 4.0,
    tuitionMinUsd: 7500,
    levels: ['Foundation', 'Bachelor', 'Master', 'PhD'],
    fields: ['Hospitality & Tourism', 'Business & MBA', 'Computer Science & AI', 'Engineering'],
  },
  {
    name: 'Monash University Malaysia',
    minGpa4: 3.3,
    minGpa5: 4.4,
    tuitionMinUsd: 9000,
    levels: ['Foundation', 'Bachelor', 'Master', 'PhD'],
    fields: ['Engineering', 'Biotechnology', 'Computer Science & AI', 'Business & MBA'],
  },
  {
    name: 'UCSI University',
    minGpa4: 2.5,
    minGpa5: 3.3,
    tuitionMinUsd: 4800,
    levels: ['Foundation', 'Diploma', 'Bachelor', 'Master'],
    fields: ['Biotechnology', 'Business & MBA', 'Engineering', 'Computer Science & AI'],
  },
  {
    name: 'Universiti Teknologi Malaysia (UTM)',
    minGpa4: 3.0,
    minGpa5: 4.0,
    tuitionMinUsd: 3500,
    levels: ['Bachelor', 'Master', 'PhD'],
    fields: ['Computer Science & AI', 'Engineering', 'Data Science'],
  },
  {
    name: 'Sunway University',
    minGpa4: 2.8,
    minGpa5: 3.8,
    tuitionMinUsd: 6500,
    levels: ['Foundation', 'Bachelor', 'Master'],
    fields: ['Business & MBA', 'Computer Science & AI', 'Biotechnology'],
  },
  {
    name: 'Management & Science University (MSU)',
    minGpa4: 2.5,
    minGpa5: 3.3,
    tuitionMinUsd: 4200,
    levels: ['Foundation', 'Diploma', 'Bachelor', 'Master', 'PhD'],
    fields: ['Business & MBA', 'Biotechnology', 'Hospitality & Tourism', 'Computer Science & AI'],
  },
];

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

  // Fallback to best affordable Malaysian options
  return ['Universiti Teknologi Malaysia (UTM)', 'Management & Science University (MSU)', 'UCSI University'];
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
  app.post('/api/v1/leads/ingest', (req, res) => {
    try {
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
          full_name: fullName,
          email: body.email ? String(body.email).trim() : existing.email,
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
          full_name: fullName,
          whatsapp,
          email: body.email ? String(body.email).trim() : undefined,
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

      const systemInstruction = `You are the 4U Education AI Admissions Assistant for Bangladeshi and international students applying ONLY to Malaysian universities (APU, Taylor's University, Monash University Malaysia, UCSI University, UTM, Sunway University, and MSU).
- Detect whether the student wrote in Bengali (Bangla) or if active UI language is 'bn'. Reply warmly in natural Bengali (বাংলা) when they write in Bangla or when language is 'bn'; otherwise reply in crisp, helpful English.
- Support Bangladesh SSC/HSC GPA (scale 5.0) and Bachelor/Master CGPA (scale 4.0), IELTS or MOI Certificate, annual tuition budgets in USD ($3,500 to $12,000+), and Counseling Modes ('Khulna Office Visit' or 'Online WhatsApp Consultation').
- ALWAYS extract structured student slots in canonical ENGLISH values regardless of whether the conversation is in Bangla or English:
  - degreeLevel: one of 'Foundation' | 'Diploma' | 'Bachelor' | 'Master' | 'PhD'
  - gpaScale: '5.0' (for SSC/HSC) or '4.0' (for CGPA)
  - counselingMode: 'Khulna Office Visit' or 'Online WhatsApp Consultation'
- Ask concisely for any missing key info (GPA, annual USD budget, WhatsApp number, or preferred Khulna/Online counseling) so we can save their profile and match top Malaysian universities.`;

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

      const parsed = JSON.parse((response.text || '{}').trim());
      const mergedSlots = { ...currentSlots };
      if (parsed.extractedSlots && typeof parsed.extractedSlots === 'object') {
        for (const [k, v] of Object.entries(parsed.extractedSlots)) {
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

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist'));
  if (isProd) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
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
