import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Globe,
  MapPin,
  MessageCircle,
  Menu,
  X,
  ArrowRight,
  GraduationCap,
  FileCheck2,
  Database,
  Layers,
  Pause,
  Play,
  Building2,
  BookOpen,
  ClipboardCheck,
  ShieldCheck,
  FileEdit,
  LogIn,
  UserCheck,
  Calculator,
  Search,
  ExternalLink,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { TRANSLATIONS } from './data/i18n';
import {
  UNIVERSITIES,
  EXTENDED_PARTNER_DIRECTORY,
  TOTAL_PARTNER_UNIVERSITIES,
  HERO_IMAGE,
  COUNSELING_IMAGE,
  GRADUATION_IMAGE,
} from './data/universities';
import { EligibilityForm } from './components/EligibilityForm';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { BackendAndPipelineModal } from './components/BackendAndPipelineModal';
import { AuthModal } from './components/AuthModal';
import { CrmWorkspace } from './components/CrmWorkspace';
import { SpotlightCard } from './components/SpotlightCard';
import { InteractiveToolsSection } from './components/InteractiveToolsSection';
import {
  auth,
  getFreshIdToken,
  getUserRoleFromClaims,
  isStaffRole,
} from './lib/firebase';
import {
  saveLeadToFirestore,
  subscribeLeadsForUser,
} from './lib/crmStore';
import type {
  AuthSessionUser,
  DegreeLevel,
  Language,
  LeadRecord,
  LeadStage,
  LeadStatus,
  University,
  UserRole,
} from './types/admissions';

const LOGO_URL = '/assets/aistudio/4ueducationlogoa_9a76d6ba.png';
const HERO_YOUTUBE_ID = '4xylp2YaR28';

