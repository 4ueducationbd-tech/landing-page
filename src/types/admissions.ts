export type Language = 'en' | 'bn';

export const LEAD_STAGES = [
  'New Application',
  'File Submitted',
  'LOE Released / Offer Letter',
  'Visa Submission',
  'SEV (Single Entry Visa) Submission',
  'Flight Booking',
  'Fly to MY',
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_STATUSES = [
  'Ongoing process',
  'Fly',
  'Lost',
  'Need Followup',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type DegreeLevel = 'Foundation' | 'Diploma' | 'Bachelor' | 'Master' | 'PhD';
export type GpaScale = '5.0' | '4.0';
export type CounselingMode = 'Khulna Office Visit' | 'Online WhatsApp Consultation';
export type Temperature = 'Hot' | 'Warm' | 'Cold';

export interface ScoreBreakdown {
  academicFit: number;       // max 35
  financialReadiness: number; // max 30
  intakeUrgency: number;     // max 20
  engagementVelocity: number; // max 15
  total: number;             // 0 - 100
}

export interface University {
  id: string;
  name: string;
  shortName: string;
  city: string;
  ranking: string;
  tuitionMinUsd: number;
  tuitionMaxUsd: number;
  tuitionRange: string;
  minGpa4: number;
  minGpa5: number;
  minIelts: number;
  acceptsMoi: boolean;
  levels: DegreeLevel[];
  programs: string[];
  scholarship: string;
  intakeMonths: string;
  image: string;
  highlightsEn: string[];
  highlightsBn: string[];
}

export interface LeadRecord {
  id: string;
  tenant_id: string;
  full_name: string;
  whatsapp: string;
  email?: string;
  city?: string;
  target_country: 'Malaysia';
  degree_level: DegreeLevel;
  gpa: number;
  gpa_scale: GpaScale;
  english_status: string;
  budget_usd: number;
  target_intake: string;
  preferred_field: string;
  counseling_mode: CounselingMode;
  preferred_language: Language;
  utm_source: string;
  utm_campaign: string;
  source: 'Website Form' | 'AI Web Chat' | 'WhatsApp' | 'Meta Ad';
  score: number;
  score_breakdown: ScoreBreakdown;
  temperature: Temperature;
  lead_stage: LeadStage;
  lead_status: LeadStatus;
  lost_reason?: string;
  recommended_universities: string[];
  created_at: string;
  updated_at: string;
}

export interface ExtractedSlots {
  fullName?: string;
  whatsapp?: string;
  degreeLevel?: DegreeLevel;
  gpa?: number;
  gpaScale?: GpaScale;
  englishStatus?: string;
  budgetUsd?: number;
  targetIntake?: string;
  preferredField?: string;
  counselingMode?: CounselingMode;
}

export interface WhatsAppMessage {
  id: string;
  leadId: string;
  phone: string;
  sender: 'student' | 'counselor';
  body: string;
  timestamp: string;
  deliveryStatus: 'received' | 'sent' | 'delivered' | 'simulated';
}

export interface WhatsAppIntegrationStatus {
  cloudApiConfigured: boolean;
  webhookSecretConfigured: boolean;
  verifyTokenConfigured: boolean;
}

