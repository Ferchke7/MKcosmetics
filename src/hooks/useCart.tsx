import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { CartItem, CatalogProduct } from '../core/types/catalog';

const CART_STORAGE_KEY = 'mk_cart_krw_v3';

export interface CartToastData {
  id: number;
  productName: string;
  photoUrl: string;
}

export interface CartContextType {
  items: CartItem[];
  totalCount: number;
  totalAmountKrw: number;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: CatalogProduct, qty?: number) => void;
  updateQuantity: (productId: number, qty: number) => void;
  removeFromCart: (productId: number) => void;
  clearCart: () => void;
  lastAddedToast: CartToastData | null;
  dismissToast: () => void;
}

const CartContext = createContext<CartContextType | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY) || localStorage.getItem('mk_cart_krw_v2');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isOpen, setIsOpen] = useState(false);
  const [lastAddedToast, setLastAddedToast] = useState<CartToastData | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.warn('Failed to persist cart:', e);
    }
  }, [items]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setLastAddedToast(null);
  }, []);

  const addToCart = useCallback((product: CatalogProduct, qty = 1) => {
    // Ensure product object has title/name and normalized string image URLs
    const images = Array.isArray(product.images) && product.images.length > 0
      ? product.images.filter((u): u is string => typeof u === 'string' && u.length > 0)
      : Array.isArray(product.photos) && product.photos.length > 0
      ? product.photos
          .map((p: any) => (typeof p === 'string' ? p : p?.w300 || p?.w600 || p?.full || p?.w150))
          .filter((u): u is string => typeof u === 'string' && u.length > 0)
      : [];

    const displayName = product.name || product.title || 'Товар';
    const normalizedProduct: CatalogProduct = {
      ...product,
      name: displayName,
      title: product.title || product.name || 'Товар',
      images,
      priceKrw: product.priceKrw || 0,
    };

    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [...prev, { product: normalizedProduct, quantity: qty }];
    });

    // Show non-blocking toast notification
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setLastAddedToast({
      id: Date.now(),
      productName: displayName,
      photoUrl: images[0] || '/logo.png',
    });
    toastTimerRef.current = window.setTimeout(() => {
      setLastAddedToast(null);
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const removeFromCart = useCallback((productId: number) => {
    setItems((prev) => prev.filter((i) => i.product.id !== productId));
  }, []);

  const updateQuantity = useCallback((productId: number, qty: number) => {
    if (qty <= 0) {
      setItems((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity: qty } : i))
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const openCart = useCallback(() => {
    dismissToast();
    setIsOpen(true);
  }, [dismissToast]);

  const closeCart = useCallback(() => setIsOpen(false), []);

  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalAmountKrw = items.reduce(
    (sum, i) => sum + (i.product.priceKrw || 0) * i.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        totalAmountKrw,
        isOpen,
        setIsOpen,
        openCart,
        closeCart,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        lastAddedToast,
        dismissToast,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextType {
  const context = useContext(CartContext);
  if (!context) {
    return {
      items: [],
      totalCount: 0,
      totalAmountKrw: 0,
      isOpen: false,
      setIsOpen: () => {},
      openCart: () => {},
      closeCart: () => {},
      addToCart: () => {},
      updateQuantity: () => {},
      removeFromCart: () => {},
      clearCart: () => {},
      lastAddedToast: null,
      dismissToast: () => {},
    };
  }
  return context;
}
