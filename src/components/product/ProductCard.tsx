import React, { useEffect, useMemo, useRef, useState } from 'react';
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

interface CardPhotoEntry {
  src: string;
  srcSet?: string;
}

function getCardPhotos(product: CatalogProduct): CardPhotoEntry[] {
  const entries: CardPhotoEntry[] = [];
  const seen = new Set<string>();

  if (Array.isArray(product.photos) && product.photos.length > 0) {
    for (const p of product.photos) {
      const primary = p.w600 || p.full || p.w300 || p.w150;
      if (!primary || seen.has(primary)) continue;
      seen.add(primary);
      const srcSetParts: string[] = [];
      if (p.w300) srcSetParts.push(`${p.w300} 300w`);
      if (p.w600) srcSetParts.push(`${p.w600} 600w`);
      if (p.full && p.full !== p.w600) srcSetParts.push(`${p.full} 960w`);
      entries.push({
        src: primary,
        srcSet: srcSetParts.length > 1 ? srcSetParts.join(', ') : undefined,
      });
    }
  }

  if (entries.length === 0 && Array.isArray(product.images) && product.images.length > 0) {
    for (const img of product.images) {
      if (typeof img === 'string' && img.trim() && !seen.has(img)) {
        seen.add(img);
        entries.push({ src: img });
      }
    }
  }

  if (entries.length === 0) {
    entries.push({ src: '/logo.png' });
  }

  return entries.slice(0, 6);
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
  const photos = useMemo(() => getCardPhotos(product), [product.photos, product.images]);
  const hasMultiplePhotos = photos.length > 1;
  const [activeIdx, setActiveIdx] = useState(0);

  const currentPhoto = photos[activeIdx] || photos[0];
  const displayTitle = product.title || product.name || 'Товар';

  const imgRef = useRef<HTMLImageElement>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  // Touch swipe tracking (mobile photo sliding)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  // Reset active photo if product changes
  useEffect(() => {
    setActiveIdx(0);
  }, [product.id]);

  // Sync loaded state with browser cache so cached images render immediately without flicker
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setImgLoaded(true);
    } else {
      setImgLoaded(false);
    }
  }, [currentPhoto.src]);

  // Desktop hover scrub across horizontal zones (Wildberries / Sephora style)
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!hasMultiplePhotos) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
    const idx = Math.floor((relX / rect.width) * photos.length);
    if (idx !== activeIdx && idx >= 0 && idx < photos.length) {
      setActiveIdx(idx);
    }
  };

  const handleMouseLeave = () => {
    if (hasMultiplePhotos && activeIdx !== 0) {
      setActiveIdx(0);
    }
  };

  // Mobile touch swipe left/right
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!hasMultiplePhotos || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
    swipedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!hasMultiplePhotos || !touchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Horizontal swipe threshold (30px and clearly horizontal vs vertical page scroll)
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swipedRef.current = true;
      if (dx < 0) {
        setActiveIdx((prev) => (prev + 1) % photos.length);
      } else {
        setActiveIdx((prev) => (prev - 1 + photos.length) % photos.length);
      }
      window.setTimeout(() => {
        swipedRef.current = false;
      }, 250);
    }
  };

  const handleLinkClick = (e: React.MouseEvent) => {
    if (swipedRef.current) {
      e.preventDefault();
    }
  };

  return (
    <div className="group flex flex-col justify-between bg-white rounded-[16px] sm:rounded-card border border-line/80 p-2 sm:p-2.5 transition-all duration-300 hover:shadow-soft-lg hover:border-gold/40">
      <div>
        {/* Photo Stage: Edge-to-edge clean square frame (no ugly photo-inside-beige-box bars) */}
        <div
          className="relative aspect-square w-full overflow-hidden rounded-[12px] bg-[#F5F2EE] mb-2.5 touch-pan-y select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <Link
            to={`/product/${product.slug}`}
            onClick={handleLinkClick}
            className="block w-full h-full"
          >
            {!imgLoaded && (
              <div className="absolute inset-0 bg-[#F4F1EC] animate-pulse" />
            )}
            <img
              ref={imgRef}
              src={currentPhoto.src}
              srcSet={currentPhoto.srcSet}
              sizes="(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 260px"
              alt={displayTitle}
              width={600}
              height={600}
              loading={priority ? "eager" : "lazy"}
              // @ts-ignore
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
              draggable={false}
              onLoad={() => setImgLoaded(true)}
              onError={(e) => {
                setImgLoaded(true);
                const target = e.target as HTMLImageElement;
                if (!target.src.endsWith('/logo.png')) {
                  target.removeAttribute('srcset');
                  target.src = '/logo.png';
                }
              }}
              className={`w-full h-full object-cover object-center transition-all duration-300 group-hover:scale-[1.03] ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
            />
          </Link>

          {/* Badges */}
          <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 flex flex-col gap-1 items-start pointer-events-none">
            {product.discountPct > 0 && (
              <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-sale text-white text-[10px] font-bold leading-none tracking-tight shadow-sm">
                -{product.discountPct}%
              </span>
            )}
            {product.isHit && (
              <span className="px-1.5 sm:px-2 py-0.5 rounded-full bg-gold text-white text-[9px] sm:text-[10px] font-bold leading-none tracking-wider uppercase shadow-sm">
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
              className={`absolute top-1.5 right-1.5 sm:top-2 sm:right-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer active:scale-90 z-10 ${
                isFavorite
                  ? 'bg-sale text-white shadow-sm'
                  : 'bg-white/95 text-ink hover:text-sale hover:bg-white shadow-sm border border-black/5'
              }`}
              title={isFavorite ? 'Удалить из избранного' : 'В избранное'}
            >
              <Heart className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
          )}

          {/* Multi-photo Indicator Segments */}
          {hasMultiplePhotos && (
            <div className="absolute bottom-1.5 left-2 right-2 flex items-center gap-1 z-10">
              {photos.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setActiveIdx(idx);
                  }}
                  aria-label={`Фото ${idx + 1}`}
                  className={`h-[3px] flex-1 rounded-full transition-all cursor-pointer ${
                    idx === activeIdx
                      ? 'bg-white shadow-sm'
                      : 'bg-black/25 hover:bg-black/45'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Brand */}
        <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-muted mb-1 px-0.5">
          <span className="font-sans font-bold uppercase tracking-[0.06em] text-gold truncate">
            {product.brand}
          </span>
        </div>

        {/* Title — crisp Manrope sans-serif instead of spindly serif */}
        <Link to={`/product/${product.slug}`} className="block px-0.5">
          <h3 className="font-sans font-semibold text-[12.5px] sm:text-[13.5px] text-ink line-clamp-2 leading-[1.35] min-h-[2.15rem] sm:min-h-[2.3rem] group-hover:text-gold transition-colors">
            {displayTitle}
          </h3>
        </Link>
      </div>

      {/* Footer: Price & Add to Cart / Inline Stepper */}
      <div className="mt-2.5 px-0.5 pt-2 border-t border-line/60 flex items-center justify-between gap-2">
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
              className="shrink-0 h-8 sm:h-9 rounded-full bg-gold text-white flex items-center gap-0.5 px-1 shadow-sm"
              aria-label="Количество в корзине"
            >
              <button
                type="button"
                onClick={() => onUpdateQuantity(product.id, inCartCount - 1)}
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center hover:bg-white/20 active:scale-90 transition-all cursor-pointer"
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
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center hover:bg-white/20 active:scale-90 transition-all cursor-pointer"
                aria-label="Увеличить количество"
              >
                <Plus className="w-3 h-3 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAddToCart(product)}
              className={`shrink-0 h-8 sm:h-9 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer ${
                inCartCount > 0
                  ? 'min-w-[2rem] px-2.5 sm:px-3.5 bg-gold text-white'
                  : 'w-8 sm:w-auto sm:px-3.5 bg-[#161210] hover:bg-gold text-[#FAF7F2]'
              }`}
              title="Добавить в корзину"
              aria-label="Добавить в корзину"
            >
              {inCartCount > 0 ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span className="font-bold">{inCartCount}</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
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
