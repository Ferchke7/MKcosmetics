import React, { useState, useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ShoppingBag, Heart, Menu, X, Phone, Send } from 'lucide-react';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { InstagramIcon } from '../ui/InstagramIcon';
import { TelegramSvg, InstagramSvg, WhatsAppSvg } from '../ui/SocialIcons';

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
    <>
    <header className="sticky top-0 z-30 lg:static bg-paper border-b border-line text-ink">
      {/* 1. Top Bar: Direct Social Handles (@mkcosmetkor, @muhabbat.kim.mk, WhatsApp) */}
      <div className="bg-ink-deep text-sand py-1.5 sm:py-2 px-2.5 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
          {/* Mobile: Compact scrollable/centered row with real @handles */}
          <div className="flex sm:hidden items-center justify-between gap-1.5 w-full overflow-x-auto no-scrollbar">
            <a
              href={BRAND_CONFIG.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white/10 active:bg-white/20 text-[#FCF9F5] text-[10px] font-medium transition-colors"
            >
              <TelegramSvg className="w-3.5 h-3.5 text-[#38B6F1] shrink-0" />
              <span>{BRAND_CONFIG.telegramChannel}</span>
            </a>
            <a
              href={BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white/10 active:bg-white/20 text-[#FCF9F5] text-[10px] font-medium transition-colors"
            >
              <InstagramSvg className="w-3.5 h-3.5 text-[#F472B6] shrink-0" />
              <span>{BRAND_CONFIG.instagramHandle}</span>
            </a>
            <a
              href={BRAND_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white/10 active:bg-white/20 text-[#FCF9F5] text-[10px] font-medium transition-colors"
            >
              <WhatsAppSvg className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>

          {/* Desktop/Tablet */}
          <span className="hidden sm:inline text-xs font-medium tracking-wide text-sand/90 truncate">
            Оригинальная корейская косметика · Доставка по всему миру
          </span>
          <div className="hidden sm:flex items-center gap-3 shrink-0 text-xs font-medium text-[#FCF9F5]/90">
            <a
              href={BRAND_CONFIG.telegramChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <TelegramSvg className="w-3.5 h-3.5 text-[#38B6F1]" />
              <span>{BRAND_CONFIG.telegramChannel}</span>
            </a>
            <span className="text-white/20">·</span>
            <a
              href={BRAND_CONFIG.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <InstagramSvg className="w-3.5 h-3.5 text-[#F472B6]" />
              <span>{BRAND_CONFIG.instagramHandle}</span>
            </a>
            <span className="text-white/20">·</span>
            <a
              href={BRAND_CONFIG.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
            >
              <WhatsAppSvg className="w-3.5 h-3.5 text-[#4ADE80]" />
              <span>{BRAND_CONFIG.phoneDisplay}</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. Main Header: Compact, Balanced Luxury Layout */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-2.5">
        <div className="relative flex items-center justify-between gap-2 min-h-[44px]">
          {/* Left: Desktop Nav Links or Mobile Hamburger */}
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-full border border-line/80 text-ink hover:text-gold hover:border-gold"
              aria-label="Меню"
            >
              <Menu className="w-5 h-5" />
            </button>

            <nav className="hidden lg:flex items-center gap-8 text-sm uppercase tracking-[0.12em] font-bold text-ink">
              <NavLink
                to="/"
                className={({ isActive }) =>
                  `transition-colors hover:text-gold pb-0.5 border-b-2 ${
                    isActive ? 'text-gold border-gold' : 'border-transparent text-ink/80'
                  }`
                }
              >
                Главная
              </NavLink>
              <NavLink
                to="/catalog"
                className={({ isActive }) =>
                  `transition-colors hover:text-gold pb-0.5 border-b-2 ${
                    isActive ? 'text-gold border-gold' : 'border-transparent text-ink/80'
                  }`
                }
              >
                Каталог
              </NavLink>
              <NavLink
                to="/delivery"
                className={({ isActive }) =>
                  `transition-colors hover:text-gold pb-0.5 border-b-2 ${
                    isActive ? 'text-gold border-gold' : 'border-transparent text-ink/80'
                  }`
                }
              >
                Доставка
              </NavLink>
            </nav>
          </div>

          {/* Center: Brand Logo Emblem (dead-center on mobile) */}
          <Link
            to="/"
            className="absolute left-1/2 -translate-x-1/2 lg:static lg:translate-x-0 flex items-center justify-center group py-0.5"
            title="MK KOREA COSMETIC"
          >
            <picture>
              <source srcSet="/logo.webp" type="image/webp" />
              <img
                src="/logo.png"
                alt="MK KOREA COSMETIC"
                loading="eager"
                // @ts-ignore
                fetchpriority="high"
                decoding="sync"
                width={44}
                height={44}
                className="h-10 w-10 sm:h-12 sm:w-12 md:h-14 md:w-14 object-contain rounded-full shadow-sm group-hover:scale-105 transition-all duration-300 border border-line/60 bg-[#FAF8F5]"
              />
            </picture>
            <span className="hidden lg:inline-block ml-2.5 font-serif text-lg md:text-xl font-bold tracking-[0.08em] text-ink">
              MK KOREA COSMETIC
            </span>
          </Link>

          {/* Right: Company Info & Wishlist */}
          <div className="flex items-center gap-5 sm:gap-7">
            <nav className="hidden lg:flex items-center gap-8 text-sm uppercase tracking-[0.12em] font-bold text-ink">
              <NavLink
                to="/about"
                className={({ isActive }) =>
                  `transition-colors hover:text-gold pb-0.5 border-b-2 ${
                    isActive ? 'text-gold border-gold' : 'border-transparent text-ink/80'
                  }`
                }
              >
                О бренде
              </NavLink>
              <NavLink
                to="/contacts"
                className={({ isActive }) =>
                  `transition-colors hover:text-gold pb-0.5 border-b-2 ${
                    isActive ? 'text-gold border-gold' : 'border-transparent text-ink/80'
                  }`
                }
              >
                Контакты
              </NavLink>
            </nav>

            <Link
              to="/wishlist"
              className="relative p-2 rounded-full text-ink hover:bg-blush hover:text-sale transition-colors"
              title="Избранное"
            >
              <Heart className="w-5 h-5" />
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-sale text-white text-[10px] font-bold flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-3 sm:px-4 rounded-full bg-ink-deep hover:bg-kraft text-[#FCF9F5] text-xs font-bold transition-colors shadow-sm"
              title="Корзина"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Корзина</span>
              {cartCount > 0 && (
                <span className="ml-0.5 min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-white/20 text-[11px] font-bold leading-none">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </header>

    {/* Mobile Drawer Menu — rendered outside sticky <header> so fixed inset-0 always spans full viewport */}
    {mobileMenuOpen && (
      <div className="fixed inset-0 z-50 flex lg:hidden animate-in fade-in duration-200">
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
        <div className="relative w-4/5 max-w-xs bg-paper h-[100dvh] shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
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
    </>
  );
};
