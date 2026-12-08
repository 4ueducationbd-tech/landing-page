import React, { useState } from 'react';
import { X, Copy, Check, Database, Flame, FileSpreadsheet, Layers, Server } from 'lucide-react';
import {
  LEAD_STAGES,
  LEAD_STATUSES,
  type LeadRecord,
  type LeadStage,
  type LeadStatus,
} from '../types/admissions';

interface BackendAndPipelineModalProps {
  initialTab: 'pipeline' | 'apis' | 'supabase' | 'firebase' | 'sheets';
  leads: LeadRecord[];
  latestSheetRow: Record<string, unknown> | null;
  onClose: () => void;
  onUpdateLeadPipeline: (
    id: string,
    payload: { lead_stage?: LeadStage; lead_status?: LeadStatus; lost_reason?: string }
  ) => Promise<void>;
}

const SUPABASE_SQL = `-- 1. Custom ENUM types for 4U Education Malaysia Admissions
CREATE TYPE lead_stage_enum AS ENUM (
  'New Application',
  'File Submitted',
  'LOE Released / Offer Letter',
  'Visa Submission',
  'SEV (Single Entry Visa) Submission',
  'Flight Booking',
  'Fly to MY'
);

CREATE TYPE lead_status_enum AS ENUM (
  'Ongoing process',
  'Fly',
  'Lost',
  'Need Followup'
);

-- 2. Multi-tenant agency table
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  default_sla_minutes INTEGER DEFAULT 15,
  google_sheet_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Staff / Counselors table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  role TEXT CHECK (role IN ('owner', 'counselor')) DEFAULT 'counselor',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 4. Leads table (Malaysia Admissions + 7-Stage & 4-Status Pipelines)
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  assigned_counselor_id UUID REFERENCES users(id),
  full_name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  email TEXT,
  target_country TEXT NOT NULL DEFAULT 'Malaysia',
  degree_level TEXT NOT NULL,
  gpa NUMERIC(3,2) NOT NULL,
  gpa_scale TEXT CHECK (gpa_scale IN ('5.0', '4.0')) DEFAULT '5.0',
  english_status TEXT NOT NULL,
  budget_usd INTEGER NOT NULL,
  target_intake TEXT NOT NULL,
  preferred_field TEXT NOT NULL,
  counseling_mode TEXT CHECK (counseling_mode IN ('Khulna Office Visit', 'Online WhatsApp Consultation')) NOT NULL,
  preferred_language TEXT CHECK (preferred_language IN ('en', 'bn')) DEFAULT 'en',
  source TEXT DEFAULT 'Website Form',
  utm_source TEXT,
  utm_campaign TEXT,
  score INTEGER CHECK (score BETWEEN 0 AND 100) DEFAULT 0,
  temperature TEXT CHECK (temperature IN ('Hot', 'Warm', 'Cold')) DEFAULT 'Warm',
  lead_stage lead_stage_enum NOT NULL DEFAULT 'New Application',
  lead_status lead_status_enum NOT NULL DEFAULT 'Ongoing process',
  lost_reason TEXT,
  recommended_universities TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (tenant_id, whatsapp)
);

-- 5. Omnichannel messages & document checklist tables
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES leads(id) ON DELETE CASCADE,
  sender_type TEXT CHECK (sender_type IN ('Student', 'AI', 'Counselor')) NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE country_doc_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country TEXT DEFAULT 'Malaysia',
  degree_level TEXT NOT NULL,
  doc_name TEXT NOT NULL,
  is_required BOOLEAN DEFAULT true
);

CREATE TABLE student_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES leads(id) ON DELETE CASCADE,
  doc_name TEXT NOT NULL,
  file_url TEXT,
  status TEXT CHECK (status IN ('Missing', 'Uploaded', 'AI Verified', 'Rejected')) DEFAULT 'Missing',
  ai_notes TEXT,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 6. Enable Row Level Security (allow public form insert via Edge Function / anon insert policy)
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public lead insert" ON leads FOR INSERT WITH CHECK (true);
CREATE POLICY "Tenant staff read" ON leads FOR SELECT USING (auth.uid() IS NOT NULL);`;

