import React from 'react';
import { Routes, Route, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { ShoppingBag, CheckCircle2, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../api/catalogApi';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { useAuth } from '../core/auth/AuthContext';

// Layout components
import { Header } from '../components/layout/Header';
import { Footer } from '../components/layout/Footer';
import { CatalogBar } from '../components/layout/CatalogBar';
import { CartDrawer } from '../components/cart/CartDrawer';

// Critical Core Pages (Eagerly Loaded)
import { HomePage } from '../pages/Home/HomePage';
import { CatalogPage } from '../pages/Catalog/CatalogPage';
import { ProductDetailPage } from '../pages/Product/ProductDetailPage';

// Secondary & Admin Pages (Code-Split & Lazy-Loaded on demand)
const CheckoutPage = React.lazy(() => import('../pages/Checkout/CheckoutPage').then(m => ({ default: m.CheckoutPage })));
const WishlistPage = React.lazy(() => import('../pages/Wishlist/WishlistPage').then(m => ({ default: m.WishlistPage })));
const DeliveryPage = React.lazy(() => import('../pages/Static/DeliveryPage').then(m => ({ default: m.DeliveryPage })));
const ContactsPage = React.lazy(() => import('../pages/Static/ContactsPage').then(m => ({ default: m.ContactsPage })));
const AboutPage = React.lazy(() => import('../pages/Static/AboutPage').then(m => ({ default: m.AboutPage })));
const AdminLogin = React.lazy(() => import('../components/admin/AdminLogin').then(m => ({ default: m.AdminLogin })));
const AdminDashboard = React.lazy(() => import('../components/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const ErpBetaPage = React.lazy(() => import('../pages/ErpBeta/ErpBetaPage').then(m => ({ default: m.ErpBetaPage })));

const PageLoader = () => (
  <div className="min-h-[50vh] flex items-center justify-center">
    <div className="w-8 h-8 rounded-full border-2 border-gold border-t-transparent animate-spin" />
  </div>
);

// Storefront Layout Wrapper
const StorefrontLayout: React.FC = () => {
  const {
    totalCount: cartCount,
    isOpen: isCartOpen,
    setIsOpen: setIsCartOpen,
    lastAddedToast,
    dismissToast,
  } = useCart();
  const { count: wishlistCount } = useWishlist();
  const location = useLocation();

  // Instant scroll to top on pathname change so navigation feels snappy
  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  // Global visitor tracker: records real visits with geo-location
  React.useEffect(() => {
    fetch('/api/visitor/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: location.pathname }),
    }).catch(() => {});
  }, [location.pathname]);

  // Load categories and brands for the sticky CatalogBar
  const { data: categories = [] } = useQuery({
    queryKey: ['catalog', 'categories'],
    queryFn: () => catalogApi.getCategories(),
    staleTime: 5 * 60 * 1000,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['catalog', 'brands'],
    queryFn: () => catalogApi.getBrands(),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#FCF9F5] text-ink font-sans selection:bg-gold/20 selection:text-ink">
      {/* Luxury Korean Header */}
      <Header
        cartCount={cartCount}
        wishlistCount={wishlistCount}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {/* Sticky Catalog Bar with search, dropdowns, and Cart */}
      <CatalogBar
        categories={categories}
        brands={brands}
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {/* Dynamic Page Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <Footer />

      {/* Global Shopping Cart Drawer */}
      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />

      {/* Non-blocking Cart Toast Notification */}
      {lastAddedToast && !isCartOpen && (
        <div
          key={lastAddedToast.id}
          role="status"
          aria-live="polite"
          className={`fixed left-4 right-4 sm:left-auto sm:right-6 sm:w-80 z-40 bg-[#191A15]/95 backdrop-blur-md text-white rounded-2xl shadow-2xl border border-gold/30 p-3 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200 ${
            location.pathname.startsWith('/product/') ? 'bottom-36 lg:bottom-20' : 'bottom-20'
          }`}
        >
          <img
            src={lastAddedToast.photoUrl}
            alt=""
            className="w-10 h-10 rounded-xl object-cover bg-white shrink-0 border border-white/10"
            onError={(e) => { (e.target as HTMLImageElement).src = '/logo.png'; }}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-gold">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span>Добавлено в корзину</span>
            </div>
            <p className="text-xs text-white/90 truncate mt-0.5">{lastAddedToast.productName}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              dismissToast();
              setIsCartOpen(true);
            }}
            className="shrink-0 px-2.5 py-1.5 rounded-full bg-gold hover:bg-gold-hover text-white text-[11px] font-semibold transition-colors cursor-pointer"
          >
            Открыть
          </button>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Закрыть уведомление"
            className="shrink-0 text-white/50 hover:text-white p-0.5 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Quick Cart Action Button (visible when cart has items) */}
      {cartCount > 0 && (
        <button
          type="button"
          onClick={() => setIsCartOpen(true)}
          className={`fixed right-6 z-40 bg-[#191A15] hover:bg-kraft text-white px-4 py-3 rounded-full shadow-2xl flex items-center gap-2.5 transition-all transform hover:scale-105 border border-white/20 animate-in fade-in slide-in-from-bottom-4 cursor-pointer ${
            location.pathname.startsWith('/product/') ? 'bottom-20 lg:bottom-6' : 'bottom-6'
          }`}
          aria-label="Корзина"
        >
          <div className="relative">
            <ShoppingBag className="w-5 h-5 text-gold" />
            <span className="absolute -top-2 -right-2.5 w-4 h-4 rounded-full bg-gold text-white text-[10px] font-bold flex items-center justify-center">
              {cartCount}
            </span>
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider hidden sm:inline">Корзина</span>
        </button>
      )}
    </div>
  );
};

// Admin Page Wrapper
const AdminRoute: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (!isAuthenticated) {
    return <AdminLogin onBackToShop={() => navigate('/')} />;
  }

  return (
    <AdminDashboard
      onBackToShop={() => navigate('/')}
      posts={[]}
      onRefreshFeed={async () => {}}
    />
  );
};

export function App() {
  return (
    <Routes>
      {/* Storefront Layout */}
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/catalog/:categorySlug" element={<CatalogPage />} />
        <Route path="/product/:slug" element={<ProductDetailPage />} />
        <Route path="/checkout" element={<React.Suspense fallback={<PageLoader />}><CheckoutPage /></React.Suspense>} />
        <Route path="/wishlist" element={<React.Suspense fallback={<PageLoader />}><WishlistPage /></React.Suspense>} />
        <Route path="/delivery" element={<React.Suspense fallback={<PageLoader />}><DeliveryPage /></React.Suspense>} />
        <Route path="/contacts" element={<React.Suspense fallback={<PageLoader />}><ContactsPage /></React.Suspense>} />
        <Route path="/about" element={<React.Suspense fallback={<PageLoader />}><AboutPage /></React.Suspense>} />
      </Route>

      {/* Dedicated Admin Route */}
      <Route path="/admin/*" element={<React.Suspense fallback={<PageLoader />}><AdminRoute /></React.Suspense>} />

      {/* MK ERP Pro — Cloud SQLite + Mobile WMS/POS/CRM/HRM Suite */}
      <Route path="/erp" element={<React.Suspense fallback={<PageLoader />}><ErpBetaPage /></React.Suspense>} />
      <Route path="/erp-beta" element={<React.Suspense fallback={<PageLoader />}><ErpBetaPage /></React.Suspense>} />

      {/* Fallback */}
      <Route path="*" element={<HomePage />} />
    </Routes>
  );
}

export default App;
