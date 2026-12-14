import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ArrowRight, ArrowLeft, MessageCircle, MapPin, Phone } from 'lucide-react';
import { useCurrency } from '../lib/currencyContext';
import { WHATSAPP_COUNSELOR_URL } from '../config/languages';
import { SUPPORTED_COUNTRIES } from '../data/universities';
import type {
  CounselingMode,
  DegreeLevel,
  GpaScale,
  Language,
  LeadRecord,
  StudyCountry,
} from '../types/admissions';

interface EligibilityFormProps {
  language: Language;
  preselectedField?: string;
  selectedCountry?: StudyCountry;
  authToken?: string | null;
  studentMemberCode?: string;
  onLeadIngested: (lead: LeadRecord, sheetRow: Record<string, unknown>) => void;
}

const BUDGET_BANDS = [
  { id: '4000', minUsd: 3000, maxUsd: 4500 },
  { id: '6000', minUsd: 4500, maxUsd: 6500 },
  { id: '8000', minUsd: 6500, maxUsd: 9000 },
  { id: '10500', minUsd: 9000, maxUsd: 13000 },
];

export const EligibilityForm: React.FC<EligibilityFormProps> = ({
  language,
  preselectedField,
  selectedCountry,
  authToken,
  studentMemberCode,
  onLeadIngested,
}) => {
  const { t } = useTranslation();
  const { formatBand, updatedAt } = useCurrency();

  const [step, setStep] = useState<1 | 2>(1);
  const [targetCountry, setTargetCountry] = useState<StudyCountry>(selectedCountry || 'Malaysia');
  const [degreeLevel, setDegreeLevel] = useState<DegreeLevel>('Bachelor');
  const [gpaScale, setGpaScale] = useState<GpaScale>('5.0');
  const [gpa, setGpa] = useState('4.25');
  const [englishStatus, setEnglishStatus] = useState('IELTS Equivalent');
  const [budgetUsd, setBudgetUsd] = useState('6000');

  const [preferredField, setPreferredField] = useState(preselectedField || '');
  const [targetIntake, setTargetIntake] = useState('September 2026');
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [counselingMode, setCounselingMode] = useState<CounselingMode>('Online WhatsApp Consultation');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultLead, setResultLead] = useState<LeadRecord | null>(null);

  useEffect(() => {
    if (preselectedField) {
      setPreferredField(preselectedField);
    }
  }, [preselectedField]);

  useEffect(() => {
    if (selectedCountry) {
      setTargetCountry(selectedCountry);
    }
  }, [selectedCountry]);

  const handleScaleChange = (nextScale: GpaScale) => {
    setGpaScale(nextScale);
    setGpa(nextScale === '5.0' ? '4.25' : '3.30');
  };

  const handleNext = () => {
    setError('');
    const numGpa = parseFloat(gpa);
    const maxGpa = gpaScale === '5.0' ? 5.0 : 4.0;
    if (!Number.isFinite(numGpa) || numGpa < 1.0 || numGpa > maxGpa) {
      setError(t('form.validationGpa'));
      return;
    }
    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanedDigits = whatsapp.replace(/\D/g, '');
    if (!fullName.trim()) {
      setError(t('form.validationRequired'));
      return;
    }
    if (cleanedDigits.length < 8) {
      setError(t('form.validationWhatsapp'));
      return;
    }

    setSubmitting(true);
    try {
      const params = new URLSearchParams(window.location.search);
      const fieldText = preferredField.trim() || 'General Studies';
      const fieldWithCountry =
        targetCountry === 'Malaysia' ? fieldText : `${fieldText} (${targetCountry})`;

      const payload = {
        full_name: fullName.trim(),
        whatsapp: whatsapp.trim(),
        email: email.trim() || undefined,
        // Keep Malaysia for current backend/rules compatibility until multi-country rule update is approved
        target_country: 'Malaysia',
        degree_level: degreeLevel,
        gpa: parseFloat(gpa),
        gpa_scale: gpaScale,
        english_status: englishStatus,
        budget_usd: Number(budgetUsd) || 6000,
        target_intake: targetIntake,
        preferred_field: fieldWithCountry.slice(0, 80),
        counseling_mode: counselingMode,
        preferred_language: language === 'bn' ? 'bn' : 'en',
        utm_source: params.get('utm_source') || 'website_landing',
        utm_campaign: params.get('utm_campaign') || 'study_abroad_2026',
        source: 'Website Form',
      };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      let finalLead: LeadRecord | null = null;
      let sheetRow: Record<string, unknown> = {};

      try {
        const res = await fetch('/api/v1/leads/ingest', {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.ok && data.lead) {
            finalLead = {
              ...(data.lead as LeadRecord),
              target_country: targetCountry,
              preferred_language: language,
              student_id: studentMemberCode,
              recommended_universities: [],
            };
            sheetRow = data.googleSheetRow || {};
          }
        }
      } catch {
        // Handled cleanly below when backend ingest endpoint requires staff/auth or is offline
      }

      if (!finalLead) {
        const now = new Date().toISOString();
        finalLead = {
          id: `LD-4U-${Date.now().toString().slice(-6)}`,
          tenant_id: '4u-education-bd',
          student_id: studentMemberCode,
          full_name: fullName.trim(),
          whatsapp: whatsapp.trim(),
          email: email.trim() || undefined,
          target_country: targetCountry,
          degree_level: degreeLevel,
          gpa: parseFloat(gpa),
          gpa_scale: gpaScale,
          english_status: englishStatus,
          budget_usd: Number(budgetUsd) || 6000,
          target_intake: targetIntake,
          preferred_field: fieldWithCountry.slice(0, 80),
          counseling_mode: counselingMode,
          preferred_language: language,
          utm_source: params.get('utm_source') || 'website_landing',
          utm_campaign: params.get('utm_campaign') || 'study_abroad_2026',
          source: 'Website Form',
          score: 75,
          score_breakdown: {
            academicFit: 25,
            financialReadiness: 22,
            intakeUrgency: 15,
            engagementVelocity: 13,
            total: 75,
          },
          temperature: 'Warm',
          lead_stage: 'New Application',
          lead_status: 'Ongoing process',
          recommended_universities: [],
          created_at: now,
          updated_at: now,
        };
      }

      setResultLead(finalLead);
      onLeadIngested(finalLead, sheetRow);
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsappHref = (lead: LeadRecord) => {
    const selectedBand = BUDGET_BANDS.find((b) => b.id === budgetUsd) || BUDGET_BANDS[1];
    const bandDisplay = formatBand(selectedBand.minUsd, selectedBand.maxUsd, 'annual');
    const lines = [
      `Hello 4U Education! I submitted an eligibility inquiry.`,
      `Reference: ${lead.id}`,
      lead.student_id ? `Student ID: ${lead.student_id}` : '',
      `Name: ${lead.full_name}`,
      `Country: ${lead.target_country}`,
      `Degree: ${lead.degree_level} (${lead.preferred_field})`,
      `GPA: ${lead.gpa}/${lead.gpa_scale} · English: ${lead.english_status}`,
      `Estimated Budget Band: ${bandDisplay}`,
      `Mode: ${lead.counseling_mode}`,
    ].filter(Boolean);
    return `${WHATSAPP_COUNSELOR_URL}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  if (resultLead) {
    return (
      <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-lg p-5 space-y-4">
        <div className="flex items-start gap-3 pb-3 border-b border-slate-200">
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="font-display font-bold text-lg text-[#08388C] leading-snug">
              {t('form.submittedTitle')}
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              {t('form.submittedSubtitle')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs bg-[#F8FAFC] p-3 rounded-lg border border-slate-200">
          <div>
            <span className="text-slate-500 block">{t('form.referenceCode')}</span>
            <span className="font-mono-nums font-bold text-[#08388C]">{resultLead.id}</span>
          </div>
          <div>
            <span className="text-slate-500 block">{t('form.targetCountry')}</span>
            <span className="font-semibold text-slate-900">
              {t(`countries.${resultLead.target_country}`)}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed bg-[#EFF6FF] border border-blue-100 rounded-lg p-3">
          {t('form.counselorFollowup')}
        </p>

        <div className="space-y-2">
          <a
            href={buildWhatsappHref(resultLead)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] py-2.5 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{t('form.whatsappNow')}</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setResultLead(null);
              setStep(1);
            }}
            className="w-full min-h-[44px] py-2 px-4 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            {t('form.submitAnother')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-lg p-5">
      <div className="mb-4">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h2 className="font-display font-bold text-lg text-[#08388C] leading-snug">
            {t('form.heading')}
          </h2>
          <span className="text-[11px] font-semibold text-[#1D4ED8] whitespace-nowrap shrink-0">
            {t('form.stepOf', { current: step, total: 2 })}
          </span>
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">{t('form.subheading')}</p>
      </div>

      {/* 2-Step Progress Bar */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        {[t('form.step1'), t('form.step2')].map((label, idx) => {
          const stepNum = (idx + 1) as 1 | 2;
          const active = step === stepNum;
          const done = step > stepNum;
          return (
            <div key={label} className="space-y-1">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  active ? 'bg-[#F97316]' : done ? 'bg-[#1D4ED8]' : 'bg-slate-200'
                }`}
              />
              <div
                className={`text-[11px] truncate ${
                  active ? 'text-[#08388C] font-semibold' : done ? 'text-[#1D4ED8] font-medium' : 'text-slate-500'
                }`}
              >
                {stepNum}. {label}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {step === 1 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="elig-country" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.targetCountry')}
                </label>
                <select
                  id="elig-country"
                  value={targetCountry}
                  onChange={(e) => setTargetCountry(e.target.value as StudyCountry)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {t(`countries.${c}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="elig-degree" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.degreeLevel')}
                </label>
                <select
                  id="elig-degree"
                  value={degreeLevel}
                  onChange={(e) => setDegreeLevel(e.target.value as DegreeLevel)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                >
                  <option value="Foundation">Foundation</option>
                  <option value="Diploma">Diploma</option>
                  <option value="Bachelor">Bachelor</option>
                  <option value="Master">Master</option>
                  <option value="PhD">PhD</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="elig-gpa" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.gpa')} ({gpaScale})
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="elig-gpa"
                    type="number"
                    step="0.01"
                    min="1.0"
                    max={gpaScale}
                    value={gpa}
                    onChange={(e) => setGpa(e.target.value)}
                    placeholder={t('form.gpaPlaceholder')}
                    className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono-nums focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                  />
                  <div className="flex rounded-lg border border-slate-300 overflow-hidden shrink-0">
                    {(['5.0', '4.0'] as GpaScale[]).map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => handleScaleChange(sc)}
                        aria-label={`${t('form.gpaScale')} ${sc}`}
                        className={`px-2.5 text-xs font-semibold transition-colors ${
                          gpaScale === sc
                            ? 'bg-[#08388C] text-white'
                            : 'bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {sc}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="elig-english" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.englishStatus')}
                </label>
                <select
                  id="elig-english"
                  value={englishStatus}
                  onChange={(e) => setEnglishStatus(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                >
                  <option value="IELTS Equivalent">{t('form.englishEquivalent')}</option>
                  <option value="IELTS Taken">{t('form.englishIelts')}</option>
                  <option value="Planning English Test">{t('form.englishPlanning')}</option>
                  <option value="Not Taken Yet">{t('form.englishNone')}</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor="elig-budget" className="text-xs font-semibold text-slate-700">
                  {t('form.budget')}
                </label>
                <span className="text-[11px] text-slate-500">
                  {t('currency.ratesUpdated', { date: updatedAt })}
                </span>
              </div>
              <select
                id="elig-budget"
                value={budgetUsd}
                onChange={(e) => setBudgetUsd(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white font-mono-nums focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
              >
                {BUDGET_BANDS.map((band) => (
                  <option key={band.id} value={band.id}>
                    {formatBand(band.minUsd, band.maxUsd, 'annual')} {t('currency.perYear')}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">{t('currency.estimatedNote')}</p>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="elig-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.fullName')} *
                </label>
                <input
                  id="elig-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={t('form.fullNamePlaceholder')}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label htmlFor="elig-whatsapp" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.whatsapp')} *
                </label>
                <input
                  id="elig-whatsapp"
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder={t('form.whatsappPlaceholder')}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono-nums focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="elig-field" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.preferredField')}
                </label>
                <input
                  id="elig-field"
                  type="text"
                  value={preferredField}
                  onChange={(e) => setPreferredField(e.target.value)}
                  placeholder={t('form.preferredFieldPlaceholder')}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label htmlFor="elig-intake" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('form.intake')}
                </label>
                <select
                  id="elig-intake"
                  value={targetIntake}
                  onChange={(e) => setTargetIntake(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                >
                  <option value="May 2026">May 2026</option>
                  <option value="September 2026">September 2026</option>
                  <option value="February 2027">February 2027</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="elig-email" className="block text-xs font-semibold text-slate-700 mb-1">
                {t('auth.email')}
              </label>
              <input
                id="elig-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@email.com"
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1">
                {t('form.counselingMode')}
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCounselingMode('Online WhatsApp Consultation')}
                  className={`min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold text-start transition-colors ${
                    counselingMode === 'Online WhatsApp Consultation'
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#08388C]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Phone className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>{t('form.onlineWhatsapp')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCounselingMode('Khulna Office Visit')}
                  className={`min-h-[44px] flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold text-start transition-colors ${
                    counselingMode === 'Khulna Office Visit'
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#08388C]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="w-4 h-4 text-[#F97316] shrink-0" />
                  <span>{t('form.officeVisit')}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep(1);
              }}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
              <span>{t('form.back')}</span>
            </button>
          ) : (
            <div />
          )}

          {step === 1 ? (
            <button
              type="button"
              onClick={handleNext}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#08388C] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>{t('form.next')}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>{submitting ? t('form.submitting') : t('form.submit')}</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
