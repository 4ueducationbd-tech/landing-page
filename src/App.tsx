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
} from 'lucide-react';
import { TRANSLATIONS } from './data/i18n';
import {
  UNIVERSITIES,
  HERO_IMAGE,
  COUNSELING_IMAGE,
  GRADUATION_IMAGE,
} from './data/universities';
import { EligibilityForm } from './components/EligibilityForm';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { BackendAndPipelineModal } from './components/BackendAndPipelineModal';
import type {
  DegreeLevel,
  Language,
  LeadRecord,
  LeadStage,
  LeadStatus,
  University,
} from './types/admissions';

const LOGO_URL = '/assets/aistudio/4ueducationlogoa_9a76d6ba.png';
const HERO_YOUTUBE_ID = '4xylp2YaR28';

interface YouTubePlayerInstance {
  mute: () => void;
  playVideo: () => void;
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

  // Hero YouTube Background Video (First 18s Loop)
  const ytContainerRef = useRef<HTMLDivElement>(null);
  const [heroVideoReady, setHeroVideoReady] = useState(false);

  // Toast State
  const [toast, setToast] = useState<string | null>(null);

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

  const handleLeadIngested = (lead: LeadRecord, sheetRow: Record<string, unknown>) => {
    setLeads((prev) => {
      const exists = prev.some((l) => l.id === lead.id);
      return exists ? prev.map((l) => (l.id === lead.id ? lead : l)) : [lead, ...prev];
    });
    setLatestSheetRow(sheetRow);
    showToast(
      language === 'bn'
        ? `${lead.full_name} — আপনার প্রোফাইল "New Application" পাইপলাইনে সেভ হয়েছে (${lead.score}/100)`
        : `Lead synced to New Application pipeline & Google Sheets preview (${lead.score}/100)`
    );
  };

