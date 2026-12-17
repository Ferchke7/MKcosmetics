import React from 'react';
import { useLocation } from 'react-router-dom';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { TelegramSvg, InstagramSvg, WhatsAppSvg } from '../ui/SocialIcons';

export const MobileSocialDock: React.FC = () => {
  const location = useLocation();
  const isProductPage = location.pathname.startsWith('/product/');
  const isCheckoutPage = location.pathname.startsWith('/checkout');

  return (
    <>
      {/* Desktop: Subtle Luxury Floating Telegram Button */}
      <a
        href={BRAND_CONFIG.telegramChannelUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Написать в Telegram"
        title={`Telegram: ${BRAND_CONFIG.telegramChannel}`}
        className="hidden md:flex fixed bottom-5 right-5 z-40 h-11 px-4 gap-2 rounded-full bg-ink-deep/95 hover:bg-ink-deep text-[#FCF9F5] items-center justify-center shadow-soft-lg border border-white/10 hover:scale-105 transition-all text-xs font-bold"
      >
        <TelegramSvg className="w-4 h-4 text-[#2AABEE]" />
        <span>Telegram</span>
      </a>

      {/* Mobile: Refined Porcelain-Glass Bottom Social Bar */}
      {!isProductPage && !isCheckoutPage && (
        <nav
          aria-label="Связаться с нами"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-line px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(64,40,30,0.05)]"
        >
          <div className="grid grid-cols-3 gap-2 max-w-md mx-auto">
            <a
              href={BRAND_CONFIG.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-full bg-[#2AABEE]/10 text-[#1D8AC2] border border-[#2AABEE]/20 text-[11px] font-bold active:scale-95 transition-transform"
            >
              <TelegramSvg className="w-3.5 h-3.5 shrink-0" />
              <span>Telegram</span>
            </a>
            <a
              href={BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-full bg-[#DD2A7B]/10 text-[#C1275B] border border-[#DD2A7B]/20 text-[11px] font-bold active:scale-95 transition-transform"
            >
              <InstagramSvg className="w-3.5 h-3.5 shrink-0" />
              <span>Instagram</span>
            </a>
            <a
              href={BRAND_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-full bg-[#25D366]/10 text-[#1B8A44] border border-[#25D366]/20 text-[11px] font-bold active:scale-95 transition-transform"
            >
              <WhatsAppSvg className="w-3.5 h-3.5 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
        </nav>
      )}
    </>
  );
};
