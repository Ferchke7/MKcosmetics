import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../../api/catalogApi';
import { useCart } from '../../hooks/useCart';
import { useWishlist } from '../../hooks/useWishlist';
import { formatKrw } from '../../components/ui/Price';
import { ProductCard } from '../../components/product/ProductCard';
import { ProductDescription } from '../../components/product/ProductDescription';
import { BRAND_CONFIG } from '../../core/constants/brand';
import { SEOHead } from '../../components/common/SEOHead';
import {
  Heart,
  ShoppingBag,
  ShieldCheck,
  Truck,
  Sparkles,
  ChevronRight,
  Plus,
  Minus,
  Check,
  Share2,
  PackageCheck,
  MapPin,
  ArrowLeft,
  AlertCircle,
  Send,
  MessageCircle,
  Copy,
  ZoomIn,
  ChevronLeft,
  X,
} from 'lucide-react';

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { addToCart, updateQuantity, items: cartItems, setIsOpen: setIsCartOpen } = useCart();
  const { isFavorite, toggleWishlist } = useWishlist();

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [addedSuccess, setAddedSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareDropdownOpen, setShareDropdownOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const galleryTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const gallerySwipedRef = useRef(false);
  const imagesCountRef = useRef(1);

  // Fetch product by slug
  const {
    data: productData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['catalog', 'product', slug],
    queryFn: () => catalogApi.getProductBySlug(slug!),
    enabled: Boolean(slug),
  });

  const product = productData?.product;

  // Fetch related products (same category)
  const { data: relatedData } = useQuery({
    queryKey: ['catalog', 'related', product?.categorySlug],
    queryFn: () =>
      catalogApi.getProducts({
        categorySlug: product?.categorySlug,
        limit: 8,
      }),
    enabled: Boolean(product?.categorySlug && (!productData?.related || productData.related.length === 0)),
  });

  useEffect(() => {
    setActiveImageIdx(0);
    setQuantity(1);
    setLightboxOpen(false);
    setShareDropdownOpen(false);
  }, [slug]);

  // Escape & arrow key handling for Lightbox and Share menu
  useEffect(() => {
    if (!lightboxOpen && !shareDropdownOpen) return;
    const prevOverflow = lightboxOpen ? document.body.style.overflow : '';
    if (lightboxOpen) document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxOpen) setLightboxOpen(false);
        if (shareDropdownOpen) setShareDropdownOpen(false);
      } else if (lightboxOpen && imagesCountRef.current > 1) {
        if (e.key === 'ArrowRight') {
          setActiveImageIdx((prev) => (prev + 1) % imagesCountRef.current);
        } else if (e.key === 'ArrowLeft') {
          setActiveImageIdx((prev) => (prev - 1 + imagesCountRef.current) % imagesCountRef.current);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (lightboxOpen) document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxOpen, shareDropdownOpen]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] py-16 px-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12 animate-pulse">
          <div className="aspect-[4/5] bg-line/40 rounded-3xl" />
          <div className="space-y-6">
            <div className="h-4 w-28 bg-line/40 rounded" />
            <div className="h-8 w-3/4 bg-line/40 rounded" />
            <div className="h-8 w-1/3 bg-line/40 rounded" />
            <div className="h-24 w-full bg-line/40 rounded" />
            <div className="h-12 w-full bg-line/40 rounded-full" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="min-h-[70vh] bg-[#FDFBF7] flex items-center justify-center px-4">
        <div className="text-center max-w-md bg-paper p-8 rounded-3xl border border-line shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-full bg-cream text-gold mx-auto flex items-center justify-center">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="font-serif text-2xl font-normal text-ink">Товар не найден</h2>
          <p className="text-xs text-ink/60 leading-relaxed">
            Возможно, этот товар был снят с продажи или ссылка устарела.
          </p>
          <Link
            to="/catalog"
            className="btn-gold inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-xs uppercase tracking-wider"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> В каталог
          </Link>
        </div>
      </div>
    );
  }

  const images = (product.photos && product.photos.length > 0)
    ? product.photos.map((p) => p.full || p.w600 || p.w300).filter(Boolean)
    : (product.images && product.images.length > 0)
      ? product.images.filter(Boolean)
      : ['/logo.png'];
  if (images.length === 0) images.push('/logo.png');
  imagesCountRef.current = images.length;

  const currentImage = images[activeImageIdx] || images[0] || '/logo.png';

  const handlePrevImage = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleNextImage = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveImageIdx((prev) => (prev + 1) % images.length);
  };

  const handleGalleryTouchStart = (e: React.TouchEvent) => {
    if (images.length <= 1 || e.touches.length !== 1) return;
    galleryTouchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
    gallerySwipedRef.current = false;
  };

  const handleGalleryTouchEnd = (e: React.TouchEvent) => {
    if (images.length <= 1 || !galleryTouchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - galleryTouchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - galleryTouchStartRef.current.y;
    galleryTouchStartRef.current = null;
    if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy) * 1.1) {
      gallerySwipedRef.current = true;
      if (dx < 0) handleNextImage();
      else handlePrevImage();
      window.setTimeout(() => {
        gallerySwipedRef.current = false;
      }, 250);
    }
  };
  const hasDiscount = product.oldPriceKrw && product.oldPriceKrw > product.priceKrw;
  const discountPercent = hasDiscount
    ? Math.round(((product.oldPriceKrw! - product.priceKrw) / product.oldPriceKrw!) * 100)
    : 0;
  const isFav = isFavorite(product.id);

  const handleAddToCart = () => {
    addToCart(product, quantity);
    setAddedSuccess(true);
    setTimeout(() => setAddedSuccess(false), 2000);
  };

  const handleBuyNow = () => {
    addToCart(product, quantity);
    setIsCartOpen(true);
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = `${product.name} — MK KOREA COSMETIC`;
    const shareText = `Оригинальная корейская косметика со склада в Южной Корее: ${product.name} (${formatKrw(product.priceKrw)} ₩)`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }

    setShareDropdownOpen((prev) => !prev);
  };

  const handleShareTelegram = () => {
    const shareUrl = window.location.href;
    const shareText = `Оригинальная корейская косметика со склада в Южной Корее: ${product.name} (${formatKrw(product.priceKrw)} ₩)`;
    window.open(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`, '_blank');
    setShareDropdownOpen(false);
  };

  const handleShareWhatsApp = () => {
    const shareUrl = window.location.href;
    const shareText = `Оригинальная корейская косметика со склада в Южной Корее: ${product.name} (${formatKrw(product.priceKrw)} ₩)\n${shareUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareText)}`, '_blank');
    setShareDropdownOpen(false);
  };

  const handleCopyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      setShareDropdownOpen(false);
    }
  };

  const relatedProducts = (productData?.related && productData.related.length > 0)
    ? productData.related.filter((p) => p.id !== product.id).slice(0, 4)
    : (relatedData?.items || []).filter((p) => p.id !== product.id).slice(0, 4);

  const productCanonical = `https://mkkoreacosmetic.com/product/${product.slug}`;
  const brandName = product.brand || 'Корейская косметика';
  const pageTitle = `${product.name} ${brandName} — купить со склада в Южной Корее | MK KOREA COSMETIC`;
  const pageDesc = product.excerpt || (product.description ? product.description.slice(0, 160) : '') || `Оригинальная корейская косметика ${product.name} ${brandName} напрямую со склада в Южной Корее. Быстрая доставка по СНГ.`;

  const productSchema = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    image: images.length > 0 ? images.map((img) => img.startsWith('/') ? `https://mkkoreacosmetic.com${img}` : img) : ['https://mkkoreacosmetic.com/logo.png'],
    description: pageDesc,
    sku: product.code || undefined,
    category: product.categoryName || undefined,
    countryOfOrigin: {
      '@type': 'Country',
      name: 'KR',
    },
    brand: {
      '@type': 'Brand',
      name: brandName,
    },
    offers: {
      '@type': 'Offer',
      url: productCanonical,
      priceCurrency: 'KRW',
      price: product.priceKrw,
      priceValidUntil: '2027-12-31',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: 'MK KOREA COSMETIC',
        url: 'https://mkkoreacosmetic.com',
      },
      shippingDetails: [
        {
          '@type': 'OfferShippingDetails',
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: '0',
            currency: 'KRW',
          },
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'RU',
          },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: {
              '@type': 'QuantitativeValue',
              minValue: 1,
              maxValue: 2,
              unitCode: 'DAY',
            },
            transitTime: {
              '@type': 'QuantitativeValue',
              minValue: 5,
              maxValue: 14,
              unitCode: 'DAY',
            },
          },
        },
        {
          '@type': 'OfferShippingDetails',
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: '0',
            currency: 'KRW',
          },
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'KZ',
          },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: {
              '@type': 'QuantitativeValue',
              minValue: 1,
              maxValue: 2,
              unitCode: 'DAY',
            },
            transitTime: {
              '@type': 'QuantitativeValue',
              minValue: 5,
              maxValue: 14,
              unitCode: 'DAY',
            },
          },
        },
        {
          '@type': 'OfferShippingDetails',
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: '0',
            currency: 'KRW',
          },
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'UZ',
          },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: {
              '@type': 'QuantitativeValue',
              minValue: 1,
              maxValue: 2,
              unitCode: 'DAY',
            },
            transitTime: {
              '@type': 'QuantitativeValue',
              minValue: 5,
              maxValue: 14,
              unitCode: 'DAY',
            },
          },
        },
        {
          '@type': 'OfferShippingDetails',
          shippingRate: {
            '@type': 'MonetaryAmount',
            value: '0',
            currency: 'KRW',
          },
          shippingDestination: {
            '@type': 'DefinedRegion',
            addressCountry: 'KR',
          },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: {
              '@type': 'QuantitativeValue',
              minValue: 1,
              maxValue: 2,
              unitCode: 'DAY',
            },
            transitTime: {
              '@type': 'QuantitativeValue',
              minValue: 1,
              maxValue: 3,
              unitCode: 'DAY',
            },
          },
        },
      ],
      hasMerchantReturnPolicy: {
        '@type': 'MerchantReturnPolicy',
        applicableCountry: ['RU', 'KZ', 'UZ', 'KR', 'BY', 'KG'],
        returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
        merchantReturnDays: 14,
        returnMethod: 'https://schema.org/ReturnByMail',
        returnFees: 'https://schema.org/FreeReturn',
      },
    },
  };

  const breadcrumbsSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: 'https://mkkoreacosmetic.com' },
      { '@type': 'ListItem', position: 2, name: 'Каталог', item: 'https://mkkoreacosmetic.com/catalog' },
      ...(product.categoryName ? [{
        '@type': 'ListItem',
        position: 3,
        name: product.categoryName,
        item: `https://mkkoreacosmetic.com/catalog?categorySlug=${product.categorySlug}`,
      }, {
        '@type': 'ListItem',
        position: 4,
        name: product.name,
        item: productCanonical,
      }] : [{
        '@type': 'ListItem',
        position: 3,
        name: product.name,
        item: productCanonical,
      }]),
    ],
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-ink pb-24">
      <SEOHead
        title={pageTitle}
        description={pageDesc}
        keywords={`${product.name}, ${brandName}, корейская косметика, косметика из кореи, купить в корее, оптом`}
        canonical={productCanonical}
        image={currentImage}
        type="product"
        jsonLd={[productSchema, breadcrumbsSchema]}
      />
      {/* Breadcrumbs */}
      <div className="border-b border-line bg-paper/60 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <nav className="flex items-center gap-1.5 text-xs text-ink/50 tracking-wide flex-wrap">
            <Link to="/" className="hover:text-gold transition-colors">Главная</Link>
            <ChevronRight className="w-3 h-3 text-line" />
            <Link to="/catalog" className="hover:text-gold transition-colors">Каталог</Link>
            {product.categoryName && (
              <>
                <ChevronRight className="w-3 h-3 text-line" />
                <Link
                  to={`/catalog?categorySlug=${product.categorySlug}`}
                  className="hover:text-gold transition-colors"
                >
                  {product.categoryName}
                </Link>
              </>
            )}
            <ChevronRight className="w-3 h-3 text-line" />
            <span className="text-ink font-medium truncate max-w-[200px] sm:max-w-xs">
              {product.name}
            </span>
          </nav>
        </div>
      </div>

      {/* Main Section */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 md:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14">
          {/* Left: Gallery (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <div
              className="relative aspect-[4/5] bg-white rounded-3xl overflow-hidden border border-line shadow-sm group touch-pan-y select-none"
              onTouchStart={handleGalleryTouchStart}
              onTouchEnd={handleGalleryTouchEnd}
            >
              <button
                type="button"
                onClick={() => {
                  if (!gallerySwipedRef.current) setLightboxOpen(true);
                }}
                className="block w-full h-full cursor-zoom-in focus:outline-none p-3 sm:p-5"
                aria-label="Увеличить фото товара"
              >
                <img
                  src={currentImage}
                  alt={product.name}
                  loading="eager"
                  // @ts-ignore
                  fetchPriority="high"
                  decoding="async"
                  draggable={false}
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    if (!target.src.endsWith('/logo.png')) {
                      target.src = '/logo.png';
                    }
                  }}
                  className="w-full h-full object-contain transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>

              {/* Prev / Next Gallery Arrows */}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    aria-label="Предыдущее фото"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-paper/90 hover:bg-paper border border-line text-ink hover:text-gold flex items-center justify-center shadow-sm transition-all cursor-pointer active:scale-90 z-10"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextImage}
                    aria-label="Следующее фото"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-paper/90 hover:bg-paper border border-line text-ink hover:text-gold flex items-center justify-center shadow-sm transition-all cursor-pointer active:scale-90 z-10"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>

                  {/* Counter Pill & Mobile Dots */}
                  <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-ink/75 text-white text-[11px] font-mono z-10 pointer-events-none">
                    {activeImageIdx + 1} / {images.length}
                  </div>
                </>
              )}

              {/* Subtle Zoom hint pill */}
              <div className="pointer-events-none absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-paper/90 backdrop-blur-sm border border-line text-[11px] font-medium text-ink/70 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <ZoomIn className="w-3.5 h-3.5 text-gold" />
                <span>Увеличить</span>
              </div>

              {/* Badges */}
              <div className="absolute top-4 left-4 flex flex-col gap-1.5 z-10 pointer-events-none">
                {product.isHit && (
                  <span className="px-3 py-1 bg-ink text-paper text-[10px] font-bold uppercase tracking-wider rounded-full shadow-sm">
                    ХИТ
                  </span>
                )}
                {hasDiscount && (
                  <span className="px-3 py-1 bg-sale text-paper text-[10px] font-bold uppercase tracking-wider rounded-full shadow-sm">
                    -{discountPercent}%
                  </span>
                )}
              </div>

              {/* Wishlist button */}
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className={`absolute top-4 right-4 w-10 h-10 rounded-full border border-line bg-paper/90 backdrop-blur-sm flex items-center justify-center transition-all shadow-sm cursor-pointer z-10 ${
                  isFav ? 'text-sale border-sale/40' : 'text-ink/60 hover:text-sale'
                }`}
                title="В избранное"
              >
                <Heart className={`w-5 h-5 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>

            {/* Thumbnails */}
            {images.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-2 no-scrollbar">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    aria-label={`Выбрать фото ${idx + 1}`}
                    className={`relative w-16 h-20 sm:w-20 sm:h-24 rounded-2xl overflow-hidden bg-white border transition-all flex-shrink-0 cursor-pointer ${
                      idx === activeImageIdx
                        ? 'border-gold ring-2 ring-gold/25'
                        : 'border-line hover:border-gold/50 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={img}
                      alt={`${product.name} ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-contain p-1"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Info & Buying (7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div className="space-y-6">
              {/* Brand and Actions */}
              <div className="flex items-center justify-between">
                {product.brand ? (
                  <Link
                    to={`/catalog?brand=${encodeURIComponent(product.brand)}`}
                    className="eyebrow text-gold hover:underline font-semibold"
                  >
                    {product.brand}
                  </Link>
                ) : (
                  <span className="eyebrow text-ink/50">KOREAN COSMETICS</span>
                )}

                <div className="relative">
                  <button
                    onClick={handleShare}
                    className="text-xs text-ink/70 hover:text-gold flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-line bg-paper hover:bg-cream transition-all shadow-xs cursor-pointer"
                    title="Поделиться"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copiedLink ? 'Скопировано!' : 'Поделиться'}</span>
                  </button>

                  {shareDropdownOpen && (
                    <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-2xl shadow-xl border border-line p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                      <div className="text-[10px] font-semibold text-muted px-2.5 py-1 uppercase tracking-wider">
                        Поделиться товаром
                      </div>
                      <button
                        onClick={handleShareTelegram}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-ink hover:text-white hover:bg-[#229ED9] rounded-xl transition-colors cursor-pointer text-left"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>В Telegram</span>
                      </button>
                      <button
                        onClick={handleShareWhatsApp}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-ink hover:text-white hover:bg-[#25D366] rounded-xl transition-colors cursor-pointer text-left"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>В WhatsApp</span>
                      </button>
                      <button
                        onClick={handleCopyLink}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-ink hover:text-gold hover:bg-cream rounded-xl transition-colors cursor-pointer text-left border-t border-line/60 mt-1 pt-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Скопировать ссылку</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Title */}
              <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-normal text-ink leading-tight">
                {product.name}
              </h1>

              {/* Price Block */}
              <div className="bg-cream/50 rounded-2xl p-5 border border-line flex flex-wrap items-baseline gap-4">
                <div className="text-3xl sm:text-4xl font-serif font-bold text-ink tracking-tight">
                  {formatKrw(product.priceKrw)}
                </div>
                {hasDiscount && (
                  <>
                    <div className="text-lg text-ink/40 line-through">
                      {formatKrw(product.oldPriceKrw!)}
                    </div>
                    <div className="px-2.5 py-1 bg-sale/10 text-sale rounded-md text-xs font-bold">
                      Экономия {formatKrw(product.oldPriceKrw! - product.priceKrw)}
                    </div>
                  </>
                )}
              </div>

              {/* Luxury Styled Description */}
              <ProductDescription
                description={product.description}
                excerpt={product.excerpt}
                brand={product.brand}
              />

              {/* Quantity and Actions */}
              <div className="pt-2 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                  {/* Stepper */}
                  <div className="inline-flex items-center justify-between border border-line rounded-full bg-paper p-1 w-full sm:w-fit">
                    <button
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1}
                      className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-cream disabled:opacity-30 disabled:pointer-events-none transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-12 text-center text-sm font-semibold font-mono">
                      {quantity}
                    </span>
                    <button
                      onClick={() => setQuantity((q) => q + 1)}
                      className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-cream transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-4 flex-1">
                    {/* Add to Cart Button */}
                    <button
                      onClick={handleAddToCart}
                      className="flex-1 btn-gold py-3.5 px-4 sm:px-8 rounded-full text-xs uppercase tracking-widest font-semibold flex items-center justify-center gap-2 shadow-sm transition-all text-center"
                    >
                      {addedSuccess ? (
                        <>
                          <Check className="w-4 h-4 shrink-0" />
                          <span className="truncate">Добавлено</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-4 h-4 shrink-0" />
                          <span className="truncate">В корзину</span>
                        </>
                      )}
                    </button>

                    {/* Buy Now Button */}
                    <button
                      onClick={handleBuyNow}
                      className="flex-1 sm:flex-initial py-3.5 px-4 sm:px-6 rounded-full border border-ink text-ink hover:bg-ink hover:text-paper text-xs uppercase tracking-widest font-semibold transition-colors text-center whitespace-nowrap"
                    >
                      Купить сейчас
                    </button>
                  </div>
                </div>
              </div>

              {/* Trust & Guarantee Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-line">
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-paper border border-line">
                  <ShieldCheck className="w-5 h-5 text-gold flex-shrink-0 mt-0.5" />
                  <div>
                    <h5 className="text-xs font-bold text-ink">100% Оригинал</h5>
                    <p className="text-[11px] text-ink/60 mt-0.5 leading-snug">
                      Прямо с заводов Южной Кореи
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-2xl bg-paper border border-line">
                  <Truck className="w-5 h-5 text-gold flex-shrink-0 mt-0.5" />
                  <div>
                    <h5 className="text-xs font-bold text-ink">Быстрая доставка</h5>
                    <p className="text-[11px] text-ink/60 mt-0.5 leading-snug">
                      Курьер по Корее и авиа по миру
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-2xl bg-paper border border-line">
                  <PackageCheck className="w-5 h-5 text-gold flex-shrink-0 mt-0.5" />
                  <div>
                    <h5 className="text-xs font-bold text-ink">Прямые поставки</h5>
                    <p className="text-[11px] text-ink/60 mt-0.5 leading-snug">
                      Оригинал из Южной Кореи
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Related Products Section */}
        {relatedProducts.length > 0 && (
          <div className="mt-20 pt-12 border-t border-line space-y-8">
            <div className="flex items-end justify-between">
              <div>
                <p className="eyebrow text-gold mb-1">РЕКОМЕНДАЦИИ</p>
                <h3 className="font-serif text-2xl sm:text-3xl text-ink font-normal">
                  Вам также может подойти
                </h3>
              </div>
              {product.categorySlug && (
                <Link
                  to={`/catalog?categorySlug=${product.categorySlug}`}
                  className="text-xs font-semibold uppercase tracking-wider text-gold hover:text-ink transition-colors flex items-center gap-1"
                >
                  Смотреть все <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              {relatedProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  isFavorite={isFavorite(p.id)}
                  onToggleFavorite={toggleWishlist}
                  onAddToCart={(prod) => addToCart(prod, 1)}
                  onUpdateQuantity={updateQuantity}
                  inCartCount={cartItems.find((i) => i.product.id === p.id)?.quantity || 0}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom Purchase Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-paper/95 backdrop-blur-md border-t border-line px-4 py-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="flex items-center justify-between gap-3 max-w-xl mx-auto">
          <div className="min-w-0">
            {hasDiscount && (
              <span className="text-[11px] text-ink/40 line-through block leading-none">
                {formatKrw(product.oldPriceKrw!)}
              </span>
            )}
            <span className="text-lg font-serif font-bold text-ink leading-tight">
              {formatKrw(product.priceKrw)}
            </span>
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            className="btn-gold h-11 px-6 rounded-full text-xs uppercase tracking-wider font-semibold flex items-center gap-2 shrink-0 cursor-pointer active:scale-95"
          >
            {addedSuccess ? (
              <>
                <Check className="w-4 h-4" />
                <span>Добавлено</span>
              </>
            ) : (
              <>
                <ShoppingBag className="w-4 h-4" />
                <span>В корзину</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Fullscreen Photo Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150 touch-pan-y"
          onClick={() => setLightboxOpen(false)}
          onTouchStart={handleGalleryTouchStart}
          onTouchEnd={handleGalleryTouchEnd}
          role="dialog"
          aria-modal="true"
          aria-label="Просмотр фото товара"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Закрыть просмотр"
          >
            <X className="w-5 h-5" />
          </button>

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIdx((prev) => (prev - 1 + images.length) % images.length);
                }}
                className="absolute left-3 sm:left-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Предыдущее фото"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveImageIdx((prev) => (prev + 1) % images.length);
                }}
                className="absolute right-3 sm:right-6 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Следующее фото"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <img
            src={currentImage}
            alt={product.name}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
          />

          {images.length > 1 && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-white/15 text-white text-xs font-mono">
              {activeImageIdx + 1} / {images.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
