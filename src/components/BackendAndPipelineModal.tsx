import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Copy,
  Check,
  Database,
  Flame,
  FileSpreadsheet,
  Layers,
  Server,
  MessageCircle,
  Send,
  RefreshCw,
} from 'lucide-react';
import {
  LEAD_STAGES,
  LEAD_STATUSES,
  type LeadRecord,
  type LeadStage,
  type LeadStatus,
  type WhatsAppIntegrationStatus,
  type WhatsAppMessage,
} from '../types/admissions';

interface BackendAndPipelineModalProps {
  initialTab: 'pipeline' | 'whatsapp' | 'apis' | 'supabase' | 'firebase' | 'sheets';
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

  // WhatsApp Counselor Chat state
  const [waMessages, setWaMessages] = useState<WhatsAppMessage[]>([]);
  const [waLeads, setWaLeads] = useState<LeadRecord[]>(leads);
  const [waStatus, setWaStatus] = useState<WhatsAppIntegrationStatus>({
    cloudApiConfigured: false,
    webhookSecretConfigured: false,
    verifyTokenConfigured: false,
  });
  const [selectedPhone, setSelectedPhone] = useState<string>('');
  const [replyText, setReplyText] = useState<string>('');
  const [sendingReply, setSendingReply] = useState(false);
  const [loadingWa, setLoadingWa] = useState(false);
  const [waError, setWaError] = useState<string>('');
  const waScrollRef = useRef<HTMLDivElement>(null);

  const fetchWhatsAppThreads = async () => {
    setLoadingWa(true);
    try {
      const res = await fetch('/api/whatsapp/messages');
      const data = await res.json();
      if (res.ok && data.ok) {
        setWaMessages(Array.isArray(data.messages) ? data.messages : []);
        if (Array.isArray(data.leads)) setWaLeads(data.leads);
        if (data.integration) setWaStatus(data.integration);
      }
    } catch {
      setWaError('Unable to load WhatsApp messages.');
    } finally {
      setLoadingWa(false);
    }
  };

  useEffect(() => {
    setWaLeads(leads);
  }, [leads]);

  useEffect(() => {
    if (activeTab !== 'whatsapp') return;
    fetchWhatsAppThreads();
    const pollId = window.setInterval(fetchWhatsAppThreads, 6000);
    return () => window.clearInterval(pollId);
  }, [activeTab]);

  const threads = useMemo(() => {
    const byPhone = new Map<
      string,
      {
        phone: string;
        lead?: LeadRecord;
        messages: WhatsAppMessage[];
        lastMessage?: WhatsAppMessage;
      }
    >();

    for (const l of waLeads) {
      byPhone.set(l.whatsapp, { phone: l.whatsapp, lead: l, messages: [] });
    }
    for (const m of waMessages) {
      const existing = byPhone.get(m.phone) || {
        phone: m.phone,
        lead: waLeads.find((l) => l.id === m.leadId || l.whatsapp === m.phone),
        messages: [],
      };
      existing.messages.push(m);
      byPhone.set(m.phone, existing);
    }

    const list = Array.from(byPhone.values()).map((entry) => {
      const sorted = [...entry.messages].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
      return {
        ...entry,
        messages: sorted,
        lastMessage: sorted[sorted.length - 1],
      };
    });

    return list.sort((a, b) => {
      const ta = a.lastMessage ? new Date(a.lastMessage.timestamp).getTime() : 0;
      const tb = b.lastMessage ? new Date(b.lastMessage.timestamp).getTime() : 0;
      return tb - ta;
    });
  }, [waLeads, waMessages]);

  useEffect(() => {
    if (!selectedPhone && threads.length > 0) {
      setSelectedPhone(threads[0].phone);
    }
  }, [threads, selectedPhone]);

  const activeThread = useMemo(
    () => threads.find((t) => t.phone === selectedPhone) || threads[0] || null,
    [threads, selectedPhone]
  );

  useEffect(() => {
    waScrollRef.current?.scrollTo({ top: waScrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [activeThread?.messages.length]);

  const handleSendCounselorReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim() || sendingReply) return;
    setWaError('');
    setSendingReply(true);
    try {
      const res = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: activeThread.phone,
          leadId: activeThread.lead?.id,
          body: replyText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setWaError(data.error || 'Failed to send reply.');
      } else {
        setWaMessages((prev) => [...prev, data.message]);
        setReplyText('');
        if (data.cloudError) {
          setWaError(`Saved to thread (Cloud API note: ${data.cloudError})`);
        }
      }
    } catch {
      setWaError('Network error sending WhatsApp reply.');
    } finally {
      setSendingReply(false);
    }
  };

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
    { id: 'whatsapp' as const, label: 'WhatsApp Counselor Chat', icon: MessageCircle },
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

