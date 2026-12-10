import React, { useState, useMemo, useEffect } from 'react';
import {
  Calculator,
  Compass,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Sparkles,
  Search,
  GraduationCap,
  ExternalLink,
} from 'lucide-react';
import { UNIVERSITIES, PROGRAM_CATALOG } from '../data/universities';
import type { DegreeLevel, Language } from '../types/admissions';

interface InteractiveToolsSectionProps {
  language: Language;
  onApplyWithBudget: (field: string) => void;
}

const EMGS_MILESTONES = [
  {
    step: '01',
    percent: 15,
    days: 'Day 1',
    titleEn: 'New Application & Transcript Audit',
    titleBn: 'নতুন আবেদন ও ডকুমেন্ট যাচাই',
    descEn:
      '4U counselors verify your SSC/HSC GPA or Bachelor CGPA, passport validity, and match eligible Malaysian universities.',
    descBn:
      'কাউন্সেলর আপনার SSC/HSC GPA বা স্নাতক CGPA এবং পাসপোর্টের মেয়াদ যাচাই করে সেরা বিশ্ববিদ্যালয় নির্বাচন করেন।',
  },
  {
    step: '02',
    percent: 30,
    days: 'Day 2–5',
    titleEn: 'Offer Letter (LOE) Issued',
    titleBn: 'অফার লেটার (LOE) সংগ্রহ',
    descEn:
      'Direct university admission portal submission yields your conditional or unconditional Offer Letter in 3–7 days.',
    descBn:
      'সরাসরি বিশ্ববিদ্যালয় পোর্টালে আবেদনের ৩–৭ কর্মদিবসে আপনার অফার লেটার ইস্যু হয়।',
  },
  {
    step: '03',
    percent: 55,
    days: 'Week 2',
    titleEn: 'EMGS eVAL Submission (35%–55%)',
    titleBn: 'EMGS eVAL সাবমিশন (৩৫%–৫৫%)',
    descEn:
      'Health screening at an EMGS-approved clinic in Dhaka/Khulna plus digital registration on the EMGS portal.',
    descBn:
      'অনুমোদিত মেডিকেল সেন্টারে স্বাস্থ্য পরীক্ষা ও EMGS পোর্টালে ফাইল রেজিস্ট্রেশন সম্পন্ন হয়।',
  },
  {
    step: '04',
    percent: 80,
    days: 'Week 4–5',
    titleEn: 'eVAL Approved (80%) & SEV Stamping',
    titleBn: 'eVAL অনুমোদন (৮০%) ও SEV স্ট্যাম্পিং',
    descEn:
      'Malaysian Immigration approves your Electronic Visa Approval Letter (eVAL), followed by Single Entry Visa (SEV) in Dhaka.',
    descBn:
      'মালয়েশিয়া ইমিগ্রেশন থেকে eVAL অনুমোদন এবং ঢাকার VFS থেকে সিঙ্গেল এন্ট্রি ভিসা (SEV) সম্পন্ন হয়।',
  },
  {
    step: '05',
    percent: 100,
    days: 'Week 6',
    titleEn: 'Flight Booking & Fly to MY (KLIA Pickup)',
    titleBn: 'ফ্লাইট বুকিং ও মালয়েশিয়া যাত্রা',
    descEn:
      'Pre-departure briefing in Khulna/online, student hostel check-in, and airport pickup at Kuala Lumpur (KLIA).',
    descBn:
      'প্রি-ডিপারচার ব্রিফিং, ছাত্রাবাস নিশ্চিতকরণ এবং কুয়ালালামপুর এয়ারপোর্ট (KLIA) রিসিপশন।',
  },
];