  const handleUpdateLeadPipeline = async (
    id: string,
    payload: { lead_stage?: LeadStage; lead_status?: LeadStatus; lost_reason?: string }
  ) => {
    const res = await fetch(`/api/v1/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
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

  const toggleDoc = (id: string) => {
    setCheckedDocs((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const scrollToFormWithField = (fieldName?: string) => {
    if (fieldName) setPreselectedField(fieldName);
    setSelectedUniversity(null);
    document.getElementById('eligibility-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className={`min-h-screen flex flex-col bg-white text-slate-900 ${isBn ? 'font-bangla' : ''}`}>
      {/* TOP BAR CONTRACT: 1-line Brand Logo — 5 Concise Nav Links — Language + Primary Orange CTA */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Logo */}
          <a href="#top" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <img
              src={LOGO_URL}
              alt="4U Education"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <span className="sr-only">4U Education</span>
          </a>

          {/* Zone 2: 5 Concise Single-Line Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-700">
            <a href="#universities" className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0">
              {t.nav.universities}
            </a>
            <a href="#programs" className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0">
              {t.nav.programs}
            </a>
            <a href="#checklist" className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0">
              {t.nav.checklist}
            </a>
            <a href="#visa-guide" className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0">
              {t.nav.visaGuide}
            </a>
            <a href="#faq" className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0">
              {t.nav.faq}
            </a>
          </nav>

          {/* Zone 3: Bilingual EN | বাংলা Toggle + Primary Orange CTA */}
          <div className="hidden md:flex items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="Language switcher"
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  language === 'en' ? 'bg-[#08388C] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold font-bangla transition-colors whitespace-nowrap shrink-0 ${
                  language === 'bn' ? 'bg-[#08388C] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                বাংলা
              </button>
            </div>

            <a
              href="#eligibility-form"
              className="px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.cta}
            </a>
          </div>

          {/* Mobile Controls */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-2 py-1 rounded text-xs font-semibold ${
                  language === 'en' ? 'bg-[#08388C] text-white' : 'text-slate-600'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('bn')}
                className={`px-2 py-1 rounded text-xs font-semibold font-bangla ${
                  language === 'bn' ? 'bg-[#08388C] text-white' : 'text-slate-600'
                }`}
              >
                বাংলা
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="p-2 rounded-lg border border-slate-200 text-slate-700"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <div className="flex flex-col space-y-2.5 text-sm font-medium text-slate-700">
              <a href="#universities" onClick={() => setMobileMenuOpen(false)}>
                {t.nav.universities}
              </a>
              <a href="#programs" onClick={() => setMobileMenuOpen(false)}>
                {t.nav.programs}
              </a>
              <a href="#checklist" onClick={() => setMobileMenuOpen(false)}>
                {t.nav.checklist}
              </a>
              <a href="#visa-guide" onClick={() => setMobileMenuOpen(false)}>
                {t.nav.visaGuide}
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                {t.nav.faq}
              </a>
            </div>
            <a
              href="#eligibility-form"
              onClick={() => setMobileMenuOpen(false)}
              className="block w-full text-center py-2.5 rounded-lg bg-[#F97316] text-white text-sm font-semibold"
            >
              {t.nav.cta}
            </a>
          </div>
        )}
      </header>

      {/* HERO SECTION (16s Looping Campus Video + Subtle Neutral Scrim + Dynamic Neon Eligibility Box) */}
      <section id="top" className="relative bg-slate-950 text-white overflow-hidden">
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
          <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/35 to-black/20" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Left Proposition Column */}
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <p className="text-xs sm:text-sm font-semibold text-[#FDBA74] tracking-wide">
                {t.hero.kicker}
              </p>

              <h1
                className="font-display font-extrabold text-white leading-[1.12] tracking-tight max-w-2xl"
                style={{ fontSize: 'clamp(2.15rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                {t.hero.headline}
              </h1>

              <p className="text-blue-100 text-base sm:text-lg max-w-xl leading-relaxed">
                {t.hero.subheadline}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#universities"
                  className="px-6 py-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>{t.hero.primaryCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setModalTab('pipeline')}
                  className="px-5 py-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                >
                  {t.hero.secondaryCta}
                </button>
              </div>

              <div className="pt-2 flex items-center gap-2 text-xs text-blue-200">
                <MapPin className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>{t.hero.khulnaNote}</span>
              </div>
            </div>

            {/* Right 30-Second Eligibility Form */}
            <div id="eligibility-form" className="lg:col-span-5 flex flex-col justify-center">
              <EligibilityForm
                language={language}
                preselectedField={preselectedField}
                onLeadIngested={handleLeadIngested}
              />
            </div>
          </div>
        </div>
      </section>

      {/* FULL-WIDTH 4-COLUMN INSTITUTIONAL KPI STRIP */}
      <section className="bg-[#EFF6FF] border-b border-blue-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-7">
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

      {/* MALAYSIAN UNIVERSITY DIRECTORY */}
      <section id="universities" className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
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
                <option value="Shah Alam">Shah Alam</option>
                <option value="Subang Jaya">Subang Jaya</option>
                <option value="Bandar Sunway">Bandar Sunway</option>
                <option value="Johor Bahru">Johor Bahru</option>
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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredUniversities.map((uni) => (
              <article
                key={uni.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col hover:border-[#1D4ED8] transition-colors"
              >
                <div className="relative h-48 bg-gradient-to-br from-[#08388C] to-[#1D4ED8]">
                  <img
                    src={uni.image}
                    alt={uni.name}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent" />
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
            ))}
          </div>
        </div>
      </section>

      {/* HIGH-DEMAND PROGRAMS */}
      <section id="programs" className="py-16 bg-[#F8FAFC] border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-semibold text-[#F97316]">{t.programs.kicker}</div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C]">{t.programs.title}</h2>
            <p className="text-sm sm:text-base text-slate-600">{t.programs.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {t.programs.items.map((prog, index) => (
              <div
                key={prog.title}
                className="bg-white p-6 rounded-xl border border-slate-200 flex flex-col justify-between space-y-4"
              >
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
            ))}
          </div>
        </div>
      </section>

      {/* WHY MALAYSIA & 4-STEP TIMELINE */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-12">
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-14">
          <div className="space-y-6">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#F97316]">{t.visaAndStories.visaKicker}</div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C]">
                {t.visaAndStories.visaTitle}
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {t.visaAndStories.visaCards.map((card) => (
                <div key={card.title} className="bg-white p-6 rounded-xl border border-slate-200 space-y-2.5">
                  <div className="text-xs font-medium text-slate-500">
                    {card.category} · {card.readTime}
                  </div>
                  <h3 className="font-display font-bold text-base text-[#08388C] leading-snug">{card.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{card.summary}</p>
                </div>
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
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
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
      <footer className="bg-[#08388C] text-white py-12 border-t border-blue-900 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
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
                href="https://wa.me/8801711000000"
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

      {/* FLOATING BILINGUAL AI ADMISSIONS ASSISTANT */}
      <AiAssistantWidget language={language} onLeadIngested={handleLeadIngested} />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 max-w-md bg-[#08388C] text-white px-4 py-3 rounded-xl shadow-2xl border border-blue-700 flex items-center gap-2.5 text-xs font-medium"
        >
          <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
