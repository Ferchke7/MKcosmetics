import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { TelegramSvg } from '../ui/SocialIcons';

interface Slide {
  id: number;
  eyebrow: string;
  title: string;
  subtitle: string;
  buttonText: string;
  link: string;
  bgGradient: string;
  imageWebp: string;
  imageJpg: string;
  badge: string;
}

const slides: Slide[] = [
  {
    id: 1,
    eyebrow: 'Ритуал корейской красоты',
    title: 'Люксовый уход напрямую из Кореи',
    subtitle: 'Оригинальная косметика от ведущих производителей Кореи: Sulwhasoo, The History of Whoo, Amore Pacific',
    buttonText: 'В каталог',
    link: '/catalog',
    bgGradient: 'from-[#FAF8F5] via-[#F4ECE1] to-[#EBE2D3]',
    imageWebp: '/images/hero/hero-slide-1.webp',
    imageJpg: '/images/hero/hero-slide-1.jpg',
    badge: 'Премиум уход • Корея',
  },
  {
    id: 2,
    eyebrow: 'Прямые поставки из Кореи',
    title: 'Опт и розница без посредников',
    subtitle: 'Собственный склад в Южной Корее. Быстрая авиа-доставка и надежное карго по всему миру',
    buttonText: 'Смотреть бренды',
    link: '/catalog',
    bgGradient: 'from-[#F7F4EF] via-[#EFE9DF] to-[#E3DACB]',
    imageWebp: '/images/hero/hero-slide-2.webp',
    imageJpg: '/images/hero/hero-slide-2.jpg',
    badge: '100% Оригинал • Прямой рейс',
  },
  {
    id: 3,
    eyebrow: 'Специальные наборы',
    title: 'Комплексные программы ухода',
    subtitle: 'Готовые наборы для глубокого восстановления, лифтинга и увлажнения с выгодой до 40%',
    buttonText: 'Смотреть наборы',
    link: '/catalog?categorySlug=nabory-588136',
    bgGradient: 'from-[#FAF5F0] via-[#F0E4D8] to-[#E8D6C6]',
    imageWebp: '/images/hero/hero-slide-3.webp',
    imageJpg: '/images/hero/hero-slide-3.jpg',
    badge: 'Выгода до 40% • Готовые сеты',
  },
];

export const HeroSlider: React.FC = () => {
  const [current, setCurrent] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const goNext = () => setCurrent((prev) => (prev + 1) % slides.length);
  const goPrev = () => setCurrent((prev) => (prev - 1 + slides.length) % slides.length);

  // Auto-advance resets whenever user swipes or clicks manually
  useEffect(() => {
    const timer = setTimeout(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearTimeout(timer);
  }, [current]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.1) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  const active = slides[current];

  return (
    <div className="bg-[#FCF9F5] pt-2.5 sm:pt-4 pb-3 sm:pb-5 px-3 sm:px-6 lg:px-8">
      <div
        className="relative max-w-7xl mx-auto rounded-[24px] sm:rounded-[30px] overflow-hidden bg-[#F2E7DF] border border-line/60 sm:border-0 sm:shadow-soft select-none touch-pan-y group"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="w-full min-h-[410px] sm:min-h-[430px] lg:min-h-[490px] flex items-end sm:items-center py-6 sm:py-12 px-5 sm:px-12 lg:px-16 relative overflow-hidden"
        >
          {/* Full-Bleed Editorial Photo — clean top framing on mobile, right-aligned on desktop */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <picture>
              <source srcSet={active.imageWebp} type="image/webp" />
              <img
                key={active.imageWebp}
                src={active.imageWebp}
                alt={active.title}
                loading="eager"
                // @ts-ignore
                fetchPriority="high"
                decoding="async"
                className="w-full h-full object-cover object-top sm:object-right transition-transform duration-1000"
              />
            </picture>
            {/* Smooth continuous porcelain gradient veil */}
            <div className="absolute inset-0 bg-gradient-to-t from-[#FCF9F5] via-[#FCF9F5]/85 via-45% to-transparent sm:bg-gradient-to-r sm:from-[#FCF9F5] sm:via-[#FCF9F5]/75 sm:to-transparent" />
          </div>

          {/* Left Content — Clean, Airy, No AI Slop */}
          <div className="max-w-lg sm:max-w-xl z-10 space-y-3 sm:space-y-4 relative pb-4 sm:pb-0">
            <h1 className="font-serif text-[32px] sm:text-5xl lg:text-6xl text-ink font-semibold leading-[1.08] tracking-tight">
              {active.title}
            </h1>

            <p className="text-xs sm:text-sm lg:text-base text-muted leading-relaxed max-w-md font-medium line-clamp-2 sm:line-clamp-none">
              {active.subtitle}
            </p>

            <div className="pt-1.5 flex items-center gap-2.5 sm:gap-3">
              <Link
                to={active.link}
                className="inline-flex items-center gap-2 h-10 sm:h-12 px-5 sm:px-7 rounded-full bg-ink-deep hover:bg-kraft text-[#FCF9F5] text-xs sm:text-sm font-bold transition-all shadow-soft"
              >
                <span>{active.buttonText}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <a
                href="https://t.me/mkcosmetkor"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 h-10 sm:h-12 px-4 sm:px-6 rounded-full bg-white/90 hover:bg-white border border-line text-ink text-xs sm:text-sm font-bold transition-all shadow-xs"
              >
                <TelegramSvg className="w-4 h-4 text-[#2AABEE] shrink-0" />
                <span>Telegram</span>
              </a>
            </div>
          </div>

          {/* Desktop Prev/Next Arrows */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Предыдущий слайд"
            className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-paper/85 hover:bg-paper border border-line text-ink hover:text-gold items-center justify-center shadow-sm opacity-0 group-hover:opacity-100 transition-all cursor-pointer active:scale-90"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Следующий слайд"
            className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-paper/85 hover:bg-paper border border-line text-ink hover:text-gold items-center justify-center shadow-sm opacity-0 group-hover:opacity-100 transition-all cursor-pointer active:scale-90"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Slide Indicators */}
          <div className="absolute left-5 sm:left-12 lg:left-16 bottom-4 sm:bottom-6 z-10 flex items-center gap-2">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setCurrent(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  current === idx ? 'w-8 bg-gold' : 'w-2 bg-ink/20 hover:bg-ink/40'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