const SUPABASE_CLIENT_CODE = `// 1. npm install @supabase/supabase-js
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);

// 2. Connect Eligibility Form submit directly OR via /api/v1/leads/ingest:
const { data, error } = await supabase
  .from('leads')
  .upsert(
    {
      tenant_id: 'YOUR_TENANT_UUID',
      full_name: formValues.fullName,
      whatsapp: normalizedWhatsapp,
      target_country: 'Malaysia',
      degree_level: formValues.degreeLevel,
      gpa: formValues.gpa,
      gpa_scale: formValues.gpaScale,
      english_status: formValues.englishStatus,
      budget_usd: formValues.budgetUsd,
      target_intake: formValues.targetIntake,
      preferred_field: formValues.preferredField,
      counseling_mode: formValues.counselingMode,
      lead_stage: 'New Application',
      lead_status: 'Ongoing process',
      score: computedScore,
    },
    { onConflict: 'tenant_id,whatsapp' }
  )
  .select()
  .single();`;

const FIREBASE_RULES = `// firestore.rules — Enforces 7 lead_stage & 4 lead_status values
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function validStage(stage) {
      return stage in [
        'New Application',
        'File Submitted',
        'LOE Released / Offer Letter',
        'Visa Submission',
        'SEV (Single Entry Visa) Submission',
        'Flight Booking',
        'Fly to MY'
      ];
    }

    function validStatus(status) {
      return status in ['Ongoing process', 'Fly', 'Lost', 'Need Followup'];
    }

    match /tenants/{tenantId}/leads/{leadId} {
      // Public website form can create new applications safely
      allow create: if request.resource.data.lead_stage == 'New Application'
                    && request.resource.data.lead_status == 'Ongoing process'
                    && request.resource.data.full_name is string
                    && request.resource.data.whatsapp is string;

      // Authenticated counselors/owners can read & advance stages
      allow read: if request.auth != null;
      allow update: if request.auth != null
                    && validStage(request.resource.data.lead_stage)
                    && validStatus(request.resource.data.lead_status);
    }
  }
}`;

const FIREBASE_CLIENT_CODE = `// 1. npm install firebase
import { doc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebaseConfig';

// 2. Save new student lead from Eligibility Form or AI Chat
export async function saveLeadToFirestore(tenantId, lead) {
  const leadRef = doc(db, 'tenants', tenantId, 'leads', lead.whatsapp);
  await setDoc(leadRef, {
    ...lead,
    target_country: 'Malaysia',
    lead_stage: 'New Application',
    lead_status: 'Ongoing process',
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  }, { merge: true });
}

// 3. Move stage & auto-sync 'Fly' status when reaching 'Fly to MY'
export async function updateLeadStage(tenantId, leadId, nextStage, nextStatus, lostReason) {
  const leadRef = doc(db, 'tenants', tenantId, 'leads', leadId);
  await updateDoc(leadRef, {
    lead_stage: nextStage,
    lead_status: nextStage === 'Fly to MY' ? 'Fly' : nextStatus,
    lost_reason: nextStatus === 'Lost' ? (lostReason || '') : null,
    updated_at: serverTimestamp(),
  });
}`;

