import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquare, X, Send, MessageCircle } from 'lucide-react';
import { WHATSAPP_COUNSELOR_URL } from '../config/languages';
import type { Language, LeadRecord } from '../types/admissions';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface AiAssistantWidgetProps {
  language: Language;
  authToken?: string | null;
  onLeadIngested?: (lead: LeadRecord, sheetRow: Record<string, unknown>) => void;
}

export const AiAssistantWidget: React.FC<AiAssistantWidgetProps> = ({ language }) => {
  const { t } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: t('chat.welcome') },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'assistant') {
        return [{ role: 'assistant', text: t('chat.welcome') }];
      }
      return prev;
    });
  }, [language, t]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const starters = (t('chat.starters', { returnObjects: true }) as string[]) || [];

  const getLocalGuidanceReply = (query: string): string => {
    const q = query.toLowerCase();
    if (q.includes('emgs') || q.includes('visa') || q.includes('val')) {
      const steps = t('tools.visaSteps', { returnObjects: true }) as Array<{
        step: string;
        title: string;
        desc: string;
      }>;
      if (Array.isArray(steps) && steps.length > 0) {
        return steps.map((s) => `${s.step}: ${s.title} — ${s.desc}`).join('\n');
      }
    }
    if (q.includes('document') || q.includes('checklist') || q.includes('কাগজ') || q.includes('दस्तावेज़')) {
      const items = t('checklist.items', { returnObjects: true }) as string[];
      if (Array.isArray(items) && items.length > 0) {
        return items.slice(0, 5).map((item) => `• ${item}`).join('\n');
      }
    }
    if (q.includes('ielts') || q.includes('english') || q.includes('equivalent')) {
      const faqs = t('faq.items', { returnObjects: true }) as Array<{ q: string; a: string }>;
      if (Array.isArray(faqs) && faqs[0]?.a) {
        return faqs[0].a;
      }
    }
    if (q.includes('scholar') || q.includes('স্কলারশিপ') || q.includes('छात्रवृत्ति')) {
      return t('universities.scholarshipNote');
    }
    return t('chat.fallbackReply');
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);

    // Note: Intentionally does NOT recommend, rank, or shortlist universities.
    // Provides general admissions/document/EMGS process guidance and directs personalized queries to a counselor.
    try {
      const reply = getLocalGuidanceReply(trimmed);
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-3 end-2.5 sm:bottom-4 sm:end-4 z-50">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label={t('chat.openLabel')}
          className="min-h-[44px] flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-[#08388C] hover:bg-[#1D4ED8] text-white shadow-xl border border-blue-500/40 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap focus:outline-none focus:ring-2 focus:ring-[#F97316]"
        >
          <MessageSquare className="w-4 h-4 text-[#F97316] shrink-0" />
          <span className="hidden sm:inline">{t('chat.title')}</span>
          <span className="sm:hidden">Chat</span>
        </button>
      ) : (
        <div
          role="dialog"
          aria-label={t('chat.title')}
          className="w-[calc(100vw-1.5rem)] sm:w-[375px] bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[78vh] sm:max-h-[500px]"
        >
          <div className="bg-[#08388C] text-white px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-display font-bold text-sm truncate">{t('chat.title')}</div>
              <div className="text-[11px] text-blue-200 truncate">{t('chat.subtitle')}</div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label={t('chat.closeLabel')}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-white/10 text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#F8FAFC] min-h-[210px]"
          >
            {messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[88%] px-3 py-2 rounded-lg text-xs leading-relaxed whitespace-pre-line ${
                    m.role === 'user'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-white border border-slate-200 text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {messages.length === 1 && starters.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {starters.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => sendMessage(starter)}
                    className="w-full min-h-[40px] text-start px-3 py-2 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-xs text-[#08388C] font-medium transition-colors"
                  >
                    {starter}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="px-3 py-2 bg-[#EFF6FF] border-t border-blue-100">
            <a
              href={WHATSAPP_COUNSELOR_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[36px] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#08388C] hover:text-[#1D4ED8]"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>{t('chat.counselorCta')}</span>
            </a>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('chat.placeholder')}
              aria-label={t('chat.placeholder')}
              className="flex-1 min-w-0 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="min-h-[40px] px-3 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('chat.send')}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
