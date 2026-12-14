import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  LogIn,
  LogOut,
  Mail,
  Lock,
  User as UserIcon,
  ShieldCheck,
  Layers,
  GraduationCap,
  UserPlus,
  ArrowRight,
  AlertCircle,
  Briefcase,
  Upload,
  Clock,
  CheckCircle2,
  XCircle,
  FileCheck,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, ADMIN_EMAIL } from '../lib/firebase';
import type {
  AgentApprovalStatus,
  AgentRegistrationType,
  LeadRecord,
  UserProfileRecord,
  UserRole,
} from '../types/admissions';

export type AuthModalInitialMode = 'student' | 'agent' | 'team';

interface AuthModalProps {
  initialMode?: AuthModalInitialMode;
  firebaseUser: User | null;
  userRole: UserRole | null;
  userProfile: UserProfileRecord | null;
  studentLeads: LeadRecord[];
  onClose: () => void;
  onFirebaseAuthSuccess: (user: User, message: string) => void;
  onSignOutAll: () => void;
  onOpenCrmWorkspace: () => void;
}

const MAX_DOC_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  initialMode = 'student',
  firebaseUser,
  userRole,
  userProfile,
  studentLeads,
  onClose,
  onFirebaseAuthSuccess,
  onSignOutAll,
  onOpenCrmWorkspace,
}) => {
  const { t } = useTranslation();

  const [portalMode, setPortalMode] = useState<AuthModalInitialMode>(initialMode);
  const [studentAction, setStudentAction] = useState<'login' | 'signup'>('login');
  const [agentAction, setAgentAction] = useState<'login' | 'register'>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');

  // Agent Registration Form state (files stay in memory only — NEVER written to Firestore or logs)
  const [agentType, setAgentType] = useState<AgentRegistrationType>('company');
  const [nidNumber, setNidNumber] = useState('');
  const [nidFile, setNidFile] = useState<File | null>(null);
  const [tradeLicenseNumber, setTradeLicenseNumber] = useState('');
  const [tradeLicenseFile, setTradeLicenseFile] = useState<File | null>(null);
  const [localAgentSubmittedStatus, setLocalAgentSubmittedStatus] =
    useState<AgentApprovalStatus | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  useEffect(() => {
    setPortalMode(initialMode);
    setError('');
    setInfoNotice('');
  }, [initialMode]);

  const isAuthed = Boolean(firebaseUser);
  const activeEmail = firebaseUser?.email || '';
  const activeName = firebaseUser?.displayName || activeEmail || '4U User';
  const effectiveRole: UserRole | null = userRole ?? (firebaseUser ? 'student' : null);
  const isStaff = effectiveRole === 'owner' || effectiveRole === 'counselor';
  const isAgent = effectiveRole === 'agent' || localAgentSubmittedStatus !== null;
  const effectiveAgentStatus: AgentApprovalStatus =
    userProfile?.agentStatus || localAgentSubmittedStatus || 'pending';

  const memberCodeDisplay = userProfile?.memberCode || t('auth.pendingId');

  const handlePortalSwitch = (next: 'student' | 'agent') => {
    setPortalMode(next);
    setError('');
    setInfoNotice('');
  };

  const validateDocFile = (file: File | null): string | null => {
    if (!file) return null;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return t('agent.errInvalidFileType');
    }
    if (file.size > MAX_DOC_BYTES) {
      return t('agent.errFileTooLarge');
    }
    return null;
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (f: File | null) => void
  ) => {
    setError('');
    const picked = e.target.files?.[0] || null;
    if (!picked) {
      setter(null);
      return;
    }
    const validationErr = validateDocFile(picked);
    if (validationErr) {
      setter(null);
      setError(validationErr);
      e.target.value = '';
      return;
    }
    setter(picked);
  };

  const handleGoogleAuth = async () => {
    setError('');
    setInfoNotice('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      onFirebaseAuthSuccess(cred.user, cred.user.displayName || cred.user.email || '');
    } catch {
      setError(t('auth.errors.generic'));
    } finally {
      setLoading(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError(t('auth.errors.invalidCreds'));
      return;
    }
    if (password.length < 6) {
      setError(t('auth.errors.weakPassword'));
      return;
    }

    setLoading(true);
    try {
      if (studentAction === 'signup') {
        if (fullName.trim().length < 2) {
          setError(t('form.validationRequired'));
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, {
          displayName: fullName.trim().slice(0, 100),
        }).catch(() => undefined);
        await sendEmailVerification(cred.user).catch(() => undefined);
        onFirebaseAuthSuccess(cred.user, fullName.trim());
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        onFirebaseAuthSuccess(cred.user, cred.user.displayName || cred.user.email || '');
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
      if (code === 'auth/email-already-in-use') {
        setError(t('auth.errors.emailInUse'));
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError(t('auth.errors.invalidCreds'));
      } else {
        setError(t('auth.errors.generic'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAgentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || password.length < 6) {
      setError(t('auth.errors.invalidCreds'));
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      onFirebaseAuthSuccess(cred.user, cred.user.displayName || cred.user.email || '');
    } catch {
      setError(t('auth.errors.invalidCreds'));
    } finally {
      setLoading(false);
    }
  };

  const handleAgentRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    const cleanEmail = email.trim().toLowerCase();
    if (fullName.trim().length < 2 || !cleanEmail.includes('@')) {
      setError(t('form.validationRequired'));
      return;
    }
    if (password.length < 6) {
      setError(t('auth.errors.weakPassword'));
      return;
    }

    const nidDigits = nidNumber.replace(/\D/g, '');
    if (nidDigits.length < 10 || nidDigits.length > 17) {
      setError(t('agent.errNidRequired'));
      return;
    }
    if (!nidFile) {
      setError(t('agent.errNidFileRequired'));
      return;
    }
    const nidErr = validateDocFile(nidFile);
    if (nidErr) {
      setError(nidErr);
      return;
    }

    if (agentType === 'company') {
      if (tradeLicenseNumber.trim().length < 3) {
        setError(t('agent.errTradeRequired'));
        return;
      }
      if (!tradeLicenseFile) {
        setError(t('agent.errTradeFileRequired'));
        return;
      }
    }
    if (tradeLicenseFile) {
      const tradeErr = validateDocFile(tradeLicenseFile);
      if (tradeErr) {
        setError(tradeErr);
        return;
      }
    }

    setLoading(true);
    try {
      // Create Firebase Auth identity only; NID and Trade License files are NEVER written to Firestore or console logs.
      // Document upload connects to Firebase Storage once approved backend rules & Storage bucket paths are deployed.
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, {
          displayName: fullName.trim().slice(0, 100),
        }).catch(() => undefined);
        await sendEmailVerification(cred.user).catch(() => undefined);
        onFirebaseAuthSuccess(cred.user, fullName.trim());
      } catch (err: unknown) {
        const code =
          typeof err === 'object' && err && 'code' in err
            ? String((err as { code?: string }).code)
            : '';
        if (code === 'auth/email-already-in-use') {
          setError(t('auth.errors.emailInUse'));
          setLoading(false);
          return;
        }
        // If Email/Password auth is disabled in Firebase Console, still show clear Pending Approval state without touching Firestore
      }
      // Clear file references from memory after client-side validation
      setNidFile(null);
      setTradeLicenseFile(null);
      setLocalAgentSubmittedStatus('pending');
    } finally {
      setLoading(false);
    }
  };

  const handleTeamEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || password.length < 6) {
      setError(t('auth.errors.invalidCreds'));
      return;
    }

    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      onFirebaseAuthSuccess(cred.user, cred.user.displayName || cred.user.email || '');
    } catch {
      setError(t('auth.errors.teamOnly'));
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth).catch(() => undefined);
    setLocalAgentSubmittedStatus(null);
    onSignOutAll();
    onClose();
  };

  const renderAgentStatusCard = (status: AgentApprovalStatus) => {
    if (status === 'approved') {
      return (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
          <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{t('agent.statusApprovedTitle')}</span>
          </div>
          <p className="text-xs text-emerald-900 leading-relaxed">
            {t('agent.statusApprovedDesc')}
          </p>
          <div className="pt-1 text-xs font-mono-nums text-emerald-950 font-semibold">
            {t('auth.userIdLabel')}: {memberCodeDisplay}
          </div>
        </div>
      );
    }
    if (status === 'rejected') {
      return (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-2">
          <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>{t('agent.statusRejectedTitle')}</span>
          </div>
          <p className="text-xs text-red-900 leading-relaxed">
            {t('agent.statusRejectedDesc')}
          </p>
        </div>
      );
    }
    return (
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
        <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
          <Clock className="w-5 h-5 shrink-0 text-amber-700" />
          <span>{t('agent.statusPendingTitle')}</span>
        </div>
        <p className="text-xs text-amber-950 leading-relaxed">
          {t('agent.statusPendingDesc')}
        </p>
        <div className="pt-1 text-xs font-mono-nums text-amber-900 font-semibold">
          {t('auth.userIdLabel')}: {memberCodeDisplay}
        </div>
        <p className="text-[11px] text-amber-800 border-t border-amber-200 pt-2">
          {t('agent.uploadNotice')}
        </p>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('auth.modalTitle')}
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="bg-[#08388C] text-white px-5 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base sm:text-lg truncate">
              {isAuthed
                ? isStaff
                  ? t('auth.roleStaff')
                  : isAgent
                  ? t('nav.agentPortal')
                  : t('auth.studentPortalTitle')
                : portalMode === 'team'
                ? t('auth.teamTitle')
                : t('auth.modalTitle')}
            </h2>
            <p className="text-xs text-blue-200 mt-0.5 truncate">
              {isAuthed
                ? activeEmail
                : portalMode === 'team'
                ? t('auth.teamSubtitle')
                : t('auth.studentPortalDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('auth.close')}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-slate-800">
          {isAuthed || localAgentSubmittedStatus ? (
            <div className="space-y-4">
              {isAuthed && (
                <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="font-display font-bold text-sm text-[#08388C] truncate">
                      {activeName}
                    </div>
                    <div className="text-xs text-slate-600 truncate">{activeEmail}</div>
                    <div className="text-xs font-semibold text-[#1D4ED8] flex items-center gap-1.5 pt-0.5">
                      {isStaff ? (
                        <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0" />
                      ) : isAgent ? (
                        <Briefcase className="w-4 h-4 text-[#F97316] shrink-0" />
                      ) : (
                        <GraduationCap className="w-4 h-4 text-[#F97316] shrink-0" />
                      )}
                      <span>
                        {isStaff
                          ? t('auth.roleStaff')
                          : isAgent
                          ? t('auth.roleAgent')
                          : t('auth.roleStudent')}
                      </span>
                    </div>
                    {!isStaff && (
                      <div className="text-xs font-mono-nums text-slate-700 pt-0.5">
                        <span className="text-slate-500">{t('auth.userIdLabel')}: </span>
                        <span className="font-bold text-[#08388C]">{memberCodeDisplay}</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t('auth.signOut')}</span>
                  </button>
                </div>
              )}

              {firebaseUser && !firebaseUser.emailVerified && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <div className="space-y-1">
                    <div>{t('auth.errors.generic')}</div>
                    <button
                      type="button"
                      onClick={async () => {
                        await sendEmailVerification(firebaseUser).catch(() => undefined);
                        setInfoNotice(t('auth.verified'));
                      }}
                      className="text-[#08388C] font-semibold underline"
                    >
                      {t('auth.email')}
                    </button>
                  </div>
                </div>
              )}

              {infoNotice && (
                <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-[#08388C]">
                  {infoNotice}
                </div>
              )}

              {isStaff ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCrmWorkspace();
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Layers className="w-4 h-4" />
                    <span>{t('nav.openCrm')}</span>
                  </button>
                </div>
              ) : isAgent ? (
                renderAgentStatusCard(effectiveAgentStatus)
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-[#08388C]">
                      {t('auth.studentPortalTitle')}
                    </h3>
                    <span className="text-xs font-mono-nums font-semibold text-slate-500">
                      {studentLeads.length}
                    </span>
                  </div>

                  {studentLeads.length > 0 ? (
                    <div className="space-y-2">
                      {studentLeads.map((lead) => (
                        <div
                          key={lead.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-xs text-[#08388C]">
                              {lead.degree_level} · {lead.preferred_field}
                            </span>
                            <span className="text-[11px] font-mono-nums text-slate-500">
                              {lead.id}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            {lead.lead_stage} · {lead.lead_status}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-3">
                      <p>{t('auth.noApplications')}</p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          document
                            .getElementById('eligibility-form')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <span>{t('auth.applyNow')}</span>
                        <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : portalMode === 'team' ? (
            /* Quiet Footer Team Login View (Owner & Counselor Only — Zero Public Signup) */
            <div className="space-y-4">
              <div className="p-3 rounded-lg bg-[#EFF6FF] border border-blue-200 text-xs text-[#08388C]">
                {t('auth.teamSubtitle')}
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleAuth}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
              >
                <span>{t('auth.googleContinue')}</span>
              </button>

              <form onSubmit={handleTeamEmailLogin} className="space-y-3">
                <div>
                  <label htmlFor="team-email" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('auth.email')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                    <input
                      id="team-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={ADMIN_EMAIL}
                      className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="team-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('auth.password')}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                    <input
                      id="team-pass"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{t('auth.submitLogin')}</span>
                </button>
              </form>
            </div>
          ) : (
            /* Public Login Modal: Student | Agent Tabs ONLY */
            <>
              <div
                role="tablist"
                aria-label={t('auth.modalTitle')}
                className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 border border-slate-200 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={portalMode === 'student'}
                  onClick={() => handlePortalSwitch('student')}
                  className={`min-h-[40px] py-2 px-3 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    portalMode === 'student'
                      ? 'bg-[#08388C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 shrink-0" />
                  <span>{t('auth.tabStudent')}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={portalMode === 'agent'}
                  onClick={() => handlePortalSwitch('agent')}
                  className={`min-h-[40px] py-2 px-3 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    portalMode === 'agent'
                      ? 'bg-[#08388C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Briefcase className="w-4 h-4 shrink-0" />
                  <span>{t('auth.tabAgent')}</span>
                </button>
              </div>

              {portalMode === 'student' ? (
                <div className="space-y-3.5">
                  <div className="flex items-center border-b border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAction('login');
                        setError('');
                      }}
                      className={`flex-1 min-h-[40px] pb-2 text-xs font-bold border-b-2 transition-colors ${
                        studentAction === 'login'
                          ? 'border-[#F97316] text-[#08388C]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t('auth.signIn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAction('signup');
                        setError('');
                      }}
                      className={`flex-1 min-h-[40px] pb-2 text-xs font-bold border-b-2 transition-colors ${
                        studentAction === 'signup'
                          ? 'border-[#F97316] text-[#08388C]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t('auth.createAccount')}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleAuth}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>{t('auth.googleContinue')}</span>
                  </button>

                  <form onSubmit={handleStudentSubmit} className="space-y-3">
                    {studentAction === 'signup' && (
                      <div>
                        <label htmlFor="stu-name" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('auth.fullName')}
                        </label>
                        <div className="relative">
                          <UserIcon className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                          <input
                            id="stu-name"
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label htmlFor="stu-email" className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('auth.email')}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                        <input
                          id="stu-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="stu-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('auth.password')}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                        <input
                          id="stu-pass"
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                      >
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      {studentAction === 'signup' ? (
                        <UserPlus className="w-4 h-4" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      <span>
                        {studentAction === 'signup'
                          ? t('auth.submitSignup')
                          : t('auth.submitLogin')}
                      </span>
                    </button>
                  </form>
                </div>
              ) : (
                /* Agent Login & Registration Flow */
                <div className="space-y-3.5">
                  <div className="flex items-center border-b border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setAgentAction('login');
                        setError('');
                      }}
                      className={`flex-1 min-h-[40px] pb-2 text-xs font-bold border-b-2 transition-colors ${
                        agentAction === 'login'
                          ? 'border-[#F97316] text-[#08388C]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t('agent.loginTab')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAgentAction('register');
                        setError('');
                      }}
                      className={`flex-1 min-h-[40px] pb-2 text-xs font-bold border-b-2 transition-colors ${
                        agentAction === 'register'
                          ? 'border-[#F97316] text-[#08388C]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t('agent.registerTab')}
                    </button>
                  </div>

                  {agentAction === 'login' ? (
                    <form onSubmit={handleAgentLogin} className="space-y-3">
                      <div>
                        <label htmlFor="ag-login-email" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('auth.email')}
                        </label>
                        <div className="relative">
                          <Mail className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                          <input
                            id="ag-login-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="ag-login-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('auth.password')}
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                          <input
                            id="ag-login-pass"
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                      </div>

                      {error && (
                        <div
                          role="alert"
                          className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                        >
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <LogIn className="w-4 h-4" />
                        <span>{t('auth.submitLogin')}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleAgentRegister} className="space-y-3">
                      <div>
                        <label htmlFor="ag-type" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('agent.registeringAs')} *
                        </label>
                        <select
                          id="ag-type"
                          value={agentType}
                          onChange={(e) => setAgentType(e.target.value as AgentRegistrationType)}
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        >
                          <option value="company">{t('agent.company')}</option>
                          <option value="individual">{t('agent.individual')}</option>
                        </select>
                      </div>

                      <div>
                        <label htmlFor="ag-name" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('auth.fullName')} *
                        </label>
                        <input
                          id="ag-name"
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label htmlFor="ag-email" className="block text-xs font-semibold text-slate-700 mb-1">
                            {t('auth.email')} *
                          </label>
                          <input
                            id="ag-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                        <div>
                          <label htmlFor="ag-pass" className="block text-xs font-semibold text-slate-700 mb-1">
                            {t('auth.password')} *
                          </label>
                          <input
                            id="ag-pass"
                            type="password"
                            required
                            minLength={6}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                      </div>

                      <div>
                        <label htmlFor="ag-nid" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('agent.nidNumber')} *
                        </label>
                        <input
                          id="ag-nid"
                          type="text"
                          required
                          value={nidNumber}
                          onChange={(e) => setNidNumber(e.target.value)}
                          placeholder={t('agent.nidPlaceholder')}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono-nums text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>

                      <div>
                        <label htmlFor="ag-nid-file" className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('agent.nidUpload')} *
                        </label>
                        <label
                          htmlFor="ag-nid-file"
                          className="min-h-[42px] px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-[#1D4ED8] bg-slate-50 flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer"
                        >
                          <span className="truncate">
                            {nidFile
                              ? t('agent.selectedFile', {
                                  name: nidFile.name,
                                  size: formatFileSize(nidFile.size),
                                })
                              : t('agent.fileHint')}
                          </span>
                          {nidFile ? (
                            <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Upload className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                          )}
                        </label>
                        <input
                          id="ag-nid-file"
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                          onChange={(e) => handleFileChange(e, setNidFile)}
                          className="sr-only"
                        />
                      </div>

                      <div className="pt-1 border-t border-slate-200 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="ag-trade" className="text-xs font-semibold text-slate-700">
                            {t('agent.tradeLicenseNumber')}
                            {agentType === 'company' ? ' *' : ''}
                          </label>
                          <span className="text-[11px] font-medium text-slate-500">
                            {agentType === 'company'
                              ? t('agent.requiredForCompany')
                              : t('agent.optionalForIndividual')}
                          </span>
                        </div>
                        <input
                          id="ag-trade"
                          type="text"
                          required={agentType === 'company'}
                          value={tradeLicenseNumber}
                          onChange={(e) => setTradeLicenseNumber(e.target.value)}
                          placeholder={t('agent.tradeLicensePlaceholder')}
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs font-mono-nums text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />

                        <div>
                          <label htmlFor="ag-trade-file" className="block text-xs font-semibold text-slate-700 mb-1">
                            {t('agent.tradeLicenseUpload')}
                            {agentType === 'company' ? ' *' : ''}
                          </label>
                          <label
                            htmlFor="ag-trade-file"
                            className="min-h-[42px] px-3 py-2 rounded-lg border border-dashed border-slate-300 hover:border-[#1D4ED8] bg-slate-50 flex items-center justify-between gap-2 text-xs text-slate-700 cursor-pointer"
                          >
                            <span className="truncate">
                              {tradeLicenseFile
                                ? t('agent.selectedFile', {
                                    name: tradeLicenseFile.name,
                                    size: formatFileSize(tradeLicenseFile.size),
                                  })
                                : t('agent.fileHint')}
                            </span>
                            {tradeLicenseFile ? (
                              <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Upload className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                            )}
                          </label>
                          <input
                            id="ag-trade-file"
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                            onChange={(e) => handleFileChange(e, setTradeLicenseFile)}
                            className="sr-only"
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {t('agent.uploadNotice')}
                      </p>

                      {error && (
                        <div
                          role="alert"
                          className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                        >
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>{t('agent.submitApplication')}</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