interface YouTubePlayerInstance {
  mute: () => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          playerVars?: Record<string, number | string>;
          events?: {
            onReady?: (event: { target: YouTubePlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YouTubePlayerInstance }) => void;
          };
        }
      ) => YouTubePlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export default function App() {
  const [language, setLanguage] = useState<Language>('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // University Finder State
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<'ALL' | DegreeLevel>('ALL');
  const [selectedUniversity, setSelectedUniversity] = useState<University | null>(null);
  const [preselectedField, setPreselectedField] = useState<string>('Computer Science & AI');

  // Document Checklist Interactive State
  const [checkedDocs, setCheckedDocs] = useState<string[]>(['passport']);

  // FAQ Accordion State
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  // Live Leads & Pipeline Modal State
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [latestSheetRow, setLatestSheetRow] = useState<Record<string, unknown> | null>(null);
  const [modalTab, setModalTab] = useState<
    'pipeline' | 'whatsapp' | 'apis' | 'supabase' | 'firebase' | 'sheets' | null
  >(null);

  // Hero YouTube Background Video (First 16s Loop)
  const ytContainerRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YouTubePlayerInstance | null>(null);
  const [heroVideoReady, setHeroVideoReady] = useState(false);
  const [heroVideoPaused, setHeroVideoPaused] = useState(false);

  // Toast State
  const [toast, setToast] = useState<string | null>(null);

  // Auth State (Firebase ID token / server portal Bearer token held strictly in memory; zero direct Firestore reads/writes)
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [portalUser, setPortalUser] = useState<AuthSessionUser | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [studentLeads, setStudentLeads] = useState<LeadRecord[]>([]);
  const [firestoreLeads, setFirestoreLeads] = useState<LeadRecord[]>([]);
  const [firestoreLive, setFirestoreLive] = useState(false);
  const [crmOpen, setCrmOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [showAllUniversities, setShowAllUniversities] = useState(false);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [partnerCountry, setPartnerCountry] = useState<'ALL' | 'Malaysia' | 'Turkey' | 'Northern Cyprus'>('ALL');

  // Global Mouse & Mobile Touch Interaction State (Zero React re-render lag via refs)
  const [scrollProgress, setScrollProgress] = useState(0);
  const [heroPointer, setHeroPointer] = useState({ x: 50, y: 50, active: false });
  const auraRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const rippleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let player: YouTubePlayerInstance | null = null;
    let loopTimer: number | undefined;
    let disposed = false;

    const initPlayer = () => {
      if (disposed || !ytContainerRef.current || !window.YT?.Player) return;
      player = new window.YT.Player(ytContainerRef.current, {
        videoId: HERO_YOUTUBE_ID,
        playerVars: {
          autoplay: 1,
          mute: 1,
          playsinline: 1,
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          start: 0,
          iv_load_policy: 3,
          fs: 0,
        },
        events: {
          onReady: (event) => {
            if (disposed) return;
            ytPlayerRef.current = event.target;
            event.target.mute();
            event.target.playVideo();
            setHeroVideoReady(true);
            loopTimer = window.setInterval(() => {
              if (typeof event.target.getCurrentTime === 'function' && event.target.getCurrentTime() >= 16) {
                event.target.seekTo(0, true);
              }
            }, 250);
          },
          onStateChange: (event) => {
            if (event.data === 0) {
              event.target.seekTo(0, true);
              event.target.playVideo();
            }
          },
        },
      });
    };

    if (window.YT?.Player) {
      initPlayer();
    } else {
      const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      const prevCallback = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prevCallback?.();
        initPlayer();
      };
      if (!existingScript) {
        const tag = document.createElement('script');
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.async = true;
        document.head.appendChild(tag);
      }
    }

    return () => {
      disposed = true;
      if (loopTimer !== undefined) window.clearInterval(loopTimer);
      try {
        player?.destroy();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const t = TRANSLATIONS[language];
  const isBn = language === 'bn';

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    const handleScroll = () => {
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollable > 0) {
        setScrollProgress(Math.min(1, Math.max(0, window.scrollY / scrollable)));
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Whole-website GPU mouse-tracking AND mobile touch spotlight + tap ripple
  useEffect(() => {
    const auraEl = auraRef.current;
    const ringEl = ringRef.current;
    const rippleEl = rippleRef.current;
    if (!auraEl || !ringEl || !rippleEl) return;

    let rafId = 0;
    let fadeTimer = 0;
    let latestX = -200;
    let latestY = -200;
    let isTouch = false;

    const commitPointer = () => {
      rafId = 0;
      auraEl.style.setProperty('--mx', `${latestX}px`);
      auraEl.style.setProperty('--my', `${latestY}px`);
      auraEl.style.opacity = '1';
      if (!isTouch) {
        ringEl.style.setProperty('--mx', `${latestX}px`);
        ringEl.style.setProperty('--my', `${latestY}px`);
        ringEl.style.opacity = '1';
      } else {
        ringEl.style.opacity = '0';
      }
    };

    const spawnRipple = (x: number, y: number) => {
      rippleEl.style.setProperty('--tx', `${x}px`);
      rippleEl.style.setProperty('--ty', `${y}px`);
      rippleEl.classList.remove('is-active');
      void rippleEl.offsetWidth;
      rippleEl.classList.add('is-active');
    };

    const scheduleTouchFade = () => {
      if (fadeTimer) window.clearTimeout(fadeTimer);
      fadeTimer = window.setTimeout(() => {
        auraEl.style.opacity = '0';
      }, 650);
    };

    const onPointerMove = (e: PointerEvent) => {
      isTouch = e.pointerType === 'touch';
      latestX = e.clientX;
      latestY = e.clientY;
      if (!rafId) rafId = window.requestAnimationFrame(commitPointer);
      if (isTouch) scheduleTouchFade();
    };

    const onPointerDown = (e: PointerEvent) => {
      isTouch = e.pointerType === 'touch';
      latestX = e.clientX;
      latestY = e.clientY;
      if (fadeTimer) window.clearTimeout(fadeTimer);
      if (!rafId) rafId = window.requestAnimationFrame(commitPointer);
      spawnRipple(e.clientX, e.clientY);
      if (isTouch) scheduleTouchFade();
    };

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      isTouch = true;
      latestX = touch.clientX;
      latestY = touch.clientY;
      if (fadeTimer) window.clearTimeout(fadeTimer);
      if (!rafId) rafId = window.requestAnimationFrame(commitPointer);
      spawnRipple(touch.clientX, touch.clientY);
    };

    const onTouchMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch) return;
      isTouch = true;
      latestX = touch.clientX;
      latestY = touch.clientY;
      if (!rafId) rafId = window.requestAnimationFrame(commitPointer);
    };

    const onTouchEnd = () => {
      scheduleTouchFade();
    };

    const onPointerLeave = () => {
      auraEl.style.opacity = '0';
      ringEl.style.opacity = '0';
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (fadeTimer) window.clearTimeout(fadeTimer);
    };
  }, []);

  const portalUserRef = useRef<AuthSessionUser | null>(null);
  portalUserRef.current = portalUser;

  const fetchStudentLeads = async (token: string | null) => {
    if (!token) {
      setStudentLeads([]);
      return;
    }
    try {
      const res = await fetch('/api/portal/student/leads', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.leads)) {
        setStudentLeads(data.leads);
      }
    } catch {
      // Ignore transient fetch errors
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const [token, role] = await Promise.all([
          getFreshIdToken(user),
          getUserRoleFromClaims(user),
        ]);
        portalUserRef.current = null;
        setPortalUser(null);
        setAuthToken(token);
        setUserRole(role ?? 'student');
        await fetchStudentLeads(token);
      } else if (!portalUserRef.current) {
        setAuthToken(null);
        setUserRole(null);
        setStudentLeads([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    fetch('/api/v1/leads')
      .then((res) => res.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.leads)) {
          setLeads(data.leads);
        }
      })
      .catch(() => {
        // Silent fallback if server not yet ready
      });
  }, []);

  const isAuthed = Boolean(portalUser || currentUser);
  const activeRole = portalUser?.role ?? userRole ?? (currentUser ? 'student' : null);
  const isStaff = isStaffRole(activeRole);
  const authedDisplayName =
    portalUser?.displayName ||
    currentUser?.displayName ||
    portalUser?.email?.split('@')[0] ||
    currentUser?.email?.split('@')[0] ||
    'PORTAL';
  const authedFirstName = authedDisplayName.split(' ')[0].toUpperCase();

  // Live Firestore Subscription (Free Starter Tier Client SDK + RBAC Security Rules)
  useEffect(() => {
    if (!authReady || !currentUser || !currentUser.emailVerified || !activeRole) {
      setFirestoreLive(false);
      setFirestoreLeads([]);
      return;
    }

    setFirestoreLive(true);
    const unsub = subscribeLeadsForUser(
      currentUser,
      activeRole,
      (rows) => {
        if (isStaffRole(activeRole)) {
          setFirestoreLeads(rows);
        } else {
          setStudentLeads(rows);
        }
      },
      () => {
        setFirestoreLive(false);
      }
    );
    return () => unsub();
  }, [authReady, currentUser, activeRole]);

  const handleLeadIngested = (lead: LeadRecord, sheetRow: Record<string, unknown>) => {
    setLeads((prev) => {
      const exists = prev.some((l) => l.id === lead.id);
      return exists ? prev.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...prev];
    });
    if (currentUser && currentUser.emailVerified) {
      void saveLeadToFirestore(
        {
          ...lead,
          ownerUid: currentUser.uid,
          owner_email: currentUser.email || lead.owner_email,
          assignedTo: 'unassigned',
        },
        currentUser
      ).catch((err) => console.warn('Firestore lead sync warning:', err));
    }
    if (isAuthed) {
      setStudentLeads((prev) => {
        const exists = prev.some((l) => l.id === lead.id);
        return exists ? prev.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...prev];
      });
    }
    setLatestSheetRow(sheetRow);

    showToast(
      language === 'bn'
        ? `${lead.full_name} — আপনার প্রোফাইল "New Application" পাইপলাইনে সেভ হয়েছে (${lead.score}/100)`
        : `Lead synced to New Application pipeline & Firestore (${lead.score}/100)`
    );
  };

  const handleUpdateLeadPipeline = async (
    id: string,
    payload: { lead_stage?: LeadStage; lead_status?: LeadStatus; lost_reason?: string }
  ) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch(`/api/v1/leads/${id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setLeads((prev) => prev.map((l) => (l.id === id ? data.lead : l)));
      setLatestSheetRow(data.googleSheetRow);
      showToast(`Updated ${data.lead.full_name}: ${data.lead.lead_stage} · ${data.lead.lead_status}`);
    }
  };

  const filteredUniversities = useMemo(() => {
    return UNIVERSITIES.filter((u) => {
      const cityMatch = cityFilter === 'ALL' || u.city === cityFilter;
      const levelMatch = levelFilter === 'ALL' || u.levels.includes(levelFilter);
      return cityMatch && levelMatch;
    });
  }, [cityFilter, levelFilter]);

  const displayedUniversities = useMemo(() => {
    if (showAllUniversities || cityFilter !== 'ALL' || levelFilter !== 'ALL') {
      return filteredUniversities;
    }
    return filteredUniversities.slice(0, 6);
  }, [filteredUniversities, showAllUniversities, cityFilter, levelFilter]);

  const filteredExtendedPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    return EXTENDED_PARTNER_DIRECTORY.filter((item) => {
      const countryMatch = partnerCountry === 'ALL' || item.country === partnerCountry;
      const queryMatch =
        !q || item.name.toLowerCase().includes(q) || item.city.toLowerCase().includes(q) || item.country.toLowerCase().includes(q);
      return countryMatch && queryMatch;
    });
  }, [partnerSearch, partnerCountry]);

  const toggleDoc = (id: string) => {
    setCheckedDocs((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const scrollToFormWithField = (fieldName?: string) => {
    if (fieldName) setPreselectedField(fieldName);
    setSelectedUniversity(null);
    document.getElementById('eligibility-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const toggleHeroVideo = () => {
    const p = ytPlayerRef.current;
    if (!p) return;
    if (heroVideoPaused) {
      p.playVideo();
      setHeroVideoPaused(false);
    } else {
      p.pauseVideo();
      setHeroVideoPaused(true);
    }
  };

  if (crmOpen && isStaff && activeRole) {
    return (
      <>
        <CrmWorkspace
          firebaseUser={currentUser}
          userRole={activeRole}
          displayName={authedDisplayName}
          email={portalUser?.email || currentUser?.email || ''}
          leads={firestoreLive ? firestoreLeads : leads}
          firestoreConnected={firestoreLive}
          onFallbackUpdateLead={handleUpdateLeadPipeline}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onExitCrm={() => setCrmOpen(false)}
          onNotify={showToast}
        />
        {authModalOpen && (
          <AuthModal
            language={language}
            firebaseUser={currentUser}
            portalUser={portalUser}
            userRole={activeRole}
            authToken={authToken}
            studentLeads={studentLeads}
            onClose={() => setAuthModalOpen(false)}
            onFirebaseAuthSuccess={async (user, msg) => {
              setPortalUser(null);
              setCurrentUser(user);
              const [token, role] = await Promise.all([
                getFreshIdToken(user),
                getUserRoleFromClaims(user),
              ]);
              setAuthToken(token);
              setUserRole(role ?? 'student');
              showToast(msg);
            }}
            onPortalAuthSuccess={async (user, token, msg) => {
              setCurrentUser(null);
              setPortalUser(user);
              setAuthToken(token);
              setUserRole(user.role);
              await fetchStudentLeads(token);
              showToast(msg);
            }}
            onSignOutAll={() => {
              setPortalUser(null);
              setAuthToken(null);
              setUserRole(null);
              setCurrentUser(null);
              setStudentLeads([]);
              setCrmOpen(false);
              showToast(isBn ? 'লগআউট সম্পন্ন হয়েছে।' : 'Signed out successfully.');
            }}
            onOpenAdminTab={(tab) => {
              setCrmOpen(false);
              setModalTab(tab);
            }}
            onOpenCrmWorkspace={() => setCrmOpen(true)}
          />
        )}
        {toast && (
          <div
            role="status"
            className="fixed bottom-4 left-4 z-50 max-w-md bg-[#08388C] text-white px-4 py-3 rounded-xl shadow-2xl border border-blue-700 flex items-center gap-2.5 text-xs font-medium"
          >
            <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />
            <span>{toast}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className={`min-h-screen flex flex-col bg-white text-slate-900 ${isBn ? 'font-bangla' : ''}`}>
      {/* WHOLE-WEBSITE GLOBAL MOUSE / TOUCH SPOTLIGHT, RING & TAP RIPPLE */}
      <div ref={auraRef} aria-hidden="true" className="global-mouse-aura" />
      <div ref={ringRef} aria-hidden="true" className="global-mouse-ring" />
      <div ref={rippleRef} aria-hidden="true" className="global-touch-ripple" />

      {/* GPU SCROLL PROGRESS INDICATOR */}
      <div aria-hidden="true" className="fixed top-0 left-0 right-0 h-[3px] z-50 pointer-events-none bg-transparent">
        <div
          className="h-full bg-[#F97316] origin-left transition-transform duration-75"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </div>

      {/* MSU-STYLE RIGHT-SIDE FLOATING VERTICAL NAVBAR (Desktop) */}
      <aside
        aria-label="Primary right navigation"
        className="hidden md:flex flex-col gap-1 fixed right-0 top-10 z-40 w-[166px]"
      >
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="w-full px-3.5 py-2 bg-[#08388C]/95 hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors text-left"
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span className="truncate">{language === 'bn' ? 'মেনু' : 'MENU'}</span>
        </button>

        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="w-full px-3.5 py-2 bg-[#1D4ED8]/95 hover:bg-[#08388C] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors text-left"
        >
          {isAuthed ? (
            <UserCheck className="w-4 h-4 text-[#FDBA74] shrink-0" />
          ) : (
            <LogIn className="w-4 h-4 text-[#FDBA74] shrink-0" />
          )}
          <span className="truncate">
            {authReady && isAuthed
              ? authedFirstName
              : language === 'bn'
              ? 'লগইন / পোর্টাল'
              : 'LOGIN / PORTAL'}
          </span>
        </button>

        <a
          href="#eligibility-form"
          className="w-full px-3.5 py-2 bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors"
        >
          <FileEdit className="w-4 h-4 shrink-0" />
          <span className="truncate">{language === 'bn' ? 'আবেদন করুন' : 'APPLY NOW'}</span>
        </a>

        <a
          href="#universities"
          className="w-full px-3.5 py-2.5 bg-[#08388C]/95 hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors"
        >
          <Building2 className="w-4 h-4 shrink-0" />
          <span className="truncate uppercase">{t.nav.universities}</span>
        </a>

        <a
          href="#programs"
          className="w-full px-3.5 py-2.5 bg-[#08388C]/95 hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors"
        >
          <BookOpen className="w-4 h-4 shrink-0" />
          <span className="truncate uppercase">{t.nav.programs}</span>
        </a>

        <a
          href="#checklist"
          className="w-full px-3.5 py-2.5 bg-[#08388C]/95 hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors"
        >
          <ClipboardCheck className="w-4 h-4 shrink-0" />
          <span className="truncate uppercase">{t.nav.checklist}</span>
        </a>

        <a
          href="#visa-guide"
          className="w-full px-3.5 py-2.5 bg-[#08388C]/95 hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors"
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span className="truncate uppercase">{t.nav.visaGuide}</span>
        </a>

        <button
          type="button"
          onClick={() => (isStaff ? setCrmOpen(true) : setModalTab('pipeline'))}
          className="w-full px-3.5 py-2.5 bg-[#1D4ED8]/95 hover:bg-[#08388C] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors text-left"
        >
          <Layers className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {isStaff
              ? language === 'bn'
                ? 'CRM ড্যাশবোর্ড'
                : 'OPEN CRM'
              : language === 'bn'
              ? 'পাইপলাইন'
              : 'PIPELINE'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setModalTab('whatsapp')}
          className="w-full px-3.5 py-2.5 bg-[#08388C]/95 hover:bg-[#1D4ED8] text-white text-xs font-bold tracking-wide flex items-center gap-2.5 shadow-md transition-colors text-left"
        >
          <MessageCircle className="w-4 h-4 text-[#F97316] shrink-0" />
          <span className="truncate">WHATSAPP</span>
        </button>

        <div className="grid grid-cols-2 bg-[#08388C]/95 shadow-md border-t border-white/15">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`py-2 text-xs font-bold transition-colors ${
              language === 'en' ? 'bg-[#F97316] text-white' : 'text-blue-100 hover:bg-white/10'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage('bn')}
            className={`py-2 text-xs font-bold font-bangla transition-colors ${
              language === 'bn' ? 'bg-[#F97316] text-white' : 'text-blue-100 hover:bg-white/10'
            }`}
          >
            বাংলা
          </button>
        </div>
      </aside>

      {/* MOBILE FLOATING RIGHT CONTROLS */}
      <div className="flex md:hidden fixed top-3 right-3 z-40 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="px-2.5 py-2 rounded-lg bg-white/95 border border-slate-200 text-[#08388C] text-xs font-bold flex items-center gap-1 shadow-md"
        >
          {isAuthed ? <UserCheck className="w-3.5 h-3.5 text-[#F97316]" /> : <LogIn className="w-3.5 h-3.5 text-[#F97316]" />}
          <span>{isAuthed ? (language === 'bn' ? 'পোর্টাল' : 'Portal') : language === 'bn' ? 'লগইন' : 'Login'}</span>
        </button>
        <div className="inline-flex items-center p-0.5 rounded-lg bg-white/95 border border-slate-200 shadow-md">
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-2 py-1 rounded text-xs font-bold ${
              language === 'en' ? 'bg-[#08388C] text-white' : 'text-slate-700'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLanguage('bn')}
            className={`px-2 py-1 rounded text-xs font-bold font-bangla ${
              language === 'bn' ? 'bg-[#08388C] text-white' : 'text-slate-700'
            }`}
          >
            বাংলা
          </button>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
          className="px-3 py-2 rounded-lg bg-[#08388C] text-white text-xs font-bold flex items-center gap-1.5 shadow-md"
        >
          <Menu className="w-4 h-4" />
          <span>MENU</span>
        </button>
      </div>

      {/* SLIDE-OVER FULL MENU DRAWER (Triggered by MENU button) */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-xs bg-white h-full shadow-2xl p-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <img src={LOGO_URL} alt="4U Education" referrerPolicy="no-referrer" className="h-9 w-auto object-contain" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="p-2 rounded-lg border border-slate-200 text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="flex flex-col space-y-3 text-sm font-semibold text-slate-800">
                <a href="#top" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  Home
                </a>
                <a href="#eligibility-form" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  {t.nav.cta}
                </a>
                <a href="#universities" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  {t.nav.universities}
                </a>
                <a href="#programs" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  {t.nav.programs}
                </a>
                <a href="#checklist" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  {t.nav.checklist}
                </a>
                <a href="#visa-guide" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  {t.nav.visaGuide}
                </a>
                <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="hover:text-[#1D4ED8]">
                  {t.nav.faq}
                </a>
              </nav>

              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthModalOpen(true);
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#08388C] text-white text-xs font-semibold text-left flex items-center gap-2"
                >
                  {isAuthed ? <UserCheck className="w-4 h-4 text-[#FDBA74]" /> : <LogIn className="w-4 h-4 text-[#FDBA74]" />}
                  <span>
                    {isAuthed
                      ? `${portalUser?.displayName || currentUser?.displayName || portalUser?.email || currentUser?.email || 'User'} (${activeRole || 'student'})`
                      : language === 'bn'
                      ? 'স্টুডেন্ট ও স্টাফ লগইন'
                      : 'Student & Staff Login'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setModalTab('pipeline');
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#EFF6FF] text-[#08388C] text-xs font-semibold text-left flex items-center gap-2"
                >
                  <Layers className="w-4 h-4" />
                  <span>{t.backendBanner.openPipelineBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setModalTab('whatsapp');
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-[#EFF6FF] text-[#08388C] text-xs font-semibold text-left flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4 text-[#F97316]" />
                  <span>WhatsApp Counselor Chat</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setModalTab('supabase');
                  }}
                  className="w-full py-2.5 px-3 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold text-left flex items-center gap-2"
                >
                  <Database className="w-4 h-4 text-[#1D4ED8]" />
                  <span>{t.backendBanner.openGuideBtn}</span>
                </button>
              </div>
            </div>

            <a
              href="#eligibility-form"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full py-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold text-center"
            >
              {t.nav.cta}
            </a>
          </div>
        </div>
      )}

      {/* MSU-INSPIRED FULL-SCREEN HERO VIDEO SHOWCASE (First 16s Loop + Cursor Spotlight) */}
      <section
        id="top"
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setHeroPointer({
            x: ((e.clientX - rect.left) / rect.width) * 100,
            y: ((e.clientY - rect.top) / rect.height) * 100,
            active: true,
          });
        }}
        onMouseLeave={() => setHeroPointer((prev) => ({ ...prev, active: false }))}
        className="relative h-[92vh] min-h-[580px] lg:h-[100svh] bg-slate-950 text-white overflow-hidden flex items-center justify-center"
      >
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <img
            src={HERO_IMAGE}
            alt="Malaysian University Campus Plaza"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover transition-opacity duration-500 ${
              heroVideoReady ? 'opacity-0' : 'opacity-100'
            }`}
          />
          <div
            className={`absolute inset-0 overflow-hidden transition-opacity duration-700 ${
              heroVideoReady ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div
              ref={ytContainerRef}
              className="w-[177.78vh] min-w-full h-[56.25vw] min-h-full absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/30 to-black/55" />
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: heroPointer.active ? 1 : 0,
              background: `radial-gradient(560px circle at ${heroPointer.x}% ${heroPointer.y}%, rgba(249, 115, 22, 0.16), rgba(29, 78, 216, 0.14) 45%, transparent 72%)`,
            }}
          />
        </div>

        {/* Top-Left Brand Mark over Hero */}
        <a
          href="#top"
          className="absolute top-4 left-4 sm:top-6 sm:left-8 z-20 bg-white/95 px-3.5 py-2 rounded-lg shadow-lg"
        >
          <img
            src={LOGO_URL}
            alt="4U Education"
            referrerPolicy="no-referrer"
            className="h-8 sm:h-9 w-auto object-contain"
          />
        </a>

        {/* Centered Focal Brand & Value Statement (Matches MSU Centered Hero) */}
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-8 md:pr-44 xl:pr-0 text-center flex flex-col items-center space-y-5">
          <p className="text-xs sm:text-sm font-semibold text-[#FDBA74] tracking-wide">
            {t.hero.kicker}
          </p>

          <h1
            className="font-display font-extrabold text-white leading-[1.1] tracking-tight drop-shadow-md"
            style={{ fontSize: 'clamp(2.2rem, 4.4vw, 3.85rem)', textWrap: 'balance' }}
          >
            {t.hero.headline}
          </h1>

          <p className="text-slate-100 text-sm sm:text-lg max-w-2xl leading-relaxed drop-shadow-xs">
            {t.hero.subheadline}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="#eligibility-form"
              className="px-6 py-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm inline-flex items-center gap-2 shadow-lg transition-colors whitespace-nowrap"
            >
              <span>{t.nav.cta}</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <a
              href="#universities"
              className="px-6 py-3 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-xs border border-white/30 text-white font-semibold text-sm transition-colors whitespace-nowrap"
            >
              {t.hero.primaryCta}
            </a>
          </div>
        </div>

        {/* Bottom-Left Play / Pause Button (Matches MSU Video Hero) */}
        {heroVideoReady && (
          <button
            type="button"
            onClick={toggleHeroVideo}
            aria-label={heroVideoPaused ? 'Play background video' : 'Pause background video'}
            className="absolute bottom-5 left-5 z-20 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-slate-900 flex items-center justify-center shadow-lg transition-colors"
          >
            {heroVideoPaused ? <Play className="w-4 h-4 ml-0.5" /> : <Pause className="w-4 h-4" />}
          </button>
        )}
      </section>

      {/* FULL-WIDTH 4-COLUMN INSTITUTIONAL KPI STRIP */}
      <section className="bg-[#EFF6FF] border-b border-blue-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 py-7">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {t.hero.stats.map((stat) => (
              <div key={stat.label} className="flex flex-col">
                <span className="font-display font-extrabold text-2xl sm:text-3xl text-[#08388C] tabular-nums">
                  {stat.value}
                </span>
                <span className="text-xs sm:text-sm text-slate-600 mt-1">{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DEDICATED 30-SECOND ELIGIBILITY SECTION (Dynamic Orange Neon Box + Academics First) */}
      <section id="eligibility-form" className="py-14 lg:py-16 bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="text-xs font-semibold text-[#F97316]">4U Education · Malaysia Admissions</div>
              <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#08388C] tracking-tight">
                {t.form.title}
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{t.hero.subheadline}</p>

              <div className="space-y-3 pt-1 text-xs sm:text-sm text-slate-700">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                  <span>{t.hero.khulnaNote}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                  <span>
                    {language === 'bn'
                      ? 'প্রথমে আপনার SSC/HSC GPA বা CGPA ও বাজেট যাচাই করুন, তারপর খুলনা অফিস বা অনলাইন হোয়াটসঅ্যাপ সেশন বুক করুন।'
                      : 'Enter your academic GPA and USD budget first to match eligible Malaysian universities before sharing your WhatsApp number.'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalTab('pipeline')}
                  className="px-4 py-2.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Layers className="w-4 h-4" />
                  <span>{t.backendBanner.openPipelineBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('whatsapp')}
                  className="px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:border-[#1D4ED8] text-[#08388C] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#F97316]" />
                  <span>WhatsApp Counselor Chat</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <EligibilityForm
                language={language}
                preselectedField={preselectedField}
                authToken={authToken}
                onLeadIngested={handleLeadIngested}
              />
            </div>
          </div>
        </div>
      </section>

      {/* MALAYSIAN & GLOBAL UNIVERSITY DIRECTORY (147 Official 4U Education Partners) */}
      <section id="universities" className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold text-[#F97316]">{t.universities.sectionKicker}</div>
              <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#08388C] tracking-tight">
                {t.universities.sectionTitle}
              </h2>
              <p className="text-sm sm:text-base text-slate-600">{t.universities.sectionSubtitle}</p>
            </div>

            {/* Interactive Filters */}
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter by Malaysian city"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="ALL">{t.universities.allCities}</option>
                <option value="Kuala Lumpur">Kuala Lumpur</option>
                <option value="Petaling Jaya">Petaling Jaya</option>
                <option value="Shah Alam">Shah Alam</option>
                <option value="Subang Jaya">Subang Jaya</option>
                <option value="Putrajaya">Putrajaya</option>
                <option value="Cyberjaya">Cyberjaya</option>
                <option value="Johor Bahru">Johor Bahru</option>
                <option value="Kuching">Kuching</option>
                <option value="Nilai">Nilai</option>
              </select>

              <select
                aria-label="Filter by degree level"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as 'ALL' | DegreeLevel)}
                className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="ALL">{t.universities.allLevels}</option>
                <option value="Foundation">Foundation</option>
                <option value="Diploma">Diploma</option>
                <option value="Bachelor">Bachelor</option>
                <option value="Master">Master</option>
                <option value="PhD">PhD</option>
              </select>
            </div>
          </div>

          <div className="md:hidden text-xs font-semibold text-[#1D4ED8] flex items-center justify-between">
            <span>{isBn ? 'বিশ্ববিদ্যালয় দেখতে পাশে সোয়াইপ করুন →' : 'Swipe cards to explore universities →'}</span>
          </div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-4 pb-2 md:pb-0 md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-6 md:overflow-visible no-scrollbar">
            {displayedUniversities.map((uni) => (
              <SpotlightCard
                key={uni.id}
                className="min-w-[82vw] sm:min-w-[58vw] md:min-w-0 snap-center bg-white rounded-xl border border-slate-200 overflow-hidden hover:border-[#1D4ED8] transition-colors"
              >
                <article className="flex-1 flex flex-col">
                  <div className="relative h-48 bg-gradient-to-br from-[#08388C] to-[#1D4ED8]">
                    <img
                      src={uni.image}
                      alt={uni.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
                    <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-[#08388C]/90 text-[11px] font-bold text-[#FDBA74] border border-white/15">
                      {uni.availableProgramsCount} {isBn ? 'টি প্রোগ্রাম' : 'Programs'}
                    </div>
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <div className="text-[11px] font-medium text-blue-200">{uni.city}</div>
                      <h3 className="font-display font-bold text-lg leading-snug">{uni.name}</h3>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="text-xs font-medium text-slate-500">
                        {uni.ranking} · {uni.acceptsMoi ? t.universities.moiAccepted : t.universities.ieltsRequired}
                      </div>

                      <div className="flex items-baseline justify-between pt-1 border-t border-slate-100">
                        <span className="text-xs text-slate-500">{t.universities.tuitionLabel}</span>
                        <span className="font-mono-nums text-sm font-bold text-[#08388C]">{uni.tuitionRange}</span>
                      </div>

                      <p className="text-xs font-semibold text-[#EA580C]">{uni.scholarship}</p>
                      <p className="text-xs text-slate-600">{uni.levels.join(' · ')}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedUniversity(uni)}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#EFF6FF] hover:bg-[#1D4ED8] text-[#08388C] hover:text-white text-xs font-semibold transition-colors"
                    >
                      {t.universities.viewDetails}
                    </button>
                  </div>
                </article>
              </SpotlightCard>
            ))}
          </div>

          {showAllUniversities && (
            <div className="rounded-2xl border border-blue-200 bg-[#F8FAFC] p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
                    {isBn
                      ? `৪U এডুকেশন ${TOTAL_PARTNER_UNIVERSITIES} পার্টনার নেটওয়ার্ক`
                      : `4U Education ${TOTAL_PARTNER_UNIVERSITIES} Partner University Network`}
                  </div>
                  <h3 className="font-display font-bold text-lg sm:text-xl text-[#08388C]">
                    {isBn
                      ? 'মালয়েশিয়া ও আন্তর্জাতিক আরও পার্টনার বিশ্ববিদ্যালয়সমূহ'
                      : 'Extended Malaysian Public/Private & Global Partner Directory'}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {isBn
                      ? `উপরের ফিচার্ড ক্যাম্পাসসহ আমাদের মোট ${TOTAL_PARTNER_UNIVERSITIES}টি পার্টনার বিশ্ববিদ্যালয়ে আবেদন ও স্কলারশিপ সহায়তা পাওয়া যায়।`
                      : `Including the featured campuses above, our counselors process direct admissions across ${TOTAL_PARTNER_UNIVERSITIES} partner institutions in Malaysia & worldwide.`}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={partnerSearch}
                      onChange={(e) => setPartnerSearch(e.target.value)}
                      placeholder={isBn ? 'বিশ্ববিদ্যালয় খুঁজুন...' : 'Search partner university...'}
                      className="pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8] w-full sm:w-56"
                    />
                  </div>
                  <select
                    aria-label="Filter partner directory by country"
                    value={partnerCountry}
                    onChange={(e) =>
                      setPartnerCountry(e.target.value as 'ALL' | 'Malaysia' | 'Turkey' | 'Northern Cyprus')
                    }
                    className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                  >
                    <option value="ALL">{isBn ? 'সকল দেশ' : 'All Destinations'}</option>
                    <option value="Malaysia">Malaysia</option>
                    <option value="Turkey">Turkey</option>
                    <option value="Northern Cyprus">Northern Cyprus</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[360px] overflow-y-auto pr-1">
                {filteredExtendedPartners.map((partner) => (
                  <div
                    key={`${partner.country}-${partner.name}`}
                    className="bg-white rounded-xl border border-slate-200 hover:border-[#1D4ED8] p-3.5 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-900 truncate">{partner.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {partner.city} · {partner.country}
                      </div>
                    </div>
                    {partner.url ? (
                      <a
                        href={partner.url}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#1D4ED8] text-[#08388C] hover:text-white text-[11px] font-semibold transition-colors"
                      >
                        <span>{isBn ? 'বিস্তারিত' : 'Profile'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => scrollToFormWithField()}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#F97316] text-[#08388C] hover:text-white text-[11px] font-semibold transition-colors"
                      >
                        {isBn ? 'যোগ্যতা যাচাই' : 'Apply'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {filteredUniversities.length > 6 && cityFilter === 'ALL' && levelFilter === 'ALL' && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setShowAllUniversities((prev) => !prev)}
                className="px-6 py-3 rounded-xl bg-[#EFF6FF] hover:bg-[#08388C] text-[#08388C] hover:text-white border border-blue-200 text-xs sm:text-sm font-bold transition-colors"
              >
                {showAllUniversities
                  ? isBn
                    ? 'সংক্ষিপ্ত তালিকা দেখুন'
                    : 'Show Featured 6 Universities'
                  : isBn
                  ? `সব ${TOTAL_PARTNER_UNIVERSITIES}টি অফিসিয়াল পার্টনার বিশ্ববিদ্যালয় দেখুন`
                  : `View All ${TOTAL_PARTNER_UNIVERSITIES} Official Partner Universities`}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* HIGH-DEMAND PROGRAMS */}
      <section id="programs" className="py-16 bg-[#F8FAFC] border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-8">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-semibold text-[#F97316]">{t.programs.kicker}</div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C]">{t.programs.title}</h2>
            <p className="text-sm sm:text-base text-slate-600">{t.programs.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {t.programs.items.map((prog, index) => (
              <SpotlightCard
                key={prog.title}
                className="bg-white p-6 rounded-xl border border-slate-200 hover:border-[#1D4ED8] transition-colors"
              >
                <div className="flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-[#1D4ED8] font-mono-nums">
                      0{index + 1}. {prog.unis}
                    </div>
                    <h3 className="font-display font-bold text-lg text-slate-900">{prog.title}</h3>
                    <div className="text-xs text-slate-500">
                      {prog.duration} · <span className="font-mono-nums font-semibold text-[#08388C]">{prog.tuition}</span>
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => scrollToFormWithField(prog.fieldKey)}
                      className="text-xs font-semibold text-[#EA580C] hover:underline inline-flex items-center gap-1"
                    >
                      <span>{t.programs.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </SpotlightCard>
            ))}
          </div>
        </div>
      </section>

      {/* INTERACTIVE SCHOLARSHIP CALCULATOR & EMGS SIMULATOR */}
      <InteractiveToolsSection language={language} onApplyWithBudget={scrollToFormWithField} />

      {/* WHY MALAYSIA & 4-STEP TIMELINE */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F97316]">{t.process.kicker}</div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C]">{t.process.title}</h2>
                <p className="text-sm sm:text-base text-slate-600">{t.process.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {t.process.whyPoints.map((pt) => (
                  <div key={pt.title} className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-1.5">
                    <h3 className="font-display font-bold text-sm text-[#08388C]">{pt.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{pt.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={COUNSELING_IMAGE}
                alt="4U Education Khulna and online counseling session"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[280px] object-cover"
              />
            </div>
          </div>

          <div className="space-y-6 pt-4 border-t border-slate-200">
            <h3 className="font-display font-bold text-xl text-[#08388C]">{t.process.stepsTitle}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {t.process.steps.map((st) => (
                <div key={st.num} className="p-5 rounded-xl bg-[#EFF6FF] border border-blue-100 space-y-2">
                  <div className="font-mono-nums font-bold text-xl text-[#F97316]">{st.num}</div>
                  <h4 className="font-display font-bold text-base text-[#08388C]">{st.title}</h4>
                  <p className="text-xs text-slate-700 leading-relaxed">{st.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* MALAYSIA APPLICATION DOCUMENT CHECKLIST */}
      <section id="checklist" className="py-16 bg-[#08388C] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="text-xs font-semibold text-[#FDBA74]">{t.checklist.kicker}</div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">{t.checklist.title}</h2>
              <p className="text-sm sm:text-base text-blue-100 leading-relaxed">{t.checklist.subtitle}</p>

              <div className="p-5 rounded-xl bg-white/10 border border-white/15 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-blue-100">
                  <span>{t.checklist.progressLabel}</span>
                  <span className="font-mono-nums text-[#FDBA74]">
                    {checkedDocs.length} / {t.checklist.items.length}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#F97316] transition-all duration-200"
                    style={{ width: `${(checkedDocs.length / t.checklist.items.length) * 100}%` }}
                  />
                </div>
              </div>

              <div className="p-5 rounded-xl bg-white text-slate-900 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-bold text-[#08388C]">
                  <FileCheck2 className="w-4 h-4 text-[#F97316] shrink-0" />
                  <span>{t.checklist.officeBannerTitle}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{t.checklist.officeBannerDesc}</p>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              {t.checklist.items.map((item) => {
                const checked = checkedDocs.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleDoc(item.id)}
                    className={`w-full text-left p-4 sm:p-5 rounded-xl border transition-colors flex items-start gap-3.5 ${
                      checked
                        ? 'bg-white text-slate-900 border-white'
                        : 'bg-white/10 hover:bg-white/15 text-white border-white/15'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-[#F97316] border-[#F97316] text-white'
                          : 'border-blue-300 bg-transparent'
                      }`}
                    >
                      {checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                    </div>
                    <div className="space-y-1">
                      <div className="font-display font-bold text-sm sm:text-base">{item.title}</div>
                      <div className={`text-xs font-medium ${checked ? 'text-[#1D4ED8]' : 'text-blue-200'}`}>
                        {item.requiredFor}
                      </div>
                      <p className={`text-xs leading-relaxed ${checked ? 'text-slate-600' : 'text-blue-100'}`}>
                        {item.note}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* EMGS VISA GUIDE & VERIFIED STUDENT STORIES */}
      <section id="visa-guide" className="py-16 lg:py-20 bg-[#F8FAFC] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-14">
          <div className="space-y-6">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#F97316]">{t.visaAndStories.visaKicker}</div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C]">
                {t.visaAndStories.visaTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {t.visaAndStories.visaCards.map((card) => (
                <SpotlightCard
                  key={card.title}
                  className="bg-white p-6 rounded-xl border border-slate-200 hover:border-[#1D4ED8] transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="text-xs font-medium text-slate-500">
                      {card.category} · {card.readTime}
                    </div>
                    <h3 className="font-display font-bold text-base text-[#08388C] leading-snug">{card.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{card.summary}</p>
                  </div>
                </SpotlightCard>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pt-4 border-t border-slate-200">
            <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={GRADUATION_IMAGE}
                alt="Bangladeshi and international graduates in Malaysia"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[260px] object-cover"
              />
            </div>

            <div className="lg:col-span-7 space-y-5 flex flex-col justify-center">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#F97316]">{t.visaAndStories.storiesKicker}</div>
                <h2 className="font-display font-bold text-2xl text-[#08388C]">
                  {t.visaAndStories.storiesTitle}
                </h2>
              </div>

              <div className="space-y-4">
                {t.visaAndStories.stories.map((st) => (
                  <div key={st.name} className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-display font-bold text-sm text-slate-900">{st.name}</div>
                      <div className="text-xs font-semibold text-[#EA580C]">{st.outcome}</div>
                    </div>
                    <div className="text-xs text-[#1D4ED8] font-medium">{st.origin}</div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">“{st.quote}”</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ SECTION */}
      <section id="faq" className="py-16 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-6">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[#F97316]">{t.faq.kicker}</div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C]">{t.faq.title}</h2>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {t.faq.items.map((item, idx) => {
              const open = openFaqIdx === idx;
              return (
                <div key={item.q} className="bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                  >
                    <span className="font-display font-semibold text-sm sm:text-base text-slate-900">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#1D4ED8] shrink-0 transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">{item.a}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* TEAM PIPELINE & BACKEND GUIDE BANNER */}
      <section className="py-12 bg-[#EFF6FF] border-t border-blue-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44">
          <div className="bg-white p-6 sm:p-8 rounded-xl border border-blue-200 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold text-[#F97316]">{t.backendBanner.kicker}</div>
              <h2 className="font-display font-bold text-xl sm:text-2xl text-[#08388C]">{t.backendBanner.title}</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{t.backendBanner.desc}</p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setModalTab('pipeline')}
                className="px-4 py-2.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                <span>{t.backendBanner.openPipelineBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('whatsapp')}
                className="px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#08388C] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Counselor Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setModalTab('supabase')}
                className="px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Database className="w-4 h-4" />
                <span>{t.backendBanner.openGuideBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* QUIET INSTITUTIONAL FOOTER */}
      <footer className="bg-[#08388C] text-white pt-12 pb-20 md:pb-12 border-t border-blue-900 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-8 border-b border-white/15">
            <div className="space-y-3 max-w-md">
              <div className="inline-block bg-white px-3 py-1.5 rounded-lg">
                <img
                  src={LOGO_URL}
                  alt="4U Education"
                  referrerPolicy="no-referrer"
                  className="h-8 w-auto object-contain"
                />
              </div>
              <p className="text-xs text-blue-100 leading-relaxed">{t.footer.tagline}</p>
            </div>

            <div className="space-y-2 text-xs text-blue-100">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>{t.footer.khulnaAddress}</span>
              </div>
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>{t.footer.dhakaSupport}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href="https://wa.me/60194240616"
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.footer.whatsappDirect}</span>
              </a>
              <button
                type="button"
                onClick={() => setModalTab('apis')}
                className="px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Globe className="w-4 h-4" />
                <span>{t.footer.backendLink}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-blue-200">
            <span>{t.footer.copyright}</span>
            <span>4ueducation.com · Malaysia Admissions & EMGS Student Visa</span>
          </div>
        </div>
      </footer>

      {/* UNIVERSITY DETAIL MODAL */}
      {selectedUniversity && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="relative h-52 bg-[#08388C] shrink-0">
              <img
                src={selectedUniversity.image}
                alt={selectedUniversity.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedUniversity(null)}
                aria-label="Close university modal"
                className="absolute top-3 right-3 p-2 rounded-lg bg-slate-950/60 hover:bg-slate-950 text-white"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <div className="text-xs text-blue-200">
                  {selectedUniversity.city} · {selectedUniversity.ranking}
                </div>
                <h3 className="font-display font-bold text-2xl mt-0.5">{selectedUniversity.name}</h3>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg bg-[#EFF6FF] border border-blue-100 text-xs">
                <div>
                  <span className="text-slate-500 block">{t.universities.tuitionLabel}</span>
                  <span className="font-mono-nums font-bold text-[#08388C]">{selectedUniversity.tuitionRange}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t.universities.minEntryLabel}</span>
                  <span className="font-mono-nums font-bold text-slate-900">
                    GPA {selectedUniversity.minGpa5}/5.0 · CGPA {selectedUniversity.minGpa4}/4.0
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">{t.universities.intakesLabel}</span>
                  <span className="font-semibold text-slate-900">{selectedUniversity.intakeMonths}</span>
                </div>
              </div>

              <div>
                <h4 className="font-display font-bold text-sm text-[#08388C] mb-2">
                  {t.universities.programsHeading}
                </h4>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                  {selectedUniversity.programs.map((p) => (
                    <li key={p} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 font-medium">
                      {p}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="font-display font-bold text-sm text-[#08388C] mb-2">
                  {t.universities.highlightsHeading}
                </h4>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {(isBn ? selectedUniversity.highlightsBn : selectedUniversity.highlightsEn).map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedUniversity(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                {t.universities.closeBtn}
              </button>
              <button
                type="button"
                onClick={() => scrollToFormWithField('Computer Science & AI')}
                className="px-5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold"
              >
                {t.universities.applyThis}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BACKEND & PIPELINE MODAL */}
      {modalTab && (
        <BackendAndPipelineModal
          initialTab={modalTab}
          leads={leads}
          latestSheetRow={latestSheetRow}
          onClose={() => setModalTab(null)}
          onUpdateLeadPipeline={handleUpdateLeadPipeline}
        />
      )}

      {/* DUAL STUDENT & STAFF PORTAL AUTH MODAL */}
      {authModalOpen && (
        <AuthModal
          language={language}
          firebaseUser={currentUser}
          portalUser={portalUser}
          userRole={activeRole}
          authToken={authToken}
          studentLeads={studentLeads}
          onClose={() => setAuthModalOpen(false)}
          onFirebaseAuthSuccess={async (user, msg) => {
            setPortalUser(null);
            setCurrentUser(user);
            const [token, role] = await Promise.all([
              getFreshIdToken(user),
              getUserRoleFromClaims(user),
            ]);
            setAuthToken(token);
            setUserRole(role ?? 'student');
            await fetchStudentLeads(token);
            showToast(msg);
          }}
          onPortalAuthSuccess={async (user, token, msg) => {
            setCurrentUser(null);
            setPortalUser(user);
            setAuthToken(token);
            setUserRole(user.role);
            await fetchStudentLeads(token);
            showToast(msg);
          }}
          onSignOutAll={() => {
            setPortalUser(null);
            setAuthToken(null);
            setUserRole(null);
            setCurrentUser(null);
            setStudentLeads([]);
            showToast(isBn ? 'লগআউট সম্পন্ন হয়েছে।' : 'Signed out successfully.');
          }}
          onOpenAdminTab={(tab) => setModalTab(tab)}
          onOpenCrmWorkspace={() => setCrmOpen(true)}
        />
      )}

      {/* COMPACT THUMB-FRIENDLY MOBILE QUICK DOCK (< 15% Viewport Cap) */}
      <nav
        aria-label="Mobile quick dock"
        className="md:hidden fixed bottom-3 left-3 right-24 z-40 h-12 rounded-xl bg-[#08388C]/95 backdrop-blur-md border border-blue-700 shadow-xl flex items-center justify-around px-1 text-white"
      >
        <a
          href="#eligibility-form"
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold active:scale-95 transition-transform whitespace-nowrap"
        >
          <FileEdit className="w-3.5 h-3.5 text-[#F97316]" />
          <span>{isBn ? 'যোগ্যতা' : 'Apply'}</span>
        </a>
        <a
          href="#interactive-tools"
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold active:scale-95 transition-transform whitespace-nowrap"
        >
          <Calculator className="w-3.5 h-3.5 text-[#FDBA74]" />
          <span>{isBn ? 'খরচ' : 'Tools'}</span>
        </a>
        <a
          href="#universities"
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold active:scale-95 transition-transform whitespace-nowrap"
        >
          <Building2 className="w-3.5 h-3.5 text-blue-200" />
          <span>{isBn ? 'ক্যাম্পাস' : 'Unis'}</span>
        </a>
        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-bold active:scale-95 transition-transform whitespace-nowrap"
        >
          {isAuthed ? (
            <UserCheck className="w-3.5 h-3.5 text-[#F97316]" />
          ) : (
            <LogIn className="w-3.5 h-3.5 text-[#F97316]" />
          )}
          <span>{isAuthed ? (isBn ? 'পোর্টাল' : 'Portal') : isBn ? 'লগইন' : 'Login'}</span>
        </button>
      </nav>

      {/* FLOATING BILINGUAL AI ADMISSIONS ASSISTANT */}
      <AiAssistantWidget language={language} authToken={authToken} onLeadIngested={handleLeadIngested} />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-4 left-3 sm:left-4 z-50 max-w-md bg-[#08388C] text-white px-4 py-3 rounded-xl shadow-2xl border border-blue-700 flex items-center gap-2.5 text-xs font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
