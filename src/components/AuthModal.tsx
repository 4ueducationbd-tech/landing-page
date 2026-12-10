import React, { useState } from 'react';
import {
  X,
  LogIn,
  UserPlus,
  LogOut,
  CheckCircle2,
  Mail,
  Lock,
  User as UserIcon,
  Phone,
  ShieldCheck,
  Layers,
  MessageCircle,
} from 'lucide-react';
import {
  signInWithPopup,
  signInWithRedirect,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, upsertUserProfile, isAdminUser, FIREBASE_PROJECT_ID } from '../lib/firebase';
import type { AuthSessionUser, Language, LeadRecord } from '../types/admissions';

interface AuthModalProps {
  language: Language;
  firebaseUser: User | null;
  sessionUser: AuthSessionUser | null;
  cloudLeads: LeadRecord[];
  onClose: () => void;
  onServerAuthSuccess: (user: AuthSessionUser, token: string, message: string) => void;
  onFirebaseAuthSuccess: (user: User, message: string) => void;
  onSignOutAll: () => void;
  onOpenAdminTab: (tab: 'pipeline' | 'whatsapp' | 'apis') => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  language,
  firebaseUser,
  sessionUser,
  cloudLeads,
  onClose,
  onServerAuthSuccess,
  onFirebaseAuthSuccess,
  onSignOutAll,
  onOpenAdminTab,
}) => {
  const isBn = language === 'bn';
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const activeUserDisplay = sessionUser
    ? {
        displayName: sessionUser.displayName,
        email: sessionUser.email,
        verified: sessionUser.emailVerified,
        isAdmin: sessionUser.role === 'admin',
      }
    : firebaseUser
    ? {
        displayName: firebaseUser.displayName || '4U Applicant',
        email: firebaseUser.email || '',
        verified: firebaseUser.emailVerified,
        isAdmin: isAdminUser(firebaseUser),
      }
    : null;

  const handleGoogleAuth = async () => {
    setError('');
    setInfoNotice('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await upsertUserProfile(cred.user, language).catch(() => undefined);
      onFirebaseAuthSuccess(
        cred.user,
        isBn
          ? `স্বাগতম ${cred.user.displayName || cred.user.email}! অ্যাকাউন্ট সংযুক্ত হয়েছে।`
          : `Signed in with Google as ${cred.user.displayName || cred.user.email}.`
      );
    } catch (err: unknown) {
      const errCode =
        typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';

      if (
        errCode === 'auth/popup-blocked' ||
        errCode === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          setError(redirErr instanceof Error ? redirErr.message : 'Google redirect sign-in failed.');
        }
      } else if (errCode === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setError(
          `Domain "${window.location.hostname}" is not yet in Firebase Authorized Domains. Add "${window.location.hostname}" in Firebase Console (${FIREBASE_PROJECT_ID}) -> Authentication -> Settings -> Authorized domains, OR use Email & Password above right now.`
        );
      } else if (errCode === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setError(
          isBn
            ? 'গুগল সাইন-ইন পপআপ সম্পন্ন হওয়ার আগেই বন্ধ হয়েছে। আবার চেষ্টা করুন অথবা উপরের ইমেইল ফর্ম ব্যবহার করুন।'
            : 'Google sign-in popup was closed before completing. Retry or use Email & Password above.'
        );
      } else {
        setError(
          `Google Sign-In error (${errCode || 'OAuth'}): ${msg}. If deploying on "${window.location.hostname}", make sure this domain is added under Firebase Authentication -> Settings -> Authorized domains.`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoNotice('');

    if (!email.trim() || !email.includes('@')) {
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
    if (mode === 'signup' && fullName.trim().length < 2) {
      setError(isBn ? 'আপনার পূর্ণ নাম লিখুন।' : 'Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          fullName: fullName.trim(),
          whatsapp: whatsapp.trim(),
        }),
      });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (res.status === 404 || !isJson) {
        // Static deploy (e.g. Vercel without Node server): fall back to Firebase Email Auth
        if (mode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          if (fullName.trim()) {
            await updateProfile(cred.user, { displayName: fullName.trim() });
          }
          await upsertUserProfile(cred.user, language, whatsapp.trim() || undefined).catch(() => undefined);
          onFirebaseAuthSuccess(
            cred.user,
            isBn ? 'সাইন-আপ সফল হয়েছে!' : 'Account created successfully!'
          );
        } else {
          const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
          await upsertUserProfile(cred.user, language).catch(() => undefined);
          onFirebaseAuthSuccess(
            cred.user,
            isBn ? 'লগইন সফল হয়েছে!' : `Welcome back, ${cred.user.displayName || cred.user.email}!`
          );
        }
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || (isBn ? 'লগইন বা সাইন-আপ ব্যর্থ হয়েছে।' : 'Authentication failed.'));
        return;
      }

      onServerAuthSuccess(
        data.user as AuthSessionUser,
        data.token as string,
        mode === 'signup'
          ? isBn
            ? `স্বাগতম ${data.user.displayName}! আপনার ৪ইউ অ্যাকাউন্ট তৈরি হয়েছে।`
            : `Welcome ${data.user.displayName}! Your 4U account is active.`
          : isBn
          ? `স্বাগতম ${data.user.displayName}!`
          : `Welcome back, ${data.user.displayName}!`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth).catch(() => undefined);
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    onSignOutAll();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${
          isBn ? 'font-bangla' : ''
        }`}
      >
        <div className="bg-[#08388C] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg">
              {activeUserDisplay
                ? isBn
                  ? '4U স্টুডেন্ট ও অ্যাডমিন পোর্টাল'
                  : '4U Student & Counselor Account'
                : mode === 'login'
                ? isBn
                  ? 'আপনার অ্যাকাউন্টে লগইন করুন'
                  : 'Sign In to 4U Education'
                : isBn
                ? 'নতুন স্টুডেন্ট অ্যাকাউন্ট খুলুন'
                : 'Create Free Student Account'}
            </h2>
            <p className="text-xs text-blue-200 mt-0.5">
              {isBn
                ? 'মালয়েশিয়া ভর্তির আবেদন ও EMGS ভিসা ধাপ সংরক্ষণ করুন'
                : 'Save your Malaysia eligibility reports & track EMGS stages across devices'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-2 rounded-lg hover:bg-white/10 text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 text-slate-800">
          {activeUserDisplay ? (
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-display font-bold text-base text-[#08388C]">
                    {activeUserDisplay.displayName}
                  </div>
                  <div className="text-xs text-slate-600">{activeUserDisplay.email}</div>
                  <div className="text-xs font-semibold text-[#1D4ED8] flex items-center gap-1.5 pt-1">
                    <ShieldCheck className="w-4 h-4 text-[#F97316]" />
                    <span>
                      {activeUserDisplay.isAdmin
                        ? 'Verified Counselor / Owner Admin'
                        : isBn
                        ? 'ভেরিফায়েড স্টুডেন্ট অ্যাকাউন্ট'
                        : 'Active Student Portal Account'}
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

              {activeUserDisplay.isAdmin && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-xs font-bold text-[#08388C]">
                    Owner & Counselor Quick Controls
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminTab('pipeline');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Manage 7-Stage Pipeline</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAdminTab('whatsapp');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp Counselor Inbox</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="text-xs font-bold text-[#08388C]">
                  {isBn
                    ? `আপনার সংরক্ষিত আবেদন (${cloudLeads.length})`
                    : `Saved Applications (${cloudLeads.length})`}
                </div>
                {cloudLeads.length === 0 ? (
                  <div className="p-4 rounded-lg bg-[#F8FAFC] border border-slate-200 text-xs text-slate-600">
                    {isBn
                      ? 'এখনো কোনো আবেদন সংরক্ষিত হয়নি। যোগ্যতা যাচাই ফর্ম পূরণ করলে স্বয়ংক্রিয়ভাবে এখানে সেভ হবে।'
                      : 'No applications saved to your profile yet. Submit the 30-second Eligibility Checker to link your application here.'}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {cloudLeads.map((lead) => (
                      <div
                        key={lead.id}
                        className="p-3.5 rounded-lg border border-slate-200 bg-white space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{lead.full_name}</span>
                          <span className="font-mono-nums font-bold text-[#F97316]">
                            {lead.score}/100
                          </span>
                        </div>
                        <div className="text-slate-600">
                          {lead.degree_level} · {lead.preferred_field} · GPA {lead.gpa}/{lead.gpa_scale}
                        </div>
                        <div className="text-[#1D4ED8] font-semibold">
                          {lead.lead_stage} · {lead.lead_status}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 p-1 rounded-lg bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'login'
                      ? 'bg-white text-[#08388C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{isBn ? 'লগইন' : 'Login'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError('');
                  }}
                  className={`py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'signup'
                      ? 'bg-white text-[#08388C] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{isBn ? 'সাইন আপ' : 'Sign Up'}</span>
                </button>
              </div>

              {/* Instant Working Email & Password Form */}
              <form onSubmit={handleEmailAuth} className="space-y-3">
                {mode === 'signup' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'পূর্ণ নাম' : 'Full Name'}
                      </label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Tanvir Ahmed"
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {isBn ? 'হোয়াটসঅ্যাপ নম্বর' : 'WhatsApp (Optional)'}
                      </label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          value={whatsapp}
                          onChange={(e) => setWhatsapp(e.target.value)}
                          placeholder="+88017..."
                          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 font-mono-nums focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isBn ? 'ইমেইল ঠিকানা' : 'Email Address'}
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
                    {isBn ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (Min 6 characters)'}
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 leading-relaxed">
                    {error}
                  </div>
                )}

                {infoNotice && (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{infoNotice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition-colors"
                >
                  {loading
                    ? isBn
                      ? 'প্রক্রিয়াকরণ হচ্ছে...'
                      : 'Processing...'
                    : mode === 'login'
                    ? isBn
                      ? 'লগইন করুন'
                      : 'Login to Account'
                    : isBn
                    ? 'বিনামূল্যে অ্যাকাউন্ট তৈরি করুন'
                    : 'Create Free Account'}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink mx-3 text-[11px] font-medium text-slate-400">
                  {isBn ? 'অথবা প্রোডাকশন ডোমেইনে গুগল সাইন-ইন' : 'or Google SSO (on authorized domain)'}
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {isBn ? 'গুগল দিয়ে সাইন ইন' : 'Continue with Google'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