          {activeTab === 'whatsapp' && (
            <div className="space-y-4">
              {/* Webhook & Cloud API Status Strip */}
              <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-blue-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-[#08388C]">
                  <span>
                    <strong>Cloud API:</strong>{' '}
                    {waStatus.cloudApiConfigured ? 'Live Meta Graph Connected' : 'Demo Thread Mode (Add WHATSAPP_TOKEN to send live)'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong>Webhook:</strong>{' '}
                    <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-blue-100">/api/webhooks/whatsapp</code>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong>HMAC Verification:</strong>{' '}
                    {waStatus.webhookSecretConfigured ? 'Enforced' : 'Optional (Set WHATSAPP_APP_SECRET)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={fetchWhatsAppThreads}
                  disabled={loadingWa}
                  className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 hover:bg-blue-50 text-[#08388C] font-semibold flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingWa ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {/* Split Thread List + Chat History */}
              <div className="grid grid-cols-1 lg:grid-cols-12 border border-slate-200 rounded-lg overflow-hidden min-h-[430px]">
                {/* Left Thread Selector */}
                <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAFC] divide-y divide-slate-200 max-h-[460px] overflow-y-auto">
                  {threads.map((thread) => {
                    const selected = activeThread?.phone === thread.phone;
                    return (
                      <button
                        key={thread.phone}
                        type="button"
                        onClick={() => setSelectedPhone(thread.phone)}
                        className={`w-full text-left p-3.5 transition-colors ${
                          selected ? 'bg-[#EFF6FF]' : 'hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-xs text-slate-900 truncate">
                            {thread.lead?.full_name || thread.phone}
                          </span>
                          <span className="font-mono-nums text-[10px] text-slate-500 shrink-0">
                            {thread.messages.length} msg
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-nums text-[#1D4ED8] mt-0.5">{thread.phone}</div>
                        {thread.lead && (
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {thread.lead.lead_stage} · {thread.lead.lead_status}
                          </div>
                        )}
                        {thread.lastMessage && (
                          <p className="text-[11px] text-slate-600 mt-1.5 truncate">
                            {thread.lastMessage.sender === 'counselor' ? 'You: ' : ''}
                            {thread.lastMessage.body}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Right Active Conversation */}
                <div className="lg:col-span-8 flex flex-col bg-white max-h-[460px]">
                  {activeThread ? (
                    <>
                      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white">
                        <div>
                          <div className="font-display font-bold text-sm text-[#08388C]">
                            {activeThread.lead?.full_name || activeThread.phone}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono-nums">
                            {activeThread.phone}
                            {activeThread.lead
                              ? ` · ${activeThread.lead.lead_stage} · ${activeThread.lead.counseling_mode}`
                              : ''}
                          </div>
                        </div>
                        {activeThread.lead && (
                          <div className="text-xs font-mono-nums font-bold text-[#F97316]">
                            Score {activeThread.lead.score}/100
                          </div>
                        )}
                      </div>

                      <div ref={waScrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC]">
                        {activeThread.messages.length === 0 ? (
                          <div className="text-xs text-slate-500 text-center py-10">
                            No WhatsApp messages logged yet for this student. Send a counselor follow-up below.
                          </div>
                        ) : (
                          activeThread.messages.map((msg) => {
                            const isCounselor = msg.sender === 'counselor';
                            return (
                              <div
                                key={msg.id}
                                className={`flex ${isCounselor ? 'justify-end' : 'justify-start'}`}
                              >
                                <div
                                  className={`max-w-[82%] px-3.5 py-2.5 rounded-lg text-xs leading-relaxed ${
                                    isCounselor
                                      ? 'bg-[#08388C] text-white'
                                      : 'bg-white border border-slate-200 text-slate-800'
                                  }`}
                                >
                                  <p>{msg.body}</p>
                                  <div
                                    className={`text-[10px] mt-1 font-mono-nums ${
                                      isCounselor ? 'text-blue-200' : 'text-slate-400'
                                    }`}
                                  >
                                    {isCounselor ? 'Counselor' : 'Student'} ·{' '}
                                    {new Date(msg.timestamp).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}{' '}
                                    · {msg.deliveryStatus}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {waError && (
                        <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-[11px] text-amber-800">
                          {waError}
                        </div>
                      )}

                      {/* Quick Templates + Composer */}
                      <div className="p-3 border-t border-slate-200 bg-white space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            {
                              label: 'Offer Letter Update',
                              text: 'Good news! Your Malaysian university Offer Letter is ready. Please share your passport scan to begin EMGS submission.',
                            },
                            {
                              label: 'Khulna Office Visit',
                              text: 'You are welcome to visit our Khulna office tomorrow between 10:30 AM and 5:00 PM with your SSC/HSC transcripts.',
                            },
                            {
                              label: 'Document Reminder',
                              text: 'Reminder: Please send your passport bio-page, SSC/HSC marksheets, and MOI/IELTS certificate so we can submit your file.',
                            },
                          ].map((tpl) => (
                            <button
                              key={tpl.label}
                              type="button"
                              onClick={() => setReplyText(tpl.text)}
                              className="px-2.5 py-1 rounded border border-slate-200 hover:border-[#1D4ED8] text-[11px] font-medium text-slate-700 hover:text-[#08388C]"
                            >
                              {tpl.label}
                            </button>
                          ))}
                        </div>

                        <form onSubmit={handleSendCounselorReply} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Write WhatsApp counselor reply..."
                            className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                          />
                          <button
                            type="submit"
                            disabled={sendingReply || !replyText.trim()}
                            className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{sendingReply ? 'Sending...' : 'Send Reply'}</span>
                          </button>
                        </form>
                      </div>
                    </>
                  ) : (
                    <div className="p-8 text-xs text-slate-500">Select a student thread to view messages.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'apis' && (
            <div className="space-y-5 text-sm leading-relaxed">
              <div className="p-4 rounded-lg bg-[#EFF6FF] border border-blue-200 space-y-2">
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  100% Free Without Buying a Domain & How Frontend Connects to Backend
                </h3>
                <p className="text-xs text-slate-700">
                  <strong>Yes — everything works free without a domain:</strong> Your app runs on a free Cloud Run / Firebase <code className="font-mono bg-white px-1 rounded">.web.app</code> subdomain, and your Firebase Spark database + Auth (<code className="font-mono bg-white px-1 rounded">primeval-wording-h8spf</code>) + Gemini backend routes are already connected.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">1. Firebase Auth & Firestore (Live Connected)</div>
                  <p className="text-slate-600">
                    Your frontend (<code className="bg-slate-100 px-1 rounded">src/lib/firebase.ts</code>) is now connected to your provisioned Firebase project for free Google Sign-In, Email/Password accounts, and Firestore cloud persistence under <code className="bg-slate-100 px-1 rounded">/users</code> and <code className="bg-slate-100 px-1 rounded">/leads</code>.
                  </p>
                  <p className="text-slate-600">
                    <strong>Tip for Email/Password Login:</strong> Google Sign-In works immediately. To also enable Email/Password accounts, visit Firebase Console &rarr; Authentication &rarr; Sign-in method &rarr; enable <strong>Email/Password</strong> (free).
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">2. Express + Gemini AI Server (Live Connected)</div>
                  <p className="text-slate-600">
                    Your Eligibility Form and AI Chat Widget send JSON requests to <code className="bg-slate-100 px-1 rounded">POST /api/v1/leads/ingest</code> and <code className="bg-slate-100 px-1 rounded">POST /api/ai/chat</code> on port 3000. All Gemini API keys stay safely on the server via <code className="bg-slate-100 px-1 rounded">process.env.GEMINI_API_KEY</code>.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">3. Free Google Sheets Sync (Optional Add-On)</div>
                  <p className="text-slate-600">
                    Paste the 15-line Apps Script from the next tab into Google Sheets &rarr; Extensions &rarr; Apps Script and deploy as a free Web App to mirror every student lead row into a spreadsheet.
                  </p>
                </div>

                <div className="p-4 rounded-lg border border-slate-200 space-y-2">
                  <div className="font-bold text-[#08388C] text-sm">4. Free Custom-Domain-Free Deployment</div>
                  <p className="text-slate-600">
                    Share your free <code className="bg-slate-100 px-1 rounded">.run.app</code> URL directly or deploy to Firebase Hosting (<code className="bg-slate-100 px-1 rounded">primeval-wording-h8spf.web.app</code>) for $0/month. You only pay if you later choose to buy a <code className="bg-slate-100 px-1 rounded">.com</code> domain.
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
