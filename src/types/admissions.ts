export type Language = 'en' | 'bn' | 'hi' | 'ta' | 'ms' | 'ur' | 'ja' | 'zh';
export type StudyCountry = 'Malaysia' | 'Turkey' | 'Cyprus';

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

export type StaffRole = 'owner' | 'counselor';
export type UserRole = StaffRole | 'student' | 'agent';
export type AgentApprovalStatus = 'pending' | 'approved' | 'rejected';
export type AgentRegistrationType = 'company' | 'individual';
export type EnglishRequirementType = 'IELTS Equivalent' | 'IELTS Required' | null;

export interface ScoreBreakdown {
  academicFit: number;
  financialReadiness: number;
  intakeUrgency: number;
  engagementVelocity: number;
  total: number;
}

export interface University {
  id: string;
  country: StudyCountry;
  featuredOrder?: number;
  isTodo?: boolean;
  todoNote?: string;
  name: string;
  shortName: string;
  city: string;
  ranking: string;
  availableProgramsCount: number;
  tuitionMinUsd: number;
  tuitionMaxUsd: number;
  tuitionRange: string;
  minGpa4: number;
  minGpa5: number;
  minIelts: number;
  acceptsMoi: boolean;
  englishRequirement: EnglishRequirementType;
  levels: DegreeLevel[];
  programs: string[];
  scholarship: string;
  intakeMonths: string;
  image: string;
  highlightsEn: string[];
  highlightsBn: string[];
}

export interface ProgramCatalogItem {
  id: string;
  title: string;
  universityId: string;
  universityName: string;
  country?: StudyCountry;
  city: string;
  level: DegreeLevel;
  rawLevel?: string;
  subject: string;
  duration: string;
  tuitionRmTotal: string;
  tuitionAnnualUsd: number;
  url?: string;
  fromPage12?: boolean;
}

export interface AuthSessionUser {
  id: string;
  displayName: string;
  email: string;
  whatsapp?: string;
  role: UserRole;
  active?: boolean;
  emailVerified: boolean;
  provider: 'firebase' | 'portal';
  memberCode?: string;
  agentStatus?: AgentApprovalStatus;
  agentType?: AgentRegistrationType;
}

export interface LeadRecord {
  id: string;
  tenant_id: string;
  ownerUid?: string;
  owner_email?: string;
  student_id?: string;
  agent_id?: string;
  full_name: string;
  whatsapp: string;
  alt_phone?: string;
  email?: string;
  nationality?: string;
  passport_masked?: string;
  address?: string;
  city?: string;
  district?: string;
  contact_method?: string;
  target_country: StudyCountry;
  degree_level: DegreeLevel;
  highest_qualification?: string;
  fields_of_study?: string;
  gpa: number;
  gpa_scale: GpaScale;
  english_status: string;
  budget_usd: number;
  target_intake: string;
  intake_months?: string;
  intake_year?: string;
  study_gap?: string;
  preferred_field: string;
  counseling_mode: CounselingMode;
  preferred_language: Language;
  utm_source: string;
  utm_campaign: string;
  utm?: Record<string, string>;
  campaign?: string;
  source: 'Website Form' | 'AI Web Chat' | 'WhatsApp' | 'Meta Ad' | string;
  source_detail?: string;
  score: number;
  score_breakdown: ScoreBreakdown;
  temperature: Temperature;
  lead_stage: LeadStage;
  lead_status: LeadStatus;
  lost_reason?: string;
  recommended_universities: string[];
  assignedTo?: string;
  assignedToName?: string;
  nextFollowUpAt?: string;
  notes?: string;
  aiSummary?: string;
  extra?: Record<string, unknown>;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  active: boolean;
  whatsapp?: string;
  preferredLanguage?: Language;
  memberCode?: string;
  agentStatus?: AgentApprovalStatus;
  agentType?: AgentRegistrationType;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  byUid: string;
  byEmail?: string;
  targetId: string;
  summary?: string;
  createdAt: string;
}

export type LeadActivityType = 'call' | 'whatsapp' | 'note' | 'stage_change' | 'assignment';

export interface LeadActivity {
  id: string;
  leadId: string;
  type: LeadActivityType;
  text: string;
  byUid: string;
  byName?: string;
  createdAt: string;
}

export interface LeadPiiRecord {
  leadId: string;
  passport_no: string;
  updatedAt: string;
  updatedBy: string;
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
  counselorUid?: string;
  counselorName?: string;
  byUid?: string;
  timestamp: string;
  deliveryStatus: 'received' | 'sent' | 'delivered' | 'simulated';
}

export interface WhatsAppIntegrationStatus {
  cloudApiConfigured: boolean;
  webhookSecretConfigured: boolean;
  verifyTokenConfigured: boolean;
}