const SHEETS_APPS_SCRIPT = `// Google Sheet Columns (Row 1 Headers):
// lead_id | created_at | full_name | whatsapp | target_country | degree_level | gpa |
// english_status | budget_usd | target_intake | preferred_field | counseling_mode |
// ai_score | lead_stage | lead_status | lost_reason | recommended_universities

// Paste in Google Sheets -> Extensions -> Apps Script (Deploy as Web App)
function doPost(e) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Leads');
  const data = JSON.parse(e.postData.contents);
  const rows = sheet.getDataRange().getValues();
  const headers = rows[0];
  const whatsappCol = headers.indexOf('whatsapp');

  const rowValues = headers.map(h => data[h] !== undefined ? data[h] : '');
  const existingRowIndex = rows.findIndex((r, i) => i > 0 && String(r[whatsappCol]) === String(data.whatsapp));

  if (existingRowIndex > 0) {
    sheet.getRange(existingRowIndex + 1, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export const BackendAndPipelineModal: React.FC<BackendAndPipelineModalProps> = ({
  initialTab,
  leads,
  latestSheetRow,
  onClose,
  onUpdateLeadPipeline,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lostReasons, setLostReasons] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleStageChange = async (lead: LeadRecord, nextStage: LeadStage) => {
    setSavingId(lead.id);
    await onUpdateLeadPipeline(lead.id, { lead_stage: nextStage });
    setSavingId(null);
  };

  const handleStatusChange = async (lead: LeadRecord, nextStatus: LeadStatus) => {
    setSavingId(lead.id);
    await onUpdateLeadPipeline(lead.id, {
      lead_status: nextStatus,
      lost_reason: nextStatus === 'Lost' ? lostReasons[lead.id] ?? lead.lost_reason ?? '' : undefined,
    });
    setSavingId(null);
  };

  const handleSaveLostReason = async (lead: LeadRecord) => {
    setSavingId(lead.id);
    await onUpdateLeadPipeline(lead.id, {
      lead_status: 'Lost',
      lost_reason: lostReasons[lead.id] ?? lead.lost_reason ?? '',
    });
    setSavingId(null);
  };

  const tabs = [
    { id: 'pipeline' as const, label: 'Admissions Pipeline Tracker', icon: Layers },
    { id: 'apis' as const, label: 'Do We Need APIs?', icon: Server },
    { id: 'supabase' as const, label: 'Supabase (PostgreSQL)', icon: Database },
    { id: 'firebase' as const, label: 'Firebase (Firestore)', icon: Flame },
    { id: 'sheets' as const, label: 'Sheets, WhatsApp & Live Payload', icon: FileSpreadsheet },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white w-full max-w-6xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-[#08388C] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl">
              4U Education — Admissions Pipeline & Backend Connection Guide
            </h2>
            <p className="text-xs text-blue-200 mt-0.5">
              Test the 7-stage & 4-status pipelines live or copy ready-to-deploy Supabase, Firebase, and Google Sheets code.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg hover:bg-white/10 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-[#F8FAFC] border-b border-slate-200 px-4 sm:px-6 py-2.5 flex gap-2 overflow-x-auto">
          {tabs.map((tab) => {
            const IconComp = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#1D4ED8] text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 text-slate-800">
          {activeTab === 'pipeline' && (
            <div className="space-y-6">
              {/* 7-Stage Pipeline Summary */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-display font-bold text-base text-[#08388C]">
                    1. Lead Stage Pipeline (7 Ordered Steps)
                  </h3>
                  <span className="text-xs text-slate-500">
                    Moving any student to <strong>Fly to MY</strong> automatically sets Lead Status to <strong>Fly</strong>.
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                  {LEAD_STAGES.map((stage, idx) => {
                    const count = leads.filter((l) => l.lead_stage === stage).length;
                    return (
                      <div
                        key={stage}
                        className="p-3 rounded-lg bg-[#F8FAFC] border border-slate-200 flex flex-col justify-between"
                      >
                        <div className="text-[11px] font-semibold text-slate-500">0{idx + 1}</div>
                        <div className="text-xs font-semibold text-slate-900 mt-1 leading-snug">{stage}</div>
                        <div className="font-mono-nums text-lg font-bold text-[#1D4ED8] mt-2">{count}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4-Status Outcome Summary */}
              <div>
                <h3 className="font-display font-bold text-base text-[#08388C] mb-3">
                  2. Lead Status Outcomes (4 States)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {LEAD_STATUSES.map((status) => {
                    const count = leads.filter((l) => l.lead_status === status).length;
                    return (
                      <div key={status} className="p-3.5 rounded-lg bg-[#EFF6FF] border border-blue-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#08388C]">{status}</span>
                        <span className="font-mono-nums text-lg font-bold text-[#F97316]">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Leads Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-3 font-semibold">Applicant</th>
                        <th className="py-3 px-3 font-semibold">Academics & Budget</th>
                        <th className="py-3 px-3 font-semibold">AI Score</th>
                        <th className="py-3 px-3 font-semibold">Lead Stage (7 Steps)</th>
                        <th className="py-3 px-3 font-semibold">Lead Status (4 States)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {leads.map((lead) => (
                        <tr key={lead.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-3 align-top">
                            <div className="font-semibold text-slate-900">{lead.full_name}</div>
                            <div className="text-slate-500 font-mono-nums text-[11px]">{lead.whatsapp}</div>
                            <div className="text-[11px] text-[#1D4ED8] mt-0.5">
                              {lead.counseling_mode} · {lead.source}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <div className="font-medium text-slate-800">
                              {lead.degree_level} · {lead.preferred_field}
                            </div>
                            <div className="text-slate-500 font-mono-nums text-[11px] mt-0.5">
                              GPA {lead.gpa}/{lead.gpa_scale} · {lead.english_status} · ${lead.budget_usd} USD
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top font-mono-nums">
                            <div className="font-bold text-[#08388C] text-sm">{lead.score}/100</div>
                            <div className="text-[11px] font-semibold text-[#EA580C]">{lead.temperature}</div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <select
                              value={lead.lead_stage}
                              disabled={savingId === lead.id}
                              onChange={(e) => handleStageChange(lead, e.target.value as LeadStage)}
                              className="w-full min-w-[210px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                            >
                              {LEAD_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-3 align-top space-y-2">
                            <select
                              value={lead.lead_status}
                              disabled={savingId === lead.id}
                              onChange={(e) => handleStatusChange(lead, e.target.value as LeadStatus)}
                              className="w-full min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                            >
                              {LEAD_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>

                            {lead.lead_status === 'Lost' && (
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  placeholder="Optional lost_reason..."
                                  value={lostReasons[lead.id] ?? lead.lost_reason ?? ''}
                                  onChange={(e) =>
                                    setLostReasons((prev) => ({ ...prev, [lead.id]: e.target.value }))
                                  }
                                  className="flex-1 px-2 py-1 rounded border border-slate-300 text-[11px]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveLostReason(lead)}
                                  className="px-2 py-1 rounded bg-[#08388C] text-white text-[11px] font-semibold"
                                >
                                  Save
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'apis' && (
            <div className="space-y-5 text-sm leading-relaxed">
              <div className="p-4 rounded-lg bg-[#EFF6FF] border border-blue-100">
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  How Frontend Connects to Backend & Which APIs You Need
                </h3>
                <p className="text-xs text-slate-700 mt-1">
                  Your React landing page sends JSON requests over HTTPS (<code className="font-mono">POST /api/v1/leads/ingest</code> and <code className="font-mono">POST /api/ai/chat</code>) to store student applications, score eligibility, and notify counselors. Here is the exact breakdown of what is required vs. optional:
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">1. Database & Auth API (Required)</div>
                  <p className="text-slate-600">
                    <strong>Choice A — Supabase:</strong> Provides PostgreSQL, REST API, and Counselor Auth out of the box. Connect via <code className="bg-slate-100 px-1 rounded">@supabase/supabase-js</code> or Supabase Edge Functions.
                  </p>
                  <p className="text-slate-600">
                    <strong>Choice B — Firebase:</strong> Provides Firestore NoSQL database, Firebase Auth, and Cloud Functions. Connect via <code className="bg-slate-100 px-1 rounded">firebase/firestore</code>.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">2. Gemini AI API (For Bilingual Chat & Extraction)</div>
                  <p className="text-slate-600">
                    Already wired on this app’s Express server (<code className="bg-slate-100 px-1 rounded">POST /api/ai/chat</code>) using <code className="bg-slate-100 px-1 rounded">@google/genai</code> and <code className="bg-slate-100 px-1 rounded">GEMINI_API_KEY</code> kept securely on the server—never in browser code.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">3. Google Sheets API / Apps Script (Optional Sync)</div>
                  <p className="text-slate-600">
                    <strong>Zero-cost option:</strong> Deploy a 15-line Google Apps Script Web App inside your Sheet so every new lead pushes a row automatically with <code className="bg-slate-100 px-1 rounded">lead_stage</code> and <code className="bg-slate-100 px-1 rounded">lead_status</code>.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">4. Meta WhatsApp Cloud API (Optional Automation)</div>
                  <p className="text-slate-600">
                    Right now, our <strong>Chat on WhatsApp</strong> button uses a zero-API <code className="bg-slate-100 px-1 rounded">wa.me</code> link pre-filled with the student’s score and matched universities. Add Meta WhatsApp Cloud API later only if you want automated template messages sent without clicking.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'supabase' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  Supabase PostgreSQL Schema (7 Stages · 4 Statuses · RLS)
                </h3>
                <button
                  type="button"
                  onClick={() => copyText('sql', SUPABASE_SQL)}
                  className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedId === 'sql' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'sql' ? 'Copied SQL' : 'Copy SQL'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                {SUPABASE_SQL}
              </pre>

              <div className="flex items-center justify-between pt-2">
                <h4 className="font-display font-bold text-sm text-[#08388C]">
                  Frontend / Edge Function Connection Snippet
                </h4>
                <button
                  type="button"
                  onClick={() => copyText('supa-js', SUPABASE_CLIENT_CODE)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedId === 'supa-js' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'supa-js' ? 'Copied JS' : 'Copy JS'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                {SUPABASE_CLIENT_CODE}
              </pre>
            </div>
          )}

          {activeTab === 'firebase' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  Firestore Security Rules (Validates 7 Stages & 4 Statuses)
                </h3>
                <button
                  type="button"
                  onClick={() => copyText('fb-rules', FIREBASE_RULES)}
                  className="px-3 py-1.5 rounded-lg bg-[#F97316] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedId === 'fb-rules' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'fb-rules' ? 'Copied Rules' : 'Copy Rules'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                {FIREBASE_RULES}
              </pre>

              <div className="flex items-center justify-between pt-2">
                <h4 className="font-display font-bold text-sm text-[#08388C]">
                  Firestore SDK Write & Stage-Sync Helper
                </h4>
                <button
                  type="button"
                  onClick={() => copyText('fb-js', FIREBASE_CLIENT_CODE)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedId === 'fb-js' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedId === 'fb-js' ? 'Copied JS' : 'Copy JS'}</span>
                </button>
              </div>
              <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                {FIREBASE_CLIENT_CODE}
              </pre>
            </div>
          )}

          {activeTab === 'sheets' && (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display font-bold text-base text-[#08388C]">
                    Live Google Sheet Row Preview (Latest Captured / Updated Lead)
                  </h3>
                </div>
                <pre className="p-4 rounded-lg bg-[#EFF6FF] border border-blue-200 text-[#08388C] text-xs font-mono overflow-x-auto leading-relaxed">
                  {JSON.stringify(
                    latestSheetRow || {
                      note: 'Submit the Eligibility Form or update a stage in the Pipeline Tracker to inspect a live Google Sheet row here.',
                      sample_columns: {
                        lead_id: 'LD-4U-101',
                        full_name: 'Tanvir Ahmed',
                        whatsapp: '+8801711234567',
                        gpa: '4.83 / 5.0',
                        counseling_mode: 'Khulna Office Visit',
                        ai_score: 88,
                        lead_stage: 'New Application',
                        lead_status: 'Ongoing process',
                        lost_reason: '',
                      },
                    },
                    null,
                    2
                  )}
                </pre>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-display font-bold text-base text-[#08388C]">
                    Google Sheets Apps Script Sync Webhook
                  </h3>
                  <button
                    type="button"
                    onClick={() => copyText('apps-script', SHEETS_APPS_SCRIPT)}
                    className="px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    {copiedId === 'apps-script' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === 'apps-script' ? 'Copied Script' : 'Copy Apps Script'}</span>
                  </button>
                </div>
                <pre className="p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                  {SHEETS_APPS_SCRIPT}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
