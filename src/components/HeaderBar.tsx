import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Globe,
  Menu,
  X,
  LogIn,
  Layers,
  UserCheck,
  ChevronDown,
  Coins,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES, LANGUAGE_MAP } from '../config/languages';
import { CURRENCY_CONFIG, SUPPORTED_CURRENCIES, type SupportedCurrency } from '../config/currency';
import { useCurrency } from '../lib/currencyContext';
import type { Language, UserRole } from '../types/admissions';

interface HeaderBarProps {
  logoUrl: string;
  currentLanguage: Language;
  onSelectLanguage: (lang: Language) => void;
  onResetAutoLanguage?: () => void;
  showAutoLangBanner: boolean;
  onDismissAutoLangBanner: () => void;
  isAuthed: boolean;
  userRole: UserRole | null;
  onOpenAuthModal: (mode: 'student' | 'agent' | 'team') => void;
  onOpenCrmWorkspace: () => void;
  onJumpToEligibility: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  logoUrl,
  currentLanguage,
  onSelectLanguage,
  onResetAutoLanguage,
  showAutoLangBanner,
  onDismissAutoLangBanner,
  isAuthed,
  userRole,
  onOpenAuthModal,
  onOpenCrmWorkspace,
  onJumpToEligibility,
}) => {
  const { t } = useTranslation();
  const { currency, setCurrency, updatedAt } = useCurrency();

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const langRef = useRef<HTMLDivElement>(null);
  const currRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
      if (currRef.current && !currRef.current.contains(e.target as Node)) {
        setCurrencyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const activeLangMeta = LANGUAGE_MAP[currentLanguage] || LANGUAGE_MAP.en;
  const activeCurrMeta = CURRENCY_CONFIG.currencies[currency];
  const isStaff = userRole === 'owner' || userRole === 'counselor';

  const navLinks = [
    { href: '#universities', label: t('nav.universities') },
    { href: '#explore-map', label: t('nav.exploreMap') },
    { href: '#services', label: t('nav.services') },
    { href: '#interactive-tools', label: t('nav.tools') },
    { href: '#visa-guides', label: t('nav.visa') },
  ];

  const handleLanguagePick = (code: Language) => {
    onSelectLanguage(code);
    setLangMenuOpen(false);
    setMobileMenuOpen(false);
  };

  const handleCurrencyPick = (code: SupportedCurrency) => {
    setCurrency(code);
    setCurrencyMenuOpen(false);
  };

  const overVideo = !isScrolled && !mobileMenuOpen;

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 ${
        overVideo
          ? 'bg-gradient-to-b from-slate-950/75 via-slate-950/35 to-transparent'
          : 'bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
        {/* Brand Logo Badge (compact white badge over video, matches sleek mobile UX) */}
        <a
          href="#top"
          className={`flex items-center gap-2 shrink-0 rounded-xl transition-all focus:outline-none focus:ring-2 focus:ring-[#F97316] ${
            overVideo
              ? 'bg-white px-2.5 py-1.5 shadow-md'
              : 'py-1'
          }`}
        >
          <img
            src={logoUrl}
            alt="4U Education"
            className="h-7 sm:h-8 w-auto object-contain shrink-0"
          />
          <span className="hidden md:inline font-display font-extrabold text-base text-[#08388C] tracking-tight whitespace-nowrap">
            4U Education
          </span>
        </a>

        {/* Primary Desktop Navigation */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-6">
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`text-xs font-semibold transition-colors whitespace-nowrap shrink-0 py-2 ${
                overVideo
                  ? 'text-white/90 hover:text-[#FDBA74]'
                  : 'text-slate-700 hover:text-[#08388C]'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Controls — engineered to NEVER overflow on 360px phones */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Login / Portal Button (Always visible on mobile & desktop, compact pill like ref) */}
          {isAuthed ? (
            isStaff ? (
              <button
                type="button"
                onClick={onOpenCrmWorkspace}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors"
              >
                <Layers className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>{t('nav.openCrm')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuthModal(userRole === 'agent' ? 'agent' : 'student')}
                className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1D4ED8] text-[#08388C] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span className="max-w-[78px] sm:max-w-none truncate">
                  {userRole === 'agent' ? t('nav.agentPortal') : t('nav.studentPortal')}
                </span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuthModal('student')}
              className="min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1D4ED8] text-[#08388C] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>{t('nav.login')}</span>
            </button>
          )}

          {/* Currency Switcher (visible sm+ in top bar; on mobile also inside Menu drawer for zero overflow) */}
          <div ref={currRef} className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => {
                setCurrencyMenuOpen((v) => !v);
                setLangMenuOpen(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={currencyMenuOpen}
              aria-label={t('nav.currency')}
              className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1D4ED8] text-xs font-bold text-[#08388C] inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs transition-colors"
            >
              <Coins className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>{activeCurrMeta.code}</span>
              <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
            </button>

            {currencyMenuOpen && (
              <div
                role="listbox"
                aria-label={t('nav.currency')}
                className="absolute end-0 mt-1.5 w-44 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50"
              >
                {SUPPORTED_CURRENCIES.map((code) => {
                  const meta = CURRENCY_CONFIG.currencies[code];
                  const active = code === currency;
                  return (
                    <button
                      key={code}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleCurrencyPick(code)}
                      className={`w-full min-h-[38px] px-3 py-1.5 text-start text-xs font-semibold flex items-center justify-between transition-colors ${
                        active
                          ? 'bg-[#EFF6FF] text-[#08388C]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{meta.label}</span>
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-[#F97316]" />}
                    </button>
                  );
                })}
                <div className="px-3 pt-1.5 mt-1 border-t border-slate-100 text-[10px] text-slate-500">
                  {t('currency.ratesUpdated', { date: updatedAt })}
                </div>
              </div>
            )}
          </div>

          {/* Language Switcher (Compact code on mobile, native name on sm+) */}
          <div ref={langRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setLangMenuOpen((v) => !v);
                setCurrencyMenuOpen(false);
              }}
              aria-haspopup="listbox"
              aria-expanded={langMenuOpen}
              aria-label={t('nav.language')}
              className="min-h-[38px] sm:min-h-[40px] px-2 sm:px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-[#1D4ED8] text-xs font-bold text-[#08388C] inline-flex items-center gap-1 whitespace-nowrap shrink-0 shadow-xs transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
              <span className="hidden sm:inline">{activeLangMeta.nativeName}</span>
              <span className="sm:hidden uppercase font-extrabold">{activeLangMeta.code}</span>
              <ChevronDown className="w-3 h-3 text-slate-500 shrink-0 hidden sm:block" />
            </button>

            {langMenuOpen && (
              <div
                role="listbox"
                aria-label={t('nav.language')}
                className="absolute end-0 mt-1.5 w-48 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 max-h-80 overflow-y-auto"
              >
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const active = lang.code === currentLanguage;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => handleLanguagePick(lang.code)}
                      className={`w-full min-h-[38px] px-3 py-1.5 text-start text-xs font-semibold flex items-center justify-between transition-colors ${
                        active
                          ? 'bg-[#EFF6FF] text-[#08388C]'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{lang.nativeName}</span>
                      <span className="text-[10px] text-slate-400 uppercase">{lang.code}</span>
                    </button>
                  );
                })}
                {onResetAutoLanguage && (
                  <div className="mt-1 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        onResetAutoLanguage();
                        setLangMenuOpen(false);
                        setMobileMenuOpen(false);
                      }}
                      className="w-full min-h-[36px] px-3 py-1.5 text-start text-[11px] font-bold text-[#1D4ED8] hover:bg-blue-50 flex items-center gap-1.5 transition-colors"
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>Auto (Location)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Desktop CTA */}
          <button
            type="button"
            onClick={onJumpToEligibility}
            className="hidden lg:inline-flex min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold items-center whitespace-nowrap shrink-0 shadow-sm transition-colors"
          >
            {t('nav.checkEligibility')}
          </button>

          {/* Mobile Menu Button (Royal blue button with icon + MENU like reference) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={t('nav.menu')}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden min-h-[38px] px-2.5 sm:px-3 py-1.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-sm whitespace-nowrap shrink-0 transition-colors"
          >
            {mobileMenuOpen ? <X className="w-4 h-4 shrink-0" /> : <Menu className="w-4 h-4 shrink-0" />}
            <span className="uppercase tracking-wide">{t('nav.menu')}</span>
          </button>
        </div>
      </div>

      {/* Dismissible Auto-Detected Language Banner */}
      {showAutoLangBanner && (
        <div className="bg-[#EFF6FF]/95 backdrop-blur-sm border-t border-blue-200 px-3 sm:px-4 py-1.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 text-xs text-[#08388C]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <Globe className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
              <span className="truncate">
                {t('banner.autoDetected', { language: activeLangMeta.nativeName })}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLangMenuOpen(true);
                  onDismissAutoLangBanner();
                }}
                className="font-bold underline text-[#1D4ED8] hover:text-[#08388C] whitespace-nowrap"
              >
                {t('banner.changeLanguage')}
              </button>
            </div>
            <button
              type="button"
              onClick={onDismissAutoLangBanner}
              aria-label={t('banner.dismiss')}
              className="p-1 rounded hover:bg-blue-100 text-slate-600 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Menu Drawer (includes 1-tap Currency switcher + Nav Links + CTA) */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 py-4 space-y-3 shadow-xl">
          {/* Quick Currency Bar for Mobile */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-[#F97316]" />
                {t('nav.currency')}
              </span>
              <span>{t('currency.ratesUpdated', { date: updatedAt })}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100">
              {SUPPORTED_CURRENCIES.map((code) => {
                const active = code === currency;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleCurrencyPick(code)}
                    className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                      active
                        ? 'bg-[#08388C] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {CURRENCY_CONFIG.currencies[code].code} ({CURRENCY_CONFIG.currencies[code].symbol})
                  </button>
                );
              })}
            </div>
          </div>

          <nav className="flex flex-col gap-1 border-t border-slate-100 pt-2">
            {navLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[42px] px-3 flex items-center rounded-lg text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-2">
            {isAuthed && isStaff ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenCrmWorkspace();
                }}
                className="min-h-[44px] px-3 py-2 rounded-lg bg-[#08388C] text-white text-xs font-bold"
              >
                {t('nav.openCrm')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuthModal('student');
                }}
                className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-300 text-[#08388C] text-xs font-bold"
              >
                {isAuthed ? t('nav.studentPortal') : t('nav.login')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onJumpToEligibility();
              }}
              className="min-h-[44px] px-3 py-2 rounded-lg bg-[#F97316] text-white text-xs font-bold"
            >
              {t('nav.checkEligibility')}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
