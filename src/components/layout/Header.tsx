import React, { useState, useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ShoppingBag, Heart, Menu, X, Phone, Send } from 'lucide-react';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { InstagramIcon } from '../ui/InstagramIcon';

interface HeaderProps {
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  wishlistCount,
  onOpenCart,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Close mobile drawer on Escape and lock body scroll while open
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const navLinks = [
    { to: '/', label: 'Главная' },
    { to: '/catalog', label: 'Магазин' },
    { to: '/delivery', label: 'Доставка' },
    { to: '/contacts', label: 'Контакты' },
    { to: '/about', label: 'О компании' },
  ];

  return (
    <header className="bg-paper border-b border-line text-ink">
      {/* 1. Top Bar: Refined Dark Espresso Utility Bar */}
      <div className="bg-[#181614] text-white/90 py-2 px-3 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-[11px] sm:text-xs">
          <span className="hidden md:inline text-white/80 font-medium tracking-wide">
            Прямые поставки со склада в Южной Корее · 100% Оригинал K-FDA
          </span>
          <div className="flex items-center gap-3 sm:gap-5 flex-wrap justify-center md:justify-end w-full md:w-auto">
            <a
              href={BRAND_CONFIG.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#F4E6CE] hover:text-white transition-colors font-medium"
              title="Наш Telegram-канал"
            >
              <Send className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>TG: {BRAND_CONFIG.telegramChannel || '@mkcosmetkor'}</span>
            </a>

            <a
              href={BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#F4E6CE] hover:text-white transition-colors font-medium"
              title="Наш Instagram"
            >
              <InstagramIcon className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>{BRAND_CONFIG.instagramHandle || '@muhabbat.kim.mk'}</span>
            </a>

            <a
              href={BRAND_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 text-[#F4E6CE] hover:text-white transition-colors font-medium"
              title="WhatsApp для заказов и консультаций"
            >
              <Phone className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>{BRAND_CONFIG.phoneDisplay || '+82 10 8390 5577'}</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. Main Header: Modern Balanced Luxury E-Commerce Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-3.5">
        <div className="flex items-center justify-between gap-4">
          {/* Left: Mobile Menu + Brand Emblem & Wordmark */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-line text-ink hover:text-gold hover:border-gold transition-colors"
              aria-label="Меню"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link to="/" className="flex items-center gap-3 group" title="MK KOREA COSMETIC">
              <picture>
                <source srcSet="/logo.webp" type="image/webp" />
                <img
                  src="/logo.png"
                  alt="MK KOREA COSMETIC"
                  loading="eager"
                  // @ts-ignore
                  fetchpriority="high"
                  decoding="sync"
                  width={48}
                  height={48}
                  className="h-11 w-11 sm:h-12 sm:w-12 object-contain rounded-full shadow-2xs group-hover:scale-105 transition-transform duration-300 border border-line bg-[#FAF8F5] shrink-0"
                />
              </picture>
              <div className="leading-tight">
                <div className="font-serif text-lg sm:text-xl font-bold tracking-[0.08em] text-ink group-hover:text-gold transition-colors">
                  MK KOREA COSMETIC
                </div>
                <div className="text-[9px] uppercase tracking-[0.22em] text-gold font-bold">
                  COSMETIC • KOREA
                </div>
              </div>
            </Link>
          </div>

          {/* Center: Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-7 text-[13px] font-semibold text-ink">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `transition-colors hover:text-gold pb-0.5 border-b-2 ${
                    isActive ? 'text-gold border-gold font-bold' : 'border-transparent text-ink/85'
                  }`
                }
              >
                {item.label === 'Магазин' ? 'Каталог' : item.label === 'О компании' ? 'О бренде' : item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right: Wishlist & Prominent Cart Pill */}
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/wishlist"
              className="relative h-10 px-3 rounded-full bg-[#FAF7F2] hover:bg-sand border border-line text-ink hover:text-gold flex items-center gap-1.5 transition-colors"
              title="Избранное"
            >
              <Heart className="w-4 h-4" />
              {wishlistCount > 0 && (
                <span className="text-xs font-bold text-ink">{wishlistCount}</span>
              )}
            </Link>

            <button
              type="button"
              onClick={onOpenCart}
              className="h-10 px-4 sm:px-5 rounded-full bg-[#181614] hover:bg-gold text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer active:scale-95"
              aria-label="Корзина"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Корзина</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-gold text-white text-[10px] font-bold leading-none">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden animate-in fade-in duration-200">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-4/5 max-w-xs bg-paper h-full shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-line mb-6">
                <div className="flex items-center gap-3">
                  <img
                    src="/logo.png"
                    alt="MK KOREA"
                    className="w-12 h-12 rounded-full object-contain border border-line shadow-sm"
                  />
                  <div>
                    <div className="font-serif text-lg font-bold tracking-wider text-ink">MK KOREA</div>
                    <div className="text-[9px] uppercase tracking-widest text-muted font-semibold">Cosmetic Korea</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-card hover:bg-cream-soft text-muted hover:text-ink"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <ul className="space-y-3 text-sm font-medium">
                {navLinks.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `block py-2 px-3 rounded-card transition-colors ${
                          isActive ? 'bg-gold/10 text-gold font-bold' : 'text-ink hover:bg-cream-soft'
                        }`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
                <li>
                  <NavLink
                    to="/wishlist"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between py-2 px-3 rounded-card transition-colors ${
                        isActive ? 'bg-gold/10 text-gold font-bold' : 'text-ink hover:bg-cream-soft'
                      }`
                    }
                  >
                    <span className="flex items-center gap-2">
                      <Heart className="w-4 h-4 text-sale" />
                      <span>Избранное</span>
                    </span>
                    {wishlistCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-sale text-white text-xs font-bold font-mono">
                        {wishlistCount}
                      </span>
                    )}
                  </NavLink>
                </li>
                {onOpenCart && (
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onOpenCart();
                      }}
                      className="w-full text-left py-2 px-3 rounded-card text-ink hover:bg-cream-soft flex items-center justify-between transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <ShoppingBag className="w-4 h-4 text-gold" />
                        <span>Корзина</span>
                      </span>
                      {cartCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-gold text-white text-xs font-bold font-mono">
                          {cartCount}
                        </span>
                      )}
                    </button>
                  </li>
                )}
              </ul>
            </div>

            <div className="pt-6 border-t border-line space-y-3 text-xs text-muted">
              <div>
                <div className="font-bold text-ink mb-1">Свяжитесь с нами:</div>
                <div className="font-mono text-ink">{BRAND_CONFIG.phoneDisplay}</div>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <a href={BRAND_CONFIG.telegramChannelUrl} target="_blank" rel="noopener noreferrer" className="p-2 rounded-full bg-cream-soft text-ink hover:text-gold">
                  <Send className="w-4 h-4" />
                </a>
                <a href={BRAND_CONFIG.whatsappUrl} target="_blank" rel="noopener noreferrer" className="p-2 rounded-full bg-cream-soft text-ink hover:text-gold">
                  <Phone className="w-4 h-4" />
                </a>
                <a href={BRAND_CONFIG.instagramUrl} target="_blank" rel="noopener noreferrer" className="p-2 rounded-full bg-cream-soft text-ink hover:text-gold">
                  <InstagramIcon className="w-4 h-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
