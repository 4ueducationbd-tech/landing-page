import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Send, CheckCircle2, RotateCcw, GraduationCap } from 'lucide-react';
import { TRANSLATIONS } from '../data/i18n';
import type { ExtractedSlots, Language, LeadRecord } from '../types/admissions';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface AiAssistantWidgetProps {
  language: Language;
  authToken?: string | null;
  onLeadIngested: (lead: LeadRecord, sheetRow: Record<string, unknown>) => void;
}

export const AiAssistantWidget: React.FC<AiAssistantWidgetProps> = ({
  language,
  authToken,
  onLeadIngested,
}) => {
  const t = TRANSLATIONS[language].chat;
  const isBn = language === 'bn';

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: TRANSLATIONS[language].chat.welcome },
  ]);
  const [input, setInput] = useState('');
  const [slots, setSlots] = useState<ExtractedSlots>({});
  const [recommendedUnis, setRecommendedUnis] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastFailedInput, setLastFailedInput] = useState<string>('');
  const [syncedLeadId, setSyncedLeadId] = useState<string | null>(null);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length === 1 && messages[0].role === 'assistant') {
      setMessages([{ role: 'assistant', text: TRANSLATIONS[language].chat.welcome }]);
    }
  }, [language]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading, recommendedUnis.length]);

  const syncExtractedLead = async (mergedSlots: ExtractedSlots) => {
    const cleanPhone = String(mergedSlots.whatsapp || '').replace(/\D/g, '');
    if (!mergedSlots.fullName || cleanPhone.length < 8) return;

    try {
      const params = new URLSearchParams(window.location.search);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/v1/leads/ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          full_name: mergedSlots.fullName,
          whatsapp: mergedSlots.whatsapp,
          target_country: 'Malaysia',
          degree_level: mergedSlots.degreeLevel || 'Bachelor',
          gpa: mergedSlots.gpa || 4.2,
          gpa_scale: mergedSlots.gpaScale || '5.0',
          english_status: mergedSlots.englishStatus || 'MOI Certificate',
          budget_usd: mergedSlots.budgetUsd || 6000,
          target_intake: mergedSlots.targetIntake || 'September 2026',
          preferred_field: mergedSlots.preferredField || 'Computer Science & AI',
          counseling_mode: mergedSlots.counselingMode || 'Online WhatsApp Consultation',
          preferred_language: language,
          utm_source: params.get('utm_source') || 'ai_chat_widget',
          utm_campaign: params.get('utm_campaign') || 'malaysia_2026',
          source: 'AI Web Chat',
        }),
      });
      const raw = await res.text();
      const data = raw ? JSON.parse(raw) : {};
      if (res.ok && data.ok) {
        setSyncedLeadId(data.lead.id);
        onLeadIngested(data.lead, data.googleSheetRow);
      } else if (data.error) {
        setErrorMsg(data.error);
      }
    } catch {
      // Keep chat responsive even if background lead save fails
    }
  };

  const sendMessage = async (textToSend: string, isRetry = false) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    setErrorMsg('');
    setLastFailedInput('');
    const nextMessages: ChatMessage[] = isRetry
      ? messages
      : [...messages, { role: 'user', text: trimmed }];

    if (!isRetry) {
      setMessages(nextMessages);
      setInput('');
    }
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextMessages,
          language,
          currentSlots: slots,
        }),
      });
      const raw = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { ok: false, error: `Server returned status ${res.status}.` };
      }

      if (!res.ok || !data.ok) {
        setErrorMsg(String(data.error || 'AI Assistant could not respond right now.'));
        setLastFailedInput(trimmed);
        setLoading(false);
        return;
      }

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: String(data.reply || 'Thank you! Please share your GPA and WhatsApp number.') },
      ]);

      if (Array.isArray(data.recommendedUniversities) && data.recommendedUniversities.length > 0) {
        setRecommendedUnis(data.recommendedUniversities.map(String));
      }

      if (data.extractedSlots && typeof data.extractedSlots === 'object') {
        const extracted = data.extractedSlots as ExtractedSlots;
        setSlots(extracted);
        if (data.readyToSync) {
          await syncExtractedLead(extracted);
        }
      }
    } catch {
      setErrorMsg('Network error reaching AI Admissions Assistant. Please check your connection and retry.');
      setLastFailedInput(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!quickName.trim() || quickPhone.replace(/\D/g, '').length < 8) {
      setErrorMsg(
        isBn
          ? 'সঠিক নাম এবং কমপক্ষে ৮ সংখ্যার হোয়াটসঅ্যাপ নম্বর দিন।'
          : 'Please enter your name and a valid WhatsApp number (8+ digits).'
      );
      return;
    }
    const merged: ExtractedSlots = {
      ...slots,
      fullName: quickName.trim(),
      whatsapp: quickPhone.trim(),
    };
    setSlots(merged);
    await syncExtractedLead(merged);
  };

  const slotEntries = [
    slots.degreeLevel,
    slots.gpa ? `GPA ${slots.gpa}/${slots.gpaScale || '5.0'}` : null,
    slots.budgetUsd ? `$${slots.budgetUsd} USD` : null,
    slots.preferredField,
    slots.counselingMode,
  ].filter(Boolean);

  return (
    <div className={`fixed bottom-3 right-3 sm:bottom-4 sm:right-4 z-50 ${isBn ? 'font-bangla' : ''}`}>
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={t.title}
          className="flex items-center gap-2 px-3.5 sm:px-4 py-3 rounded-xl bg-[#08388C] hover:bg-[#1D4ED8] text-white shadow-xl border border-blue-700 text-xs sm:text-sm font-semibold transition-transform active:scale-95 whitespace-nowrap"
        >
          <MessageSquare className="w-4 h-4 text-[#F97316] shrink-0" />
          <span className="hidden sm:inline">{t.title}</span>
          <span className="sm:hidden">{isBn ? 'AI সহায়ক' : 'AI Chat'}</span>
        </button>
      ) : (
        <div className="w-[calc(100vw-1.5rem)] sm:w-[395px] bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[80vh] sm:max-h-[550px]">
          {/* Header */}
          <div className="bg-[#08388C] text-white px-4 py-3 flex items-center justify-between gap-3">
            <div>
              <div className="font-display font-bold text-sm">{t.title}</div>
              <div className="text-[11px] text-blue-200">{t.subtitle}</div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close assistant"
              className="p-1.5 rounded-lg hover:bg-white/10 text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Live Extracted Slots Strip */}
          {slotEntries.length > 0 && (
            <div className="px-4 py-2 bg-[#EFF6FF] border-b border-blue-100 text-[11px] text-[#08388C]">
              <span className="font-semibold">{t.slotsLabel}: </span>
              <span>{slotEntries.join(' · ')}</span>
            </div>
          )}

          {/* Synced Confirmation */}
          {syncedLeadId && (
            <div className="px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-[11px] text-emerald-800 flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {t.syncedNotice} ({syncedLeadId})
              </span>
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8FAFC] min-h-[220px]">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-lg text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {recommendedUnis.length > 0 && (
              <div className="p-3 rounded-lg bg-[#EFF6FF] border border-blue-200 space-y-1.5">
                <div className="text-[11px] font-bold text-[#08388C] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#F97316]" />
                  <span>{isBn ? 'আপনার জন্য প্রস্তাবিত বিশ্ববিদ্যালয়:' : 'Matched Malaysian Universities:'}</span>
                </div>
                <div className="text-[11px] font-medium text-slate-700">
                  {recommendedUnis.join(' · ')}
                </div>
              </div>
            )}

            {messages.length === 1 && (
              <div className="space-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => sendMessage(t.starter1)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-[11px] text-[#08388C] font-medium transition-colors"
                >
                  {t.starter1}
                </button>
                <button
                  type="button"
                  onClick={() => sendMessage(t.starter2)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-[11px] text-[#08388C] font-medium font-bangla transition-colors"
                >
                  {t.starter2}
                </button>
              </div>
            )}

            {loading && (
              <div className="text-xs text-slate-500 italic">
                {isBn ? 'উত্তর তৈরি হচ্ছে...' : 'Checking Malaysian universities...'}
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 space-y-2">
                <div>{errorMsg}</div>
                {lastFailedInput && (
                  <button
                    type="button"
                    onClick={() => sendMessage(lastFailedInput, true)}
                    className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isBn ? 'পুনরায় চেষ্টা করুন' : 'Retry'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Contact Capture when slots exist but WhatsApp not yet saved */}
          {!syncedLeadId && slotEntries.length > 0 && (
            <form onSubmit={handleQuickSaveContact} className="px-3 py-2 bg-orange-50 border-t border-orange-200 flex gap-1.5">
              <input
                type="text"
                required
                placeholder="Name"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                className="w-24 px-2 py-1.5 rounded border border-orange-200 bg-white text-[11px] text-slate-900"
              />
              <input
                type="tel"
                required
                placeholder="WhatsApp +880..."
                value={quickPhone}
                onChange={(e) => setQuickPhone(e.target.value)}
                className="flex-1 px-2 py-1.5 rounded border border-orange-200 bg-white text-[11px] text-slate-900 font-mono-nums"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded bg-[#F97316] hover:bg-[#EA580C] text-white text-[11px] font-semibold whitespace-nowrap"
              >
                Save
              </button>
            </form>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.placeholder}
              className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-3 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t.send}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
