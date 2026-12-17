import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  FileCheck2,
  Plane,
  CarFront,
  GraduationCap,
  HeartPulse,
  Building,
  UtensilsCrossed,
  MessageCircle,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { HERO_IMAGE } from '../data/universities';
import { WHATSAPP_COUNSELOR_URL } from '../config/languages';

interface ServiceItemLocale {
  id: string;
  title: string;
  desc: string;
}

interface ServicesShowcaseProps {
  onSelectServiceInquiry?: (topic: string) => void;
}

const SERVICE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  visa: FileCheck2,
  ticket: Plane,
  pickup: CarFront,
  admission: GraduationCap,
  medical: HeartPulse,
  accommodation: Building,
  food: UtensilsCrossed,
};

export const ServicesShowcase: React.FC<ServicesShowcaseProps> = ({
  onSelectServiceInquiry,
}) => {
  const { t } = useTranslation();

  const items =
    (t('services.items', { returnObjects: true }) as ServiceItemLocale[]) || [];

  return (
    <section
      id="services"
      className="relative scroll-mt-20 py-14 sm:py-16 overflow-hidden bg-[#06132B] text-white border-b border-blue-950"
    >
      {/* Subtle architectural night backdrop + balanced navy scrim */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className="w-full h-full object-cover opacity-20 scale-105 blur-[1px]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#06132B]/92 via-[#081A3E]/88 to-[#050E22]/96" />
        <div
          className="absolute inset-0 opacity-35"
          style={{
            background:
              'radial-gradient(680px circle at 50% 0%, rgba(249, 115, 22, 0.16), transparent 65%), radial-gradient(560px circle at 85% 90%, rgba(29, 78, 216, 0.28), transparent 70%)',
          }}
        />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FDBA74]">
            <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
            <span>{t('services.eyebrow')}</span>
          </div>
          <h2 className="font-display font-extrabold text-2xl sm:text-4xl tracking-tight text-white">
            {t('services.title')}
          </h2>
          <p className="text-sm sm:text-base text-blue-100/85 leading-relaxed">
            {t('services.subtitle')}
          </p>
        </div>

        {/* 3-Column Service Grid with Luminous Neon Hover Backgrounds */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {items.map((item) => {
            const Icon = SERVICE_ICONS[item.id] || GraduationCap;
            return (
              <article
                key={item.id}
                className="group neon-hover-dark relative rounded-2xl bg-[#0B1F47]/78 backdrop-blur-md border border-blue-800/60 p-6 flex flex-col items-center text-center justify-between gap-4 shadow-lg"
              >
                <div className="flex flex-col items-center gap-3.5">
                  <div className="w-12 h-12 rounded-xl bg-slate-900/75 border border-blue-700/60 group-hover:border-[#F97316] group-hover:bg-[#F97316]/20 group-hover:shadow-[0_0_20px_rgba(249,115,22,0.45)] flex items-center justify-center transition-all duration-200">
                    <Icon className="w-6 h-6 text-[#FDBA74] group-hover:text-white transition-colors" />
                  </div>

                  <h3 className="font-display font-bold text-base sm:text-lg text-white group-hover:text-[#FFEDD5] transition-colors">
                    {item.title}
                  </h3>

                  <p className="text-xs sm:text-sm text-blue-100/80 group-hover:text-white/95 leading-relaxed transition-colors">
                    {item.desc}
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-center gap-2 opacity-85 group-hover:opacity-100 transition-opacity">
                  {onSelectServiceInquiry ? (
                    <button
                      type="button"
                      onClick={() => onSelectServiceInquiry(item.title)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/10 group-hover:bg-[#F97316] text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>{t('nav.checkEligibility')}</span>
                      <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                  ) : null}
                  <a
                    href={`${WHATSAPP_COUNSELOR_URL}?text=${encodeURIComponent(
                      `Hello 4U Education! I would like guidance on: ${item.title}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-blue-700/70 group-hover:border-white/50 text-xs font-semibold text-blue-100 hover:text-white inline-flex items-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-[#FDBA74]" />
                    <span>{t('footer.whatsappCta')}</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>

        <p className="text-center text-xs text-blue-200/75">{t('services.hoverHint')}</p>
      </div>
    </section>
  );
};
