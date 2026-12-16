import React from 'react';
import { useLocation } from 'react-router-dom';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { TelegramSvg, InstagramSvg, WhatsAppSvg, IG_GRADIENT_STYLE } from '../ui/SocialIcons';

export const MobileSocialDock: React.FC = () => {
  const location = useLocation();
  const isProductPage = location.pathname.startsWith('/product/');
  const isCheckoutPage = location.pathname.startsWith('/checkout');

  return (
    <>
      {/* Desktop: Floating Telegram Chat Button */}
      <a
        href={BRAND_CONFIG.telegramChannelUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Написать в Telegram"
        title={`Telegram: ${BRAND_CONFIG.telegramChannel}`}
        className="hidden md:flex fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-[#2AABEE] text-white items-center justify-center shadow-soft-lg hover:scale-110 transition-transform"
      >
        <TelegramSvg className="w-7 h-7" />
      </a>

      {/* Mobile: Sticky Bottom Social Dock (hidden on PDP & Checkout to not clash with buy bar) */}
      {!isProductPage && !isCheckoutPage && (
        <nav
          aria-label="Связаться с нами"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-line px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(64,40,30,0.06)]"
        >
          <div className="grid grid-cols-3 gap-2 max-w-md mx-auto">
            <a
              href={BRAND_CONFIG.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full bg-[#2AABEE] text-white text-[11px] font-bold active:scale-95 transition-transform"
            >
              <TelegramSvg className="w-3.5 h-3.5 shrink-0" />
              <span>Telegram</span>
            </a>
            <a
              href={BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={IG_GRADIENT_STYLE}
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full text-white text-[11px] font-bold active:scale-95 transition-transform"
            >
              <InstagramSvg className="w-3.5 h-3.5 shrink-0" />
              <span>Instagram</span>
            </a>
            <a
              href={BRAND_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-full bg-[#25D366] text-white text-[11px] font-bold active:scale-95 transition-transform"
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
