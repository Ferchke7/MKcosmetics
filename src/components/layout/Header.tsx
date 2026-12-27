import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Heart,
  Menu,
  X,
  Phone,
  Send,
  Search,
  ChevronDown,
  ChevronRight,
  Clock,
  Trash2,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { CatalogCategory, CatalogBrand, CatalogProduct } from '../../core/types/catalog';
import { catalogApi } from '../../api/catalogApi';
import { formatKrw } from '../ui/Price';
import { groupCategoriesIntoDepartments } from '../../core/constants/beautyTaxonomy';
import { InstagramIcon } from '../ui/InstagramIcon';
import { TelegramSvg, InstagramSvg, WhatsAppSvg } from '../ui/SocialIcons';

interface HeaderProps {
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  categories?: CatalogCategory[];
  brands?: CatalogBrand[];
}

const RECENT_SEARCHES_KEY = 'mk_recent_searches';

export const Header: React.FC<HeaderProps> = ({
  cartCount,
  wishlistCount,
  onOpenCart,
  categories = [],
  brands = [],
}) => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<'categories' | 'brands' | null>(null);

  // Search state (shared across desktop inline pill & mobile search overlay)
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CatalogProduct[]>([]);
  const [totalFound, setTotalFound] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [brandSearch, setBrandSearch] = useState('');

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_SEARCHES_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const headerRef = useRef<HTMLElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const groupedDepartments = useMemo(
    () => groupCategoriesIntoDepartments(categories),
    [categories]
  );

  const filteredBrands = useMemo(
    () => brands.filter((b) => b.name.toLowerCase().includes(brandSearch.toLowerCase())),
    [brands, brandSearch]
  );

  const popularBrands = brands.slice(0, 8);
  const popularCategories = categories.slice(0, 6);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;
    setRecentSearches((prev) => {
      const updated = [clean, ...prev.filter((i) => i.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore
    }
  };

  const removeRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const updated = prev.filter((i) => i !== term);
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  // Close mobile drawer on Escape + body scroll lock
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

  // Focus mobile search input when opened
  useEffect(() => {
    if (mobileSearchOpen) {
      const t = setTimeout(() => mobileSearchInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [mobileSearchOpen]);

  // Outside click & "/" / Escape shortcuts
  useEffect(() => {
    const handleDocClick = (e: MouseEvent | TouchEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
        setShowSuggestions(false);
        setMobileSearchOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenu(null);
        setShowSuggestions(false);
        setMobileSearchOpen(false);
        desktopSearchInputRef.current?.blur();
        mobileSearchInputRef.current?.blur();
      } else if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(document.activeElement instanceof HTMLInputElement) &&
        !(document.activeElement instanceof HTMLTextAreaElement) &&
        !(document.activeElement instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        setActiveMenu(null);
        if (window.innerWidth >= 1024) {
          setShowSuggestions(true);
          desktopSearchInputRef.current?.focus();
        } else {
          setMobileSearchOpen(true);
          setShowSuggestions(true);
        }
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    document.addEventListener('touchstart', handleDocClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      document.removeEventListener('touchstart', handleDocClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Debounced live search suggestions
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSuggestions([]);
      setTotalFound(0);
      setIsSearching(false);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await catalogApi.getProducts({ q: searchQuery.trim(), pageSize: 10 });
        setSuggestions(res.products || []);
        setTotalFound(res.total || res.products?.length || 0);
        setShowSuggestions(true);
      } catch (err) {
        console.error('Suggest error:', err);
      } finally {
        setIsSearching(false);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const closeAllOverlays = () => {
    setActiveMenu(null);
    setShowSuggestions(false);
    setMobileSearchOpen(false);
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    saveRecentSearch(q);
    closeAllOverlays();
    navigate(`/catalog?q=${encodeURIComponent(q)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectProduct = (slug: string) => {
    if (searchQuery.trim()) saveRecentSearch(searchQuery.trim());
    closeAllOverlays();
    navigate(`/product/${slug}`);
  };

  const handleSelectCategory = (slug: string) => {
    closeAllOverlays();
    if (!slug || slug === 'all') {
      navigate('/catalog');
    } else {
      navigate(`/catalog/${slug}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectBrand = (brandName: string) => {
    saveRecentSearch(brandName);
    closeAllOverlays();
    navigate(`/catalog?brand=${encodeURIComponent(brandName)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinks = [
    { to: '/', label: 'Главная' },
    { to: '/catalog', label: 'Каталог' },
    { to: '/delivery', label: 'Доставка' },
    { to: '/about', label: 'О компании' },
    { to: '/contacts', label: 'Контакты' },
  ];

  const isOverlayOpen = showSuggestions || activeMenu !== null || mobileSearchOpen;

  const renderSearchPanelContent = () => {
    if (isSearching) {
      return (
        <div className="py-10 text-center text-xs text-muted flex items-center justify-center gap-2.5">
          <div className="w-4 h-4 rounded-full border-2 border-gold border-t-transparent animate-spin" />
          <span>Ищем «{searchQuery}» в каталоге...</span>
        </div>
      );
    }

    if (suggestions.length > 0) {
      return (
        <>
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-line text-xs font-bold uppercase tracking-wider text-muted">
            <span className="flex items-center gap-1.5">
              <span>Найдено товаров</span>
              {totalFound > 0 && <span className="text-gold">({totalFound})</span>}
            </span>
            <button
              type="button"
              onClick={() => handleSearchSubmit()}
              className="text-gold hover:underline font-semibold normal-case text-xs cursor-pointer"
            >
              Показать все ({totalFound || suggestions.length})
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-2.5">
            {suggestions.map((p) => {
              const photoUrl = p.photos?.[0]?.w150 || p.photos?.[0]?.full || p.images?.[0] || '/logo.png';
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProduct(p.slug)}
                  className="p-2.5 flex items-center gap-3 bg-[#FAF8F5] hover:bg-[#F4EFE6] border border-[#EAE4D8] hover:border-gold/50 rounded-xl transition-all text-left group cursor-pointer"
                >
                  <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-[#F5F2EE] overflow-hidden shrink-0 border border-[#E8E2D5]">
                    <img
                      src={photoUrl}
                      alt={p.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = '/logo.png';
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold text-gold uppercase tracking-wider truncate">
                      {p.brand || 'K-Beauty'}
                    </div>
                    <div className="text-xs font-semibold text-ink line-clamp-2 leading-snug group-hover:text-gold transition-colors">
                      {p.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="text-xs font-bold text-ink">{formatKrw(p.priceKrw)}</span>
                      {p.oldPriceKrw > p.priceKrw && (
                        <span className="text-[10px] text-muted line-through">{formatKrw(p.oldPriceKrw)}</span>
                      )}
                      {p.discountPct > 0 && (
                        <span className="px-1.5 py-0.5 bg-sale text-white text-[9px] font-bold rounded">
                          -{p.discountPct}%
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted/50 group-hover:text-gold shrink-0" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => handleSearchSubmit()}
            className="w-full text-center py-2.5 text-xs text-gold font-bold hover:underline border-t border-line mt-3 cursor-pointer"
          >
            Смотреть все результаты ({totalFound || suggestions.length}) в каталоге →
          </button>
        </>
      );
    }

    if (searchQuery.trim().length >= 2) {
      return (
        <div className="py-8 px-4 text-center space-y-1.5">
          <div className="text-xs sm:text-sm font-semibold text-ink">
            По запросу «{searchQuery}» ничего не найдено
          </div>
          <div className="text-xs text-muted">
            Попробуйте поискать по бренду (Sulwhasoo, The History of Whoo, Medi-Peel)
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4 py-1">
        {recentSearches.length > 0 && (
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted mb-2">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gold" />
                <span>Недавние запросы</span>
              </span>
              <button
                type="button"
                onClick={clearRecentSearches}
                className="text-[11px] text-muted hover:text-sale lowercase flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>очистить</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recentSearches.map((term) => (
                <div
                  key={term}
                  className="flex items-center gap-1 px-3 py-1 bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-line rounded-full text-xs font-medium text-ink"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery(term);
                      saveRecentSearch(term);
                    }}
                    className="cursor-pointer"
                  >
                    {term}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeRecentSearch(term);
                    }}
                    className="text-muted hover:text-sale p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {popularBrands.length > 0 && (
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-gold" />
              <span>Популярные бренды</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {popularBrands.map((b) => (
                <button
                  key={b.slug}
                  type="button"
                  onClick={() => handleSelectBrand(b.name)}
                  className="px-3 py-1.5 bg-[#FAF8F5] hover:bg-ink-deep hover:text-white border border-line text-xs font-semibold text-ink rounded-full transition-colors cursor-pointer"
                >
                  {b.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {popularCategories.length > 0 && (
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-muted mb-2 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-gold" />
              <span>Категории</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {popularCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectCategory(c.slug)}
                  className="p-2 rounded-xl bg-[#FAF8F5] hover:bg-[#F2EDE4] border border-line flex items-center gap-2 text-left transition-colors cursor-pointer"
                >
                  {c.photo ? (
                    <img
                      src={c.photo}
                      alt={c.title}
                      className="w-7 h-7 rounded-lg object-cover bg-white shrink-0 border border-line"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-white border border-line flex items-center justify-center text-muted shrink-0 text-[10px] font-serif">
                      MK
                    </div>
                  )}
                  <span className="text-xs font-medium text-ink truncate flex-1">{c.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Scrim Backdrop when search dropdown or mega menu is active */}
      {isOverlayOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-30 transition-opacity"
          onClick={closeAllOverlays}
          aria-hidden="true"
        />
      )}

      <header
        ref={headerRef}
        className={`sticky top-0 bg-paper text-ink border-b border-line transition-shadow ${
          isOverlayOpen ? 'z-40 shadow-md' : 'z-30'
        }`}
      >
        {/* 1. Top Bar: Direct Social Handles */}
        <div className="bg-ink-deep text-sand py-1.5 px-2.5 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-3">
            {/* Mobile: 3 compact pills with real @handles */}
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
            <span className="hidden sm:inline text-[11px] font-medium tracking-wide text-sand/90 truncate">
              Склад в Кванджу · Курьер по Корее 1–2 дня · Авиадоставка по всему миру
            </span>
            <div className="hidden sm:flex items-center gap-2 shrink-0 text-[11px] font-medium text-[#FCF9F5]">
              <a
                href={BRAND_CONFIG.telegramChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
              >
                <TelegramSvg className="w-3.5 h-3.5 text-[#38B6F1]" />
                <span>{BRAND_CONFIG.telegramChannel}</span>
              </a>
              <a
                href={BRAND_CONFIG.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
              >
                <InstagramSvg className="w-3.5 h-3.5 text-[#F472B6]" />
                <span>{BRAND_CONFIG.instagramHandle}</span>
              </a>
              <a
                href={BRAND_CONFIG.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
              >
                <WhatsAppSvg className="w-3.5 h-3.5 text-[#4ADE80]" />
                <span>{BRAND_CONFIG.phoneDisplay}</span>
              </a>
            </div>
          </div>
        </div>

        {/* 2. Single-Row Main Header matching Figma 02a (Desktop) & 04a (Mobile) */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 lg:py-2.5 relative">
          <div className="relative flex items-center justify-between gap-2 lg:gap-4 min-h-[44px]">
            {/* Mobile Left: [☰] [🔍] — matches Figma 04a */}
            <div className="flex lg:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  closeAllOverlays();
                  setMobileMenuOpen(true);
                }}
                className="w-9 h-9 rounded-full border border-line/80 text-ink hover:text-gold hover:border-gold flex items-center justify-center cursor-pointer"
                aria-label="Меню"
              >
                <Menu className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen((prev) => {
                    const next = !prev;
                    setShowSuggestions(next);
                    return next;
                  });
                  setActiveMenu(null);
                }}
                className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                  mobileSearchOpen
                    ? 'bg-ink-deep border-ink-deep text-white'
                    : 'border-line/80 text-ink hover:text-gold hover:border-gold'
                }`}
                aria-label="Поиск"
              >
                {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>
            </div>

            {/* Brand Emblem: dead-center on mobile, left-aligned on desktop */}
            <Link
              to="/"
              onClick={closeAllOverlays}
              className="absolute left-1/2 -translate-x-1/2 lg:static lg:translate-x-0 flex items-center gap-2.5 group shrink-0"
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
                  width={42}
                  height={42}
                  className="h-10 w-10 lg:h-11 lg:w-11 object-contain rounded-full shadow-sm border border-line/60 bg-[#FAF8F5] group-hover:scale-105 transition-transform"
                />
              </picture>
              <div className="hidden lg:flex flex-col leading-none">
                <span className="font-serif text-[17px] xl:text-[19px] font-bold tracking-[0.06em] text-ink whitespace-nowrap">
                  MK KOREA
                </span>
                <span className="text-[8px] uppercase tracking-[0.22em] text-muted font-semibold mt-0.5 whitespace-nowrap">
                  Cosmetic · Korea
                </span>
              </div>
            </Link>

            {/* Desktop Nav Links (exact Figma 02a order with Каталог & Бренды dropdowns) */}
            <nav className="hidden lg:flex items-center gap-3.5 xl:gap-5 text-[13px] font-semibold text-ink shrink-0">
              <NavLink
                to="/"
                onClick={closeAllOverlays}
                className={({ isActive }) =>
                  `whitespace-nowrap transition-colors hover:text-gold ${isActive ? 'text-gold' : 'text-ink/85'}`
                }
              >
                Главная
              </NavLink>

              <button
                type="button"
                onClick={() => {
                  setShowSuggestions(false);
                  setActiveMenu(activeMenu === 'categories' ? null : 'categories');
                }}
                className={`whitespace-nowrap inline-flex items-center gap-1 transition-colors hover:text-gold cursor-pointer ${
                  activeMenu === 'categories' ? 'text-gold' : 'text-ink/85'
                }`}
              >
                <span>Каталог</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${activeMenu === 'categories' ? 'rotate-180' : ''}`}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowSuggestions(false);
                  setActiveMenu(activeMenu === 'brands' ? null : 'brands');
                }}
                className={`whitespace-nowrap inline-flex items-center gap-1 transition-colors hover:text-gold cursor-pointer ${
                  activeMenu === 'brands' ? 'text-gold' : 'text-ink/85'
                }`}
              >
                <span>Бренды</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${activeMenu === 'brands' ? 'rotate-180' : ''}`}
                />
              </button>

              <NavLink
                to="/delivery"
                onClick={closeAllOverlays}
                className={({ isActive }) =>
                  `whitespace-nowrap transition-colors hover:text-gold ${isActive ? 'text-gold' : 'text-ink/85'}`
                }
              >
                Доставка
              </NavLink>
              <NavLink
                to="/about"
                onClick={closeAllOverlays}
                className={({ isActive }) =>
                  `whitespace-nowrap transition-colors hover:text-gold ${isActive ? 'text-gold' : 'text-ink/85'}`
                }
              >
                О компании
              </NavLink>
              <NavLink
                to="/contacts"
                onClick={closeAllOverlays}
                className={({ isActive }) =>
                  `whitespace-nowrap transition-colors hover:text-gold ${isActive ? 'text-gold' : 'text-ink/85'}`
                }
              >
                Контакты
              </NavLink>
            </nav>

            {/* Right Controls: Desktop Inline Pill Search + Wishlist + Cart */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Desktop Pill Search Input — matches Figma 02a */}
              <form
                onSubmit={handleSearchSubmit}
                className="hidden lg:block relative w-44 xl:w-64"
              >
                <Search className="w-3.5 h-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={desktopSearchInputRef}
                  type="text"
                  inputMode="search"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => {
                    setActiveMenu(null);
                    setShowSuggestions(true);
                  }}
                  placeholder="Поиск бренда или ухода..."
                  className="w-full h-9 xl:h-10 pl-9 pr-7 rounded-full bg-[#F5F1EB] hover:bg-[#EFE9DF] focus:bg-white border border-line focus:border-gold text-xs text-ink placeholder:text-muted/90 outline-none transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSuggestions([]);
                      setTotalFound(0);
                      desktopSearchInputRef.current?.focus();
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink p-0.5 cursor-pointer"
                    aria-label="Очистить поиск"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {/* Wishlist Heart (desktop; on mobile lives cleanly in drawer so header matches Figma 04a) */}
              <Link
                to="/wishlist"
                rel="nofollow"
                onClick={closeAllOverlays}
                className="hidden lg:inline-flex relative w-9 h-9 xl:w-10 xl:h-10 items-center justify-center rounded-full border border-line/80 text-ink hover:bg-blush hover:text-sale transition-colors"
                title="Избранное"
              >
                <Heart className="w-4 h-4" />
                {wishlistCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-sale text-white text-[10px] font-bold flex items-center justify-center">
                    {wishlistCount}
                  </span>
                )}
              </Link>

              {/* Cart Pill Button */}
              <button
                type="button"
                onClick={() => {
                  closeAllOverlays();
                  onOpenCart();
                }}
                className="inline-flex items-center gap-1.5 h-9 xl:h-10 px-3 xl:px-4 rounded-full bg-ink-deep hover:bg-kraft text-[#FCF9F5] text-xs font-bold transition-colors shadow-sm cursor-pointer"
                title="Корзина"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Корзина</span>
                {cartCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center rounded-full bg-white/20 text-[11px] font-bold leading-none">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Mobile Expandable Search Input Bar */}
          {mobileSearchOpen && (
            <div className="lg:hidden pt-2.5 pb-1">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={mobileSearchInputRef}
                    type="text"
                    inputMode="search"
                    autoComplete="off"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onFocus={() => setShowSuggestions(true)}
                    placeholder="Поиск бренда или ухода..."
                    className="w-full h-10 pl-10 pr-8 rounded-full bg-[#F5F1EB] focus:bg-white border border-line focus:border-gold text-xs text-ink placeholder:text-muted outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSuggestions([]);
                        setTotalFound(0);
                        mobileSearchInputRef.current?.focus();
                      }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink p-1 cursor-pointer"
                      aria-label="Очистить"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={closeAllOverlays}
                  className="px-2 text-xs font-semibold text-muted hover:text-ink shrink-0 cursor-pointer"
                >
                  Отмена
                </button>
              </form>
            </div>
          )}

          {/* Desktop 5-Department Categories Mega-Menu */}
          {activeMenu === 'categories' && (
            <div className="hidden lg:block absolute top-full left-6 right-6 mt-2 bg-white rounded-3xl shadow-2xl border border-line p-6 z-50 max-h-[76vh] overflow-y-auto">
              <div className="flex items-center justify-between pb-3 mb-4 border-b border-line text-xs font-bold uppercase tracking-wider text-muted">
                <span>Каталог по направлениям ({categories.length} разделов)</span>
                <button
                  type="button"
                  onClick={() => handleSelectCategory('all')}
                  className="text-gold hover:underline font-bold cursor-pointer"
                >
                  Смотреть все товары →
                </button>
              </div>
              <div className="grid grid-cols-5 gap-5">
                {groupedDepartments.map((dept) => (
                  <div key={dept.id} className="space-y-2">
                    <div className="font-serif text-base font-bold text-ink pb-1.5 border-b border-line/70 flex items-center justify-between">
                      <span>{dept.title}</span>
                      <span className="font-sans text-[10px] font-mono text-muted">{dept.totalCount}</span>
                    </div>
                    <ul className="space-y-1">
                      {dept.categories.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectCategory(c.slug)}
                            className="w-full flex items-center justify-between py-1 px-2 rounded-lg text-left text-[13px] text-ink/85 hover:bg-[#FAF7F2] hover:text-gold transition-colors cursor-pointer"
                          >
                            <span className="truncate pr-1.5">{c.title}</span>
                            <span className="text-[10px] font-mono text-muted shrink-0">{c.count}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Desktop Brands Dropdown */}
          {activeMenu === 'brands' && (
            <div className="hidden lg:block absolute top-full left-1/3 mt-2 w-[420px] bg-white rounded-2xl shadow-2xl border border-line p-4 z-50 max-h-[70vh] overflow-y-auto">
              <div className="mb-3 relative">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  placeholder="Найти бренд..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-[#FAF8F5] rounded-full border border-line focus:outline-none focus:border-gold"
                />
              </div>
              <div className="grid grid-cols-2 gap-1">
                {filteredBrands.map((b) => (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => handleSelectBrand(b.name)}
                    className="flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-[#FAF8F5] transition-colors group cursor-pointer"
                  >
                    <span className="font-medium text-ink group-hover:text-gold truncate pr-2">{b.name}</span>
                    <span className="text-[10px] text-muted font-mono shrink-0">{b.count}</span>
                  </button>
                ))}
                {filteredBrands.length === 0 && (
                  <div className="col-span-2 text-center py-4 text-xs text-muted">Бренд не найден</div>
                )}
              </div>
            </div>
          )}

          {/* Live Search Suggestions Panel (Opaque White, Shared for Desktop & Mobile) */}
          {showSuggestions && (
            <div className="absolute top-full left-2 right-2 sm:left-6 sm:right-6 lg:left-auto lg:right-8 lg:w-[680px] mt-2 bg-white rounded-2xl shadow-2xl border border-line p-3.5 sm:p-5 z-50 max-h-[74vh] overflow-y-auto">
              {renderSearchPanelContent()}
            </div>
          )}
        </div>
      </header>

      {/* Mobile Drawer Menu — rendered outside sticky <header> */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-4/5 max-w-xs bg-paper h-[100dvh] shadow-2xl p-6 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-line mb-5">
                <div className="flex items-center gap-3">
                  <img
                    src="/logo.png"
                    alt="MK KOREA"
                    className="w-11 h-11 rounded-full object-contain border border-line shadow-sm"
                  />
                  <div>
                    <div className="font-serif text-lg font-bold tracking-wider text-ink">MK KOREA</div>
                    <div className="text-[9px] uppercase tracking-widest text-muted font-semibold">Cosmetic Korea</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-full hover:bg-cream-soft text-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <ul className="space-y-2 text-sm font-medium">
                {navLinks.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={() => setMobileMenuOpen(false)}
                      className={({ isActive }) =>
                        `block py-2 px-3 rounded-xl transition-colors ${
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
                    rel="nofollow"
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between py-2 px-3 rounded-xl transition-colors ${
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
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenCart();
                    }}
                    className="w-full text-left py-2 px-3 rounded-xl text-ink hover:bg-cream-soft flex items-center justify-between transition-colors cursor-pointer"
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
              </ul>

              {groupedDepartments.length > 0 && (
                <div className="mt-5 pt-4 border-t border-line">
                  <div className="text-[10px] font-bold uppercase tracking-widest text-muted mb-2 px-1">
                    Разделы каталога
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {groupedDepartments.map((dept) => (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          handleSelectCategory(dept.categories[0]?.slug || 'all');
                        }}
                        className="px-2.5 py-1.5 rounded-full bg-cream-soft border border-line text-xs font-medium text-ink hover:border-gold cursor-pointer"
                      >
                        {dept.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-5 border-t border-line space-y-3 text-xs text-muted mt-6">
              <div>
                <div className="font-bold text-ink mb-0.5">Склад в Кванджу:</div>
                <div className="font-mono text-ink">{BRAND_CONFIG.phoneDisplay}</div>
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <a
                  href={BRAND_CONFIG.telegramChannelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-cream-soft text-ink hover:text-gold"
                >
                  <Send className="w-4 h-4" />
                </a>
                <a
                  href={BRAND_CONFIG.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-cream-soft text-ink hover:text-gold"
                >
                  <Phone className="w-4 h-4" />
                </a>
                <a
                  href={BRAND_CONFIG.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-cream-soft text-ink hover:text-gold"
                >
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
