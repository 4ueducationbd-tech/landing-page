import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  type CounselingMode,
  type DegreeLevel,
  type GpaScale,
  type Language,
  type LeadRecord,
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

interface VerifiedFirebaseUser {
  id: string;
  displayName: string;
  email: string;
  role: 'owner' | 'counselor' | 'student';
  emailVerified: boolean;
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

/**
 * Verifies a Firebase Auth ID token using Google's RS256 public certificates.
 * Works on both Spark/Starter Tier and Blaze projects without requiring IAM roles.
 */
async function verifyFirebaseIdToken(authHeader?: string): Promise<VerifiedFirebaseUser | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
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
      iat?: number;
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
      payload.exp <= nowSec ||
      payload.email_verified !== true
    ) {
      return null;
    }

    const email = (payload.email || '').toLowerCase();
    let role: 'owner' | 'counselor' | 'student' = 'student';
    if (payload.role === 'owner' || payload.role === 'counselor' || payload.role === 'student') {
      role = payload.role;
    } else if (email === OWNER_EMAIL) {
      role = 'owner';
    }

    return {
      id: payload.sub,
      displayName: payload.name || email.split('@')[0] || '4U User',
      email,
      role,
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

async function verifyRecaptchaIfConfigured(token?: unknown): Promise<boolean> {
  const secret = (process.env.RECAPTCHA_SECRET_KEY || '').trim();
  const enforce = process.env.APP_CHECK_ENFORCE === 'true';
  if (!secret) {
    return !enforce;
  }
  const tokenStr = typeof token === 'string' ? token.trim() : '';
  if (!tokenStr) {
    return !enforce;
  }
  try {
    const body = new URLSearchParams({ secret, response: tokenStr });
    const resp = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await resp.json()) as { success?: boolean; score?: number };
    if (!data.success) return false;
    if (typeof data.score === 'number' && data.score < 0.4) return false;
    return true;
  } catch {
    return !enforce;
  }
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

  let financialReadiness = 12;
  if (params.budgetUsd >= 8000) financialReadiness = 30;
  else if (params.budgetUsd >= 6000) financialReadiness = 26;
  else if (params.budgetUsd >= 4500) financialReadiness = 21;
  else if (params.budgetUsd >= 3500) financialReadiness = 17;

  const intakeLower = params.targetIntake.toLowerCase();
  let intakeUrgency = 12;
  if (intakeLower.includes('feb') || intakeLower.includes('may') || intakeLower.includes('next') || intakeLower.includes('2026')) {
    intakeUrgency = 20;
  } else if (intakeLower.includes('sep') || intakeLower.includes('oct')) {
    intakeUrgency = 16;
  }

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
    const sorted = [...matches].sort((a, b) => {
      const aHit = a.fields.some((f) => f.toLowerCase().includes(params.preferredField.toLowerCase().split(' ')[0])) ? 1 : 0;
      const bHit = b.fields.some((f) => f.toLowerCase().includes(params.preferredField.toLowerCase().split(' ')[0])) ? 1 : 0;
      return bHit - aHit;
    });
    return sorted.slice(0, 3).map((u) => u.name);
  }

  const levelFiltered = MALAYSIA_UNI_RULES.filter((u) => u.levels.includes(params.degreeLevel));
  if (levelFiltered.length > 0) {
    return levelFiltered.slice(0, 3).map((u) => u.name);
  }
  return ['Lincoln University College', 'MSU - Management & Science University', 'MAHSA University'];
}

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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // HTTP security headers (frameguard/CSP disabled to remain compatible with AI Studio iframe & OAuth popups)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Per-endpoint rate limiters
  const publicIngestLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Too many eligibility submissions from this IP. Please try again in 15 minutes.' },
  });

  const aiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Too many AI assistant requests. Please wait a few minutes and try again.' },
  });

  const whatsappSendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'WhatsApp send rate limit reached. Please slow down.' },
  });

  const webhookLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Webhook rate limit exceeded.' },
  });

  const geoLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, country: null },
  });

  // Bounded 24h in-memory country cache keyed by SHA-256 of IP (no raw IPs retained)
  const geoCache = new Map<string, { country: string | null; expiresAt: number }>();
  const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const GEO_CACHE_MAX_ENTRIES = 2000;

  const isPrivateOrLocalIp = (ip: string): boolean => {
    const clean = ip.replace(/^::ffff:/, '').trim();
    if (!clean || clean === '::1' || clean === 'localhost') return true;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(clean)) return true;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(clean)) return true;
    if (/^(fc|fd|fe80):/i.test(clean)) return true;
    return false;
  };

  // First-party visitor country endpoint for language auto-detection (no third-party client calls)
  app.get('/api/geo', geoLimiter, async (req, res) => {
    res.setHeader('Cache-Control', 'private, max-age=3600');

    // 1. Check trusted CDN / Cloud proxy country headers first
    const headerCandidates = [
      req.headers['cf-ipcountry'],
      req.headers['x-appengine-country'],
      req.headers['x-client-geo-country'],
      req.headers['x-geo-country'],
      req.headers['x-country-code'],
      req.headers['x-vercel-ip-country'],
      req.headers['cloudfront-viewer-country'],
      req.headers['fastly-client-country'],
    ];
    for (const rawHeader of headerCandidates) {
      const value = (Array.isArray(rawHeader) ? rawHeader[0] : rawHeader || '')
        .trim()
        .toUpperCase();
      if (/^[A-Z]{2}$/.test(value) && value !== 'XX' && value !== 'ZZ' && value !== 'T1') {
        return res.json({ ok: true, country: value, source: 'header' });
      }
    }

    // 2. Extract the first public client IP across standard proxy headers
    const rawForwarded = Array.isArray(req.headers['x-forwarded-for'])
      ? req.headers['x-forwarded-for'].join(',')
      : req.headers['x-forwarded-for'] || '';
    const ipCandidates = [
      ...rawForwarded.split(',').map((s) => s.trim()),
      String(req.headers['x-real-ip'] || '').trim(),
      String(req.headers['x-envoy-external-address'] || '').trim(),
      String(req.ip || '').trim(),
    ]
      .map((ip) => ip.replace(/^::ffff:/, '').trim())
      .filter(Boolean);

    const clientIp = ipCandidates.find((ip) => !isPrivateOrLocalIp(ip)) || '';
    if (!clientIp) {
      return res.json({ ok: true, country: null, source: 'local' });
    }

    const ipHash = crypto.createHash('sha256').update(clientIp).digest('hex').slice(0, 24);
    const cached = geoCache.get(ipHash);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json({ ok: true, country: cached.country, source: 'cache' });
    }

    const lookupCountry = async (url: string): Promise<string | null> => {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 1800);
        const geoResp = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (!geoResp.ok) return null;
        const data = (await geoResp.json()) as { country?: string };
        const parsed = (data.country || '').trim().toUpperCase();
        if (/^[A-Z]{2}$/.test(parsed) && parsed !== 'XX' && parsed !== 'ZZ') {
          return parsed;
        }
      } catch {
        // Try next provider
      }
      return null;
    };

    const country =
      (await lookupCountry(`https://api.country.is/${encodeURIComponent(clientIp)}`)) ||
      (await lookupCountry(`https://get.geojs.io/v1/ip/country/${encodeURIComponent(clientIp)}.json`));

    if (geoCache.size >= GEO_CACHE_MAX_ENTRIES) {
      const firstKey = geoCache.keys().next().value;
      if (firstKey) geoCache.delete(firstKey);
    }
    geoCache.set(ipHash, { country, expiresAt: Date.now() + GEO_CACHE_TTL_MS });
    return res.json({ ok: true, country, source: country ? 'geoip' : 'fallback' });
  });

  // Public Eligibility Scoring & Lead Preparation Endpoint (stateless, rate-limited, no in-memory PII store)
  app.post('/api/v1/leads/ingest', publicIngestLimiter, async (req, res) => {
    try {
      const body = req.body || {};

      // Honeypot bot trap
      if (body.website || body.company_url) {
        return res.status(400).json({ ok: false, error: 'Invalid submission.' });
      }

      // Optional reCAPTCHA / anti-abuse verification when configured
      const humanOk = await verifyRecaptchaIfConfigured(body.recaptchaToken);
      if (!humanOk) {
        return res.status(403).json({ ok: false, error: 'Anti-spam verification failed. Please retry.' });
      }

      const authedUser = await verifyFirebaseIdToken(req.headers.authorization);

      const fullName = String(body.full_name || body.fullName || '').trim().slice(0, 100);
      const rawPhone = String(body.whatsapp || body.phone || '').trim();
      const whatsapp = normalizePhone(rawPhone).slice(0, 25);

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
      const englishStatus = String(body.english_status || 'MOI Certificate').trim().slice(0, 60);
      const budgetUsd = Math.min(200000, Math.max(2500, Number(body.budget_usd || 6000)));
      const targetIntake = String(body.target_intake || 'September 2026').trim().slice(0, 40);
      const preferredField = String(body.preferred_field || 'Computer Science & AI').trim().slice(0, 80);
      const counselingMode: CounselingMode =
        body.counseling_mode === 'Khulna Office Visit'
          ? 'Khulna Office Visit'
          : 'Online WhatsApp Consultation';
      const allowedLanguages: Language[] = ['en', 'bn', 'hi', 'ta', 'ms', 'ur', 'ja', 'zh'];
      const preferredLanguage: Language = allowedLanguages.includes(body.preferred_language)
        ? body.preferred_language
        : 'en';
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
      const leadId = `LD-4U-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const preparedLead: LeadRecord = {
        id: leadId,
        tenant_id: '4u-education-bd',
        ownerUid: authedUser?.id,
        owner_email: authedUser?.email,
        full_name: fullName,
        whatsapp,
        email: body.email ? String(body.email).trim().slice(0, 150) : authedUser?.email,
        city: body.city ? String(body.city).trim().slice(0, 80) : 'Khulna',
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
        utm_source: String(body.utm_source || 'direct').slice(0, 80),
        utm_campaign: String(body.utm_campaign || 'malaysia_2026').slice(0, 120),
        source,
        score,
        score_breakdown: breakdown,
        temperature,
        lead_stage: 'New Application',
        lead_status: 'Ongoing process',
        recommended_universities: recommended,
        assignedTo: 'unassigned',
        created_at: now,
        updated_at: now,
      };

      return res.json({
        ok: true,
        lead: preparedLead,
        googleSheetRow: buildGoogleSheetRow(preparedLead),
        syncTimeMs: 180,
      });
    } catch (error) {
      console.error('Lead ingest error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to process eligibility profile.' });
    }
  });

  // Meta WhatsApp Webhook Verification (GET)
  app.get('/api/webhooks/whatsapp', webhookLimiter, (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim();

    if (mode === 'subscribe' && expectedToken && token === expectedToken) {
      return res.status(200).send(String(challenge || ''));
    }
    return res.sendStatus(403);
  });

  // Meta WhatsApp Webhook Inbound Messages (POST — strictly requires WHATSAPP_APP_SECRET HMAC verification)
  app.post('/api/webhooks/whatsapp', webhookLimiter, (req, res) => {
    const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
    if (!appSecret) {
      return res.status(503).json({
        ok: false,
        error: 'WhatsApp webhook secret (WHATSAPP_APP_SECRET) is not configured on the server.',
      });
    }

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

    // Verified inbound Meta webhook payload. Persistent server-side Firestore ingestion activates once Blaze + firebase-admin is enabled.
    return res.status(200).json({ ok: true, verified: true });
  });

  // Authenticated Outbound Counselor Reply via Meta WhatsApp Cloud API (requires verified Firebase ID token)
  app.post('/api/whatsapp/send', whatsappSendLimiter, async (req, res) => {
    try {
      const caller = await verifyFirebaseIdToken(req.headers.authorization);
      if (!caller) {
        return res.status(401).json({
          ok: false,
          error: 'Authentication required. Please sign in with a verified Firebase account.',
        });
      }

      const { phone, leadId, body } = req.body || {};
      const messageText = String(body || '').trim().slice(0, 2000);
      const normalized = normalizePhone(String(phone || '')).slice(0, 25);
      if (!messageText || normalized.length < 8) {
        return res.status(400).json({ ok: false, error: 'Valid student WhatsApp number and message text are required.' });
      }

      const token = (process.env.WHATSAPP_TOKEN || '').trim();
      const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
      let deliveryStatus: WhatsAppMessage['deliveryStatus'] = 'simulated';
      let cloudError: string | undefined;

      if (token && phoneNumberId) {
        if (caller.role !== 'owner' && caller.role !== 'counselor') {
          return res.status(403).json({
            ok: false,
            error: 'Only authorized staff with verified staff privileges can send live Meta WhatsApp Cloud API messages.',
          });
        }
        try {
          const waRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: normalized.replace(/[^\d]/g, ''),
              type: 'text',
              text: { body: messageText },
            }),
          });
          if (waRes.ok) {
            deliveryStatus = 'sent';
          } else {
            const errJson = await waRes.json().catch(() => ({}));
            cloudError =
              (errJson as { error?: { message?: string } })?.error?.message ||
              `WhatsApp Cloud API returned ${waRes.status}`;
          }
        } catch (err) {
          cloudError = err instanceof Error ? err.message : 'WhatsApp Cloud API request failed';
        }
      }

      return res.json({
        ok: true,
        leadId: typeof leadId === 'string' ? leadId.slice(0, 128) : undefined,
        deliveryStatus,
        cloudApiSent: deliveryStatus === 'sent',
        cloudError,
      });
    } catch (error) {
      console.error('WhatsApp send error:', error);
      return res.status(500).json({ ok: false, error: 'Failed to process counselor message.' });
    }
  });

  // Gemini AI Admissions Assistant (Rate-Limited, Bilingual EN / Bangla + Canonical English Slot Extraction)
  app.post('/api/ai/chat', aiLimiter, async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured in Secrets. Please set GEMINI_API_KEY to enable the AI Admissions Assistant.',
      });
    }

    try {
      const { messages = [], language = 'en', currentSlots = {} } = req.body || {};
      const safeMessages = (Array.isArray(messages) ? messages : [])
        .slice(-20)
        .map((m: { role?: unknown; text?: unknown }) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          text: String(m.text || '').slice(0, 1000),
        }));
      const lastUserMsg = [...safeMessages].reverse().find((m) => m.role === 'user')?.text || '';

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

      const conversationText = safeMessages
        .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'Student'}: ${m.text}`)
        .join('\n');

      const prompt = `Active UI Language: ${language === 'bn' ? 'bn' : 'en'}
Previously Extracted Slots: ${JSON.stringify(currentSlots).slice(0, 1500)}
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

      const mergedSlots: Record<string, unknown> = { ...(typeof currentSlots === 'object' && currentSlots ? currentSlots : {}) };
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

  // AI University & Program Selector for Simulator / 4U Partner Catalog (Rate-Limited)
  app.post('/api/ai/recommend', aiLimiter, async (req, res) => {
    try {
      const body = req.body || {};
      const degreeLevel: DegreeLevel = ['Foundation', 'Diploma', 'Bachelor', 'Master', 'PhD'].includes(body.degreeLevel)
        ? body.degreeLevel
        : 'Bachelor';
      const gpaScale: GpaScale = body.gpaScale === '4.0' ? '4.0' : '5.0';
      const gpa = Math.min(gpaScale === '5.0' ? 5.0 : 4.0, Math.max(1.0, Number(body.gpa ?? (gpaScale === '4.0' ? 3.2 : 4.2))));
      const budgetUsd = Math.min(200000, Math.max(2500, Number(body.budgetUsd || 5500)));
      const preferredSubject = String(body.preferredSubject || 'All').trim().slice(0, 80);
      const language: Language = body.language === 'bn' ? 'bn' : 'en';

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
