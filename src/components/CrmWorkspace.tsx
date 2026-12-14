import React, { useState, useEffect, useMemo } from 'react';
import type { User } from 'firebase/auth';
import {
  LayoutDashboard,
  Kanban,
  Table2,
  MessageCircle,
  Users,
  FileSpreadsheet,
  Plus,
  Search,
  X,
  ArrowLeft,
  Download,
  Upload,
  Send,
  Phone,
  Calendar,
  Trash2,
  CheckCircle2,
  Shield,
  Clock,
  Sparkles,
  ExternalLink,
  Menu,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import { getFreshIdToken } from '../lib/firebase';
import {
  LEAD_STAGES,
  LEAD_STATUSES,
  type AuditLogRecord,
  type CounselingMode,
  type DegreeLevel,
  type LeadActivity,
  type LeadActivityType,
  type LeadRecord,
  type LeadStage,
  type LeadStatus,
  type UserProfileRecord,
  type UserRole,
  type WhatsAppMessage,
} from '../types/admissions';
import {
  addLeadActivity,
  deleteLeadInFirestore,
  exportLeadsToCsv,
  importCsvRowsToFirestore,
  logWhatsAppMessageToFirestore,
  parseCsvText,
  revealLeadPassport,
  saveLeadPassportToPrivatePii,
  saveLeadToFirestore,
  seedSampleLeadsToFirestore,
  subscribeAuditLogs,
  subscribeLeadActivities,
  subscribeTeamUsers,
  subscribeWhatsAppMessages,
  updateLeadInFirestore,
  updateTeamMemberRole,
} from '../lib/crmStore';

type CrmNavSection = 'overview' | 'pipeline' | 'whatsapp' | 'import_export' | 'team';

interface CrmWorkspaceProps {
  firebaseUser: User | null;
  userRole: UserRole;
  displayName: string;
  email: string;
  leads: LeadRecord[];
  firestoreConnected: boolean;
  onFallbackUpdateLead: (
    id: string,
    payload: { lead_stage?: LeadStage; lead_status?: LeadStatus; lost_reason?: string }
  ) => Promise<void>;
  onOpenAuthModal: () => void;
  onExitCrm: () => void;
  onNotify: (msg: string) => void;
}

const STAGE_SHORT_LABELS: Record<LeadStage, string> = {
  'New Application': '1. New Application',
  'File Submitted': '2. File Submitted',
  'LOE Released / Offer Letter': '3. Offer Letter (LOE)',
  'Visa Submission': '4. Visa / EMGS',
  'SEV (Single Entry Visa) Submission': '5. SEV Submission',
  'Flight Booking': '6. Flight Booking',
  'Fly to MY': '7. Fly to MY',
};

const LOGO_URL = '/assets/aistudio/4ueducationlogoa_9a76d6ba.png';

export const CrmWorkspace: React.FC<CrmWorkspaceProps> = ({
  firebaseUser,
  userRole,
  displayName,
  email,
  leads,
  firestoreConnected,
  onFallbackUpdateLead,
  onOpenAuthModal,
  onExitCrm,
  onNotify,
}) => {
  const isOwner = userRole === 'owner';

  const [activeNav, setActiveNav] = useState<CrmNavSection>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [pipelineView, setPipelineView] = useState<'board' | 'table'>('board');

  // Pipeline Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | LeadStage>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LeadStatus>('ALL');
  const [tempFilter, setTempFilter] = useState<'ALL' | 'Hot' | 'Warm' | 'Cold'>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');

  // Selected Lead Detail Drawer
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadActivities, setLeadActivities] = useState<LeadActivity[]>([]);
  const [newActivityType, setNewActivityType] = useState<LeadActivityType>('call');
  const [newActivityText, setNewActivityText] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editable Detail Form State (saved explicitly on button click)
  const [editNotes, setEditNotes] = useState('');
  const [editNextFollowUp, setEditNextFollowUp] = useState('');
  const [editNationality, setEditNationality] = useState('');
  const [editStudyGap, setEditStudyGap] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editLostReason, setEditLostReason] = useState('');

  // Private Passport PII State (masked by default; raw value fetched only on explicit audited reveal)
  const [revealedPassport, setRevealedPassport] = useState<string | null>(null);
  const [revealingPassport, setRevealingPassport] = useState(false);
  const [editingPassport, setEditingPassport] = useState(false);
  const [newPassportInput, setNewPassportInput] = useState('');
  const [savingPassport, setSavingPassport] = useState(false);

  // Team, Audit Logs & WhatsApp State
  const [teamUsers, setTeamUsers] = useState<UserProfileRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [waMessages, setWaMessages] = useState<WhatsAppMessage[]>([]);
  const [activeWaLeadId, setActiveWaLeadId] = useState<string>('');
  const [waDraft, setWaDraft] = useState('');
  const [waSending, setWaSending] = useState(false);

  // Add Lead Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newLeadName, setNewLeadName] = useState('');
  const [newLeadPhone, setNewLeadPhone] = useState('');
  const [newLeadEmail, setNewLeadEmail] = useState('');
  const [newLeadDegree, setNewLeadDegree] = useState<DegreeLevel>('Bachelor');
  const [newLeadGpa, setNewLeadGpa] = useState('4.5');
  const [newLeadBudget, setNewLeadBudget] = useState('6000');
  const [newLeadField, setNewLeadField] = useState('Computer Science & AI');
  const [newLeadIntake, setNewLeadIntake] = useState('September 2026');
  const [newLeadMode, setNewLeadMode] = useState<CounselingMode>('Khulna Office Visit');
  const [creatingLead, setCreatingLead] = useState(false);

  // CSV Import State
  const [csvPreviewRows, setCsvPreviewRows] = useState<Array<Record<string, string>>>([]);
  const [importingCsv, setImportingCsv] = useState(false);
  const [seedingSamples, setSeedingSamples] = useState(false);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  const canAccessPassport = Boolean(
    selectedLead &&
      firebaseUser &&
      firestoreConnected &&
      (isOwner || (userRole === 'counselor' && selectedLead.assignedTo === firebaseUser.uid))
  );

  // Sync detail fields when a lead is opened
  useEffect(() => {
    if (!selectedLead) return;
    setEditNotes(selectedLead.notes || '');
    setEditNextFollowUp(selectedLead.nextFollowUpAt || '');
    setEditNationality(selectedLead.nationality || 'Bangladeshi');
    setEditStudyGap(selectedLead.study_gap || '');
    setEditCity(selectedLead.city || '');
    setEditLostReason(selectedLead.lost_reason || '');
    setConfirmDeleteId(null);
  }, [selectedLead]);

  // Always reset revealed passport state when switching or closing a lead
  useEffect(() => {
    setRevealedPassport(null);
    setEditingPassport(false);
    setNewPassportInput('');
  }, [selectedLeadId]);

  // Subscribe to lead activities when drawer opens (live Firestore only)
  useEffect(() => {
    if (!selectedLeadId || !firebaseUser || !firestoreConnected) {
      setLeadActivities([]);
      return;
    }
    return subscribeLeadActivities(selectedLeadId, setLeadActivities);
  }, [selectedLeadId, firebaseUser, firestoreConnected]);

  // Subscribe to Team & Audit Logs for Owner
  useEffect(() => {
    if (!firebaseUser || !firestoreConnected || !isOwner) {
      setTeamUsers([]);
      setAuditLogs([]);
      return;
    }
    const unsubUsers = subscribeTeamUsers(setTeamUsers);
    const unsubLogs = subscribeAuditLogs(setAuditLogs);
    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, [firebaseUser, firestoreConnected, isOwner]);

  // Subscribe to counselor-isolated WhatsApp messages (Firestore only; no unauthenticated fallback)
  useEffect(() => {
    if (firebaseUser && firestoreConnected) {
      return subscribeWhatsAppMessages(firebaseUser, userRole, setWaMessages);
    }
    setWaMessages([]);
  }, [firebaseUser, firestoreConnected, userRole]);

  useEffect(() => {
    if (!activeWaLeadId && leads.length > 0) {
      setActiveWaLeadId(leads[0].id);
    }
  }, [leads, activeWaLeadId]);

  const counselors = useMemo(
    () => teamUsers.filter((u) => (u.role === 'owner' || u.role === 'counselor') && u.active),
    [teamUsers]
  );

  // Executive KPIs
  const metrics = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const total = leads.length;
    const hot = leads.filter((l) => l.temperature === 'Hot').length;
    const ongoing = leads.filter((l) => l.lead_status === 'Ongoing process').length;
    const needFollowup = leads.filter((l) => l.lead_status === 'Need Followup').length;
    const flown = leads.filter((l) => l.lead_status === 'Fly' || l.lead_stage === 'Fly to MY').length;
    const dueToday = leads.filter(
      (l) => l.nextFollowUpAt && l.nextFollowUpAt <= todayStr && l.lead_status !== 'Fly' && l.lead_status !== 'Lost'
    );
    const stageCounts = LEAD_STAGES.map((stage) => ({
      stage,
      count: leads.filter((l) => l.lead_stage === stage).length,
    }));
    return { total, hot, ongoing, needFollowup, flown, dueToday, stageCounts };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      const stageOk = stageFilter === 'ALL' || l.lead_stage === stageFilter;
      const statusOk = statusFilter === 'ALL' || l.lead_status === statusFilter;
      const tempOk = tempFilter === 'ALL' || l.temperature === tempFilter;
      const assignOk =
        assigneeFilter === 'ALL' ||
        (assigneeFilter === 'unassigned'
          ? !l.assignedTo || l.assignedTo === 'unassigned'
          : l.assignedTo === assigneeFilter);
      const searchOk =
        !q ||
        l.full_name.toLowerCase().includes(q) ||
        l.whatsapp.toLowerCase().includes(q) ||
        (l.email || '').toLowerCase().includes(q) ||
        l.preferred_field.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q);
      return stageOk && statusOk && tempOk && assignOk && searchOk;
    });
  }, [leads, searchQuery, stageFilter, statusFilter, tempFilter, assigneeFilter]);

  const handleLeadUpdate = async (
    lead: LeadRecord,
    patch: Partial<LeadRecord>,
    successMsg?: string
  ) => {
    setSavingDetail(true);
    try {
      if (firebaseUser && firestoreConnected) {
        await updateLeadInFirestore(lead, patch, firebaseUser);
      } else {
        await onFallbackUpdateLead(lead.id, {
          lead_stage: patch.lead_stage,
          lead_status: patch.lead_status,
          lost_reason: patch.lost_reason,
        });
      }
      if (successMsg) onNotify(successMsg);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update lead.');
    } finally {
      setSavingDetail(false);
    }
  };

  const handleSaveDetailFields = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead) return;
    await handleLeadUpdate(
      selectedLead,
      {
        notes: editNotes,
        nextFollowUpAt: editNextFollowUp,
        nationality: editNationality,
        study_gap: editStudyGap,
        city: editCity,
        lost_reason: selectedLead.lead_status === 'Lost' ? editLostReason : undefined,
      },
      `Saved profile updates for ${selectedLead.full_name}`
    );
  };

  const handleRevealPassport = async () => {
    if (!selectedLead || !firebaseUser || !canAccessPassport) return;
    if (revealedPassport) {
      setRevealedPassport(null);
      return;
    }
    setRevealingPassport(true);
    try {
      const value = await revealLeadPassport(selectedLead.id, firebaseUser);
      if (!value) {
        onNotify('No private passport number is stored for this student yet.');
      } else {
        setRevealedPassport(value);
        onNotify('Passport revealed and logged to the security audit trail.');
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Permission denied — only the Owner or assigned counselor can reveal passports.'
      );
    } finally {
      setRevealingPassport(false);
    }
  };

  const handleSavePassport = async () => {
    if (!selectedLead || !firebaseUser || !canAccessPassport) return;
    const trimmed = newPassportInput.trim();
    if (trimmed.length < 4) {
      onNotify('Enter a valid passport number (at least 4 characters).');
      return;
    }
    setSavingPassport(true);
    try {
      await saveLeadPassportToPrivatePii(selectedLead.id, trimmed, firebaseUser);
      setRevealedPassport(null);
      setEditingPassport(false);
      setNewPassportInput('');
      onNotify(`Saved encrypted-access passport record for ${selectedLead.full_name} (masked on lead view).`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Unable to save private passport record — check permissions.'
      );
    } finally {
      setSavingPassport(false);
    }
  };

  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !newActivityText.trim()) return;
    if (!firebaseUser || !firestoreConnected) {
      onNotify('Sign in with Google to persist counselor activity logs in Firestore.');
      return;
    }
    try {
      await addLeadActivity(selectedLead.id, newActivityType, newActivityText.trim(), firebaseUser);
      setNewActivityText('');
      onNotify('Activity logged to student timeline.');
    } catch {
      onNotify('Unable to log activity — check permissions.');
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadName.trim() || newLeadPhone.trim().length < 8) return;
    setCreatingLead(true);
    try {
      const gpaNum = parseFloat(newLeadGpa) || 4.0;
      const gpaScale = gpaNum > 4.0 ? '5.0' : '4.0';
      const budgetNum = Number(newLeadBudget) || 6000;
      if (firebaseUser && firestoreConnected) {
        await saveLeadToFirestore(
          {
            id: `LD-4U-${Date.now().toString().slice(-6)}`,
            full_name: newLeadName.trim(),
            whatsapp: newLeadPhone.trim(),
            email: newLeadEmail.trim() || undefined,
            degree_level: newLeadDegree,
            gpa: gpaNum,
            gpa_scale: gpaScale,
            budget_usd: budgetNum,
            preferred_field: newLeadField.trim() || 'Computer Science & AI',
            target_intake: newLeadIntake,
            counseling_mode: newLeadMode,
            source: 'CRM Manual Entry',
            score: 80,
            temperature: 'Hot',
            lead_stage: 'New Application',
            lead_status: 'Ongoing process',
            assignedTo: isOwner ? 'unassigned' : firebaseUser.uid,
            assignedToName: isOwner ? 'Unassigned' : displayName,
          },
          firebaseUser
        );
        onNotify(`Added ${newLeadName.trim()} to Firestore CRM.`);
      } else {
        onNotify('Connect Google Sign-In as Owner/Counselor to create persistent Firestore leads.');
      }
      setAddModalOpen(false);
      setNewLeadName('');
      setNewLeadPhone('');
      setNewLeadEmail('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create lead.');
    } finally {
      setCreatingLead(false);
    }
  };

  const handleSendWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetLead = leads.find((l) => l.id === activeWaLeadId);
    if (!targetLead || !waDraft.trim()) return;
    if (!firebaseUser || !firestoreConnected) {
      onNotify('Sign in with your authorized Firebase staff account to send WhatsApp replies.');
      return;
    }

    const isAssignedToMe = targetLead.assignedTo === firebaseUser.uid;
    if (!isOwner && !isAssignedToMe) {
      onNotify('Assign this lead to yourself first before messaging in your isolated WhatsApp thread.');
      return;
    }

    const targetCounselorUid = isOwner
      ? targetLead.assignedTo && targetLead.assignedTo !== 'unassigned'
        ? targetLead.assignedTo
        : firebaseUser.uid
      : firebaseUser.uid;

    setWaSending(true);
    try {
      let deliveryStatus: WhatsAppMessage['deliveryStatus'] = 'simulated';
      try {
        const idToken = await getFreshIdToken(firebaseUser);
        if (idToken) {
          const res = await fetch('/api/whatsapp/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              leadId: targetLead.id,
              phone: targetLead.whatsapp,
              body: waDraft.trim(),
            }),
          });
          const data = await res.json();
          if (data?.cloudApiSent) deliveryStatus = 'sent';
        }
      } catch {
        // Fallback to logged Firestore thread when Meta Cloud API is not configured
      }

      await logWhatsAppMessageToFirestore({
        leadId: targetLead.id,
        phone: targetLead.whatsapp,
        sender: 'counselor',
        body: waDraft.trim(),
        deliveryStatus,
        counselorUid: targetCounselorUid,
        actor: firebaseUser,
      });
      setWaDraft('');
      onNotify(
        deliveryStatus === 'sent'
          ? `WhatsApp reply sent to ${targetLead.full_name}.`
          : `Reply saved to ${targetLead.full_name}'s isolated counselor thread.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Unable to save WhatsApp reply — verify this lead is assigned to you.'
      );
    } finally {
      setWaSending(false);
    }
  };

  const handleSeedSamples = async () => {
    if (!firebaseUser || !firestoreConnected) return;
    setSeedingSamples(true);
    try {
      const count = await seedSampleLeadsToFirestore(firebaseUser);
      onNotify(`Loaded ${count} Malaysia admissions sample leads into Firestore.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to seed sample leads.');
    } finally {
      setSeedingSamples(false);
    }
  };

  const handleCsvFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setCsvPreviewRows(parseCsvText(text));
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (!firebaseUser || !firestoreConnected || csvPreviewRows.length === 0) return;
    setImportingCsv(true);
    try {
      const { imported, skipped } = await importCsvRowsToFirestore(csvPreviewRows, firebaseUser);
      setCsvPreviewRows([]);
      onNotify(`Imported ${imported} leads to Firestore (${skipped} skipped).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setImportingCsv(false);
    }
  };

  const statusTextClass = (status: LeadStatus) => {
    if (status === 'Fly') return 'text-emerald-700 font-semibold';
    if (status === 'Need Followup') return 'text-amber-700 font-semibold';
    if (status === 'Lost') return 'text-red-700 font-semibold';
    return 'text-[#1D4ED8] font-semibold';
  };

  const activeWaLead = leads.find((l) => l.id === activeWaLeadId) || null;
  const activeWaThread = useMemo(
    () =>
      waMessages.filter(
        (m) => m.leadId === activeWaLeadId || (activeWaLead && m.phone === activeWaLead.whatsapp)
      ),
    [waMessages, activeWaLeadId, activeWaLead]
  );

  const navItems: Array<{ id: CrmNavSection; label: string; icon: React.ReactNode; ownerOnly?: boolean }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'pipeline', label: '7-Stage Pipeline', icon: <Kanban className="w-4 h-4" /> },
    { id: 'whatsapp', label: 'WhatsApp Inbox', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'import_export', label: 'Excel / CSV Sync', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'team', label: 'Team & Audit Logs', icon: <Users className="w-4 h-4" />, ownerOnly: true },
  ];

  const breadcrumbTitle: Record<CrmNavSection, string> = {
    overview: 'Executive Overview',
    pipeline: '7-Stage Admissions Pipeline',
    whatsapp: 'Multi-Counselor WhatsApp Inbox',
    import_export: 'Excel & CSV Bulk Import / Export',
    team: 'Team Roles & Security Audit Log',
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* LEFT WORKSPACE SIDEBAR (240px Desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[248px] bg-[#08388C] text-white flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="bg-white px-2.5 py-1 rounded-md">
              <img src={LOGO_URL} alt="4U Education" className="h-7 w-auto object-contain" />
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 rounded-md hover:bg-white/10 text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems
              .filter((item) => !item.ownerOnly || isOwner)
              .map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileSidebarOpen(false);
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-lg text-xs font-semibold flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#F97316] text-white'
                        : 'text-blue-100 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs space-y-0.5">
            <div className="font-semibold text-white truncate">{displayName}</div>
            <div className="text-[11px] text-blue-200 truncate">{email}</div>
            <div className="text-[11px] text-[#FDBA74] capitalize pt-0.5">
              {userRole} · {firestoreConnected ? 'Firestore Live' : 'Preview Session'}
            </div>
          </div>

          <button
            type="button"
            onClick={onExitCrm}
            className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Website</span>
          </button>
        </div>
      </aside>

      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
        />
      )}

      {/* MAIN WORKSPACE CONTENT */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* TOP HEADER BAR (Clean Breadcrumb + Primary Actions) */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm text-slate-500 flex items-center gap-2 truncate">
              <span className="font-semibold text-[#08388C] whitespace-nowrap">4U Admissions CRM</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 font-semibold truncate">{breadcrumbTitle[activeNav]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => exportLeadsToCsv(leads, firebaseUser)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Lead</span>
            </button>
          </div>
        </header>

        {/* FIRESTORE CONNECTION BANNER (Only shown when logged in via temporary preview passcode instead of Google Firebase Auth) */}
        {!firestoreConnected && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
            <div>
              <strong>Preview Mode Active:</strong> Sign in with your verified Google account (
              <span className="font-mono">4ueducationbd@gmail.com</span>) to read & write live
              Firestore records on the Free Starter Tier.
            </div>
            <button
              type="button"
              onClick={onOpenAuthModal}
              className="px-3.5 py-1.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Sign In with Google
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-[1440px] w-full mx-auto">
          {/* =============================================================== */}
          {/* VIEW 1: EXECUTIVE OVERVIEW                                       */}
          {/* =============================================================== */}
          {activeNav === 'overview' && (
            <div className="space-y-6">
              {/* Empty Firestore Onboarding Action for Owner */}
              {firestoreConnected && leads.length === 0 && isOwner && (
                <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display font-bold text-base text-[#08388C]">
                      Your Firestore CRM Database is Live & Ready
                    </h2>
                    <p className="text-xs text-slate-600 max-w-xl">
                      No leads are stored in Firestore yet. Add your first student inquiry, upload an Excel/CSV sheet, or load 4 realistic Malaysia sample records to test the 7-stage board immediately.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={seedingSamples}
                      onClick={handleSeedSamples}
                      className="px-4 py-2.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                    >
                      {seedingSamples ? 'Loading...' : 'Load 4 Sample Leads'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddModalOpen(true)}
                      className="px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Add First Lead
                    </button>
                  </div>
                </div>
              )}

              {/* KPI Strip (Single-Elevation Hairline Grid, Tabular Numerals) */}
              <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                <div className="p-5">
                  <div className="text-xs text-slate-500">Total Leads</div>
                  <div className="font-display font-bold text-2xl text-[#08388C] tabular-nums mt-1">
                    {metrics.total}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">All Malaysia pipelines</div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Hot Leads (75+)</div>
                  <div className="font-display font-bold text-2xl text-[#F97316] tabular-nums mt-1">
                    {metrics.hot}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">High admission fit</div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Ongoing Process</div>
                  <div className="font-display font-bold text-2xl text-slate-900 tabular-nums mt-1">
                    {metrics.ongoing}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">Active files in progress</div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Need Follow-Up</div>
                  <div className="font-display font-bold text-2xl text-amber-700 tabular-nums mt-1">
                    {metrics.needFollowup}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {metrics.dueToday.length} scheduled due today
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-xs text-slate-500">Flown to Malaysia</div>
                  <div className="font-display font-bold text-2xl text-emerald-700 tabular-nums mt-1">
                    {metrics.flown}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">Completed Fly to MY</div>
                </div>
              </div>

              {/* 7-Stage Pipeline Funnel + Follow-Ups Due */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display font-bold text-base text-slate-900">
                        7-Stage Admissions Funnel
                      </h2>
                      <p className="text-xs text-slate-500">
                        Click any stage to filter directly in the Pipeline view
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveNav('pipeline')}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                    >
                      Open Full Board →
                    </button>
                  </div>

                  <div className="space-y-3">
                    {metrics.stageCounts.map(({ stage, count }) => {
                      const pct = metrics.total > 0 ? Math.round((count / metrics.total) * 100) : 0;
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => {
                            setStageFilter(stage);
                            setActiveNav('pipeline');
                          }}
                          className="w-full text-left group"
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-medium text-slate-800 group-hover:text-[#1D4ED8]">
                              {STAGE_SHORT_LABELS[stage]}
                            </span>
                            <span className="font-mono tabular-nums text-slate-600">
                              {count} · {pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-[#08388C] group-hover:bg-[#F97316] transition-colors"
                              style={{ width: `${Math.max(pct, count > 0 ? 6 : 0)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900">
                      Priority Follow-Ups & Hot Inquiries
                    </h2>
                    <p className="text-xs text-slate-500">
                      Students needing counselor contact or document collection
                    </p>
                  </div>

                  {leads.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No leads in pipeline yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {leads
                        .filter((l) => l.lead_status !== 'Fly' && l.lead_status !== 'Lost')
                        .slice(0, 6)
                        .map((lead) => (
                          <button
                            key={lead.id}
                            type="button"
                            onClick={() => setSelectedLeadId(lead.id)}
                            className="w-full py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 px-2 rounded-lg transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-slate-900 truncate">
                                {lead.full_name}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {lead.lead_stage} · {lead.whatsapp}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono text-xs font-bold text-[#08388C] tabular-nums">
                                {lead.score}/100
                              </div>
                              <div className={`text-[11px] ${statusTextClass(lead.lead_status)}`}>
                                {lead.lead_status}
                              </div>
                            </div>
                          </button>
                        ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 2: 7-STAGE PIPELINE (BOARD & HIGH-DENSITY TABLE)           */}
          {/* =============================================================== */}
          {activeNav === 'pipeline' && (
            <div className="space-y-4">
              {/* Filter & View Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[200px] max-w-xs">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name, WhatsApp, email, field..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>

                  <select
                    aria-label="Filter by stage"
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value as 'ALL' | LeadStage)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="ALL">All 7 Stages</option>
                    {LEAD_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ALL' | LeadStatus)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="ALL">All 4 Statuses</option>
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter by temperature"
                    value={tempFilter}
                    onChange={(e) => setTempFilter(e.target.value as 'ALL' | 'Hot' | 'Warm' | 'Cold')}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                  >
                    <option value="ALL">All Temps</option>
                    <option value="Hot">Hot (75+)</option>
                    <option value="Warm">Warm (45–74)</option>
                    <option value="Cold">Cold (&lt;45)</option>
                  </select>

                  {isOwner && counselors.length > 0 && (
                    <select
                      aria-label="Filter by counselor"
                      value={assigneeFilter}
                      onChange={(e) => setAssigneeFilter(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                    >
                      <option value="ALL">All Counselors</option>
                      <option value="unassigned">Unassigned</option>
                      {counselors.map((c) => (
                        <option key={c.uid} value={c.uid}>
                          {c.displayName}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Segmented Board / Table Toggle */}
                <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0 self-start">
                  <button
                    type="button"
                    onClick={() => setPipelineView('board')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      pipelineView === 'board'
                        ? 'bg-white text-[#08388C] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Kanban className="w-3.5 h-3.5" />
                    <span>7-Stage Board</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPipelineView('table')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      pipelineView === 'table'
                        ? 'bg-white text-[#08388C] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    <span>Table ({filteredLeads.length})</span>
                  </button>
                </div>
              </div>

              {pipelineView === 'board' ? (
                <div className="overflow-x-auto pb-4">
                  <div className="grid grid-flow-col auto-cols-[290px] gap-4">
                    {LEAD_STAGES.map((stage) => {
                      const stageLeads = filteredLeads.filter((l) => l.lead_stage === stage);
                      return (
                        <div
                          key={stage}
                          className="bg-slate-100/80 border border-slate-200 rounded-xl p-3 flex flex-col min-h-[480px]"
                        >
                          <div className="flex items-center justify-between px-1 pb-3 border-b border-slate-200/80 mb-3">
                            <h3 className="text-xs font-bold text-[#08388C] truncate">
                              {STAGE_SHORT_LABELS[stage]}
                            </h3>
                            <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                              {stageLeads.length}
                            </span>
                          </div>

                          <div className="space-y-2.5 flex-1">
                            {stageLeads.length === 0 ? (
                              <div className="text-[11px] text-slate-400 text-center py-8">
                                No files in this stage
                              </div>
                            ) : (
                              stageLeads.map((lead) => (
                                <div
                                  key={lead.id}
                                  onClick={() => setSelectedLeadId(lead.id)}
                                  className="bg-white border border-slate-200 hover:border-[#1D4ED8] rounded-lg p-3.5 cursor-pointer space-y-2 transition-colors"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <div className="font-semibold text-xs text-slate-900 truncate">
                                        {lead.full_name}
                                      </div>
                                      <div className="text-[11px] text-slate-500 font-mono truncate">
                                        {lead.whatsapp}
                                      </div>
                                    </div>
                                    <span className="font-mono text-xs font-bold text-[#08388C] tabular-nums shrink-0">
                                      {lead.score}
                                    </span>
                                  </div>

                                  <div className="text-[11px] text-slate-600">
                                    {lead.degree_level} · {lead.preferred_field}
                                  </div>

                                  <div className="text-[11px] text-slate-500 flex items-center justify-between pt-1.5 border-t border-slate-100">
                                    <span className={statusTextClass(lead.lead_status)}>
                                      {lead.lead_status}
                                    </span>
                                    <span className="font-mono tabular-nums">
                                      ${lead.budget_usd.toLocaleString()}
                                    </span>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-3 px-4 font-semibold">Student</th>
                        <th className="py-3 px-4 font-semibold">Program & GPA</th>
                        <th className="py-3 px-4 font-semibold text-right">Budget</th>
                        <th className="py-3 px-4 font-semibold text-right">Score</th>
                        <th className="py-3 px-4 font-semibold">Stage</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Counselor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredLeads.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No matching leads found. Try clearing filters or add a new lead.
                          </td>
                        </tr>
                      ) : (
                        filteredLeads.map((lead) => (
                          <tr
                            key={lead.id}
                            onClick={() => setSelectedLeadId(lead.id)}
                            className="hover:bg-blue-50/40 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">{lead.full_name}</div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {lead.whatsapp} · {lead.city || 'BD'}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="text-slate-800">
                                {lead.degree_level} · {lead.preferred_field}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                GPA {lead.gpa}/{lead.gpa_scale} · {lead.english_status}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                              ${lead.budget_usd.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#08388C]">
                              {lead.score}/100
                            </td>
                            <td className="py-3 px-4 text-slate-800">{lead.lead_stage}</td>
                            <td className={`py-3 px-4 ${statusTextClass(lead.lead_status)}`}>
                              {lead.lead_status}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {lead.assignedToName ||
                                (lead.assignedTo && lead.assignedTo !== 'unassigned'
                                  ? lead.assignedTo
                                  : 'Unassigned')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 3: MULTI-COUNSELOR WHATSAPP INBOX                          */}
          {/* =============================================================== */}
          {activeNav === 'whatsapp' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
                <div className="p-4 border-b border-slate-200">
                  <h2 className="font-display font-bold text-sm text-[#08388C]">
                    Counselor-Isolated Conversations
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {isOwner
                      ? 'Owner view: inspect all counselor-student threads with counselor attribution'
                      : 'Private to your assigned leads — other counselors cannot view your chats'}
                  </p>
                </div>
                <div className="divide-y divide-slate-100 overflow-y-auto flex-1 max-h-[520px]">
                  {leads.length === 0 ? (
                    <div className="p-6 text-xs text-slate-500 text-center">
                      Add a lead first to start a WhatsApp conversation thread.
                    </div>
                  ) : (
                    leads.map((lead) => {
                      const count = waMessages.filter(
                        (m) => m.leadId === lead.id || m.phone === lead.whatsapp
                      ).length;
                      const isSelected = activeWaLeadId === lead.id;
                      return (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => setActiveWaLeadId(lead.id)}
                          className={`w-full p-4 text-left transition-colors ${
                            isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-slate-900 truncate">
                              {lead.full_name}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {count} msg
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#1D4ED8] mt-0.5">
                            {lead.whatsapp}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {lead.lead_stage} · {lead.assignedToName || 'Unassigned'}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="lg:col-span-8 flex flex-col">
                {activeWaLead ? (
                  <>
                    <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-display font-bold text-sm text-slate-900">
                          {activeWaLead.full_name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono">
                          {activeWaLead.whatsapp} · {activeWaLead.lead_stage}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isOwner && firebaseUser && activeWaLead.assignedTo !== firebaseUser.uid && (
                          <button
                            type="button"
                            disabled={savingDetail}
                            onClick={() =>
                              void handleLeadUpdate(
                                activeWaLead,
                                { assignedTo: firebaseUser.uid, assignedToName: displayName },
                                `Assigned ${activeWaLead.full_name} to you — WhatsApp thread unlocked.`
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold whitespace-nowrap"
                          >
                            Assign Lead to Me
                          </button>
                        )}
                        <a
                          href={`https://wa.me/${activeWaLead.whatsapp.replace(/[^\d]/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#08388C] inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>Open in WhatsApp</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>

                    <div className="flex-1 p-4 space-y-3 overflow-y-auto bg-slate-50 max-h-[400px]">
                      {activeWaThread.length === 0 ? (
                        <div className="text-center py-12 text-xs text-slate-500">
                          No messages logged in this thread for {activeWaLead.full_name} yet.
                        </div>
                      ) : (
                        activeWaThread.map((msg) => (
                          <div
                            key={msg.id}
                            className={`flex ${
                              msg.sender === 'counselor' ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <div
                              className={`max-w-[78%] rounded-xl px-4 py-2.5 text-xs space-y-1 ${
                                msg.sender === 'counselor'
                                  ? 'bg-[#08388C] text-white'
                                  : 'bg-white border border-slate-200 text-slate-800'
                              }`}
                            >
                              <div className="leading-relaxed">{msg.body}</div>
                              <div
                                className={`text-[10px] font-mono ${
                                  msg.sender === 'counselor' ? 'text-blue-200' : 'text-slate-400'
                                }`}
                              >
                                {msg.sender === 'counselor'
                                  ? msg.counselorName || 'Counselor'
                                  : activeWaLead.full_name}{' '}
                                · {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                                · {msg.deliveryStatus}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    {(() => {
                      const canReplyInThread =
                        Boolean(firebaseUser && firestoreConnected) &&
                        (isOwner || activeWaLead.assignedTo === firebaseUser?.uid);
                      return (
                        <form onSubmit={handleSendWhatsApp} className="p-4 border-t border-slate-200 bg-white space-y-2.5">
                          {!canReplyInThread && (
                            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                              Click <strong>Assign Lead to Me</strong> above to claim this lead before sending messages in your isolated thread.
                            </div>
                          )}
                          <div className="flex flex-wrap gap-2">
                            {[
                              'Your Offer Letter (LOE) is ready. Please bring your passport to our Khulna office.',
                              'Please share your SSC/HSC transcripts & passport bio-page to start EMGS submission.',
                              'Your Malaysia eVAL is approved! Let us schedule your SEV submission.',
                            ].map((tpl, idx) => (
                              <button
                                key={idx}
                                type="button"
                                disabled={!canReplyInThread}
                                onClick={() => setWaDraft(tpl)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 hover:border-[#1D4ED8] disabled:opacity-50 text-[11px] text-slate-600 hover:text-[#08388C]"
                              >
                                {idx === 0 ? 'Offer Letter Ready' : idx === 1 ? 'Document Request' : 'eVAL Approved'}
                              </button>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={waDraft}
                              disabled={!canReplyInThread}
                              onChange={(e) => setWaDraft(e.target.value)}
                              placeholder={
                                canReplyInThread
                                  ? 'Write counselor WhatsApp message...'
                                  : 'Assign lead to yourself to unlock replies...'
                              }
                              className="flex-1 px-3.5 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-[#1D4ED8] disabled:bg-slate-50"
                            />
                            <button
                              type="submit"
                              disabled={waSending || !waDraft.trim() || !canReplyInThread}
                              className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>Send Reply</span>
                            </button>
                          </div>
                        </form>
                      );
                    })()}
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                    Select a student thread from the left column.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 4: EXCEL / CSV BULK IMPORT & EXPORT                        */}
          {/* =============================================================== */}
          {activeNav === 'import_export' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display font-bold text-base text-[#08388C]">
                    Import Students from Excel / Google Sheets (CSV)
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Save your existing Excel or Google Sheet as <code className="font-mono">.csv</code> and upload it here. Known columns (Name, WhatsApp, Email, GPA, Budget, Intake, Stage, Status, Passport, Study Gap) map automatically; raw passport numbers are stored in each lead&apos;s private PII subcollection while only a masked preview appears on the lead card, and unmapped columns stay in <code className="font-mono">extra</code>.
                  </p>
                </div>

                <label className="block border border-dashed border-slate-300 hover:border-[#1D4ED8] rounded-xl p-6 text-center cursor-pointer transition-colors">
                  <Upload className="w-6 h-6 text-[#1D4ED8] mx-auto mb-2" />
                  <div className="text-xs font-semibold text-slate-800">
                    Choose a .CSV file exported from Excel or Google Sheets
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Up to 100 rows per batch · Unmapped columns auto-preserved
                  </div>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvFileChange}
                    className="hidden"
                  />
                </label>

                {csvPreviewRows.length > 0 && (
                  <div className="space-y-3 pt-2">
                    <div className="text-xs font-semibold text-slate-800">
                      Ready to import {csvPreviewRows.length} rows (showing first 3):
                    </div>
                    <div className="text-[11px] font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-x-auto space-y-1">
                      {csvPreviewRows.slice(0, 3).map((r, idx) => (
                        <div key={idx} className="truncate text-slate-700">
                          {JSON.stringify(r)}
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={importingCsv || !firestoreConnected}
                        onClick={handleImportCsv}
                        className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-semibold"
                      >
                        {importingCsv ? 'Importing to Firestore...' : `Import ${csvPreviewRows.length} Rows`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCsvPreviewRows([])}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="font-display font-bold text-base text-[#08388C]">
                    Export Pipeline Backup to Excel / Google Sheets
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Download all {leads.length} currently loaded student leads (all 7 stages, 4 statuses, masked passport previews only, counselor assignments, and follow-up dates) as a UTF-8 CSV file. Raw passport numbers are excluded from CSV exports for privacy.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => exportLeadsToCsv(leads, firebaseUser)}
                  className="px-4 py-2.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Full Pipeline CSV ({leads.length} Leads)</span>
                </button>
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* VIEW 5: TEAM & AUDIT LOGS (OWNER ONLY)                          */}
          {/* =============================================================== */}
          {activeNav === 'team' && isOwner && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#08388C]">
                      Team Members & Role Permissions
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ask each counselor to sign in once with Google on the website — then promote them to Counselor here with one click.
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {teamUsers.length} registered user(s)
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <th className="py-3 px-4 font-semibold">User</th>
                        <th className="py-3 px-4 font-semibold">Email</th>
                        <th className="py-3 px-4 font-semibold">Role</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teamUsers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            {firestoreConnected
                              ? 'No user profiles loaded yet.'
                              : 'Sign in with Google as 4ueducationbd@gmail.com to manage Firestore roles.'}
                          </td>
                        </tr>
                      ) : (
                        teamUsers.map((member) => {
                          const isSelfOwner = member.email.toLowerCase() === '4ueducationbd@gmail.com';
                          return (
                            <tr key={member.uid}>
                              <td className="py-3 px-4 font-semibold text-slate-900">
                                {member.displayName}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-600">{member.email}</td>
                              <td className="py-3 px-4 capitalize font-semibold text-[#08388C]">
                                {member.role}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={
                                    member.active
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-red-700 font-semibold'
                                  }
                                >
                                  {member.active ? 'Active' : 'Suspended'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                {isSelfOwner ? (
                                  <span className="text-[11px] text-slate-400">Primary Owner</span>
                                ) : (
                                  <div className="inline-flex items-center gap-2">
                                    <select
                                      aria-label={`Change role for ${member.email}`}
                                      value={member.role}
                                      onChange={async (e) => {
                                        if (!firebaseUser) return;
                                        await updateTeamMemberRole(
                                          member,
                                          e.target.value as UserRole,
                                          member.active,
                                          firebaseUser
                                        );
                                        onNotify(`Updated ${member.displayName} to ${e.target.value}.`);
                                      }}
                                      className="px-2.5 py-1 rounded-md border border-slate-200 text-xs bg-white"
                                    >
                                      <option value="student">Student</option>
                                      <option value="counselor">Counselor</option>
                                      <option value="owner">Owner</option>
                                    </select>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!firebaseUser) return;
                                        await updateTeamMemberRole(
                                          member,
                                          member.role,
                                          !member.active,
                                          firebaseUser
                                        );
                                        onNotify(
                                          `${member.displayName} is now ${!member.active ? 'Active' : 'Suspended'}.`
                                        );
                                      }}
                                      className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                                    >
                                      {member.active ? 'Disable' : 'Enable'}
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#08388C]" />
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Immutable Security Audit Log
                  </h3>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Role changes, CSV imports/exports, and lead deletions will appear here automatically.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {auditLogs.slice(0, 15).map((log) => (
                      <div key={log.id} className="py-2.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-[#08388C]">{log.action}</span>
                          <span className="text-slate-600 ml-2">{log.summary}</span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                          {new Date(log.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      {/* ================================================================= */}
      {/* SLIDE-OVER LEAD DETAIL DRAWER                                      */}
      {/* ================================================================= */}
      {selectedLead && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 bg-[#08388C] text-white flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-blue-200">
                  {selectedLead.id} · Score {selectedLead.score}/100 · {selectedLead.temperature}
                </div>
                <h2 className="font-display font-bold text-lg truncate mt-0.5">
                  {selectedLead.full_name}
                </h2>
                <div className="text-xs text-blue-100 mt-0.5">
                  {selectedLead.degree_level} · {selectedLead.preferred_field} · GPA {selectedLead.gpa}/{selectedLead.gpa_scale}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeadId(null)}
                aria-label="Close lead details"
                className="p-2 rounded-lg hover:bg-white/10 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Quick Contact Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 text-xs">
                <div className="space-y-0.5">
                  <div className="font-mono font-semibold text-slate-900">{selectedLead.whatsapp}</div>
                  {selectedLead.email && <div className="text-slate-500">{selectedLead.email}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`https://wa.me/${selectedLead.whatsapp.replace(/[^\d]/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                  <a
                    href={`tel:${selectedLead.whatsapp}`}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call</span>
                  </a>
                </div>
              </div>

              {/* Pipeline Stage, Status & Counselor Assignment */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Admissions Stage (7-Step)
                  </label>
                  <select
                    value={selectedLead.lead_stage}
                    disabled={savingDetail}
                    onChange={(e) =>
                      handleLeadUpdate(
                        selectedLead,
                        { lead_stage: e.target.value as LeadStage },
                        `Moved ${selectedLead.full_name} to ${e.target.value}`
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                  >
                    {LEAD_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Lead Status (4-State)
                  </label>
                  <select
                    value={selectedLead.lead_status}
                    disabled={savingDetail}
                    onChange={(e) =>
                      handleLeadUpdate(
                        selectedLead,
                        { lead_status: e.target.value as LeadStatus },
                        `Updated status to ${e.target.value}`
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Assigned Counselor
                  </label>
                  <select
                    value={selectedLead.assignedTo || 'unassigned'}
                    disabled={savingDetail}
                    onChange={(e) => {
                      const val = e.target.value;
                      const found = counselors.find((c) => c.uid === val);
                      const targetName =
                        val === 'unassigned'
                          ? 'Unassigned'
                          : val === firebaseUser?.uid
                          ? displayName
                          : found?.displayName || val;
                      void handleLeadUpdate(
                        selectedLead,
                        { assignedTo: val, assignedToName: targetName },
                        `Assigned to ${targetName}`
                      );
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white text-slate-900"
                  >
                    <option value="unassigned">Unassigned Pool</option>
                    {firebaseUser && (
                      <option value={firebaseUser.uid}>{displayName} (Me)</option>
                    )}
                    {counselors
                      .filter((c) => c.uid !== firebaseUser?.uid)
                      .map((c) => (
                        <option key={c.uid} value={c.uid}>
                          {c.displayName} ({c.role})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Annual Budget & Intake
                  </label>
                  <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums text-slate-800">
                    ${selectedLead.budget_usd.toLocaleString()}/yr · {selectedLead.target_intake}
                  </div>
                </div>
              </div>

              {/* Student / Agent Account IDs (when assigned by backend counter) */}
              {(selectedLead.student_id || selectedLead.agent_id) && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {selectedLead.student_id && (
                    <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[11px] text-slate-500 block">Student ID</span>
                      <span className="font-mono-nums font-bold text-[#08388C]">
                        {selectedLead.student_id}
                      </span>
                    </div>
                  )}
                  {selectedLead.agent_id && (
                    <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                      <span className="text-[11px] text-slate-500 block">Agent ID</span>
                      <span className="font-mono-nums font-bold text-[#08388C]">
                        {selectedLead.agent_id}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Private Passport PII Record (Masked by Default, Audited Reveal) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#08388C]">
                    <Lock className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>Passport Number (Private Record)</span>
                  </div>
                  {canAccessPassport && (
                    <div className="flex items-center gap-1.5">
                      {selectedLead.passport_masked && (
                        <button
                          type="button"
                          disabled={revealingPassport}
                          onClick={handleRevealPassport}
                          className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:border-[#1D4ED8] text-[11px] font-semibold text-[#08388C] inline-flex items-center gap-1"
                        >
                          {revealedPassport ? (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>{revealingPassport ? 'Logging...' : 'Reveal'}</span>
                            </>
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPassport((prev) => !prev);
                          setNewPassportInput('');
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:border-[#1D4ED8] text-[11px] font-semibold text-slate-700"
                      >
                        {editingPassport ? 'Cancel' : selectedLead.passport_masked ? 'Update' : 'Add'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="font-mono text-xs text-slate-900 bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                  <span>{revealedPassport ?? selectedLead.passport_masked ?? 'Not recorded'}</span>
                  <span className="text-[10px] font-sans text-slate-500">
                    {revealedPassport
                      ? 'Revealed (logged)'
                      : selectedLead.passport_masked
                      ? 'Masked'
                      : 'Private PII'}
                  </span>
                </div>

                {!canAccessPassport && (
                  <p className="text-[11px] text-slate-500">
                    Visible only to the Owner and the assigned counselor. Assign this lead to yourself to reveal or update the private passport record.
                  </p>
                )}

                {canAccessPassport && editingPassport && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={newPassportInput}
                      onChange={(e) => setNewPassportInput(e.target.value)}
                      placeholder="Enter full passport number (e.g., A12345678)"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={savingPassport || newPassportInput.trim().length < 4}
                      onClick={handleSavePassport}
                      className="px-3.5 py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap"
                    >
                      {savingPassport ? 'Saving...' : 'Save Private'}
                    </button>
                  </div>
                )}
              </div>

              {/* Extended Profile & Counselor Notes Form */}
              <form onSubmit={handleSaveDetailFields} className="space-y-3 pt-2 border-t border-slate-200">
                <div className="text-xs font-bold text-[#08388C]">
                  Student Dossier & Follow-Up Schedule
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Next Follow-Up Date
                    </label>
                    <div className="relative">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="date"
                        value={editNextFollowUp}
                        onChange={(e) => setEditNextFollowUp(e.target.value)}
                        className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      City / District
                    </label>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      placeholder="e.g., Khulna"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Study Gap / Nationality
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editStudyGap}
                        onChange={(e) => setEditStudyGap(e.target.value)}
                        placeholder="Gap (e.g. 1 yr)"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        value={editNationality}
                        onChange={(e) => setEditNationality(e.target.value)}
                        placeholder="Nationality"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {selectedLead.lead_status === 'Lost' && (
                  <div>
                    <label className="block text-[11px] font-medium text-red-700 mb-1">
                      Lost Reason
                    </label>
                    <input
                      type="text"
                      value={editLostReason}
                      onChange={(e) => setEditLostReason(e.target.value)}
                      placeholder="e.g., Budget constraints, chose another country"
                      className="w-full px-3 py-2 rounded-lg border border-red-300 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Counselor Notes (EMGS, English Criteria, Application Checklist)
                  </label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Record transcript status, IELTS / IELTS Equivalent notes, counselor verification..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="submit"
                    disabled={savingDetail}
                    className="px-4 py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316]" />
                    <span>{savingDetail ? 'Saving...' : 'Save Profile Changes'}</span>
                  </button>

                  {isOwner && firestoreConnected && (
                    <div>
                      {confirmDeleteId === selectedLead.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!firebaseUser) return;
                              await deleteLeadInFirestore(selectedLead.id, firebaseUser);
                              setSelectedLeadId(null);
                              onNotify(`Deleted lead ${selectedLead.full_name}.`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(selectedLead.id)}
                          className="text-xs font-semibold text-red-600 hover:text-red-700 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </form>

              {/* Immutable Counselor Activity Timeline */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div className="text-xs font-bold text-[#08388C] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>Counselor Activity Timeline</span>
                </div>

                <form onSubmit={handleAddActivity} className="flex gap-2">
                  <select
                    aria-label="Activity type"
                    value={newActivityType}
                    onChange={(e) => setNewActivityType(e.target.value as LeadActivityType)}
                    className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                  >
                    <option value="call">Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="note">Note</option>
                  </select>
                  <input
                    type="text"
                    value={newActivityText}
                    onChange={(e) => setNewActivityText(e.target.value)}
                    placeholder="Log a call summary or counselor update..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Log
                  </button>
                </form>

                {leadActivities.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Stage changes, assignments, and counselor calls logged for this student appear here.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {leadActivities.map((act) => (
                      <div key={act.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-[#08388C] uppercase">{act.type}</span>
                          <span className="font-mono tabular-nums">
                            {act.byName || 'Staff'} · {new Date(act.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-slate-800">{act.text}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ADD NEW LEAD MODAL                                                 */}
      {/* ================================================================= */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-[#08388C] text-white flex items-center justify-between">
              <h2 className="font-display font-bold text-base">Add Student Lead to CRM</h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close add lead modal"
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateLead} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={newLeadName}
                    onChange={(e) => setNewLeadName(e.target.value)}
                    placeholder="e.g., Rafiqul Islam"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={newLeadPhone}
                    onChange={(e) => setNewLeadPhone(e.target.value)}
                    placeholder="+88017..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={newLeadEmail}
                    onChange={(e) => setNewLeadEmail(e.target.value)}
                    placeholder="student@gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Degree Level</label>
                  <select
                    value={newLeadDegree}
                    onChange={(e) => setNewLeadDegree(e.target.value as DegreeLevel)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Foundation">Foundation</option>
                    <option value="Diploma">Diploma</option>
                    <option value="Bachelor">Bachelor</option>
                    <option value="Master">Master</option>
                    <option value="PhD">PhD</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">GPA / CGPA</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max="5"
                    value={newLeadGpa}
                    onChange={(e) => setNewLeadGpa(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Budget (USD/yr)</label>
                  <input
                    type="number"
                    min="2000"
                    max="50000"
                    value={newLeadBudget}
                    onChange={(e) => setNewLeadBudget(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Preferred Field</label>
                  <input
                    type="text"
                    value={newLeadField}
                    onChange={(e) => setNewLeadField(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Counseling Mode</label>
                  <select
                    value={newLeadMode}
                    onChange={(e) => setNewLeadMode(e.target.value as CounselingMode)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="Khulna Office Visit">Khulna Office Visit</option>
                    <option value="Online WhatsApp Consultation">Online WhatsApp Consultation</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingLead}
                  className="px-5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold"
                >
                  {creatingLead ? 'Saving...' : 'Save Lead to CRM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
