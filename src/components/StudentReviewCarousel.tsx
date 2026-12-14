import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft,
  ChevronRight,
  Quote,
  ShieldCheck,
  Star,
} from 'lucide-react';

export interface StudentReviewItem {
  name: string;
  detail: string;
  quote: string;
}

interface StudentReviewCarouselProps {
  reviews: StudentReviewItem[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '4U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StudentReviewCarousel: React.FC<StudentReviewCarouselProps> = ({ reviews }) => {
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const count = reviews.length;

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, count]);

  useEffect(() => {
    if (count <= 1 || isPaused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [count, isPaused]);

  if (count === 0) return null;

  const current = reviews[activeIndex] || reviews[0];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % count);
  };

  return (
    <div
      className="review-neon-box"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      aria-roledescription="carousel"
      aria-label={t('stories.title')}
    >
      <div className="relative rounded-[1rem] bg-gradient-to-br from-[#061A40] via-[#08388C] to-[#0B2D6E] text-white p-6 sm:p-7 overflow-hidden">
        {/* Subtle ambient glow accents inside card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -end-16 w-48 h-48 rounded-full bg-[#F97316]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -start-16 w-48 h-48 rounded-full bg-[#38BDF8]/15 blur-3xl"
        />

        {/* Top Row: Stars + Review Counter */}
        <div className="relative flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-1" aria-label="5 out of 5 stars">
            {[0, 1, 2, 3, 4].map((starIdx) => (
              <Star
                key={starIdx}
                className="w-4 h-4 fill-[#F97316] text-[#F97316] drop-shadow-[0_0_6px_rgba(249,115,22,0.55)]"
              />
            ))}
          </div>

          <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-100">
            <span className="inline-flex items-center gap-1 text-[#FDBA74]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{t('stories.verifiedStudent')}</span>
            </span>
            <span className="text-blue-300/60">·</span>
            <span className="font-mono-nums text-blue-200">
              {String(activeIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </span>
          </div>
        </div>

        {/* Active Review Slide */}
        <div
          key={`${activeIndex}-${current.name}`}
          className="relative review-slide-enter min-h-[155px] flex flex-col justify-between gap-5"
          aria-live="polite"
        >
          <div className="relative">
            <Quote
              aria-hidden="true"
              className="w-8 h-8 text-[#F97316]/35 mb-2"
            />
            <blockquote className="text-base sm:text-lg font-medium text-white leading-relaxed">
              “{current.quote}”
            </blockquote>
          </div>

          <div className="flex items-center gap-3 pt-4 border-t border-white/15">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F97316] to-[#EA580C] text-white font-display font-extrabold text-xs flex items-center justify-center shrink-0 shadow-[0_0_16px_rgba(249,115,22,0.45)]">
              {getInitials(current.name)}
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base text-white truncate">
                {current.name}
              </div>
              <div className="text-xs text-blue-200 truncate">{current.detail}</div>
            </div>
          </div>
        </div>

        {/* Bottom Controls: Indicator Dots + Prev/Next */}
        {count > 1 && (
          <div className="relative mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2" role="tablist" aria-label={t('stories.eyebrow')}>
              {reviews.map((rev, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={rev.name}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`${rev.name} (${idx + 1}/${count})`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-2.5 rounded-full transition-all duration-300 ${
                      isActive
                        ? 'w-8 bg-[#F97316] shadow-[0_0_10px_rgba(249,115,22,0.85)]'
                        : 'w-2.5 bg-white/30 hover:bg-white/55'
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label={t('stories.prevReview')}
                className="w-10 h-10 rounded-lg bg-white/10 hover:bg-[#F97316] border border-white/20 hover:border-[#F97316] text-white inline-flex items-center justify-center transition-colors"
              >
                <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label={t('stories.nextReview')}
                className="w-10 h-10 rounded-lg bg-white/10 hover:bg-[#F97316] border border-white/20 hover:border-[#F97316] text-white inline-flex items-center justify-center transition-colors"
              >
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
