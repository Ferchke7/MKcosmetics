import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Check, Plus, Minus } from 'lucide-react';
import { CatalogProduct } from '../../core/types/catalog';
import { formatKrw } from '../ui/Price';

interface ProductCardProps {
  product: CatalogProduct;
  isFavorite?: boolean;
  onToggleFavorite?: (id: number) => void;
  onAddToCart?: (product: CatalogProduct) => void;
  onUpdateQuantity?: (productId: number, qty: number) => void;
  inCartCount?: number;
  priority?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = React.memo(({
  product,
  isFavorite = false,
  onToggleFavorite,
  onAddToCart,
  onUpdateQuantity,
  inCartCount = 0,
  priority = false,
}) => {
  const photoUrl =
    product.photos?.[0]?.w300 ||
    product.photos?.[0]?.w600 ||
    product.photos?.[0]?.full ||
    product.images?.[0] ||
    '/logo.png';
  const displayTitle = product.title || product.name || 'Товар';

  const imgRef = useRef<HTMLImageElement>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  // Sync loaded state with browser cache so cached images render immediately without skeleton flicker
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [photoUrl]);

  return (
    <div className="group flex flex-col justify-between bg-paper rounded-card border border-line p-3 transition-all duration-300 hover:shadow-soft-lg hover:border-gold/30">
      <div>
        {/* Photo Stage with Skeleton Shimmer */}
        <div className="relative aspect-square w-full overflow-hidden rounded-[10px] bg-cream-soft mb-3">
          <Link to={`/product/${product.slug}`} className="block w-full h-full">
            {!imgLoaded && (
              <div className="absolute inset-0 bg-[#F4EFEA] animate-pulse flex items-center justify-center">
                <div className="w-7 h-7 rounded-full bg-gold/15" />
              </div>
            )}
            <img
              ref={imgRef}
              src={photoUrl}
              alt={displayTitle}
              width={300}
              height={300}
              loading={priority ? "eager" : "lazy"}
              // @ts-ignore
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
              onLoad={() => setImgLoaded(true)}
              onError={(e) => {
                setImgLoaded(true);
                const target = e.target as HTMLImageElement;
                if (!target.src.endsWith('/logo.png')) {
                  target.src = '/logo.png';
                }
              }}
              className={`w-full h-full object-cover transition-all duration-300 group-hover:scale-105 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
            />
          </Link>

          {/* Badges */}
          <div className="absolute top-2 left-2 flex flex-col gap-1 items-start pointer-events-none">
            {product.discountPct > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-sale text-white text-[10px] font-bold tracking-wider shadow-2xs">
                -{product.discountPct}%
              </span>
            )}
            {product.isHit && (
              <span className="px-2 py-0.5 rounded-full bg-gold text-white text-[10px] font-bold tracking-wider uppercase shadow-2xs">
                Хит
              </span>
            )}
          </div>

          {/* Wishlist Button */}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(product.id)}
              aria-label={isFavorite ? 'Удалить из избранного' : 'В избранное'}
              className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-90 ${
                isFavorite
                  ? 'bg-sale text-white shadow-sm'
                  : 'bg-white/85 backdrop-blur-sm text-ink hover:text-sale hover:bg-white'
              }`}
              title={isFavorite ? 'Удалить из избранного' : 'В избранное'}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        {/* Brand & Category */}
        <div className="flex items-center justify-between text-xs sm:text-sm text-muted mb-1.5">
          <span className="font-semibold uppercase tracking-wider text-gold truncate">
            {product.brand}
          </span>
        </div>

        {/* Title */}
        <Link to={`/product/${product.slug}`} className="block">
          <h3 className="font-medium text-xs sm:text-sm md:text-base text-ink line-clamp-2 leading-snug group-hover:text-gold transition-colors">
            {displayTitle}
          </h3>
        </Link>

        {/* Excerpt */}
        {product.excerpt && (
          <p className="text-xs text-muted line-clamp-2 mt-1 leading-relaxed">
            {product.excerpt}
          </p>
        )}
      </div>

      {/* Footer: Price & Add to Cart / Inline Stepper */}
      <div className="mt-3 pt-2.5 border-t border-line/60 flex items-end justify-between gap-2">
        <div className="min-w-0 flex flex-col justify-end">
          {product.oldPriceKrw && product.oldPriceKrw > product.priceKrw && (
            <span className="text-[10px] sm:text-xs text-muted line-through font-normal leading-tight truncate">
              {formatKrw(product.oldPriceKrw)}
            </span>
          )}
          <span className="text-sm sm:text-base font-bold text-ink tracking-tight leading-tight">
            {formatKrw(product.priceKrw)}
          </span>
        </div>

        {onAddToCart && (
          inCartCount > 0 && onUpdateQuantity ? (
            <div
              className="shrink-0 h-8 sm:h-8.5 rounded-full bg-gold text-white flex items-center gap-0.5 px-1 shadow-xs"
              aria-label="Количество в корзине"
            >
              <button
                type="button"
                onClick={() => onUpdateQuantity(product.id, inCartCount - 1)}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/20 active:scale-90 transition-all cursor-pointer"
                aria-label="Уменьшить количество"
              >
                <Minus className="w-3 h-3 stroke-[2.5]" />
              </button>
              <span className="min-w-[1.25rem] text-center text-xs font-bold font-mono select-none">
                {inCartCount}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQuantity(product.id, inCartCount + 1)}
                className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/20 active:scale-90 transition-all cursor-pointer"
                aria-label="Увеличить количество"
              >
                <Plus className="w-3 h-3 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAddToCart(product)}
              className={`shrink-0 h-8 sm:h-8.5 px-2.5 sm:px-3 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-2xs active:scale-95 cursor-pointer ${
                inCartCount > 0
                  ? 'bg-gold text-white shadow-xs'
                  : 'border border-gold text-gold hover:bg-gold hover:text-white bg-paper'
              }`}
              title="Добавить в корзину"
            >
              {inCartCount > 0 ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span className="font-bold">{inCartCount}</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">В корзину</span>
                </>
              )}
            </button>
          )
        )}
      </div>
    </div>
  );
});

ProductCard.displayName = 'ProductCard';
