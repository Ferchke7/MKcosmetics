import React, { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../../api/catalogApi';
import { CatalogProduct } from '../../core/types/catalog';
import { HeroSlider } from '../../components/sections/HeroSlider';
import { FeatureBadgesBar } from '../../components/sections/FeatureBadgesBar';
import { SpotlightRail } from '../../components/sections/SpotlightRail';
import { BrandStage } from '../../components/sections/BrandStage';
import { CategoryTiles } from '../../components/sections/CategoryTiles';
import { SocialContactsSection } from '../../components/sections/SocialContactsSection';
import { SeoContentSection } from '../../components/sections/SEO/SeoContentSection';
import { FAQ } from '../../components/sections/FAQ/FAQ';
import { SEOHead } from '../../components/common/SEOHead';
import { useCart } from '../../hooks/useCart';
import { useWishlist } from '../../hooks/useWishlist';

const HomeCatalogSkeleton: React.FC = () => (
  <section className="py-12 sm:py-16 bg-cream-soft border-b border-line" aria-busy="true">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 animate-pulse">
      <div className="space-y-2 pb-4 border-b border-line">
        <div className="h-3 w-32 bg-line/60 rounded" />
        <div className="h-8 w-56 bg-line/60 rounded" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-paper rounded-2xl border border-line p-6 space-y-4">
          <div className="aspect-[4/5] w-full rounded-xl bg-line/40" />
          <div className="h-3 w-24 bg-line/40 rounded" />
          <div className="h-6 w-3/4 bg-line/40 rounded" />
          <div className="h-10 w-full bg-line/40 rounded-full" />
        </div>
        <div className="lg:col-span-7 grid grid-cols-2 gap-3.5 sm:gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bg-paper rounded-card border border-line p-3 space-y-3">
              <div className="aspect-[4/5] w-full rounded-[10px] bg-line/40" />
              <div className="h-3 w-1/3 bg-line/40 rounded" />
              <div className="h-4 w-5/6 bg-line/40 rounded" />
              <div className="h-6 w-1/2 bg-line/40 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </section>
);

export const HomePage: React.FC = () => {
  const { addToCart, updateQuantity, items: cartItems } = useCart();
  const { isFavorite, toggleWishlist } = useWishlist();

  const { data, isLoading } = useQuery({
    queryKey: ['catalog', 'home'],
    queryFn: () => catalogApi.getHome(),
    staleTime: 2 * 60 * 1000,
  });

  const handleAddToCart = useCallback((product: CatalogProduct) => {
    addToCart(product, 1);
  }, [addToCart]);

  const getInCartCount = useCallback((id: number) => {
    const found = cartItems.find((i) => i.product.id === id);
    return found ? found.quantity : 0;
  }, [cartItems]);

  const firstBrand = data?.brandSpotlights?.[0];
  const secondBrand = data?.brandSpotlights?.[1];

  const hitsToDisplay = (data?.hits && data.hits.length > 0) ? data.hits : (data?.newArrivals || []);
  const setsToDisplay = (data?.sets && data.sets.length > 0) ? data.sets : (data?.newArrivals && data.newArrivals.length > 4 ? data.newArrivals.slice(4) : data?.newArrivals || []);

  return (
    <div>
      <SEOHead
        title="MK KOREA COSMETIC — Люксовая корейская косметика со склада в Южной Корее"
        description="Оптово-розничный склад оригинальной корейской косметики в Кванджу (Южная Корея): The History of Whoo, O HUI, SU:M37, Sulwhasoo, HERA, JOGABI, OSHIAREE PST-CELL, USOLAB, CNP Laboratory, Medi-Peel, Manyo. Прямые поставки из Кореи."
        keywords="косметика из кореи, корейская косметика, корейская косметика оптом, косметика из кореи склад, кванджу, jogabi, oshiaree pst-cell, usolab, sulwhasoo, whoo, o hui, sum37, hera"
        canonical="https://mkkoreacosmetic.com/"
      />

      {/* 1. Hero Luxury Slider — renders immediately for optimal LCP */}
      <HeroSlider />

      {/* 1.5. Wellbeing X Feature Badges Bar */}
      <FeatureBadgesBar />

      {isLoading || !data ? (
        <HomeCatalogSkeleton />
      ) : (
        <>
          {/* 2. Category Circular Navigation (Figma v5: right after Hero & Delivery) */}
          <CategoryTiles categories={data.categories} />

          {/* 3. Spotlight: Hits / Хиты каталога */}
          <SpotlightRail
            eyebrow="Выбор MK Cosmetics"
            title="Хиты продаж"
            lead="То, что чаще всего заказывают повторно — проверенные формулы и топовые бестселлеры."
            ritualText="Спрос · Доверие · Оригинал"
            catalogLink="/catalog"
            catalogLinkText="Все хиты"
            products={hitsToDisplay}
            watermarkText="Hits"
            accentPosition="left"
            onAddToCart={handleAddToCart}
            onUpdateQuantity={updateQuantity}
            isFavorite={isFavorite}
            onToggleFavorite={toggleWishlist}
            cartItemsCount={getInCartCount}
          />

          {/* 4. Brand Spotlight Stage #1 */}
          {firstBrand && (
            <BrandStage
              brand={firstBrand.brand}
              brandSlug={firstBrand.slug}
              count={firstBrand.count}
              products={firstBrand.products}
              onAddToCart={handleAddToCart}
              onUpdateQuantity={updateQuantity}
              isFavorite={isFavorite}
              onToggleFavorite={toggleWishlist}
              cartItemsCount={getInCartCount}
            />
          )}

          {/* 5. Spotlight: Ready Sets / Наборы */}
          <SpotlightRail
            eyebrow="Комплексный уход"
            title="Наборы и сеты"
            lead="Готовые программы ухода от ведущих корейских брендов — удобный старт и выгода по сравнению с покупкой по отдельности."
            ritualText="Комплект · Выгода · Уход"
            catalogLink="/catalog/nabory-588136"
            catalogLinkText="Все наборы"
            products={setsToDisplay}
            watermarkText="Sets"
            accentPosition="right"
            onAddToCart={handleAddToCart}
            onUpdateQuantity={updateQuantity}
            isFavorite={isFavorite}
            onToggleFavorite={toggleWishlist}
            cartItemsCount={getInCartCount}
          />

          {/* 6. Brand Spotlight Stage #2 */}
          {secondBrand && (
            <BrandStage
              brand={secondBrand.brand}
              brandSlug={secondBrand.slug}
              count={secondBrand.count}
              products={secondBrand.products}
              onAddToCart={handleAddToCart}
              onUpdateQuantity={updateQuantity}
              isFavorite={isFavorite}
              onToggleFavorite={toggleWishlist}
              cartItemsCount={getInCartCount}
            />
          )}
        </>
      )}

      {/* 7. Social Contacts — Prominent Telegram / Instagram / WhatsApp */}
      <SocialContactsSection />

      {/* 8. Comprehensive SEO & LSI Semantic Block */}
      <SeoContentSection />

      {/* 9. Interactive FAQ Section & Rich Snippet */}
      <FAQ />
    </div>
  );
};
