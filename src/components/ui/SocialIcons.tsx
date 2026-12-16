import React from 'react';
import { BRAND_CONFIG } from '../../core/constants/brand';

export const TelegramSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z"
      fill="currentColor"
    />
  </svg>
);

export const InstagramSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="2" />
    <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
    <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
  </svg>
);

export const WhatsAppSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 3a9 9 0 0 0-7.79 13.5L3 21l4.65-1.22A9 9 0 1 0 12 3zm4.5 12.6c-.2.55-1.15 1.05-1.6 1.1-.4.05-.9.08-1.45-.1-.35-.1-.8-.25-1.35-.5-2.4-1.05-3.95-3.45-4.07-3.6-.12-.16-.97-1.3-.97-2.47 0-1.18.61-1.76.83-2 .22-.24.48-.3.64-.3h.46c.15 0 .35-.05.55.42.2.48.68 1.65.74 1.77.06.12.1.26.02.42-.08.16-.12.26-.24.4-.12.14-.25.31-.36.42-.12.12-.24.25-.1.49.14.24.62 1.02 1.33 1.65.91.81 1.68 1.06 1.92 1.18.24.12.38.1.52-.06.14-.16.6-.7.76-.94.16-.24.32-.2.54-.12.22.08 1.4.66 1.64.78.24.12.4.18.46.28.06.1.06.58-.14 1.13z"
      fill="currentColor"
    />
  </svg>
);

export const IG_GRADIENT_STYLE: React.CSSProperties = {
  background: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 50%, #8134AF 100%)',
};

export const SocialCircleLinks: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'sm' }) => {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const ic = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <div className="flex items-center gap-2">
      <a
        href={BRAND_CONFIG.telegramChannelUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Telegram"
        title={`Telegram: ${BRAND_CONFIG.telegramChannel}`}
        className={`${dim} rounded-full bg-[#2AABEE] text-white inline-flex items-center justify-center shadow-sm hover:scale-105 hover:brightness-105 transition-all`}
      >
        <TelegramSvg className={ic} />
      </a>
      <a
        href={BRAND_CONFIG.instagramUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Instagram"
        title={`Instagram: ${BRAND_CONFIG.instagramHandle}`}
        style={IG_GRADIENT_STYLE}
        className={`${dim} rounded-full text-white inline-flex items-center justify-center shadow-sm hover:scale-105 hover:brightness-105 transition-all`}
      >
        <InstagramSvg className={ic} />
      </a>
      <a
        href={BRAND_CONFIG.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp"
        title={`WhatsApp: ${BRAND_CONFIG.phoneDisplay}`}
        className={`${dim} rounded-full bg-[#25D366] text-white inline-flex items-center justify-center shadow-sm hover:scale-105 hover:brightness-105 transition-all`}
      >
        <WhatsAppSvg className={ic} />
      </a>
    </div>
  );
};