export const InteractiveToolsSection: React.FC<InteractiveToolsSectionProps> = ({
  language,
  onApplyWithBudget,
}) => {
  const isBn = language === 'bn';
  const [activeTool, setActiveTool] = useState<'calculator' | 'finder' | 'emgs'>('calculator');

  // Cost & Scholarship Estimator state (with Bachelor GPA 5.0 vs Master/PhD CGPA 4.0 toggle)
  const [studyTrack, setStudyTrack] = useState<'bachelor' | 'master'>('bachelor');
  const [gpa, setGpa] = useState<number>(4.5);
  const [tier, setTier] = useState<'affordable' | 'standard' | 'premium'>('standard');
  const [housing, setHousing] = useState<'shared' | 'studio'>('shared');
  const [includeBreakWork, setIncludeBreakWork] = useState<boolean>(true);

  // Program & All-Partner Catalog Finder State (~730+ programs from 4ueducation.com/programs)
  const [filterLevel, setFilterLevel] = useState<'ALL' | DegreeLevel>('ALL');
  const [filterSubject, setFilterSubject] = useState<string>('ALL');
  const [filterUniversityId, setFilterUniversityId] = useState<string>('ALL');
  const [maxBudgetUsd, setMaxBudgetUsd] = useState<number>(25000);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // AI University & Program Selector State
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRecommendation, setAiRecommendation] = useState<{
    recommendedUniversityIds: string[];
    recommendedProgramIds: string[];
    explanation: string;
    usedAi: boolean;
  } | null>(null);

  // EMGS Simulator state
  const [selectedMilestoneIdx, setSelectedMilestoneIdx] = useState<number>(2);

  const handleTrackSwitch = (next: 'bachelor' | 'master') => {
    setStudyTrack(next);
    setGpa(next === 'master' ? 3.3 : 4.5);
  };

  const estimate = useMemo(() => {
    const isMaster = studyTrack === 'master';
    const baseTuition = isMaster
      ? tier === 'affordable'
        ? 2900
        : tier === 'standard'
        ? 4800
        : 7600
      : tier === 'affordable'
      ? 3300
      : tier === 'standard'
      ? 5400
      : 8400;

    let scholarshipPct = 10;
    if (isMaster) {
      if (gpa >= 3.7) scholarshipPct = 35;
      else if (gpa >= 3.3) scholarshipPct = 25;
      else if (gpa >= 2.9) scholarshipPct = 15;
    } else {
      if (gpa >= 4.8) scholarshipPct = 40;
      else if (gpa >= 4.4) scholarshipPct = 25;
      else if (gpa >= 4.0) scholarshipPct = 15;
    }

    const netTuitionUsd = Math.round(baseTuition * (1 - scholarshipPct / 100));
    const monthlyLivingUsd = housing === 'shared' ? 290 : 480;
    const annualLivingUsd = monthlyLivingUsd * 12;
    const partTimeOffsetUsd = includeBreakWork ? 1200 : 0;
    const netFirstYearUsd = Math.max(2800, netTuitionUsd + annualLivingUsd - partTimeOffsetUsd);
    const netFirstYearBdtLakh = ((netFirstYearUsd * 120) / 100000).toFixed(1);

    const unis = isMaster
      ? tier === 'affordable'
        ? 'Lincoln · ALFA · UNITAR'
        : tier === 'standard'
        ? 'MAHSA · MSU · UNITEN · UoC'
        : 'APU · Swinburne Sarawak'
      : tier === 'affordable'
      ? 'Kings UCM · Lincoln · ALFA · FIM'
      : tier === 'standard'
      ? 'MAHSA · MSU · UCMI · City U · UNIMY'
      : 'APU · BAC · Swinburne Sarawak';

    return {
      scholarshipPct,
      netTuitionUsd,
      monthlyLivingUsd,
      netFirstYearUsd,
      netFirstYearBdtLakh,
      unis,
    };
  }, [studyTrack, gpa, tier, housing, includeBreakWork]);

  const subjectOptions = useMemo(() => {
    const unique = Array.from(new Set(PROGRAM_CATALOG.map((p) => p.subject))).sort((a, b) => a.localeCompare(b));
    return unique;
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterLevel, filterSubject, filterUniversityId, maxBudgetUsd, searchQuery, aiRecommendation]);

  const filteredPrograms = useMemo(() => {
    const matched = PROGRAM_CATALOG.filter((p) => {
      const levelOk = filterLevel === 'ALL' || p.level === filterLevel;
      const subjOk = filterSubject === 'ALL' || p.subject === filterSubject;
      const uniOk = filterUniversityId === 'ALL' || p.universityId === filterUniversityId;
      const budgetOk = maxBudgetUsd >= 25000 || p.tuitionAnnualUsd <= maxBudgetUsd || p.fromPage12;
      const q = searchQuery.trim().toLowerCase();
      const searchOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.universityName.toLowerCase().includes(q) ||
        p.subject.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q);
      return levelOk && subjOk && uniOk && budgetOk && searchOk;
    });

    if (!aiRecommendation) return matched;
    return [...matched].sort((a, b) => {
      const aScore =
        (aiRecommendation.recommendedProgramIds.includes(a.id) ? 2 : 0) +
        (aiRecommendation.recommendedUniversityIds.includes(a.universityId) ? 1 : 0);
      const bScore =
        (aiRecommendation.recommendedProgramIds.includes(b.id) ? 2 : 0) +
        (aiRecommendation.recommendedUniversityIds.includes(b.universityId) ? 1 : 0);
      return bScore - aScore;
    });
  }, [filterLevel, filterSubject, filterUniversityId, maxBudgetUsd, searchQuery, aiRecommendation]);

  const pageSize = 12;
  const totalPages = Math.max(1, Math.ceil(filteredPrograms.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedPrograms = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredPrograms.slice(start, start + pageSize);
  }, [filteredPrograms, safePage]);

  const runAiPickUniversity = async (switchToFinder = true) => {
    if (switchToFinder) setActiveTool('finder');
    setAiLoading(true);
    try {
      const targetLevel: DegreeLevel =
        filterLevel !== 'ALL' ? filterLevel : studyTrack === 'master' ? 'Master' : 'Bachelor';
      const res = await fetch('/api/ai/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          degreeLevel: targetLevel,
          gpa,
          gpaScale: studyTrack === 'master' ? '4.0' : '5.0',
          budgetUsd: estimate.netTuitionUsd + 1000,
          preferredSubject: filterSubject === 'ALL' ? 'All' : filterSubject,
          language,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAiRecommendation({
          recommendedUniversityIds: data.recommendedUniversityIds || [],
          recommendedProgramIds: data.recommendedProgramIds || [],
          explanation: data.explanation || '',
          usedAi: Boolean(data.usedAi),
        });
        if (filterLevel === 'ALL') {
          setFilterLevel(targetLevel);
        }
      }
    } catch {
      // Fallback handled on client if network fails
    } finally {
      setAiLoading(false);
    }
  };

  const activeMilestone = EMGS_MILESTONES[selectedMilestoneIdx];

  return (
    <section id="interactive-tools" className="py-16 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:pr-48 xl:pr-44 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="max-w-2xl space-y-2">
            <div className="text-xs font-semibold text-[#F97316]">
              {isBn ? 'ইন্টারেক্টিভ মালয়েশিয়া প্ল্যানিং ও AI কোর্স ফাইন্ডার' : 'Interactive Malaysia Planning & AI Program Finder'}
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#08388C] tracking-tight">
              {isBn
                ? 'স্নাতক/মাস্টার্স স্কলারশিপ ক্যালকুলেটর ও ১৯+ পার্টনার প্রোগ্রাম'
                : 'Live Scholarship Estimator & AI Program Finder'}
            </h2>
          </div>

          <div className="flex flex-wrap p-1 rounded-xl bg-[#EFF6FF] border border-blue-200 gap-1 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setActiveTool('calculator')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTool === 'calculator'
                  ? 'bg-[#08388C] text-white shadow-xs'
                  : 'text-[#08388C] hover:bg-white/70'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{isBn ? 'খরচ ও স্কলারশিপ' : 'Scholarship Calculator'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('finder')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTool === 'finder'
                  ? 'bg-[#1D4ED8] text-white shadow-xs'
                  : 'text-[#08388C] hover:bg-white/70'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {isBn ? `সব ${PROGRAM_CATALOG.length}+ প্রোগ্রাম ও AI` : `All ${PROGRAM_CATALOG.length}+ Programs & AI`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('emgs')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                activeTool === 'emgs'
                  ? 'bg-[#F97316] text-white shadow-xs'
                  : 'text-[#08388C] hover:bg-white/70'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{isBn ? 'EMGS ভিসা ধাপ' : 'EMGS Visa Preview'}</span>
            </button>
          </div>
        </div>

        {activeTool === 'calculator' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 bg-[#F8FAFC] p-6 rounded-xl border border-slate-200 space-y-5">
              {/* GPA / CGPA Slider */}
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2">
                  <span>
                    {studyTrack === 'master'
                      ? isBn
                        ? 'আপনার স্নাতক CGPA (৪.০ স্কেল — মাস্টার্স / PhD)'
                        : 'Your Bachelor CGPA (4.0 Scale — Master / PhD)'
                      : isBn
                      ? 'আপনার HSC / SSC GPA (৫.০ স্কেল — ব্যাচেলর / ফাউন্ডেশন)'
                      : 'Your HSC / SSC GPA (5.0 Scale — Bachelor / Diploma)'}
                  </span>
                  <span className="font-mono-nums text-sm font-bold text-[#08388C]">
                    {gpa.toFixed(2)} / {studyTrack === 'master' ? '4.00' : '5.00'}
                  </span>
                </div>
                <input
                  type="range"
                  min={studyTrack === 'master' ? 2.2 : 3.0}
                  max={studyTrack === 'master' ? 4.0 : 5.0}
                  step={0.05}
                  value={gpa}
                  onChange={(e) => setGpa(parseFloat(e.target.value))}
                  className="w-full accent-[#F97316] cursor-pointer"
                />
              </div>

              {/* Study Track Selector (Directly below slider per user feedback) */}
              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  {isBn ? 'ডিগ্রি স্তর নির্বাচন করুন (স্নাতক বনাম মাস্টার্স)' : 'Student Study Level (Bachelor vs Master / PhD)'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleTrackSwitch('bachelor')}
                    className={`py-2.5 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                      studyTrack === 'bachelor'
                        ? 'bg-[#08388C] border-[#08388C] text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#1D4ED8]'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 text-[#FDBA74]" />
                    <span>{isBn ? 'ফাউন্ডেশন / ডিপ্লোমা / ব্যাচেলর' : 'Foundation / Diploma / Bachelor (5.0)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTrackSwitch('master')}
                    className={`py-2.5 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                      studyTrack === 'master'
                        ? 'bg-[#F97316] border-[#F97316] text-white shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#F97316]'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4" />
                    <span>{isBn ? 'মাস্টার্স / MBA / PhD শিক্ষার্থী' : 'Master / MBA / PhD Students (4.0 CGPA)'}</span>
                  </button>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  {isBn ? 'বিশ্ববিদ্যালয়ের টিউশন স্তর নির্বাচন করুন' : 'Partner University Tuition Tier'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'affordable' as const,
                      title: studyTrack === 'master' ? 'Lincoln / ALFA / UNITAR' : 'Kings / Lincoln / ALFA',
                      price: studyTrack === 'master' ? '$2.9k / yr' : '$3.3k / yr',
                    },
                    {
                      id: 'standard' as const,
                      title: studyTrack === 'master' ? 'MSU / MAHSA / UNITEN' : 'MAHSA / MSU / UCMI',
                      price: studyTrack === 'master' ? '$4.8k / yr' : '$5.4k / yr',
                    },
                    {
                      id: 'premium' as const,
                      title: studyTrack === 'master' ? 'APU / Swinburne' : 'APU / BAC / Swinburne',
                      price: studyTrack === 'master' ? '$7.6k / yr' : '$8.4k / yr',
                    },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTier(item.id)}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        tier === item.id
                          ? 'bg-white border-[#1D4ED8] ring-2 ring-blue-100 text-[#08388C]'
                          : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white'
                      }`}
                    >
                      <div className="text-xs font-bold">{item.title}</div>
                      <div className="text-[11px] font-mono-nums text-slate-500 mt-0.5">{item.price}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    {isBn ? 'আবাসন ব্যবস্থা' : 'Accommodation Preference'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setHousing('shared')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        housing === 'shared'
                          ? 'bg-[#08388C] border-[#08388C] text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {isBn ? 'শেয়ার্ড হোস্টেল' : 'Shared Hostel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHousing('studio')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                        housing === 'studio'
                          ? 'bg-[#08388C] border-[#08388C] text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {isBn ? 'সিঙ্গেল স্টুডিও' : 'Private Studio'}
                    </button>
                  </div>
                </div>

                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => setIncludeBreakWork((prev) => !prev)}
                    className={`w-full py-2.5 px-3 rounded-lg border text-xs font-semibold flex items-center justify-between transition-colors ${
                      includeBreakWork
                        ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#08388C]'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <span>
                      {isBn ? 'সেমিস্টার ব্রেকে খণ্ডকালীন কাজ (-$১,২০০)' : 'Semester-Break Part-Time (-$1,200)'}
                    </span>
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${includeBreakWork ? 'text-[#F97316]' : 'text-slate-300'}`}
                    />
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#08388C] text-white p-6 rounded-xl flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-white/15 pb-3">
                  <span className="text-xs text-blue-200">
                    {isBn ? 'সম্ভাব্য মেরিট স্কলারশিপ' : 'Estimated Merit Waiver'}
                  </span>
                  <span className="font-mono-nums text-xl font-extrabold text-[#FDBA74]">
                    Up to {estimate.scholarshipPct}% OFF
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-[11px] text-blue-200">
                      {isBn ? 'নিট টিউশন ফি / বছর' : 'Net Tuition / Year'}
                    </div>
                    <div className="font-mono-nums text-2xl font-bold mt-0.5">
                      ${estimate.netTuitionUsd.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-blue-200">
                      {isBn ? 'মাসিক থাকা-খাওয়া' : 'Monthly Living'}
                    </div>
                    <div className="font-mono-nums text-2xl font-bold mt-0.5">
                      ${estimate.monthlyLivingUsd}/mo
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-lg bg-white/10 border border-white/15 space-y-1">
                  <div className="text-[11px] text-blue-200">
                    {isBn ? 'প্রথম বছরের আনুমানিক নিট খরচ (টিউশন + থাকা)' : 'Estimated 1st-Year Net Total'}
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono-nums text-2xl font-extrabold text-[#F97316]">
                      ${estimate.netFirstYearUsd.toLocaleString()} USD
                    </span>
                    <span className="font-mono-nums text-xs text-blue-100">
                      ≈ {estimate.netFirstYearBdtLakh} Lakh BDT
                    </span>
                  </div>
                  <div className="text-[11px] text-blue-100 pt-1">
                    {isBn ? 'উপযুক্ত বিশ্ববিদ্যালয়:' : 'Best Matches:'} {estimate.unis}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => runAiPickUniversity(true)}
                  className="w-full py-2.5 px-4 rounded-lg bg-white text-[#08388C] hover:bg-blue-50 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-[#F97316]" />
                  <span>
                    {isBn
                      ? 'এই রেজাল্টে AI দিয়ে সঠিক বিশ্ববিদ্যালয় বাছুন'
                      : 'AI Pick Exact University & Program'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyWithBudget(studyTrack === 'master' ? 'Business & MBA' : 'Computer Science & AI')
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{isBn ? 'এই বাজেটে যোগ্যতা যাচাই করুন' : 'Lock This Budget in Eligibility Checker'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : activeTool === 'finder' ? (
          <div className="bg-[#F8FAFC] p-5 sm:p-6 rounded-xl border border-slate-200 space-y-5">
            {/* Multi-Filter Bar across all 19 Partner Universities & 4ueducation.com/programs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={isBn ? 'কোর্স বা বিশ্ববিদ্যালয় খুঁজুন...' : 'Search DBA, DDS, MBA, AI...'}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <select
                aria-label="Filter programs by degree level"
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value as 'ALL' | DegreeLevel)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="ALL">{isBn ? 'সব ডিগ্রি লেভেল' : 'All Study Levels'}</option>
                <option value="Foundation">Foundation</option>
                <option value="Diploma">Diploma</option>
                <option value="Bachelor">Bachelor</option>
                <option value="Master">Master</option>
                <option value="PhD">PhD / DBA</option>
              </select>

              <select
                aria-label="Filter programs by subject"
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="ALL">{isBn ? 'সব বিষয়' : 'All Subjects'}</option>
                {subjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter programs by partner university"
                value={filterUniversityId}
                onChange={(e) => setFilterUniversityId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                <option value="ALL">{isBn ? 'সব ১৯টি পার্টনার বিশ্ববিদ্যালয়' : 'All 19 Partner Universities'}</option>
                {UNIVERSITIES.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={aiLoading}
                onClick={() => runAiPickUniversity(false)}
                className="py-2 px-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {aiLoading
                    ? isBn
                      ? 'AI বিশ্লেষণ করছে...'
                      : 'AI Matching...'
                    : isBn
                    ? 'AI সেরা ম্যাচ খুঁজুন'
                    : 'AI Pick Best Match'}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
              <span>
                {isBn
                  ? `দেখানো হচ্ছে ${filteredPrograms.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–${Math.min(
                      safePage * pageSize,
                      filteredPrograms.length
                    )} (মোট ${filteredPrograms.length}টি মালয়েশিয়ান প্রোগ্রাম)`
                  : `Showing ${filteredPrograms.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–${Math.min(
                      safePage * pageSize,
                      filteredPrograms.length
                    )} of ${filteredPrograms.length} verified programs from 4ueducation.com/programs`}
              </span>
              <div className="flex items-center gap-3">
                <label htmlFor="budget-filter" className="font-semibold text-slate-700">
                  {isBn ? 'বার্ষিক বাজেট সীমা:' : 'Max Annual Tuition:'}{' '}
                  <span className="font-mono-nums text-[#08388C]">
                    {maxBudgetUsd >= 25000 ? 'All Budgets' : `$${maxBudgetUsd.toLocaleString()}`}
                  </span>
                </label>
                <input
                  id="budget-filter"
                  type="range"
                  min={2500}
                  max={25000}
                  step={500}
                  value={maxBudgetUsd}
                  onChange={(e) => setMaxBudgetUsd(Number(e.target.value))}
                  className="w-32 accent-[#1D4ED8]"
                />
              </div>
            </div>

            {aiRecommendation && (
              <div className="p-4 rounded-xl bg-[#08388C] text-white space-y-2 border border-blue-800 shadow-md">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#FDBA74] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isBn
                        ? 'আপনার GPA ও বাজেট অনুযায়ী AI সুপারিশ'
                        : 'AI University & Program Recommendation'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiRecommendation(null)}
                    className="text-[11px] text-blue-200 hover:text-white underline"
                  >
                    Clear
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-blue-50 leading-relaxed">{aiRecommendation.explanation}</p>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginatedPrograms.map((prog) => {
                const isAiPick =
                  aiRecommendation?.recommendedProgramIds.includes(prog.id) ||
                  aiRecommendation?.recommendedUniversityIds.includes(prog.universityId);
                return (
                  <div
                    key={prog.id}
                    className={`p-4 rounded-xl border bg-white flex flex-col justify-between space-y-3 transition-colors ${
                      isAiPick
                        ? 'border-[#F97316] ring-2 ring-orange-100 shadow-sm'
                        : 'border-slate-200 hover:border-[#1D4ED8]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#1D4ED8]">
                          {prog.rawLevel ? prog.rawLevel : prog.level} · {prog.duration}
                        </span>
                        {isAiPick ? (
                          <span className="font-bold text-[#F97316] flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            AI Pick
                          </span>
                        ) : (
                          <span className="text-slate-400 font-medium truncate max-w-[110px]">
                            {prog.subject}
                          </span>
                        )}
                      </div>
                      <h3 className="font-display font-bold text-sm text-slate-900 leading-snug">
                        {prog.title}
                      </h3>
                      <div className="text-xs font-medium text-slate-600">
                        {prog.universityName} ({prog.city})
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-mono-nums text-xs font-bold text-[#08388C]">
                          {prog.tuitionRmTotal}
                        </div>
                        <div className="text-[11px] font-mono-nums text-slate-500">
                          ≈ ${prog.tuitionAnnualUsd.toLocaleString()} USD/yr
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {prog.url && (
                          <a
                            href={prog.url}
                            target="_blank"
                            rel="noreferrer"
                            title="View full program syllabus on 4ueducation.com"
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#1D4ED8] hover:border-[#1D4ED8] transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onApplyWithBudget(prog.subject)}
                          className="px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#F97316] text-[#08388C] hover:text-white text-xs font-bold transition-colors"
                        >
                          {isBn ? 'আবেদন করুন' : 'Apply →'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Bar across all 725+ programs */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isBn ? 'পূর্ববর্তী' : 'Previous'}</span>
                </button>

                <div className="text-xs font-semibold text-slate-600 font-mono-nums">
                  Page {safePage} / {totalPages}
                </div>

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-bold text-slate-700 flex items-center gap-1.5"
                >
                  <span>{isBn ? 'পরবর্তী' : 'Next'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-[#F8FAFC] p-6 rounded-xl border border-slate-200 space-y-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[#08388C]">
                <span>{isBn ? 'EMGS স্টুডেন্ট পাস অগ্রগতি' : 'EMGS Student Pass Tracker'}</span>
                <span className="font-mono-nums text-sm font-bold text-[#F97316]">
                  {activeMilestone.percent}% · {activeMilestone.days}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#1D4ED8] to-[#F97316] transition-all duration-300"
                  style={{ width: `${activeMilestone.percent}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {EMGS_MILESTONES.map((m, idx) => {
                const active = idx === selectedMilestoneIdx;
                return (
                  <button
                    key={m.step}
                    type="button"
                    onClick={() => setSelectedMilestoneIdx(idx)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      active
                        ? 'bg-[#08388C] border-[#08388C] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-[#1D4ED8]'
                    }`}
                  >
                    <div
                      className={`text-[11px] font-mono-nums font-bold ${
                        active ? 'text-[#FDBA74]' : 'text-[#F97316]'
                      }`}
                    >
                      {m.step} · {m.percent}%
                    </div>
                    <div className="text-xs font-bold mt-1 leading-snug">
                      {isBn ? m.titleBn : m.titleEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 max-w-2xl">
                <div className="text-xs font-bold text-[#1D4ED8] font-mono-nums">
                  {activeMilestone.days} · {activeMilestone.percent}% EMGS Milestone
                </div>
                <h3 className="font-display font-bold text-base text-[#08388C]">
                  {isBn ? activeMilestone.titleBn : activeMilestone.titleEn}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {isBn ? activeMilestone.descBn : activeMilestone.descEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onApplyWithBudget('Computer Science & AI')}
                className="px-4 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <span>{isBn ? 'ফাইল শুরু করুন' : 'Start Free File'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
