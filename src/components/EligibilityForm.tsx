import React, { useState, useEffect } from 'react';
import { CheckCircle2, ArrowRight, ArrowLeft, MessageCircle, MapPin, Phone } from 'lucide-react';
import { TRANSLATIONS } from '../data/i18n';
import type {
  CounselingMode,
  DegreeLevel,
  GpaScale,
  Language,
  LeadRecord,
} from '../types/admissions';

interface EligibilityFormProps {
  language: Language;
  preselectedField?: string;
  authToken?: string | null;
  onLeadIngested: (lead: LeadRecord, sheetRow: Record<string, unknown>) => void;
}

export const EligibilityForm: React.FC<EligibilityFormProps> = ({
  language,
  preselectedField,
  authToken,
  onLeadIngested,
}) => {
  const t = TRANSLATIONS[language].form;
  const isBn = language === 'bn';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [targetIntake, setTargetIntake] = useState('May 2026');
  const [counselingMode, setCounselingMode] = useState<CounselingMode>('Khulna Office Visit');

  const [degreeLevel, setDegreeLevel] = useState<DegreeLevel>('Bachelor');
  const [gpaScale, setGpaScale] = useState<GpaScale>('5.0');
  const [gpa, setGpa] = useState('4.50');
  const [englishStatus, setEnglishStatus] = useState('MOI Certificate');

  const [budgetUsd, setBudgetUsd] = useState('6000');
  const [preferredField, setPreferredField] = useState(preselectedField || 'Computer Science & AI');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resultLead, setResultLead] = useState<LeadRecord | null>(null);

  useEffect(() => {
    if (preselectedField) {
      setPreferredField(preselectedField);
    }
  }, [preselectedField]);

  const handleScaleChange = (nextScale: GpaScale) => {
    setGpaScale(nextScale);
    setGpa(nextScale === '5.0' ? '4.50' : '3.40');
  };

  const handleNext = () => {
    setError('');
    if (step === 1) {
      const numGpa = parseFloat(gpa);
      const maxGpa = gpaScale === '5.0' ? 5.0 : 4.0;
      if (!Number.isFinite(numGpa) || numGpa < 1.0 || numGpa > maxGpa) {
        setError(t.validationError);
        return;
      }
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanedDigits = whatsapp.replace(/\D/g, '');
    if (!fullName.trim() || cleanedDigits.length < 8) {
      setError(t.validationError);
      return;
    }
    setSubmitting(true);

    try {
      const params = new URLSearchParams(window.location.search);
      const payload = {
        full_name: fullName.trim(),
        whatsapp: whatsapp.trim(),
        email: email.trim() || undefined,
        target_country: 'Malaysia',
        degree_level: degreeLevel,
        gpa: parseFloat(gpa),
        gpa_scale: gpaScale,
        english_status: englishStatus,
        budget_usd: Number(budgetUsd) || 6000,
        target_intake: targetIntake,
        preferred_field: preferredField,
        counseling_mode: counselingMode,
        preferred_language: language,
        utm_source: params.get('utm_source') || 'website_landing',
        utm_campaign: params.get('utm_campaign') || 'malaysia_2026',
        source: 'Website Form',
      };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/v1/leads/ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || t.validationError);
        setSubmitting(false);
        return;
      }

      setResultLead(data.lead);
      onLeadIngested(data.lead, data.googleSheetRow);
    } catch {
      setError('Network error while connecting to admissions server.');
    } finally {
      setSubmitting(false);
    }
  };

  const buildWhatsappHref = (lead: LeadRecord) => {
    const text = `Hello 4U Education! I just checked my Malaysia eligibility.\nName: ${lead.full_name}\nDegree: ${lead.degree_level} (${lead.preferred_field})\nGPA: ${lead.gpa}/${lead.gpa_scale} (${lead.english_status})\nAnnual Budget: $${lead.budget_usd} USD\nCounseling Mode: ${lead.counseling_mode}\nReadiness Score: ${lead.score}/100\nMatched Universities: ${lead.recommended_universities.join(', ')}`;
    return `https://wa.me/8801711000000?text=${encodeURIComponent(text)}`;
  };

  if (resultLead) {
    return (
      <div className="orange-neon-box">
        <div className={`bg-white text-slate-900 rounded-[10px] p-6 sm:p-7 ${isBn ? 'font-bangla' : ''}`}>
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="text-xs font-semibold text-[#1D4ED8]">{t.resultHeading}</div>
            <h3 className="font-display font-bold text-xl text-slate-900 mt-1">{resultLead.full_name}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {resultLead.degree_level} · {resultLead.gpa}/{resultLead.gpa_scale} · {resultLead.counseling_mode}
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] font-medium text-slate-500">{t.scoreLabel}</div>
            <div className="font-mono-nums text-2xl font-bold text-[#08388C]">{resultLead.score}/100</div>
            <div className="text-xs font-semibold text-[#EA580C]">{resultLead.temperature}</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 py-4 border-b border-slate-200 text-xs">
          <div>
            <span className="text-slate-500 block">{t.stageLabel}</span>
            <span className="font-semibold text-slate-900">{resultLead.lead_stage}</span>
          </div>
          <div>
            <span className="text-slate-500 block">{t.statusLabel}</span>
            <span className="font-semibold text-[#1D4ED8]">{resultLead.lead_status}</span>
          </div>
        </div>

        <div className="py-4 space-y-2.5">
          <div className="text-xs font-semibold text-slate-700">{t.matchedUnisLabel}</div>
          <ul className="space-y-2">
            {resultLead.recommended_universities.map((uniName) => (
              <li
                key={uniName}
                className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#EFF6FF] border border-blue-100 text-sm font-medium text-[#08388C]"
              >
                <CheckCircle2 className="w-4 h-4 text-[#F97316] shrink-0" />
                <span>{uniName}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5 pt-2">
          <a
            href={buildWhatsappHref(resultLead)}
            target="_blank"
            rel="noreferrer"
            className="w-full py-3 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>{t.whatsappCta}</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setResultLead(null);
              setStep(1);
            }}
            className="w-full py-2.5 px-4 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
          >
            {t.resetBtn}
          </button>
        </div>
        </div>
      </div>
    );
  }

  return (
    <div className="orange-neon-box">
      <div className={`bg-white text-slate-900 rounded-[10px] p-6 sm:p-7 ${isBn ? 'font-bangla' : ''}`}>
      <div className="mb-5">
        <h2 className="font-display font-bold text-xl text-[#08388C] leading-snug">{t.title}</h2>
        <p className="text-xs text-slate-500 mt-1">{t.subtitle}</p>
      </div>

      {/* 3-Step Indicator */}
      <div className="grid grid-cols-3 gap-2 mb-6">
        {t.steps.map((label, idx) => {
          const stepNum = (idx + 1) as 1 | 2 | 3;
          const active = step === stepNum;
          const done = step > stepNum;
          return (
            <div key={label} className="space-y-1.5">
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  active ? 'bg-[#F97316]' : done ? 'bg-[#1D4ED8]' : 'bg-slate-200'
                }`}
              />
              <div
                className={`text-[11px] font-medium truncate ${
                  active ? 'text-[#08388C] font-semibold' : done ? 'text-[#1D4ED8]' : 'text-slate-400'
                }`}
              >
                {stepNum}. {label}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {step === 1 && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.degreeLevel}</label>
              <select
                value={degreeLevel}
                onChange={(e) => setDegreeLevel(e.target.value as DegreeLevel)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="Foundation">Foundation</option>
                <option value="Diploma">Diploma</option>
                <option value="Bachelor">Bachelor</option>
                <option value="Master">Master</option>
                <option value="PhD">PhD</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">{t.gpaScaleLabel}</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleScaleChange('5.0')}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                    gpaScale === '5.0'
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#08388C]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.gpaScale5}
                </button>
                <button
                  type="button"
                  onClick={() => handleScaleChange('4.0')}
                  className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                    gpaScale === '4.0'
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#08388C]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {t.gpaScale4}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.gpaLabel} ({gpaScale})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1.0"
                  max={gpaScale}
                  value={gpa}
                  onChange={(e) => setGpa(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono-nums focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.englishLabel}</label>
                <select
                  value={englishStatus}
                  onChange={(e) => setEnglishStatus(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value="MOI Certificate">MOI Certificate (No IELTS)</option>
                  <option value="IELTS 6.5+">IELTS 6.5+</option>
                  <option value="IELTS 6.0">IELTS 6.0</option>
                  <option value="IELTS 5.5">IELTS 5.5</option>
                  <option value="Planning IELTS">Planning IELTS</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.budgetLabel}</label>
              <select
                value={budgetUsd}
                onChange={(e) => setBudgetUsd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white font-mono-nums focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="4000">$3,500 – $4,500 USD / yr (UTM / MSU)</option>
                <option value="6000">$4,500 – $6,500 USD / yr (APU / UCSI / MSU)</option>
                <option value="8000">$6,500 – $8,500 USD / yr (Sunway / Taylor's)</option>
                <option value="10500">$9,000 – $12,000+ USD / yr (Monash Malaysia)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.fieldLabel}</label>
              <select
                value={preferredField}
                onChange={(e) => setPreferredField(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="Computer Science & AI">Computer Science & AI</option>
                <option value="Business & MBA">Business & MBA</option>
                <option value="Engineering">Engineering</option>
                <option value="Hospitality & Tourism">Hospitality & Tourism</option>
                <option value="Biotechnology">Biotechnology</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.intake}</label>
              <select
                value={targetIntake}
                onChange={(e) => setTargetIntake(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="May 2026">May 2026</option>
                <option value="September 2026">September 2026</option>
                <option value="February 2027">February 2027</option>
              </select>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.fullName} *</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.fullNamePlaceholder}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.whatsapp} *</label>
                <input
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder={t.whatsappPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 font-mono-nums focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.emailLabel}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@email.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">{t.counselingMode}</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCounselingMode('Khulna Office Visit')}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition-colors ${
                    counselingMode === 'Khulna Office Visit'
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#08388C]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <MapPin className="w-4 h-4 text-[#F97316] shrink-0" />
                  <span>{t.khulnaOption}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCounselingMode('Online WhatsApp Consultation')}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-semibold text-left transition-colors ${
                    counselingMode === 'Online WhatsApp Consultation'
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#08388C]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Phone className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>{t.onlineOption}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep((step - 1) as 1 | 2);
              }}
              className="px-4 py-2.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t.backBtn}</span>
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#08388C] text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>{t.nextBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <span>{submitting ? t.submittingBtn : t.submitBtn}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>
      </div>
    </div>
  );
};
