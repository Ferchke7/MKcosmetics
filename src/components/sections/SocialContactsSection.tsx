import React from 'react';
import { ArrowRight } from 'lucide-react';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { TelegramSvg, InstagramSvg, WhatsAppSvg, IG_GRADIENT_STYLE } from '../ui/SocialIcons';

export const SocialContactsSection: React.FC = () => {
  const channels = [
    {
      name: 'Telegram',
      handle: BRAND_CONFIG.telegramChannel || '@mkcosmetkor',
      href: BRAND_CONFIG.telegramChannelUrl,
      icon: <TelegramSvg className="w-7 h-7 sm:w-8 sm:h-8" />,
      bgClass: 'bg-[#2AABEE]',
      textClass: 'text-[#2AABEE]',
      style: undefined as React.CSSProperties | undefined,
    },
    {
      name: 'Instagram',
      handle: BRAND_CONFIG.instagramHandle || '@muhabbat.kim.mk',
      href: BRAND_CONFIG.instagramUrl,
      icon: <InstagramSvg className="w-7 h-7 sm:w-8 sm:h-8" />,
      bgClass: '',
      textClass: 'text-[#DD2A7B]',
      style: IG_GRADIENT_STYLE,
    },
    {
      name: 'WhatsApp',
      handle: BRAND_CONFIG.phoneDisplay || '+82 10 8390 5577',
      href: BRAND_CONFIG.whatsappUrl,
      icon: <WhatsAppSvg className="w-7 h-7 sm:w-8 sm:h-8" />,
      bgClass: 'bg-[#25D366]',
      textClass: 'text-[#25D366]',
      style: undefined as React.CSSProperties | undefined,
    },
  ];

  return (
    <section className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 bg-[#FCF9F5]">
      <div className="max-w-6xl mx-auto">
        <h2 className="font-serif text-3xl sm:text-5xl font-semibold text-ink text-center mb-8 sm:mb-12">
          Мы всегда на связи
        </h2>

        {/* Mobile: sleek horizontal rows */}
        <div className="flex flex-col gap-3 sm:hidden">
          {channels.map((ch) => (
            <a
              key={ch.name}
              href={ch.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3.5 p-3.5 pr-4 rounded-[20px] bg-white border border-line shadow-soft active:scale-[0.99] transition-transform"
            >
              <span
                style={ch.style}
                className={`w-11 h-11 rounded-full ${ch.bgClass} text-white inline-flex items-center justify-center shrink-0`}
              >
                {React.cloneElement(ch.icon, { className: 'w-5 h-5' })}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-ink">{ch.name}</div>
                <div className="text-xs text-muted truncate">{ch.handle}</div>
              </div>
              <span className={`inline-flex items-center gap-1 text-xs font-bold ${ch.textClass} shrink-0`}>
                Написать
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </a>
          ))}
        </div>

        {/* Desktop & Tablet: 3 large luxury social cards */}
        <div className="hidden sm:grid sm:grid-cols-3 gap-6">
          {channels.map((ch) => (
            <a
              key={ch.name}
              href={ch.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col items-center text-center p-8 rounded-[24px] bg-white border border-line shadow-soft hover:shadow-soft-lg hover:-translate-y-1 transition-all duration-300"
            >
              <span
                style={ch.style}
                className={`w-16 h-16 rounded-full ${ch.bgClass} text-white inline-flex items-center justify-center mb-5 shadow-sm group-hover:scale-105 transition-transform`}
              >
                {ch.icon}
              </span>
              <h3 className="text-xl font-extrabold text-ink mb-1">{ch.name}</h3>
              <p className="text-sm font-medium text-muted mb-6">{ch.handle}</p>
              <span
                style={ch.style}
                className={`w-full py-3.5 px-6 rounded-full ${ch.bgClass} text-white text-sm font-bold text-center group-hover:brightness-105 transition-all`}
              >
                Написать
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
};
