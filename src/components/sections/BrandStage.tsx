import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { CatalogProduct } from '../../core/types/catalog';
import { ProductCard } from '../product/ProductCard';

interface BrandStageProps {
  brand: string;
  brandSlug: string;
  count: number;
  products: CatalogProduct[];
  description?: string;
  onAddToCart?: (p: CatalogProduct) => void;
  onUpdateQuantity?: (productId: number, qty: number) => void;
  isFavorite?: (id: number) => boolean;
  onToggleFavorite?: (id: number) => void;
  cartItemsCount?: (id: number) => number;
}

export const BrandStage: React.FC<BrandStageProps> = ({
  brand,
  brandSlug,
  count,
  products,
  description,
  onAddToCart,
  onUpdateQuantity,
  isFavorite,
  onToggleFavorite,
  cartItemsCount,
}) => {
  if (!products || products.length === 0) return null;

  const defaultDesc = description || `Эксклюзивная линейка средств бренда ${brand} напрямую из Южной Кореи. Проверенные формулы и оригинальное качество от ведущих лабораторий.`;

  return (
    <section className="py-7 sm:py-12 bg-[#FCF9F5] border-b border-line/60">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Clean Editorial Brand Header */}
        <div className="flex items-baseline justify-between gap-4 mb-4 sm:mb-7">
          <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-ink leading-tight">
            {brand}
          </h2>
          <Link
            to={`/catalog?brand=${encodeURIComponent(brand)}`}
            className="shrink-0 inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-gold hover:underline"
          >
            <span>Все ({count})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* 4 Brand Goods Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-5">
          {products.slice(0, 4).map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              isFavorite={isFavorite ? isFavorite(p.id) : false}
              onToggleFavorite={onToggleFavorite}
              onAddToCart={onAddToCart}
              onUpdateQuantity={onUpdateQuantity}
              inCartCount={cartItemsCount ? cartItemsCount(p.id) : 0}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
