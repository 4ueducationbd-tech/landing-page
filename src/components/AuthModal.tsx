import React, { useState, useEffect } from 'react';
import {
  X,
  LogIn,
  LogOut,
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  ShieldCheck,
  Layers,
  MessageCircle,
  GraduationCap,
  KeyRound,
  UserPlus,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import {
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, ADMIN_EMAIL, FIREBASE_PROJECT_ID } from '../lib/firebase';
import type {
  AuthSessionUser,
  Language,
  LeadRecord,
  UserRole,
} from '../types/admissions';

interface OwnerPortalStatus {
  ownerEmail: string;
  envPasscodeConfigured: boolean;
  ownerClaimed: boolean;
  claimRequired: boolean;
}

interface AuthModalProps {
  language: Language;
  firebaseUser: User | null;
  portalUser: AuthSessionUser | null;
  userRole: UserRole | null;
  authToken: string | null;
  studentLeads: LeadRecord[];
  onClose: () => void;
  onFirebaseAuthSuccess: (user: User, message: string) => void;
  onPortalAuthSuccess: (user: AuthSessionUser, token: string, message: string) => void;
  onSignOutAll: () => void;
  onOpenAdminTab: (tab: 'pipeline' | 'whatsapp' | 'apis') => void;
  onOpenCrmWorkspace: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  language,
  firebaseUser,
  portalUser,
  userRole,
  authToken,
  studentLeads,
  onClose,
  onFirebaseAuthSuccess,
  onPortalAuthSuccess,
  onSignOutAll,
  onOpenAdminTab,
  onOpenCrmWorkspace,
}) => {
  const isBn = language === 'bn';

  const [portalMode, setPortalMode] = useState<'student' | 'staff'>('student');
  const [studentAction, setStudentAction] = useState<'login' | 'signup'>('login');

  // Shared & Student fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  // Staff & First-run Owner Setup fields
  const [ownerStatus, setOwnerStatus] = useState<OwnerPortalStatus | null>(null);
  const [showOwnerSetup, setShowOwnerSetup] = useState(false);
  const [ownerSetupName, setOwnerSetupName] = useState('4U Education Owner');
  const [ownerSetupPassword, setOwnerSetupPassword] = useState('');
  const [ownerSetupConfirm, setOwnerSetupConfirm] = useState('');

  // Owner-provisioned Counselor creation (for preview testing)
  const [showAddCounselor, setShowAddCounselor] = useState(false);
  const [counselorName, setCounselorName] = useState('');
  const [counselorEmail, setCounselorEmail] = useState('');
  const [counselorPassword, setCounselorPassword] = useState('');
  const [counselorNotice, setCounselorNotice] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isAuthed = Boolean(portalUser || firebaseUser);
  const activeEmail = portalUser?.email || firebaseUser?.email || '';
  const activeName = portalUser?.displayName || firebaseUser?.displayName || activeEmail || '4U User';
  const effectiveRole: UserRole | null = portalUser?.role ?? userRole ?? (firebaseUser ? 'student' : null);
  const isStaff = effectiveRole === 'owner' || effectiveRole === 'counselor';

  useEffect(() => {
    if (isAuthed) return;
    fetch('/api/portal/owner-status')
      .then((res) => res.json())
      .then((data) => {
        if (data?.ok) {
          setOwnerStatus(data);
        }
      })
      .catch(() => undefined);
  }, [isAuthed]);

  const handlePortalSwitch = (next: 'student' | 'staff') => {
    setPortalMode(next);
    setError('');
    setShowOwnerSetup(false);
    if (next === 'staff' && !email.trim()) {
      setEmail(ownerStatus?.ownerEmail || ADMIN_EMAIL);
    }
  };

  const handleGoogleStudentAuth = async () => {
    setError('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      onFirebaseAuthSuccess(
        cred.user,
        isBn
          ? `স্বাগতম ${cred.user.displayName || cred.user.email}!`
          : `Welcome ${cred.user.displayName || cred.user.email}! Signed in with Google.`
      );
    } catch (err: unknown) {
      const errCode =
        typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
      if (errCode === 'auth/popup-closed-by-user' || errCode === 'auth/cancelled-popup-request') {
        setError(
          isBn
            ? 'Google লগইন পপ-আপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন অথবা নিচের ইমেইল ও পাসওয়ার্ড ব্যবহার করুন।'
            : 'Google sign-in popup was closed. Try again or use email & password below.'
        );
      } else if (errCode === 'auth/popup-blocked') {
        setError(
          isBn
            ? 'আপনার ব্রাউজার Google লগইন পপ-আপ ব্লক করেছে। পপ-আপ Allow করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে সাইন আপ করুন।'
            : 'Your browser blocked the Google popup. Please allow popups for this site or sign up with email & password below.'
        );
      } else if (errCode === 'auth/unauthorized-domain') {
        setError(
          `This domain (${window.location.hostname}) is not authorized in Firebase Console (${FIREBASE_PROJECT_ID} → Authentication → Settings → Authorized domains). Add it there or use email & password below.`
        );
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'Google sign-in could not be completed. Please try email & password below.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError(isBn ? 'সঠিক ইমেইল ঠিকানা দিন।' : 'Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError(
        isBn
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    if (studentAction === 'signup') {
      if (fullName.trim().length < 2) {
        setError(isBn ? 'আপনার পুরো নাম লিখুন।' : 'Please enter your full name.');
        return;
      }

      setLoading(true);
      try {
        const res = await fetch('/api/portal/student/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: fullName.trim(),
            whatsapp: whatsapp.trim(),
            email: cleanEmail,
            password,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          setError(data.error || 'Student registration failed.');
          return;
        }
        onPortalAuthSuccess(
          data.user as AuthSessionUser,
          data.token as string,
          isBn
            ? `স্বাগতম ${data.user.displayName}! আপনার স্টুডেন্ট অ্যাকাউন্ট তৈরি হয়েছে।`
            : `Welcome ${data.user.displayName}! Your Student Portal account is active.`
        );
      } catch {
        setError('Unable to reach server for student sign up.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Student Login: try Firebase Email/Password first, then fall back cleanly to Student Portal server auth
    setLoading(true);
    try {
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        onFirebaseAuthSuccess(
          cred.user,
          isBn
            ? `স্বাগতম ${cred.user.displayName || cred.user.email}!`
            : `Signed in as ${cred.user.displayName || cred.user.email}.`
        );
        return;
      } catch {
        // Fallback to Express Student Portal login (when Email/Password is disabled or registered via Portal Sign Up)
      }

      const res = await fetch('/api/portal/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ||
            (isBn
              ? 'স্টুডেন্ট অ্যাকাউন্ট পাওয়া যায়নি বা পাসওয়ার্ড ভুল। নতুন অ্যাকাউন্টের জন্য "Student Sign Up" ব্যবহার করুন।'
              : 'Invalid student email or password. Use "Student Sign Up" to register a new account.')
        );
        return;
      }
      onPortalAuthSuccess(
        data.user as AuthSessionUser,
        data.token as string,
        isBn
          ? `স্বাগতম ${data.user.displayName}!`
          : `Welcome back, ${data.user.displayName}!`
      );
    } catch {
      setError('Unable to reach server for student login.');
    } finally {
      setLoading(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(isBn ? 'সঠিক স্টাফ ইমেইল ঠিকানা দিন।' : 'Please enter a valid staff email address.');
      return;
    }
    if (password.length < 6) {
      setError(
        isBn
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be at least 6 characters.'
      );
      return;
    }

    setLoading(true);
    try {
      // 1. Try Firebase Auth first (for projects with Email/Password accounts already provisioned)
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        onFirebaseAuthSuccess(
          cred.user,
          isBn
            ? `স্বাগতম ${cred.user.displayName || cred.user.email}!`
            : `Signed in as ${cred.user.displayName || cred.user.email}.`
        );
        return;
      } catch {
        // Continue to server-verified staff portal auth (supports ADMIN_PASSCODE, first-run owner claim, & counselor accounts)
      }

      // 2. Fallback to Express Staff Portal login
      const res = await fetch('/api/portal/staff/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        onPortalAuthSuccess(
          data.user as AuthSessionUser,
          data.token as string,
          isBn
            ? `স্বাগতম ${data.user.displayName}! (${data.user.role})`
            : `Signed in as ${data.user.displayName} (${data.user.role}).`
        );
        return;
      }

      if (data?.claimRequired) {
        setShowOwnerSetup(true);
        if (password.length >= 6 && !ownerSetupPassword) {
          setOwnerSetupPassword(password);
        }
      }
      setError(
        data?.error ||
          'Invalid staff email or password. Use "Set Owner Password" below if logging in for the first time.'
      );
    } catch {
      setError('Unable to reach server for staff login.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (ownerSetupPassword.length < 6) {
      setError('Owner password must be at least 6 characters.');
      return;
    }
    if (ownerSetupPassword !== ownerSetupConfirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const targetEmail = (ownerStatus?.ownerEmail || ADMIN_EMAIL).toLowerCase();
      const res = await fetch('/api/portal/claim-owner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          password: ownerSetupPassword,
          displayName: ownerSetupName.trim() || '4U Education Owner',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not activate owner password.');
        return;
      }
      onPortalAuthSuccess(
        data.user as AuthSessionUser,
        data.token as string,
        `Owner CRM activated for ${targetEmail}!`
      );
    } catch {
      setError('Failed to reach server for owner setup.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCounselor = async (e: React.FormEvent) => {
    e.preventDefault();
    setCounselorNotice('');
    if (!authToken) return;
    if (!counselorName.trim() || !counselorEmail.includes('@') || counselorPassword.length < 6) {
      setCounselorNotice('Enter counselor name, valid email, and 6+ char password.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/portal/staff/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          displayName: counselorName.trim(),
          email: counselorEmail.trim().toLowerCase(),
          password: counselorPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCounselorNotice(data.error || 'Failed to add counselor.');
        return;
      }
      setCounselorNotice(`Counselor login ready for ${data.user.email}`);
      setCounselorName('');
      setCounselorEmail('');
      setCounselorPassword('');
    } catch {
      setCounselorNotice('Server request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth).catch(() => undefined);
    onSignOutAll();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`bg-white w-full max-w-md rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          isBn ? 'font-bangla' : ''
        }`}
      >
        <div className="bg-[#08388C] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg">
              {isAuthed
                ? isStaff
                  ? isBn
                    ? '৪U স্টাফ CRM অ্যাকাউন্ট'
                    : '4U Education Staff CRM'
                  : isBn
                  ? 'আমার স্টুডেন্ট পোর্টাল'
                  : '4U Student Portal'
                : portalMode === 'staff'
                ? isBn
                  ? '৪U স্টাফ পোর্টাল লগইন'
                  : '4U Staff Portal Sign In'
                : isBn
                ? '৪U স্টুডেন্ট পোর্টাল'
                : '4U Student Login & Sign Up'}
            </h2>
            <p className="text-xs text-blue-200 mt-0.5">
              {isAuthed
                ? activeEmail
                : portalMode === 'staff'
                ? isBn
                  ? 'মালিক ও কাউন্সেলর CRM অ্যাক্সেস'
                  : 'Owner & Counselor CRM access'
                : isBn
                ? 'মালয়েশিয়া ভর্তির আবেদন ও স্কলারশিপ স্ট্যাটাস ট্র্যাক করুন'
                : 'Track your Malaysia applications, AI matches & EMGS progress'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="p-2 rounded-lg hover:bg-white/10 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-slate-800">
          {isAuthed ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="font-display font-bold text-base text-[#08388C] truncate">
                    {activeName}
                  </div>
                  <div className="text-xs text-slate-600 truncate">{activeEmail}</div>
                  <div className="text-xs font-semibold text-[#1D4ED8] flex items-center gap-1.5 pt-1">
                    {isStaff ? (
                      <ShieldCheck className="w-4 h-4 text-[#F97316] shrink-0" />
                    ) : (
                      <GraduationCap className="w-4 h-4 text-[#F97316] shrink-0" />
                    )}
                    <span>
                      {effectiveRole === 'owner'
                        ? 'Role: Owner (Full CRM Access)'
                        : effectiveRole === 'counselor'
                        ? 'Role: Counselor (CRM Access)'
                        : isBn
                        ? 'ভূমিকা: স্টুডেন্ট অ্যাপ্লিক্যান্ট'
                        : 'Role: Student Applicant'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isBn ? 'লগআউট' : 'Sign Out'}</span>
                </button>
              </div>

              {isStaff ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="text-xs font-bold text-[#08388C]">CRM Quick Controls</div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenCrmWorkspace();
                      }}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Layers className="w-4 h-4" />
                      <span>Open Full Admissions CRM Workspace</span>
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAdminTab('pipeline');
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Quick Pipeline</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAdminTab('whatsapp');
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-[#08388C] text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>WhatsApp Chat</span>
                      </button>
                    </div>
                  </div>

                  {effectiveRole === 'owner' && portalUser?.provider === 'portal' && (
                    <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">
                          Provision Counselor Login
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddCounselor((v) => !v);
                            setCounselorNotice('');
                          }}
                          className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                        >
                          {showAddCounselor ? 'Hide' : '+ Add Counselor'}
                        </button>
                      </div>

                      {showAddCounselor && (
                        <form onSubmit={handleCreateCounselor} className="space-y-2.5 pt-1">
                          <input
                            type="text"
                            required
                            value={counselorName}
                            onChange={(e) => setCounselorName(e.target.value)}
                            placeholder="Counselor Full Name"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                          />
                          <input
                            type="email"
                            required
                            value={counselorEmail}
                            onChange={(e) => setCounselorEmail(e.target.value)}
                            placeholder="counselor@4ueducation.com"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                          />
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={counselorPassword}
                            onChange={(e) => setCounselorPassword(e.target.value)}
                            placeholder="Temporary password (min 6 chars)"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                          />
                          {counselorNotice && (
                            <div className="text-[11px] font-medium text-[#08388C] bg-blue-50 border border-blue-200 rounded px-2.5 py-1.5">
                              {counselorNotice}
                            </div>
                          )}
                          <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                          >
                            {loading ? 'Creating...' : 'Create Counselor Account'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#08388C]">
                      {isBn ? 'আমার সংরক্ষিত আবেদনসমূহ' : 'My Saved Malaysia Applications'}
                    </h3>
                    <span className="text-xs font-semibold text-slate-500">
                      {studentLeads.length} {isBn ? 'টি ফাইল' : 'file(s)'}
                    </span>
                  </div>

                  {studentLeads.length > 0 ? (
                    <div className="space-y-2.5">
                      {studentLeads.map((lead) => (
                        <div
                          key={lead.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm text-[#08388C]">
                              {lead.degree_level} · {lead.preferred_field}
                            </span>
                            <span className="text-xs font-bold text-[#F97316] tabular-nums">
                              {lead.score}/100
                            </span>
                          </div>
                          <div className="text-xs text-slate-600">
                            Stage: <strong className="text-slate-900">{lead.lead_stage}</strong> ·{' '}
                            <span>{lead.lead_status}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Matches: {lead.recommended_universities.join(', ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-3">
                      <p>
                        {isBn
                          ? 'আপনার নামে এখনো কোনো আবেদন সেভ করা হয়নি। নিচের বাটনে ক্লিক করে ৩০ সেকেন্ডে যোগ্যতা যাচাই ও ফাইল সেভ করুন।'
                          : 'No saved Malaysia applications linked to your email yet. Complete the 30-second eligibility form while signed in to save and track your file here.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          document
                            .getElementById('eligibility-form')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <span>
                          {isBn ? 'যোগ্যতা যাচাই ও নতুন আবেদন করুন' : 'Check Eligibility & Start Application'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Dual Portal Switcher: Student Portal vs Staff CRM */}
              <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 border border-slate-200 gap-1">
                <button
                  type="button"
                  onClick={() => handlePortalSwitch('student')}
                  className={`py-2 px-3 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    portalMode === 'student'
                      ? 'bg-[#08388C] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{isBn ? 'স্টুডেন্ট পোর্টাল' : 'Student Portal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePortalSwitch('staff')}
                  className={`py-2 px-3 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    portalMode === 'staff'
                      ? 'bg-[#08388C] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isBn ? 'স্টাফ CRM' : 'Staff CRM'}</span>
                </button>
              </div>

              {portalMode === 'student' ? (
                <div className="space-y-4">
                  <div className="flex items-center border-b border-slate-200">
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAction('login');
                        setError('');
                      }}
                      className={`flex-1 pb-2.5 text-xs font-bold border-b-2 transition-colors ${
                        studentAction === 'login'
                          ? 'border-[#F97316] text-[#08388C]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {isBn ? 'স্টুডেন্ট লগইন' : 'Student Login'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStudentAction('signup');
                        setError('');
                      }}
                      className={`flex-1 pb-2.5 text-xs font-bold border-b-2 transition-colors ${
                        studentAction === 'signup'
                          ? 'border-[#F97316] text-[#08388C]'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {isBn ? 'নতুন স্টুডেন্ট সাইন আপ' : 'Student Sign Up'}
                    </button>
                  </div>

                  {/* Google Sign-In / Sign-Up via Firebase Popup */}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleStudentAuth}
                    className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-60"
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
                    <span>
                      {studentAction === 'signup'
                        ? isBn
                          ? 'Google দিয়ে সাইন আপ করুন'
                          : 'Sign Up with Google'
                        : isBn
                        ? 'Google দিয়ে লগইন করুন'
                        : 'Continue with Google'}
                    </span>
                  </button>

                  <div className="relative flex items-center py-0.5">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400">
                      {isBn ? 'অথবা ইমেইল ও পাসওয়ার্ড দিয়ে' : 'or use email & password'}
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  <form onSubmit={handleStudentSubmit} className="space-y-3.5">
                    {studentAction === 'signup' && (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {isBn ? 'পুরো নাম' : 'Full Name'}
                          </label>
                          <div className="relative">
                            <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="text"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder={isBn ? 'যেমন: তানভীর আহমেদ' : 'e.g., Tanvir Ahmed'}
                              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {isBn ? 'হোয়াটসঅ্যাপ নম্বর (ঐচ্ছিক)' : 'WhatsApp Number (Optional)'}
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="tel"
                              value={whatsapp}
                              onChange={(e) => setWhatsapp(e.target.value)}
                              placeholder="+88017..."
                              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                        </div>
                      </>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'ইমেইল ঠিকানা' : 'Student Email'}
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="student@gmail.com"
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'পাসওয়ার্ড' : 'Password'}
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={isBn ? 'কমপক্ষে ৬ অক্ষর' : 'Minimum 6 characters'}
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>

                    {error && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 leading-relaxed">
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      {studentAction === 'signup' ? (
                        <UserPlus className="w-4 h-4" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      <span>
                        {loading
                          ? isBn
                            ? 'অপেক্ষা করুন...'
                            : 'Please wait...'
                          : studentAction === 'signup'
                          ? isBn
                            ? 'স্টুডেন্ট অ্যাকাউন্ট তৈরি করুন'
                            : 'Create Student Account'
                          : isBn
                          ? 'স্টুডেন্ট লগইন করুন'
                          : 'Sign In to Student Portal'}
                      </span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3 rounded-lg bg-[#EFF6FF] border border-blue-200 text-xs text-[#08388C] space-y-1">
                    <div>
                      {isBn
                        ? 'শুধুমাত্র অনুমোদিত 4U Education মালিক ও কাউন্সেলরদের জন্য।'
                        : 'Restricted to 4U Education Owner and provisioned Counselors.'}
                    </div>
                    {ownerStatus?.claimRequired && (
                      <div className="text-[11px] text-slate-600">
                        First time signing in as{' '}
                        <strong className="text-[#08388C]">{ownerStatus.ownerEmail}</strong>? Set your
                        Owner password below or configure <code className="font-mono">ADMIN_PASSCODE</code> in
                        Secrets.
                      </div>
                    )}
                  </div>

                  {!showOwnerSetup ? (
                    <div className="space-y-3.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleGoogleStudentAuth}
                        className="w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-60"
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
                        <span>Sign In with Google (Live Firestore CRM)</span>
                      </button>

                      <div className="relative flex items-center py-0.5">
                        <div className="flex-grow border-t border-slate-200" />
                        <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400">
                          or use staff email & password
                        </span>
                        <div className="flex-grow border-t border-slate-200" />
                      </div>

                      <form onSubmit={handleStaffLogin} className="space-y-3.5">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {isBn ? 'স্টাফ ইমেইল' : 'Staff Email'}
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder={ADMIN_EMAIL}
                              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {isBn ? 'পাসওয়ার্ড / অ্যাডমিন পাসকোড' : 'Password / Admin Passcode'}
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter staff password"
                              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                            />
                          </div>
                        </div>

                        {error && (
                          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 leading-relaxed">
                            {error}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                        >
                          <LogIn className="w-4 h-4" />
                          <span>
                            {loading
                              ? isBn
                                ? 'লগইন হচ্ছে...'
                                : 'Signing in...'
                              : isBn
                              ? 'স্টাফ CRM লগইন'
                              : 'Sign In to Staff CRM'}
                          </span>
                        </button>

                        {ownerStatus?.claimRequired && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowOwnerSetup(true);
                              setError('');
                            }}
                            className="w-full py-2 px-3 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[#08388C] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-[#F97316]" />
                            <span>Set First-Run Owner Password ({ownerStatus.ownerEmail})</span>
                          </button>
                        )}
                      </form>
                    </div>
                  ) : (
                    <form onSubmit={handleClaimOwner} className="space-y-3.5 p-4 rounded-xl border border-blue-200 bg-slate-50">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-[#08388C] flex items-center gap-1.5">
                          <KeyRound className="w-4 h-4 text-[#F97316]" />
                          <span>Activate Owner Access</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowOwnerSetup(false);
                            setError('');
                          }}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Back to Login
                        </button>
                      </div>

                      <div className="text-[11px] text-slate-600">
                        Owner Email: <strong className="text-slate-900">{ownerStatus?.ownerEmail || ADMIN_EMAIL}</strong>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Display Name
                        </label>
                        <input
                          type="text"
                          required
                          value={ownerSetupName}
                          onChange={(e) => setOwnerSetupName(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          New Owner Password (min 6 characters)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={ownerSetupPassword}
                          onChange={(e) => setOwnerSetupPassword(e.target.value)}
                          placeholder="Choose a strong password"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Confirm Owner Password
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={ownerSetupConfirm}
                          onChange={(e) => setOwnerSetupConfirm(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900"
                        />
                      </div>

                      {error && (
                        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 leading-relaxed">
                          {error}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 px-4 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#F97316]" />
                        <span>{loading ? 'Activating...' : 'Save Password & Enter Staff CRM'}</span>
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
