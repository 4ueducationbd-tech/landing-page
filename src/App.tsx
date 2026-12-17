import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  ChevronDown,
  MapPin,
  MessageCircle,
  X,
  ArrowRight,
  GraduationCap,
  ExternalLink,
  Award,
  ClipboardCheck,
  ShieldCheck,
  Info,
  Pause,
  Play,
  Calculator,
  Building2,
  LogIn,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  COUNTRY_DIRECTORY,
  SUPPORTED_COUNTRIES,
  PROGRAM_CATALOG,
  HERO_IMAGE,
} from './data/universities';
import { EMGS_PORTAL_URL, WHATSAPP_COUNSELOR_URL } from './config/languages';
import {
  clearSavedLanguageChoice,
  detectInitialLanguage,
  loadAndSetLanguage,
} from './lib/i18n';
import { useCurrency } from './lib/currencyContext';
import { HeaderBar } from './components/HeaderBar';
import { EligibilityForm } from './components/EligibilityForm';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { AuthModal, type AuthModalInitialMode } from './components/AuthModal';
import { CrmWorkspace } from './components/CrmWorkspace';
import { InteractiveToolsSection } from './components/InteractiveToolsSection';
import { StudentReviewCarousel } from './components/StudentReviewCarousel';
import { ExploreMalaysiaMap } from './components/ExploreMalaysiaMap';
import { ServicesShowcase } from './components/ServicesShowcase';
import {
  auth,
  ensureUserProfileAndRole,
  getFreshIdToken,
  isStaffRole,
} from './lib/firebase';
import {
  saveLeadToFirestore,
  subscribeLeadsForUser,
  updateLeadInFirestore,
} from './lib/crmStore';
import type {
  DegreeLevel,
  Language,
  LeadRecord,
  StudyCountry,
  University,
  UserProfileRecord,
  UserRole,
} from './types/admissions';

const LOGO_URL = '/assets/aistudio/4ueducationlogoa_9a76d6ba.png';
const HERO_YOUTUBE_ID = '4xylp2YaR28';
const PARTNER_UNIVERSITIES_COUNT = 147;

