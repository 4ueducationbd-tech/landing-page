import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Calculator,
  Compass,
  ArrowRight,
  ArrowLeft,
  Search,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { UNIVERSITIES, PROGRAM_CATALOG } from '../data/universities';
import { EMGS_PORTAL_URL } from '../config/languages';
import { useCurrency } from '../lib/currencyContext';
import type { DegreeLevel } from '../types/admissions';

interface InteractiveToolsSectionProps {
  onApplyWithField: (field: string) => void;
}

const LEVEL_TUITION_USD_BANDS: Record<DegreeLevel, { minUsd: number; maxUsd: number }> = {
  Foundation: { minUsd: 2900, maxUsd: 5000 },
  Diploma: { minUsd: 3100, maxUsd: 5200 },
  Bachelor: { minUsd: 3600, maxUsd: 7800 },
  Master: { minUsd: 3000, maxUsd: 6800 },
  PhD: { minUsd: 3100, maxUsd: 7200 },
};

export const InteractiveToolsSection: React.FC<InteractiveToolsSectionProps> = ({
  onApplyWithField,
}) => {
  const { t } = useTranslation();
  const { formatBand, updatedAt } = useCurrency();

  const [activeTool, setActiveTool] = useState<'cost' | 'programs' | 'visa'>('cost');

  // Pure Cost Band Estimator state (no scholarship % math, no university suggestions)
  const [studyLevel, setStudyLevel] = useState<DegreeLevel>('Bachelor');
  const [livingStyle, setLivingStyle] = useState<'shared' | 'studio'>('shared');

  // Pure Program Filter state (no AI Pick / no recommendations)
  const [filterLevel, setFilterLevel] = useState<'ALL' | DegreeLevel>('ALL');
  const [filterSubject, setFilterSubject] = useState<string>('ALL');
  const [filterUniversityId, setFilterUniversityId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const costBands = useMemo(() => {
    const tuition = LEVEL_TUITION_USD_BANDS[studyLevel];
    const livingMinUsd = livingStyle === 'shared' ? 3200 : 5000;
    const livingMaxUsd = livingStyle === 'shared' ? 4600 : 7200;
    return {
      tuitionMinUsd: tuition.minUsd,
      tuitionMaxUsd: tuition.maxUsd,
      livingMinUsd,
      livingMaxUsd,
      totalMinUsd: tuition.minUsd + livingMinUsd,
      totalMaxUsd: tuition.maxUsd + livingMaxUsd,
    };
  }, [studyLevel, livingStyle]);

  const subjectOptions = useMemo(() => {
    return Array.from(new Set(PROGRAM_CATALOG.map((p) => p.subject))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterLevel, filterSubject, filterUniversityId, searchQuery]);

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PROGRAM_CATALOG.filter((p) => {
      const levelOk = filterLevel === 'ALL' || p.level === filterLevel;
      const subjOk = filterSubject === 'ALL' || p.subject === filterSubject;
      const uniOk = filterUniversityId === 'ALL' || p.universityId === filterUniversityId;
      const searchOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.universityName.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q);
      return levelOk && subjOk && uniOk && searchOk;
    });
  }, [filterLevel, filterSubject, filterUniversityId, searchQuery]);

  const pageSize = 9;
  const totalPages = Math.max(1, Math.ceil(filteredPrograms.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPrograms = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPrograms.slice(start, start + pageSize);
  }, [filteredPrograms, safePage]);

  const visaSteps =
    (t('tools.visaSteps', { returnObjects: true }) as Array<{
      step: string;
      title: string;
      desc: string;
    }>) || [];

  const realUniversities = useMemo(
    () => UNIVERSITIES.filter((u) => !u.isTodo),
    []
  );

  return (
    <section id="interactive-tools" className="py-10 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-1">
            <div className="text-xs font-semibold text-[#F97316]">{t('tools.eyebrow')}</div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C] tracking-tight">
              {t('tools.title')}
            </h2>
            <p className="text-sm text-slate-600">{t('tools.subtitle')}</p>
          </div>

          <div
            role="tablist"
            aria-label={t('tools.title')}
            className="flex flex-wrap p-1 rounded-xl bg-[#EFF6FF] border border-blue-200 gap-1 self-start lg:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTool === 'cost'}
              onClick={() => setActiveTool('cost')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTool === 'cost'
                  ? 'bg-[#08388C] text-white'
                  : 'text-[#08388C] hover:bg-white/70'
              }`}
            >
              <Calculator className="w-3.5 h-3.5 shrink-0" />
              <span>{t('tools.tabCost')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTool === 'programs'}
              onClick={() => setActiveTool('programs')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTool === 'programs'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-[#08388C] hover:bg-white/70'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{t('tools.tabPrograms')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTool === 'visa'}
              onClick={() => setActiveTool('visa')}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTool === 'visa'
                  ? 'bg-[#F97316] text-white'
                  : 'text-[#08388C] hover:bg-white/70'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>{t('tools.tabVisa')}</span>
            </button>
          </div>
        </div>

        {activeTool === 'cost' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 bg-[#F8FAFC] p-5 rounded-xl border border-slate-200 space-y-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  {t('tools.costTitle')}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{t('tools.costSubtitle')}</p>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  {t('tools.studyLevel')}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(['Foundation', 'Diploma', 'Bachelor', 'Master', 'PhD'] as DegreeLevel[]).map(
                    (lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setStudyLevel(lvl)}
                        className={`min-h-[42px] px-2.5 py-2 rounded-lg border text-xs font-bold transition-colors ${
                          studyLevel === lvl
                            ? 'bg-[#08388C] border-[#08388C] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-[#1D4ED8]'
                        }`}
                      >
                        {lvl}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  {t('tools.livingStyle')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setLivingStyle('shared')}
                    className={`min-h-[44px] py-2.5 px-3.5 rounded-lg border text-xs font-semibold text-start transition-colors ${
                      livingStyle === 'shared'
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#08388C]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t('tools.sharedHostel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLivingStyle('studio')}
                    className={`min-h-[44px] py-2.5 px-3.5 rounded-lg border text-xs font-semibold text-start transition-colors ${
                      livingStyle === 'studio'
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#08388C]'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {t('tools.privateStudio')}
                  </button>
                </div>
              </div>

              <div className="text-xs text-slate-600 pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
                <span>{t('tools.scholarshipsGeneric')}</span>
                <span className="text-[11px] text-slate-500">
                  {t('currency.ratesUpdated', { date: updatedAt })}
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#08388C] text-white p-5 rounded-xl flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="border-b border-white/15 pb-3">
                  <div className="text-xs text-blue-200">{t('tools.annualTuitionBand')}</div>
                  <div className="font-mono-nums text-lg font-bold mt-0.5">
                    {formatBand(costBands.tuitionMinUsd, costBands.tuitionMaxUsd, 'annual')}
                  </div>
                </div>
                <div className="border-b border-white/15 pb-3">
                  <div className="text-xs text-blue-200">{t('tools.annualLivingBand')}</div>
                  <div className="font-mono-nums text-lg font-bold mt-0.5">
                    {formatBand(costBands.livingMinUsd, costBands.livingMaxUsd, 'annual')}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-white/10 border border-white/15">
                  <div className="text-xs text-blue-200">{t('tools.estimatedTotalBand')}</div>
                  <div className="font-mono-nums text-xl font-extrabold text-[#FDBA74] mt-0.5">
                    {formatBand(costBands.totalMinUsd, costBands.totalMaxUsd, 'annual')}
                  </div>
                  <div className="text-[11px] text-blue-100 mt-1">
                    {t('currency.estimatedNote')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onApplyWithField(studyLevel)}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{t('tools.applyWithCounselor')}</span>
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </div>
        )}

        {activeTool === 'programs' && (
          <div className="bg-[#F8FAFC] p-4 sm:p-5 rounded-xl border border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('programs.searchPlaceholder')}
                  aria-label={t('programs.searchPlaceholder')}
                  className="w-full min-h-[42px] ps-9 pe-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <select
                aria-label={t('programs.allLevels')}
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value as 'ALL' | DegreeLevel)}
                className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="ALL">{t('programs.allLevels')}</option>
                <option value="Foundation">Foundation</option>
                <option value="Diploma">Diploma</option>
                <option value="Bachelor">Bachelor</option>
                <option value="Master">Master</option>
                <option value="PhD">PhD</option>
              </select>

              <select
                aria-label={t('programs.allSubjects')}
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="ALL">{t('programs.allSubjects')}</option>
                {subjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>

              <select
                aria-label={t('nav.universities')}
                value={filterUniversityId}
                onChange={(e) => setFilterUniversityId(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="ALL">
                  {t('universities.listedCount', { count: realUniversities.length })}
                </option>
                {realUniversities.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>{t('programs.foundCount', { count: filteredPrograms.length })}</span>
              <span>{t('currency.estimatedNote')}</span>
            </div>

            {paginatedPrograms.length === 0 ? (
              <div className="p-6 text-center bg-white rounded-xl border border-slate-200 text-xs text-slate-600">
                {t('programs.noMatches')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {paginatedPrograms.map((prog) => (
                  <div
                    key={prog.id}
                    className="p-4 rounded-xl border border-slate-200 hover:border-[#1D4ED8] bg-white flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#1D4ED8]">
                          {prog.level} · {prog.duration}
                        </span>
                        <span className="text-slate-500 truncate max-w-[120px]">{prog.subject}</span>
                      </div>
                      <h3 className="font-display font-bold text-sm text-slate-900 leading-snug">
                        {prog.title}
                      </h3>
                      <div className="text-xs text-slate-600">
                        {prog.universityName} · {prog.city}
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-end justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-slate-500">
                          {t('currency.estimatedAnnualTuition')}
                        </div>
                        <div className="font-mono-nums text-xs font-bold text-[#08388C]">
                          {formatBand(
                            Math.max(2000, Math.round(prog.tuitionAnnualUsd * 0.9)),
                            Math.round(prog.tuitionAnnualUsd * 1.15),
                            'annual'
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onApplyWithField(prog.subject)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#F97316] text-[#08388C] hover:text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                      >
                        {t('programs.askCounselor')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                  <span>{t('form.back')}</span>
                </button>
                <div className="text-xs font-semibold text-slate-600 font-mono-nums">
                  {safePage} / {totalPages}
                </div>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <span>{t('form.next')}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            )}
          </div>
        )}

        {activeTool === 'visa' && (
          <div className="bg-[#F8FAFC] p-5 rounded-xl border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  {t('tools.visaTitle')}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">{t('tools.visaSubtitle')}</p>
              </div>
              <a
                href={EMGS_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#08388C] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors"
              >
                <span>{t('tools.emgsPortalLink')}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {visaSteps.map((item) => (
                <div
                  key={item.step}
                  className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5"
                >
                  <div className="text-xs font-bold text-[#F97316]">{item.step}</div>
                  <h4 className="font-display font-bold text-sm text-[#08388C] leading-snug">
                    {item.title}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
