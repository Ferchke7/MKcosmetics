import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CatalogProduct } from '../../core/types/catalog';
import { ProductCard } from '../product/ProductCard';

interface SpotlightRailProps {
  eyebrow?: string;
  title: string;
  lead?: string;
  ritualText?: string;
  catalogLink: string;
  catalogLinkText?: string;
  products: CatalogProduct[];
  watermarkText?: string;
  accentPosition?: 'left' | 'right';
  onAddToCart?: (p: CatalogProduct) => void;
  onUpdateQuantity?: (productId: number, qty: number) => void;
  isFavorite?: (id: number) => boolean;
  onToggleFavorite?: (id: number) => void;
  cartItemsCount?: (id: number) => number;
}

export const SpotlightRail: React.FC<SpotlightRailProps> = ({
  title,
  catalogLink,
  catalogLinkText = 'Смотреть все',
  products,
  onAddToCart,
  onUpdateQuantity,
  isFavorite,
  onToggleFavorite,
  cartItemsCount,
}) => {
  if (!products || products.length === 0) return null;

  const displayProducts = products.slice(0, 4);

  return (
    <section className="py-7 sm:py-12 bg-[#FCF9F5] border-b border-line/60">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <header className="flex items-baseline justify-between gap-4 mb-4 sm:mb-7">
          <h2 className="font-serif text-2xl sm:text-4xl font-semibold text-ink">
            {title}
          </h2>
          <Link
            to={catalogLink}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gold hover:text-gold-hover transition-colors shrink-0"
          >
            <span>{catalogLinkText}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </header>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {displayProducts.map((product, idx) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={idx < 2}
              isFavorite={isFavorite ? isFavorite(product.id) : false}
              onToggleFavorite={onToggleFavorite}
              onAddToCart={onAddToCart}
              onUpdateQuantity={onUpdateQuantity}
              inCartCount={cartItemsCount ? cartItemsCount(product.id) : 0}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