export default function App() {
  const { t, i18n } = useTranslation();
  const { formatBand, updatedAt } = useCurrency();

  const [language, setLanguage] = useState<Language>('en');
  const [showAutoLangBanner, setShowAutoLangBanner] = useState(false);

  // Country-tabbed University Directory State
  const [selectedCountry, setSelectedCountry] = useState<StudyCountry>('Malaysia');
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<'ALL' | DegreeLevel>('ALL');
  const [showAllUniversities, setShowAllUniversities] = useState(false);
  const [selectedUniversity, setSelectedUniversity] = useState<University | null>(null);
  const [preselectedField, setPreselectedField] = useState<string>('');

  // Document Checklist Interactive State
  const [checkedDocIndexes, setCheckedDocIndexes] = useState<number[]>([0]);

  // FAQ Accordion State
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  // Toast State
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Auth & RBAC State
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [studentLeads, setStudentLeads] = useState<LeadRecord[]>([]);
  const [firestoreLeads, setFirestoreLeads] = useState<LeadRecord[]>([]);
  const [crmOpen, setCrmOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalInitialMode>('student');

  // Hero YouTube Background Video State (Native autoplay iframe + clean postMessage 0-16s loop & Play/Pause)
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [heroVideoLoaded, setHeroVideoLoaded] = useState(false);
  const [heroVideoPaused, setHeroVideoPaused] = useState(false);

  const heroYoutubeSrc = useMemo(() => {
    const params = new URLSearchParams({
      autoplay: '1',
      mute: '1',
      playsinline: '1',
      controls: '0',
      disablekb: '1',
      fs: '0',
      iv_load_policy: '3',
      modestbranding: '1',
      rel: '0',
      loop: '1',
      playlist: HERO_YOUTUBE_ID,
      start: '0',
      end: '16',
      enablejsapi: '1',
    });
    return `https://www.youtube.com/embed/${HERO_YOUTUBE_ID}?${params.toString()}`;
  }, []);

  const postYouTubeCommand = (func: string, args: unknown[] = []) => {
    try {
      ytIframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        'https://www.youtube.com'
      );
    } catch {
      // Ignore cross-origin messaging errors before iframe finishes mounting
    }
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== 'https://www.youtube.com' || typeof event.data !== 'string') return;
      try {
        const payload = JSON.parse(event.data) as {
          event?: string;
          info?: { playerState?: number; currentTime?: number };
        };
        if (payload.event === 'infoDelivery' && payload.info) {
          const { playerState, currentTime } = payload.info;
          if (playerState === 0 || (typeof currentTime === 'number' && currentTime >= 15.8)) {
            postYouTubeCommand('seekTo', [0, true]);
            if (!heroVideoPaused) {
              postYouTubeCommand('playVideo');
            }
          }
        }
      } catch {
        // Ignore non-JSON postMessage payloads
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [heroVideoPaused]);

  const handleHeroIframeLoad = () => {
    setHeroVideoLoaded(true);
    try {
      ytIframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        'https://www.youtube.com'
      );
      postYouTubeCommand('mute');
      if (!heroVideoPaused) {
        postYouTubeCommand('playVideo');
      }
    } catch {
      // Autoplay query param handles playback natively
    }
  };

  const handleToggleHeroVideo = () => {
    const nextPaused = !heroVideoPaused;
    setHeroVideoPaused(nextPaused);
    postYouTubeCommand(nextPaused ? 'pauseVideo' : 'playVideo');
  };

  // Auto-detect language on first load (localStorage -> GET /api/geo -> browser -> en)
  useEffect(() => {
    let active = true;
    void detectInitialLanguage().then((res) => {
      if (!active) return;
      setLanguage(res.language);
      setShowAutoLangBanner(res.wasAutoSelected);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectLanguage = (nextLang: Language) => {
    setLanguage(nextLang);
    setShowAutoLangBanner(false);
    void loadAndSetLanguage(nextLang, true);
  };

  const handleResetAutoLanguage = () => {
    clearSavedLanguageChoice();
    void detectInitialLanguage(true).then((res) => {
      setLanguage(res.language);
      setShowAutoLangBanner(res.wasAutoSelected);
    });
  };

  // Keep synced with i18n language changes
  useEffect(() => {
    const onChanged = (lng: string) => {
      const base = lng.split('-')[0] as Language;
      setLanguage(base);
    };
    i18n.on('languageChanged', onChanged);
    return () => {
      i18n.off('languageChanged', onChanged);
    };
  }, [i18n]);

  // Firebase Auth Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (!user) {
        setUserRole(null);
        setUserProfile(null);
        setAuthToken(null);
        setFirestoreLeads([]);
        setStudentLeads([]);
        setCrmOpen(false);
        return;
      }
      const [{ role, profile }, token] = await Promise.all([
        ensureUserProfileAndRole(user),
        getFreshIdToken(user),
      ]);
      setUserRole(role);
      setUserProfile(profile);
      setAuthToken(token);
    });
    return () => unsub();
  }, []);

  // Scoped Firestore Leads Subscription (only when signed in with verified email)
  useEffect(() => {
    if (!currentUser || !userRole || !currentUser.emailVerified) {
      setFirestoreLeads([]);
      setStudentLeads([]);
      return;
    }
    if (userRole === 'agent') {
      // Unapproved or agent accounts never get direct CRM lead subscription
      setFirestoreLeads([]);
      setStudentLeads([]);
      return;
    }
    const unsub = subscribeLeadsForUser(
      currentUser,
      userRole,
      (rows) => {
        if (isStaffRole(userRole)) {
          setFirestoreLeads(rows);
        } else {
          setStudentLeads(rows);
        }
      },
      () => undefined
    );
    return () => unsub();
  }, [currentUser, userRole]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  };

  const handleOpenAuthModal = (mode: AuthModalInitialMode) => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleJumpToEligibility = (field?: string) => {
    if (field) setPreselectedField(field);
    document.getElementById('eligibility-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleLeadIngested = (lead: LeadRecord) => {
    if (currentUser && currentUser.emailVerified && userRole !== 'agent') {
      void saveLeadToFirestore(
        {
          ...lead,
          recommended_universities: [],
          student_id: userProfile?.memberCode,
        },
        currentUser
      ).catch(() => undefined);
    }
    showToast(t('form.submittedTitle'));
  };

  const handleCountryChange = (country: StudyCountry) => {
    setSelectedCountry(country);
    setCityFilter('ALL');
    setLevelFilter('ALL');
    setShowAllUniversities(false);
  };

  const handleSelectCityUniversities = (city: string) => {
    setSelectedCountry('Malaysia');
    setCityFilter(city);
    setLevelFilter('ALL');
    setShowAllUniversities(true);
    document.getElementById('universities')?.scrollIntoView({ behavior: 'smooth' });
  };

  const countryUniversities = COUNTRY_DIRECTORY[selectedCountry] || [];

  const availableCities = useMemo(() => {
    return Array.from(
      new Set(countryUniversities.filter((u) => !u.isTodo).map((u) => u.city))
    ).sort((a, b) => a.localeCompare(b));
  }, [countryUniversities]);

  const filteredUniversities = useMemo(() => {
    return countryUniversities.filter((u) => {
      if (u.isTodo) {
        return cityFilter === 'ALL' && levelFilter === 'ALL';
      }
      const cityOk = cityFilter === 'ALL' || u.city === cityFilter;
      const levelOk = levelFilter === 'ALL' || u.levels.includes(levelFilter);
      return cityOk && levelOk;
    });
  }, [countryUniversities, cityFilter, levelFilter]);

  const displayedUniversities = useMemo(() => {
    if (showAllUniversities || cityFilter !== 'ALL' || levelFilter !== 'ALL') {
      return filteredUniversities;
    }
    // Show the 7 featured partners first by default
    return filteredUniversities.slice(0, 7);
  }, [filteredUniversities, showAllUniversities, cityFilter, levelFilter]);

  const processSteps =
    (t('process.steps', { returnObjects: true }) as Array<{
      num: string;
      title: string;
      desc: string;
    }>) || [];

  const checklistItems = (t('checklist.items', { returnObjects: true }) as string[]) || [];

  const budgetItems =
    (t('visa.budgetItems', { returnObjects: true }) as Array<{
      label: string;
      minUsd: number;
      maxUsd: number;
    }>) || [];

  const visaGuides =
    (t('visa.guides', { returnObjects: true }) as Array<{
      title: string;
      summary: string;
      isEmgs?: boolean;
    }>) || [];

  const stories =
    (t('stories.items', { returnObjects: true }) as Array<{
      name: string;
      detail: string;
      quote: string;
    }>) || [];

  const faqItems =
    (t('faq.items', { returnObjects: true }) as Array<{ q: string; a: string }>) || [];

  const toggleDocCheck = (idx: number) => {
    setCheckedDocIndexes((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  if (crmOpen && currentUser && isStaffRole(userRole)) {
    return (
      <CrmWorkspace
        firebaseUser={currentUser}
        userRole={userRole!}
        displayName={currentUser.displayName || currentUser.email || '4U Staff'}
        email={currentUser.email || ''}
        leads={firestoreLeads}
        firestoreConnected={Boolean(currentUser.emailVerified)}
        onFallbackUpdateLead={async (id, payload) => {
          const target = firestoreLeads.find((l) => l.id === id);
          if (target) {
            await updateLeadInFirestore(target, payload, currentUser);
          }
        }}
        onOpenAuthModal={() => handleOpenAuthModal('team')}
        onExitCrm={() => setCrmOpen(false)}
        onNotify={(msg) => showToast(msg)}
      />
    );
  }

  return (
    <div id="top" className="min-h-screen bg-white text-slate-900 flex flex-col">
      <HeaderBar
        logoUrl={LOGO_URL}
        currentLanguage={language}
        onSelectLanguage={handleSelectLanguage}
        onResetAutoLanguage={handleResetAutoLanguage}
        showAutoLangBanner={showAutoLangBanner}
        onDismissAutoLangBanner={() => setShowAutoLangBanner(false)}
        isAuthed={Boolean(currentUser)}
        userRole={userRole}
        onOpenAuthModal={handleOpenAuthModal}
        onOpenCrmWorkspace={() => setCrmOpen(true)}
        onJumpToEligibility={() => handleJumpToEligibility()}
      />

      {toast && (
        <div
          role="status"
          className="fixed top-20 end-4 z-50 px-4 py-2.5 rounded-lg bg-[#08388C] text-white text-xs font-semibold shadow-xl border border-blue-700 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      <main className="flex-1 overflow-x-clip">
        {/* Full-Bleed Cinematic Video Hero (Matches sleek centered mobile & desktop UX) */}
        <section className="relative w-full min-h-[88svh] sm:min-h-[86vh] max-h-[880px] flex flex-col justify-center overflow-hidden bg-slate-950 text-white pt-24 pb-24 sm:pb-16">
          {/* Background Poster + Full-Cover Looping YouTube Video */}
          <div className="absolute inset-0 overflow-hidden bg-slate-950">
            <img
              src={HERO_IMAGE}
              alt=""
              aria-hidden="true"
              className="w-full h-full object-cover opacity-65"
            />
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <iframe
                ref={ytIframeRef}
                id="hero-yt-player"
                src={heroYoutubeSrc}
                title="4U Education Malaysia Campus Background"
                aria-hidden="true"
                tabIndex={-1}
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={handleHeroIframeLoad}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[max(125%,210vh)] h-[max(125%,72vw)] max-w-none border-0 transition-opacity duration-700 ${
                  heroVideoLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>
            {/* Balanced dark cinematic scrim — clear video visibility + crisp text contrast */}
            <div className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/25 to-slate-950/70" />
          </div>

          <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-5">
            <div className="text-xs sm:text-sm font-bold tracking-wide text-[#FDBA74] drop-shadow-[0_1px_6px_rgba(0,0,0,0.6)]">
              {t('hero.badge')}
            </div>

            <h1 className="font-display font-extrabold text-3xl sm:text-5xl lg:text-[54px] leading-[1.12] tracking-tight text-white [text-wrap:balance] drop-shadow-[0_2px_18px_rgba(0,0,0,0.55)]">
              {t('hero.titleLine1')}{' '}
              <span className="text-[#FDBA74]">{t('hero.titleLine2')}</span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg text-slate-100/95 leading-relaxed max-w-2xl mx-auto drop-shadow-[0_1px_10px_rgba(0,0,0,0.55)]">
              {t('hero.subtitle')}
            </p>

            {/* Primary & Secondary CTAs (centered, easy thumb tap on mobile) */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleJumpToEligibility()}
                className="w-full sm:w-auto max-w-xs min-h-[48px] px-6 py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-orange-950/35 transition-colors whitespace-nowrap"
              >
                <span>{t('hero.ctaPrimary')}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180 shrink-0" />
              </button>
              <a
                href="#universities"
                className="w-full sm:w-auto max-w-xs min-h-[48px] px-6 py-3 rounded-xl bg-slate-950/55 hover:bg-slate-950/75 backdrop-blur-md border border-white/30 text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <span>{t('hero.ctaSecondary')}</span>
              </a>
            </div>

            {/* Compact Key Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5 pt-5 mt-2 border-t border-white/20 max-w-3xl mx-auto">
              <div>
                <div className="font-mono-nums text-xl sm:text-2xl font-extrabold text-white drop-shadow-xs">
                  {PARTNER_UNIVERSITIES_COUNT}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-200">{t('hero.stat1Label')}</div>
              </div>
              <div>
                <div className="font-mono-nums text-xl sm:text-2xl font-extrabold text-white drop-shadow-xs">
                  {PROGRAM_CATALOG.length}+
                </div>
                <div className="text-[11px] sm:text-xs text-slate-200">{t('hero.stat2Label')}</div>
              </div>
              <div>
                <div className="text-sm sm:text-base font-bold text-[#FDBA74] mt-1">
                  {t('hero.stat3Value')}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-200">{t('hero.stat3Label')}</div>
              </div>
              <div>
                <div className="text-sm sm:text-base font-bold text-white mt-1">
                  {t('hero.stat4Value')}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-200">{t('hero.stat4Label')}</div>
              </div>
            </div>
          </div>

          {/* Floating Circular Play/Pause Control (bottom-start, matching reference) */}
          <button
            type="button"
            onClick={handleToggleHeroVideo}
            aria-label={heroVideoPaused ? 'Play background video' : 'Pause background video'}
            title={heroVideoPaused ? 'Play video' : 'Pause video'}
            className="absolute bottom-5 start-4 sm:bottom-6 sm:start-6 z-20 w-11 h-11 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center transition-transform active:scale-95"
          >
            {heroVideoPaused ? (
              <Play className="w-4 h-4 fill-slate-900 ms-0.5" />
            ) : (
              <Pause className="w-4 h-4" />
            )}
          </button>
        </section>

        {/* Dedicated Study Eligibility Assessment Section */}
        <section
          id="eligibility-form"
          className="scroll-mt-20 py-10 sm:py-12 bg-white border-b border-slate-200"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
            <div className="lg:col-span-5 space-y-4">
              <div className="text-xs font-semibold text-[#F97316]">
                {t('hero.badge')}
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C] tracking-tight">
                {t('form.heading')}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t('form.subheading')}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                {t('form.counselorFollowup')}
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <a
                  href={WHATSAPP_COUNSELOR_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 text-[#FDBA74]" />
                  <span>{t('footer.whatsappCta')}</span>
                </a>
                <span className="text-xs text-slate-500">
                  {t('footer.malaysiaOffice')}
                </span>
              </div>
            </div>

            <div className="lg:col-span-7">
              <EligibilityForm
                language={language}
                preselectedField={preselectedField}
                selectedCountry={selectedCountry}
                authToken={authToken}
                studentMemberCode={userProfile?.memberCode}
                onLeadIngested={handleLeadIngested}
              />
            </div>
          </div>
        </section>

        {/* Country-Tabbed Partner University Directory */}
        <section id="universities" className="py-10 bg-[#F8FAFC] border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-1">
                <div className="text-xs font-semibold text-[#F97316]">
                  {t('universities.eyebrow')}
                </div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C] tracking-tight">
                  {t('universities.title')}
                </h2>
                <p className="text-sm text-slate-600">{t('universities.subtitle')}</p>
              </div>

              {/* Country Tabs: Malaysia | Turkey | Cyprus */}
              <div
                role="tablist"
                aria-label={t('universities.title')}
                className="flex flex-wrap p-1 rounded-xl bg-white border border-slate-200 gap-1 self-start lg:self-auto"
              >
                {SUPPORTED_COUNTRIES.map((country) => {
                  const active = selectedCountry === country;
                  return (
                    <button
                      key={country}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleCountryChange(country)}
                      className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#08388C] text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span>{t(`countries.${country}`)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {countryUniversities.length === 0 ? (
              /* Empty State for Countries without verified listings yet (Turkey, Cyprus) */
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-2xl mx-auto space-y-3">
                <GraduationCap className="w-8 h-8 text-[#1D4ED8] mx-auto" />
                <h3 className="font-display font-bold text-lg text-[#08388C]">
                  {t('universities.emptyCountryTitle')}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t('universities.emptyCountryBody', {
                    country: t(`countries.${selectedCountry}`),
                  })}
                </p>
                <div className="pt-1 flex flex-wrap justify-center gap-2.5">
                  <a
                    href={WHATSAPP_COUNSELOR_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t('universities.talkToCounselor')}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleJumpToEligibility(t(`countries.${selectedCountry}`))}
                    className="min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 hover:border-[#1D4ED8] text-[#08388C] text-xs font-bold transition-colors"
                  >
                    {t('nav.checkEligibility')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* City & Study Level Filters inside active country */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-medium text-slate-500">
                    {t('currency.ratesUpdated', { date: updatedAt })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label={t('universities.allCities')}
                      value={cityFilter}
                      onChange={(e) => setCityFilter(e.target.value)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                    >
                      <option value="ALL">{t('universities.allCities')}</option>
                      {availableCities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={t('universities.allLevels')}
                      value={levelFilter}
                      onChange={(e) => setLevelFilter(e.target.value as 'ALL' | DegreeLevel)}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                    >
                      <option value="ALL">{t('universities.allLevels')}</option>
                      <option value="Foundation">Foundation</option>
                      <option value="Diploma">Diploma</option>
                      <option value="Bachelor">Bachelor</option>
                      <option value="Master">Master</option>
                      <option value="PhD">PhD</option>
                    </select>
                  </div>
                </div>

                {/* University Cards Grid (Featured 7 First) */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {displayedUniversities.map((uni) => {
                    if (uni.isTodo) {
                      return (
                        <article
                          key={uni.id}
                          className="rounded-xl border border-dashed border-amber-400 bg-amber-50/60 p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-800">
                              <span>{t('universities.featuredLabel')}</span>
                              <span>TODO</span>
                            </div>
                            <h3 className="font-display font-bold text-base text-[#08388C]">
                              {uni.name}
                            </h3>
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {t('universities.todoBody')}
                            </p>
                          </div>
                          <a
                            href={WHATSAPP_COUNSELOR_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-white border border-amber-300 hover:border-[#F97316] text-[#08388C] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-[#F97316]" />
                            <span>{t('universities.talkToCounselor')}</span>
                          </a>
                        </article>
                      );
                    }

                    const estimatedTuitionBand = formatBand(
                      uni.tuitionMinUsd,
                      uni.tuitionMaxUsd,
                      'annual'
                    );

                    return (
                      <article
                        key={uni.id}
                        className="neon-hover-light rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between shadow-xs"
                      >
                        <div>
                          <div className="relative h-36 bg-slate-900 overflow-hidden">
                            <img
                              src={uni.image}
                              alt={uni.name}
                              loading="lazy"
                              className="w-full h-full object-cover opacity-85"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
                            <div className="absolute top-2.5 end-2.5 px-2 py-0.5 rounded bg-[#08388C]/90 text-white text-[11px] font-semibold font-mono-nums">
                              {t('universities.programsCount', {
                                count: uni.availableProgramsCount,
                              })}
                            </div>
                            <div className="absolute bottom-2.5 start-3 end-3">
                              <div className="text-[11px] text-blue-200 flex items-center gap-1">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span>{uni.city}</span>
                              </div>
                              <h3 className="font-display font-bold text-base text-white leading-snug">
                                {uni.name}
                              </h3>
                            </div>
                          </div>

                          <div className="p-4 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                              <span className="font-medium truncate">{uni.ranking}</span>
                              {uni.englishRequirement === 'IELTS Equivalent' && (
                                <span className="font-bold text-[#1D4ED8] whitespace-nowrap">
                                  {t('universities.ieltsEquivalent')}
                                </span>
                              )}
                              {uni.englishRequirement === 'IELTS Required' && (
                                <span className="font-semibold text-slate-600 whitespace-nowrap">
                                  {t('universities.ieltsRequired')}
                                </span>
                              )}
                            </div>

                            <div className="py-2 border-y border-slate-100 space-y-0.5">
                              <div className="text-[11px] text-slate-500">
                                {t('currency.estimatedAnnualTuition')}
                              </div>
                              <div className="font-mono-nums text-sm font-bold text-[#08388C]">
                                {estimatedTuitionBand} {t('currency.perYear')}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {t('currency.estimatedNote')}
                              </div>
                            </div>

                            <div className="text-xs font-semibold text-[#EA580C]">
                              {t('universities.scholarshipNote')}
                            </div>

                            <div className="text-[11px] text-slate-500">
                              {uni.levels.join(' · ')}
                            </div>
                          </div>
                        </div>

                        <div className="px-4 pb-4">
                          <button
                            type="button"
                            onClick={() => setSelectedUniversity(uni)}
                            className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#EFF6FF] hover:bg-[#08388C] text-[#08388C] hover:text-white text-xs font-bold transition-colors"
                          >
                            {t('universities.viewPrograms')}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Toggle remaining listed universities (number-free label) */}
                {cityFilter === 'ALL' &&
                  levelFilter === 'ALL' &&
                  filteredUniversities.length > 7 && (
                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAllUniversities((v) => !v)}
                        className="min-h-[44px] px-5 py-2 rounded-lg border border-blue-200 bg-white hover:bg-[#EFF6FF] text-[#08388C] text-xs font-bold transition-colors"
                      >
                        {showAllUniversities
                          ? t('universities.showFeatured')
                          : t('universities.showAll')}
                      </button>
                    </div>
                  )}

                {/* UNITAR Scholarship Highlight Card (No percentages or amounts, TODO-CONTENT) */}
                {selectedCountry === 'Malaysia' && (
                  <div className="rounded-xl bg-[#08388C] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-blue-800">
                    <div className="space-y-1.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#FDBA74]">
                        <Award className="w-4 h-4 shrink-0" />
                        <span>{t('unitarHighlight.eyebrow')}</span>
                        <span className="text-[11px] font-medium text-blue-200">
                          · {t('unitarHighlight.todoTag')}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-lg sm:text-xl">
                        {t('unitarHighlight.title')}
                      </h3>
                      <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
                        {t('unitarHighlight.body')}
                      </p>
                    </div>
                    <a
                      href={`${WHATSAPP_COUNSELOR_URL}?text=${encodeURIComponent(
                        'Hello 4U Education! Please share current international student scholarship details for UNITAR.'
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>{t('unitarHighlight.cta')}</span>
                    </a>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Interactive Explore Malaysia 3D Globe & Flight Route Map */}
        <ExploreMalaysiaMap
          language={language}
          onSelectCityUniversities={handleSelectCityUniversities}
        />

        {/* Our Services Showcase with Neon Hover Glow */}
        <ServicesShowcase
          onSelectServiceInquiry={(topic) => handleJumpToEligibility(topic)}
        />

        {/* Cost Band Estimator, Program Filter & EMGS Steps */}
        <InteractiveToolsSection onApplyWithField={(field) => handleJumpToEligibility(field)} />

        {/* Structured Process + Interactive Document Checklist (Compact Two-Column Band) */}
        <section id="checklist" className="py-10 bg-[#F8FAFC] border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Process */}
            <div className="lg:col-span-6 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#F97316]">{t('process.eyebrow')}</div>
                <h2 className="font-display font-bold text-2xl text-[#08388C] tracking-tight">
                  {t('process.title')}
                </h2>
                <p className="text-sm text-slate-600">{t('process.subtitle')}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {processSteps.map((s) => (
                  <div
                    key={s.num}
                    className="neon-hover-light p-4 rounded-xl bg-white border border-slate-200 space-y-1"
                  >
                    <div className="font-mono-nums text-xs font-extrabold text-[#F97316]">
                      {s.num}
                    </div>
                    <h3 className="font-display font-bold text-sm text-[#08388C]">{s.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Checklist */}
            <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#F97316] flex items-center gap-1.5">
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>{t('checklist.eyebrow')}</span>
                  </div>
                  <h2 className="font-display font-bold text-xl text-[#08388C] mt-0.5">
                    {t('checklist.title')}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{t('checklist.subtitle')}</p>
                </div>
                <span className="text-xs font-mono-nums font-bold text-[#1D4ED8] whitespace-nowrap shrink-0">
                  {t('checklist.readyCount', {
                    done: checkedDocIndexes.length,
                    total: checklistItems.length,
                  })}
                </span>
              </div>

              <div className="space-y-2">
                {checklistItems.map((item, idx) => {
                  const checked = checkedDocIndexes.includes(idx);
                  return (
                    <label
                      key={item}
                      className={`min-h-[42px] flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors text-xs ${
                        checked
                          ? 'bg-[#EFF6FF] border-blue-200 text-[#08388C]'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDocCheck(idx)}
                        className="mt-0.5 w-4 h-4 accent-[#08388C] shrink-0"
                      />
                      <span className="leading-relaxed">{item}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <span className="text-slate-600">{t('checklist.counselorVerify')}</span>
                <button
                  type="button"
                  onClick={() => setCheckedDocIndexes([])}
                  className="font-semibold text-[#1D4ED8] hover:underline whitespace-nowrap"
                >
                  {t('checklist.reset')}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Essential Malaysia Visa Guides & Realistic Monthly Budget in Malaysia */}
        <section id="visa-guides" className="py-10 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#F97316]">{t('visa.eyebrow')}</div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C] tracking-tight">
                  {t('visa.title')}
                </h2>
                <p className="text-sm text-slate-600">{t('visa.subtitle')}</p>
              </div>
              <a
                href={EMGS_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
              >
                <span>{t('visa.emgsCta')}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Visa Guide Cards */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {visaGuides.map((guide) => (
                  <div
                    key={guide.title}
                    className="neon-hover-light p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <ShieldCheck className="w-5 h-5 text-[#1D4ED8]" />
                      <h3 className="font-display font-bold text-sm text-[#08388C] leading-snug">
                        {guide.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{guide.summary}</p>
                    </div>
                    {guide.isEmgs && (
                      <a
                        href={EMGS_PORTAL_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-bold text-[#1D4ED8] hover:text-[#F97316] inline-flex items-center gap-1"
                      >
                        <span>{t('visa.emgsCta')}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                  </div>
                ))}
              </div>

              {/* Realistic Monthly Budget in Malaysia (Selected Currency Bands) */}
              <div className="lg:col-span-5 p-5 rounded-xl bg-[#EFF6FF] border border-blue-200 space-y-3">
                <div>
                  <h3 className="font-display font-bold text-base text-[#08388C]">
                    {t('visa.budgetTitle')}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">{t('visa.budgetSubtitle')}</p>
                </div>

                <div className="space-y-2">
                  {budgetItems.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-3 py-1.5 border-b border-blue-100 last:border-b-0 text-xs"
                    >
                      <span className="text-slate-700 font-medium">{item.label}</span>
                      <span className="font-mono-nums font-bold text-[#08388C] whitespace-nowrap">
                        {formatBand(item.minUsd, item.maxUsd, 'monthly')} {t('currency.perMonth')}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="text-[11px] text-slate-600 flex items-center gap-1.5 pt-1">
                  <Info className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                  <span>{t('currency.estimatedNote')}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Student Experiences & FAQ (Compact Two-Column Band) */}
        <section className="py-10 bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Student Reviews — Neon One-by-One Showcase */}
            <div className="lg:col-span-6 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#F97316]">{t('stories.eyebrow')}</div>
                <h2 className="font-display font-bold text-2xl text-[#08388C] tracking-tight">
                  {t('stories.title')}
                </h2>
                <p className="text-sm text-slate-600">{t('stories.subtitle')}</p>
              </div>
              <StudentReviewCarousel reviews={stories} />
            </div>

            {/* FAQ */}
            <div className="lg:col-span-6 space-y-3.5">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[#F97316]">{t('faq.eyebrow')}</div>
                <h2 className="font-display font-bold text-2xl text-[#08388C] tracking-tight">
                  {t('faq.title')}
                </h2>
                <p className="text-sm text-slate-600">{t('faq.subtitle')}</p>
              </div>
              <div className="space-y-2">
                {faqItems.map((faq, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div
                      key={faq.q}
                      className="rounded-xl bg-white border border-slate-200 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                        aria-expanded={open}
                        className="w-full min-h-[46px] px-4 py-3 text-start flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-[#08388C]"
                      >
                        <span>{faq.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                            open ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {open && (
                        <div className="px-4 pb-3.5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5">
                          {faq.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Compact Single-Row Footer (extra bottom space on mobile for quick-nav bar) */}
      <footer className="bg-[#08388C] text-blue-100 border-t border-blue-900 pt-5 pb-20 lg:pb-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={LOGO_URL}
              alt="4U Education"
              className="h-8 w-auto object-contain bg-white rounded-md p-1 shrink-0"
            />
            <div>
              <div className="font-display font-bold text-sm text-white">4U Education</div>
              <div className="text-[11px] text-blue-200">{t('footer.tagline')}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-blue-100">
            <span>{t('footer.malaysiaOffice')}</span>
            <span className="hidden sm:inline text-blue-400">·</span>
            <span>{t('footer.bangladeshOffice')}</span>
            <span className="hidden sm:inline text-blue-400">·</span>
            <a href="mailto:4ueducationbd@gmail.com" className="hover:text-white underline-offset-2 hover:underline">
              {t('footer.emailLabel')}
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <a
              href={WHATSAPP_COUNSELOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{t('footer.whatsappCta')}</span>
            </a>
            <button
              type="button"
              onClick={() => handleOpenAuthModal('team')}
              className="text-[11px] text-blue-200 hover:text-white underline-offset-2 hover:underline py-1"
            >
              {t('footer.teamLogin')}
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-3 pt-3 border-t border-white/10 text-[11px] text-blue-300 flex flex-wrap items-center justify-between gap-2">
          <span>{t('footer.rights', { year: new Date().getFullYear() })}</span>
          <span>{t('currency.ratesUpdated', { date: updatedAt })}</span>
        </div>
      </footer>

      {/* Mobile Floating Bottom Quick-Nav Bar (pairs cleanly beside Chat button like reference UX) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-3 start-2.5 end-[96px] z-40 rounded-xl bg-[#08388C]/95 backdrop-blur-md border border-blue-500/40 shadow-xl px-1 py-1 grid grid-cols-4 gap-0.5 text-white"
      >
        <button
          type="button"
          onClick={() => handleJumpToEligibility()}
          className="min-h-[38px] px-1 rounded-lg hover:bg-white/10 inline-flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap overflow-hidden"
        >
          <ClipboardCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
          <span className="truncate">{t('nav.apply')}</span>
        </button>
        <a
          href="#interactive-tools"
          className="min-h-[38px] px-1 rounded-lg hover:bg-white/10 inline-flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap overflow-hidden"
        >
          <Calculator className="w-3.5 h-3.5 text-[#FDBA74] shrink-0" />
          <span className="truncate">{t('nav.tools')}</span>
        </a>
        <a
          href="#universities"
          className="min-h-[38px] px-1 rounded-lg hover:bg-white/10 inline-flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap overflow-hidden"
        >
          <Building2 className="w-3.5 h-3.5 text-blue-200 shrink-0" />
          <span className="truncate">{t('nav.universities')}</span>
        </a>
        <button
          type="button"
          onClick={() =>
            currentUser && isStaffRole(userRole)
              ? setCrmOpen(true)
              : handleOpenAuthModal(userRole === 'agent' ? 'agent' : 'student')
          }
          className="min-h-[38px] px-1 rounded-lg hover:bg-white/10 inline-flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap overflow-hidden"
        >
          <LogIn className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
          <span className="truncate">
            {currentUser && isStaffRole(userRole) ? 'CRM' : t('nav.login')}
          </span>
        </button>
      </nav>

      {/* University Detail Modal */}
      {selectedUniversity && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedUniversity.name}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
            <div className="bg-[#08388C] text-white px-5 py-4 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] text-blue-200">
                  {selectedUniversity.city} · {t(`countries.${selectedUniversity.country}`)}
                </div>
                <h3 className="font-display font-bold text-lg leading-snug">
                  {selectedUniversity.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUniversity(null)}
                aria-label={t('universities.close')}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-white/10 text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-2 gap-3 bg-[#F8FAFC] p-3.5 rounded-lg border border-slate-200">
                <div>
                  <div className="text-slate-500">{t('currency.estimatedAnnualTuition')}</div>
                  <div className="font-mono-nums font-bold text-sm text-[#08388C] mt-0.5">
                    {formatBand(
                      selectedUniversity.tuitionMinUsd,
                      selectedUniversity.tuitionMaxUsd,
                      'annual'
                    )}{' '}
                    {t('currency.perYear')}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {t('currency.estimatedNote')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t('universities.modalIntake')}</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {selectedUniversity.intakeMonths}
                  </div>
                  {selectedUniversity.englishRequirement && (
                    <div className="font-bold text-[#1D4ED8] mt-1">
                      {selectedUniversity.englishRequirement === 'IELTS Equivalent'
                        ? t('universities.ieltsEquivalent')
                        : t('universities.ieltsRequired')}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-xs font-semibold text-[#EA580C]">
                {t('universities.scholarshipNote')}
              </div>

              {selectedUniversity.programs.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-900 mb-1.5">
                    {t('universities.modalPrograms')}
                  </h4>
                  <ul className="space-y-1.5">
                    {selectedUniversity.programs.map((p) => (
                      <li key={p} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0 mt-0.5" />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {selectedUniversity.highlightsEn.length > 0 && (
                <div>
                  <h4 className="font-bold text-slate-900 mb-1.5">
                    {t('universities.modalHighlights')}
                  </h4>
                  <ul className="space-y-1.5">
                    {(language === 'bn' && selectedUniversity.highlightsBn.length > 0
                      ? selectedUniversity.highlightsBn
                      : selectedUniversity.highlightsEn
                    ).map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#F97316] shrink-0 mt-0.5" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  const uniName = selectedUniversity.name;
                  setSelectedUniversity(null);
                  handleJumpToEligibility(uniName);
                }}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold transition-colors"
              >
                {t('universities.modalApply')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal (Student | Agent public tabs, or quiet Team login from footer) */}
      {authModalOpen && (
        <AuthModal
          initialMode={authModalMode}
          firebaseUser={currentUser}
          userRole={userRole}
          userProfile={userProfile}
          studentLeads={studentLeads}
          onClose={() => setAuthModalOpen(false)}
          onFirebaseAuthSuccess={(_, label) => {
            if (label) showToast(label);
          }}
          onSignOutAll={() => {
            setCurrentUser(null);
            setUserRole(null);
            setUserProfile(null);
            setAuthToken(null);
            setCrmOpen(false);
          }}
          onOpenCrmWorkspace={() => setCrmOpen(true)}
        />
      )}

      {/* Non-recommending Admissions Helper Chat */}
      <AiAssistantWidget language={language} authToken={authToken} />
    </div>
  );
}
