import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Download,
  Plus,
  Search,
  ArrowDownToLine,
  ShoppingCart,
  Scale,
  Users,
  Wallet,
  FileSpreadsheet,
  Store,
  CheckCircle2,
  Camera,
  Lock,
  LayoutDashboard,
  Box,
  Clock,
  Menu,
  X,
  Printer,
  Undo2,
  AlertTriangle,
  Cloud,
  Delete,
  FileText,
  ScanBarcode,
  ChevronRight,
  Gift,
  Minus,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import {
  CargoCarrier,
  ErpEmployee,
  ErpProduct,
  ErpReceptionLine,
  ErpSandboxState,
  ErpSaleDoc,
  ErpSaleLine,
  ErpStockMovement,
  FulfillmentStatus,
  INITIAL_ERP_STATE,
  PaymentAccount,
  ROLE_PERMISSIONS,
  WriteOffReason,
  upgradeErpState,
} from './erpSeedData';
import { BarcodeResolution, lookupBarcodeIntelligence } from './erpBarcodeService';
import { exportErpExcel } from './erpExcelBuilders';
import {
  fetchCloudErpWorkspace,
  getSavedErpKey,
  pushCloudErpWorkspace,
  syncFullStorefrontCatalogIntoErp,
} from './erpSyncService';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { InvoiceShareModal } from './InvoiceShareModal';
import { ErpCharts } from './ErpCharts';
import { ErpProductPassportDrawer } from './ErpProductPassportDrawer';
import { ErpDocumentsView } from './ErpDocumentsView';
import { CargoBoxLabelModal, ThermalLabelsModal } from './ErpPrintModals';
import {
  ErpCashboxView,
  ErpCrmView,
  ErpExcelAndMigrationView,
  ErpHrmView,
} from './ErpFinanceAndHrmViews';

const STORAGE_KEY = 'mk_erp_pro_state_v3';
const SESSION_USER_KEY = 'mk_erp_active_user_v3';

type ErpModule =
  | 'dashboard'
  | 'stock'
  | 'reception'
  | 'sales'
  | 'packing'
  | 'documents'
  | 'writeoffs'
  | 'crm'
  | 'cashbox'
  | 'hrm'
  | 'excel';

function fmtKrw(val: number): string {
  return `${Math.round(val).toLocaleString('ru-RU')} ₩`;
}

function fmtUsd(krw: number, rate: number): string {
  if (!rate || rate <= 0) return '$0';
  return `$${(krw / rate).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowStamp(): string {
  const d = new Date();
  return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 5)}`;
}

function daysUntil(dateStr: string): number {
  return Math.floor((new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

const INPUT_CLS =
  'px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900';

const STATUS_BADGE: Record<FulfillmentStatus, { label: string; cls: string }> = {
  new: { label: 'Новый', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  packing: { label: 'На сборке', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  packed: { label: 'Упаковано', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  shipped: { label: 'Отправлено', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  delivered: { label: 'Доставлено', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  cancelled: { label: 'Отменён', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const MODULE_TITLES: Record<ErpModule, { title: string; subtitle: string }> = {
  dashboard: { title: 'Обзор и аналитика', subtitle: 'Операционные KPI, графики продаж и контроль склада' },
  stock: { title: 'Остатки и номенклатура', subtitle: 'SKU, ячейки, сроки EXP, штрихкоды и термоэтикетки' },
  reception: { title: 'Приёмка на склад', subtitle: 'Приходные накладные, скан План/Факт и средневзвешенная закупка' },
  sales: { title: 'Касса POS и Продажи', subtitle: 'Быстрый чек по фото/скану и оптовые накладные с карго' },
  packing: { title: 'Сборка и Авиакарго', subtitle: 'Маршрутный лист по ячейкам, коробки и трек-коды' },
  documents: { title: 'Журнал документов', subtitle: 'Единый реестр приходов, продаж, списаний и кассы' },
  writeoffs: { title: 'Ревизия и Списания', subtitle: 'ТСД сверка План/Факт по полкам и акты списания' },
  crm: { title: 'CRM и Взаиморасчёты', subtitle: 'Оптовые покупатели, фабрики Сеула и контроль долгов' },
  cashbox: { title: 'Касса, Банки и P&L', subtitle: 'Остатки по счетам, ордера ДДС и операционная прибыль' },
  hrm: { title: 'Команда, Смены и ЗП', subtitle: 'Табель, расчёт KPI, листки и матрица прав RBAC' },
  excel: { title: 'Excel и Миграция', subtitle: 'Выгрузка .xlsx с формулами, импорт из Бизнес.Ру и настройки' },
};

const CARGO_CARRIERS: CargoCarrier[] = [
  'MK Air Cargo (ICN → Алматы)',
  'MK Air Cargo (ICN → Ташкент)',
  'MK Air Cargo (ICN → Москва)',
  'CJ Logistics (По Корее)',
  'EMS Korea Post',
  'Самовывоз (Склад Кванджу)',
];

const PAYMENT_ACCOUNTS: PaymentAccount[] = [
  'Hana Bank (KRW)',
  'Наличные Кванджу (₩)',
  'USDT (TRC20)',
  'Перевод РФ / КЗ / УЗ',
  'В долг (Дебиторка)',
];

export const ErpBetaPage: React.FC = () => {
  const { token: adminJwt, isAuthenticated: isAdminAuthenticated } = useAuth();

  const [state, setState] = useState<ErpSandboxState>(() => {
    try {
      const raw =
        localStorage.getItem(STORAGE_KEY) ||
        localStorage.getItem('mk_erp_pro_state_v2') ||
        localStorage.getItem('mk_erp_beta_sandbox_v1');
      if (raw) {
        return upgradeErpState(JSON.parse(raw));
      }
    } catch {
      // ignore
    }
    return INITIAL_ERP_STATE;
  });

  const [activeUserId, setActiveUserId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SESSION_USER_KEY);
    } catch {
      return null;
    }
  });

  const [pinBuffer, setPinBuffer] = useState('');
  const [pinError, setPinError] = useState('');
  const [activeModule, setActiveModule] = useState<ErpModule>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Sync & toast
  const [cloudStatus, setCloudStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const [cloudChecked, setCloudChecked] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const cloudPushTimerRef = useRef<number | null>(null);
  const didAutoHydrateRef = useRef(false);

  // Modals & Drawers
  const [scannerMode, setScannerMode] = useState<'lookup' | 'reception' | 'sales' | 'audit' | null>(null);
  const [passportProduct, setPassportProduct] = useState<ErpProduct | null>(null);
  const [labelModalProducts, setLabelModalProducts] = useState<ErpProduct[] | null>(null);
  const [cargoModalSale, setCargoModalSale] = useState<ErpSaleDoc | null>(null);
  const [invoiceModalSale, setInvoiceModalSale] = useState<ErpSaleDoc | null>(null);
  const [showAddProductModal, setShowAddProductModal] = useState(false);

  // Omnibox (Ctrl+K)
  const [omniboxOpen, setOmniboxOpen] = useState(false);
  const [omniboxQuery, setOmniboxQuery] = useState('');
  const omniboxInputRef = useRef<HTMLInputElement>(null);

  // Stock filters & selection
  const [stockSearch, setStockSearch] = useState('');
  const [stockWarehouseFilter, setStockWarehouseFilter] = useState('ALL');
  const [stockFilterMode, setStockFilterMode] = useState<'all' | 'low' | 'exp' | 'sample'>('all');
  const [selectedSkuIds, setSelectedSkuIds] = useState<string[]>([]);

  // New Product Modal fields
  const [npSku, setNpSku] = useState('');
  const [npTitle, setNpTitle] = useState('');
  const [npBrand, setNpBrand] = useState('O HUI');
  const [npCategory, setNpCategory] = useState('Уход за лицом');
  const [npWarehouse, setNpWarehouse] = useState('Кванджу · Основной');
  const [npShelf, setNpShelf] = useState('A-01');
  const [npWeight, setNpWeight] = useState(250);
  const [npCost, setNpCost] = useState(20000);
  const [npWholesale, setNpWholesale] = useState(29000);
  const [npRetail, setNpRetail] = useState(35000);
  const [npStock, setNpStock] = useState(0);
  const [npExp, setNpExp] = useState('2028-11-30');
  const [npPhoto, setNpPhoto] = useState('');
  const [npCountry, setNpCountry] = useState('Южная Корея');

  // Reception Draft
  const [recSupplierId, setRecSupplierId] = useState(state.suppliers[0]?.id || 'sup1');
  const [recInvoiceRef, setRecInvoiceRef] = useState(`INV-${new Date().getFullYear()}-104`);
  const [recWarehouse, setRecWarehouse] = useState('Кванджу · Основной');
  const [recLogisticsKrw, setRecLogisticsKrw] = useState(0);
  const [recPaidKrw, setRecPaidKrw] = useState(0);
  const [recPaymentAcc, setRecPaymentAcc] = useState<PaymentAccount>('Hana Bank (KRW)');
  const [recPickerQuery, setRecPickerQuery] = useState('');
  const [recNote, setRecNote] = useState('');
  const [recLines, setRecLines] = useState<ErpReceptionLine[]>([]);

  // Sales Sub-tabs & Draft
  const [salesTab, setSalesTab] = useState<'journal' | 'pos' | 'wholesale'>('pos');
  const [posSearch, setPosSearch] = useState('');
  const [saleClientId, setSaleClientId] = useState(state.counterparties[0]?.id || 'c1');
  const [saleChannel, setSaleChannel] = useState<ErpSaleDoc['channel']>('Telegram');
  const [salePriceTier, setSalePriceTier] = useState<ErpSaleDoc['priceTier']>('wholesale');
  const [saleCarrier, setSaleCarrier] = useState<CargoCarrier>('MK Air Cargo (ICN → Алматы)');
  const [salePaymentAcc, setSalePaymentAcc] = useState<PaymentAccount>('USDT (TRC20)');
  const [saleDiscountKrw, setSaleDiscountKrw] = useState(0);
  const [salePaidManual, setSalePaidManual] = useState<number | null>(null);
  const [saleNote, setSaleNote] = useState('');
  const [salePickerQuery, setSalePickerQuery] = useState('');
  const [saleLines, setSaleLines] = useState<ErpSaleLine[]>([]);

  // Packing queue
  const [packFilter, setPackFilter] = useState<FulfillmentStatus | 'all'>('all');
  const [pickedKeys, setPickedKeys] = useState<Record<string, boolean>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({});

  // Write-offs & Shelf Audit
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>({});
  const [auditSearch, setAuditSearch] = useState('');
  const [woProductId, setWoProductId] = useState(state.products[0]?.id || 'p1');
  const [woQty, setWoQty] = useState(1);
  const [woReason, setWoReason] = useState<WriteOffReason>('Бой при карго / транспортировке');
  const [woNote, setWoNote] = useState('');

  // Auto-select default module if active user changes
  const currentUser: ErpEmployee | null = useMemo(() => {
    if (!activeUserId) return null;
    return state.employees.find((e) => e.id === activeUserId && e.isActive) || null;
  }, [activeUserId, state.employees]);

  const perms = currentUser ? ROLE_PERMISSIONS[currentUser.role] : ROLE_PERMISSIONS.owner;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist to localStorage & debounced cloud push
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
    if (!state.settings.cloudSyncEnabled) return;
    if (cloudPushTimerRef.current) window.clearTimeout(cloudPushTimerRef.current);
    cloudPushTimerRef.current = window.setTimeout(async () => {
      setCloudStatus('syncing');
      const res = await pushCloudErpWorkspace(state, currentUser?.name || 'System', getSavedErpKey(), adminJwt);
      setCloudStatus(res.ok ? 'synced' : 'offline');
    }, 1800);
  }, [state, adminJwt, currentUser?.name]);

  // Initial cloud pull
  useEffect(() => {
    let mounted = true;
    (async () => {
      setCloudStatus('syncing');
      const remote = await fetchCloudErpWorkspace(getSavedErpKey(), adminJwt);
      if (!mounted) return;
      if (remote?.exists && remote.state && remote.state.products.length > 0) {
        setState(remote.state);
        setCloudStatus('synced');
      } else {
        setCloudStatus(remote ? 'synced' : 'offline');
      }
      setCloudChecked(true);
    })();
    return () => {
      mounted = false;
    };
  }, [adminJwt]);

  // Auto-hydrate real storefront products once after initial cloud check so demo showcases live MK catalog & photos
  useEffect(() => {
    if (!cloudChecked || didAutoHydrateRef.current) return;
    if (state.settings.autoSyncedCatalog || state.products.length > 15) return;
    didAutoHydrateRef.current = true;

    (async () => {
      try {
        const res = await syncFullStorefrontCatalogIntoErp(state.products);
        if (res.addedCount > 0 || res.updatedCount > 0) {
          setState((prev) => ({
            ...prev,
            products: res.merged,
            settings: { ...prev.settings, autoSyncedCatalog: true },
            auditLog: [
              {
                id: `aud_${Date.now()}`,
                timestamp: nowStamp(),
                actorName: 'Система MK ERP',
                actorRole: 'owner' as const,
                action: 'Авто-синхронизация каталога витрины',
                details: `Подгружено товаров: +${res.addedCount} (обновлено фото/цен: ${res.updatedCount})`,
              },
              ...prev.auditLog,
            ].slice(0, 60),
          }));
        }
      } catch {
        // silent offline fallback
      }
    })();
  }, [cloudChecked, state.products.length, state.settings.autoSyncedCatalog]);

  const updateState = useCallback(
    (updater: (prev: ErpSandboxState) => ErpSandboxState, actionLog?: string, detailsLog?: string) => {
      setState((prev) => {
        const next = updater(prev);
        if (actionLog) {
          const entry = {
            id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowStamp(),
            actorName: currentUser?.name || 'Система',
            actorRole: currentUser?.role || 'owner',
            action: actionLog,
            details: detailsLog || '',
          };
          return {
            ...next,
            auditLog: [entry, ...next.auditLog].slice(0, 80),
          };
        }
        return next;
      });
    },
    [currentUser]
  );

  // Add stock movement helper
  const makeMovement = (
    type: ErpStockMovement['type'],
    docNumber: string,
    product: ErpProduct,
    deltaQty: number,
    balanceAfter: number,
    counterparty: string,
    unitCostKrw?: number,
    unitPriceKrw?: number,
    note?: string
  ): ErpStockMovement => ({
    id: `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: nowStamp(),
    type,
    docNumber,
    productId: product.id,
    sku: product.sku,
    title: product.title,
    deltaQty,
    balanceAfter,
    unitCostKrw: unitCostKrw ?? product.costKrw,
    unitPriceKrw,
    counterparty,
    operator: currentUser?.name || 'Система',
    warehouse: product.warehouse || 'Кванджу · Основной',
    note,
  });

  // Helper: Login
  const handleSelectUser = (emp: ErpEmployee) => {
    setActiveUserId(emp.id);
    localStorage.setItem(SESSION_USER_KEY, emp.id);
    setPinBuffer('');
    setPinError('');
    if (emp.role === 'warehouse') setActiveModule('packing');
    else if (emp.role === 'sales') setActiveModule('sales');
    else if (emp.role === 'accountant') setActiveModule('cashbox');
    else setActiveModule('dashboard');
    notify(`Вход выполнен: ${emp.name} (${ROLE_PERMISSIONS[emp.role].shortLabel}).`);
  };

  const handlePinDigit = (digit: string) => {
    if (pinBuffer.length >= 4) return;
    const next = pinBuffer + digit;
    setPinBuffer(next);
    setPinError('');
    if (next.length === 4) {
      const match = state.employees.find((e) => e.isActive && e.pin === next);
      if (match) {
        handleSelectUser(match);
      } else {
        setPinError('Неверный PIN-код');
        setTimeout(() => setPinBuffer(''), 350);
      }
    }
  };

  const handleLogout = () => {
    setActiveUserId(null);
    localStorage.removeItem(SESSION_USER_KEY);
    setPinBuffer('');
    setPinError('');
  };

  // Helper: Add line to Reception draft
  const addProductToReception = useCallback((p: ErpProduct, qty = 1) => {
    setRecLines((prev) => {
      const existing = prev.find((l) => l.productId === p.id);
      if (existing) {
        return prev.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + qty } : l));
      }
      return [
        ...prev,
        {
          productId: p.id,
          sku: p.sku,
          title: p.title,
          qty,
          expectedQty: Math.max(qty, 10),
          costKrw: p.costKrw,
          prevCostKrw: p.costKrw,
          expDate: p.expDate,
          batchCode: p.batchCode || `KR-${new Date().getFullYear()}`,
          shelfLocation: p.shelfLocation,
        },
      ];
    });
  }, []);

  // Helper: Add line to Sale draft
  const addProductToSale = useCallback(
    (p: ErpProduct, qty = 1, isGift = false) => {
      const tierPrice =
        isGift
          ? 0
          : salePriceTier === 'wholesale'
          ? p.wholesaleKrw
          : salePriceTier === 'small_wholesale'
          ? p.smallWholesaleKrw
          : p.retailKrw;
      setSaleLines((prev) => {
        const existing = prev.find((l) => l.productId === p.id && Boolean(l.isGiftSample) === isGift);
        if (existing) {
          return prev.map((l) =>
            l.productId === p.id && Boolean(l.isGiftSample) === isGift ? { ...l, qty: l.qty + qty } : l
          );
        }
        return [
          ...prev,
          {
            productId: p.id,
            sku: p.sku,
            title: p.title,
            qty,
            unitPriceKrw: tierPrice,
            unitCostKrw: p.costKrw,
            weightGrams: p.weightGrams,
            isGiftSample: isGift,
          },
        ];
      });
    },
    [salePriceTier]
  );

  // Recalculate prices when price tier changes
  const handlePriceTierChange = (tier: ErpSaleDoc['priceTier']) => {
    setSalePriceTier(tier);
    setSaleLines((prev) =>
      prev.map((l) => {
        if (l.isGiftSample) return l;
        const p = state.products.find((x) => x.id === l.productId);
        if (!p) return l;
        const nextPrice =
          tier === 'wholesale' ? p.wholesaleKrw : tier === 'small_wholesale' ? p.smallWholesaleKrw : p.retailKrw;
        return { ...l, unitPriceKrw: nextPrice };
      })
    );
  };

  // Global keyboard shortcuts: Ctrl+K / / Omnibox, F2 Scanner, AND USB/Bluetooth HID Barcode Wedge Listener
  const wedgeBufRef = useRef<{ text: string; lastAt: number }>({ text: '', lastAt: 0 });
  useEffect(() => {
    if (!currentUser) return;

    const onKeyDown = async (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName || '';
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOmniboxOpen((v) => !v);
        setTimeout(() => omniboxInputRef.current?.focus(), 40);
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        const mode =
          activeModule === 'reception'
            ? 'reception'
            : activeModule === 'sales'
            ? 'sales'
            : activeModule === 'writeoffs'
            ? 'audit'
            : 'lookup';
        setScannerMode(mode);
        return;
      }
      if (e.key === '/' && !isInput && !omniboxOpen) {
        e.preventDefault();
        setOmniboxOpen(true);
        setTimeout(() => omniboxInputRef.current?.focus(), 40);
        return;
      }
      if (e.key === 'Escape' && omniboxOpen) {
        setOmniboxOpen(false);
        return;
      }

      // HID Barcode Scanner Wedge Detection (rapid keystrokes ending in Enter)
      if (!isInput && !scannerMode && !omniboxOpen) {
        const now = Date.now();
        if (e.key === 'Enter') {
          if (wedgeBufRef.current.text.length >= 6 && now - wedgeBufRef.current.lastAt < 180) {
            const code = wedgeBufRef.current.text;
            wedgeBufRef.current = { text: '', lastAt: 0 };
            e.preventDefault();
            const res = await lookupBarcodeIntelligence(code, state.products);
            if (res.existingProduct) {
              if (activeModule === 'reception') {
                addProductToReception(res.existingProduct, 1);
                notify(`HID скан → +1 в Приёмку: ${res.existingProduct.title}`);
              } else if (activeModule === 'sales') {
                addProductToSale(res.existingProduct, 1);
                notify(`HID скан → +1 в Продажу: ${res.existingProduct.title}`);
              } else if (activeModule === 'writeoffs') {
                setAuditCounts((prev) => ({
                  ...prev,
                  [res.existingProduct!.id]: (prev[res.existingProduct!.id] ?? 0) + 1,
                }));
                notify(`HID скан → +1 Ревизия: ${res.existingProduct.title}`);
              } else {
                setPassportProduct(res.existingProduct);
                notify(`Найден товар: ${res.existingProduct.title}`);
              }
            } else {
              setScannerMode('lookup');
              notify(`Штрихкод ${code} не найден на складе — открыт сканер для добавления.`);
            }
          } else {
            wedgeBufRef.current = { text: '', lastAt: 0 };
          }
        } else if (e.key.length === 1) {
          if (now - wedgeBufRef.current.lastAt > 120) {
            wedgeBufRef.current = { text: e.key, lastAt: now };
          } else {
            wedgeBufRef.current = { text: wedgeBufRef.current.text + e.key, lastAt: now };
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser, activeModule, omniboxOpen, scannerMode, state.products, addProductToReception, addProductToSale, notify]);

  // Scanner callback handlers
  const handleScannerQuickAction = (
    product: ErpProduct,
    action: 'reception' | 'sales' | 'audit' | 'passport'
  ) => {
    if (action === 'passport') {
      setScannerMode(null);
      setPassportProduct(product);
    } else if (action === 'reception') {
      addProductToReception(product, 1);
      if (activeModule !== 'reception') {
        setActiveModule('reception');
        setScannerMode(null);
      }
      notify(`+1 в Приёмку: ${product.title}`);
    } else if (action === 'sales') {
      addProductToSale(product, 1);
      if (activeModule !== 'sales') {
        setActiveModule('sales');
        setScannerMode(null);
      }
      notify(`+1 в Продажу: ${product.title}`);
    } else if (action === 'audit') {
      setAuditCounts((prev) => ({ ...prev, [product.id]: (prev[product.id] ?? 0) + 1 }));
      notify(`+1 Факт ревизии: ${product.title}`);
    }
  };

  const handleCreateFromBarcode = (
    resolution: BarcodeResolution,
    autoAddMode: 'reception' | 'sales' | 'none' = 'none'
  ) => {
    const sug = resolution.suggested;
    const retail = sug?.retailKrw || 32000;
    const cost = Math.round((retail * 0.62) / 500) * 500;
    const wholesale = Math.round((retail * 0.85) / 500) * 500;
    const smallWholesale = Math.round((retail * 0.91) / 500) * 500;

    const newProd: ErpProduct = {
      id: `p_${Date.now()}`,
      sku: resolution.gtin || resolution.rawCode,
      title: sug?.title || `Новый товар ${resolution.gtin}`,
      brand: sug?.brand || 'K-Beauty',
      category: sug?.category || 'Косметика',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'A-01',
      unit: sug?.title && /набор|set/i.test(sug.title) ? 'набор' : 'шт',
      weightGrams: sug?.weightGrams || 240,
      costKrw: cost,
      smallWholesaleKrw: smallWholesale,
      wholesaleKrw: wholesale,
      retailKrw: retail,
      stock: 0,
      minStock: 5,
      expDate: resolution.expDate || '2028-11-30',
      batchCode: resolution.batchCode || `NEW-${new Date().getFullYear()}`,
      country: resolution.country || 'Южная Корея',
      description: sug?.description,
      photoUrl: sug?.photoUrl,
    };

    updateState(
      (prev) => ({
        ...prev,
        products: [newProd, ...prev.products],
      }),
      'Создана карточка по штрихкоду',
      `${newProd.sku} · ${newProd.title} (${resolution.source})`
    );

    setScannerMode(null);
    if (autoAddMode === 'reception') {
      addProductToReception(newProd, 1);
      setActiveModule('reception');
      notify(`Создано и добавлено в Приёмку: ${newProd.title}`);
    } else if (autoAddMode === 'sales') {
      addProductToSale(newProd, 1);
      setActiveModule('sales');
      notify(`Создано и добавлено в Продажу: ${newProd.title}`);
    } else {
      setPassportProduct(newProd);
      notify(`Карточка создана (${resolution.source}): ${newProd.title}`);
    }
  };

  // Create Product manually
  const handleCreateManualProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!npTitle.trim()) return;
    const sku = npSku.trim() || `880${String(Date.now()).slice(-10)}`;
    const newProd: ErpProduct = {
      id: `p_${Date.now()}`,
      sku,
      title: npTitle.trim(),
      brand: npBrand.trim() || 'K-Beauty',
      category: npCategory.trim() || 'Уход за лицом',
      warehouse: npWarehouse,
      shelfLocation: npShelf.trim() || 'A-01',
      unit: /набор|set/i.test(npTitle) ? 'набор' : 'шт',
      weightGrams: npWeight || 240,
      costKrw: npCost,
      smallWholesaleKrw: Math.round(((npWholesale + npRetail) / 2) / 500) * 500,
      wholesaleKrw: npWholesale,
      retailKrw: npRetail,
      stock: npStock,
      minStock: 5,
      expDate: npExp || '2028-11-30',
      batchCode: `KR-${new Date().getFullYear()}`,
      country: npCountry.trim() || 'Южная Корея',
      photoUrl: npPhoto.trim() || undefined,
    };

    updateState(
      (prev) => ({
        ...prev,
        products: [newProd, ...prev.products],
        stockMovements:
          npStock > 0
            ? [
                makeMovement('initial', 'НАЧ-ОСТ', newProd, npStock, npStock, 'Начальный ввод', npCost),
                ...prev.stockMovements,
              ]
            : prev.stockMovements,
      }),
      'Создана карточка товара',
      `${sku} · ${newProd.title}`
    );

    setShowAddProductModal(false);
    setNpSku('');
    setNpTitle('');
    setNpStock(0);
    setNpPhoto('');
    notify(`Товар добавлен: ${newProd.title}`);
  };

  // Post Reception
  const handlePostReception = () => {
    if (recLines.length === 0) {
      notify('Добавьте хотя бы одну позицию в приёмку.');
      return;
    }
    const supplier = state.suppliers.find((s) => s.id === recSupplierId);
    const itemsTotal = recLines.reduce((a, l) => a + l.qty * l.costKrw, 0);
    const docTotal = itemsTotal + recLogisticsKrw;
    const paidNow = Math.min(docTotal, Math.max(0, recPaidKrw));
    const debtDelta = docTotal - paidNow;
    const docNumber = `ПР-${new Date().getFullYear()}-${String(145 + state.receptions.length).padStart(4, '0')}`;
    const totalQty = recLines.reduce((a, l) => a + l.qty, 0);
    const logPerUnit = totalQty > 0 ? recLogisticsKrw / totalQty : 0;

    updateState(
      (prev) => {
        const newMovements: ErpStockMovement[] = [];
        const updatedProducts = prev.products.map((p) => {
          const line = recLines.find((l) => l.productId === p.id);
          if (!line) return p;
          const newStock = p.stock + line.qty;
          const effectiveUnitCost = line.costKrw + logPerUnit;
          const weightedCost =
            newStock > 0 ? Math.round((p.stock * p.costKrw + line.qty * effectiveUnitCost) / newStock) : Math.round(effectiveUnitCost);

          newMovements.push(
            makeMovement(
              'reception',
              docNumber,
              p,
              line.qty,
              newStock,
              supplier?.name || 'Поставщик',
              Math.round(effectiveUnitCost),
              undefined,
              `EXP ${line.expDate} · Партия ${line.batchCode}`
            )
          );

          return {
            ...p,
            stock: newStock,
            costKrw: weightedCost,
            expDate: line.expDate || p.expDate,
            batchCode: line.batchCode || p.batchCode,
            shelfLocation: line.shelfLocation || p.shelfLocation,
            warehouse: recWarehouse,
            lastSupplier: supplier?.name,
            lastReceivedDate: todayIso(),
          };
        });

        const nextCash =
          paidNow > 0 && recPaymentAcc !== 'В долг (Дебиторка)'
            ? [
                {
                  id: `tx_${Date.now()}`,
                  date: todayIso(),
                  type: 'out' as const,
                  category: 'Оплата фабрике / поставщику' as const,
                  account: recPaymentAcc as Exclude<PaymentAccount, 'В долг (Дебиторка)'>,
                  amountKrw: paidNow,
                  counterpartyName: supplier?.name || 'Поставщик',
                  docRef: docNumber,
                  createdBy: currentUser?.name || 'Система',
                  note: recNote || `Инвойс ${recInvoiceRef}`,
                },
                ...prev.cashTransactions,
              ]
            : prev.cashTransactions;

        return {
          ...prev,
          products: updatedProducts,
          stockMovements: [...newMovements, ...prev.stockMovements],
          suppliers: prev.suppliers.map((s) =>
            s.id === recSupplierId
              ? {
                  ...s,
                  totalPurchasedKrw: s.totalPurchasedKrw + docTotal,
                  ourDebtKrw: s.ourDebtKrw + debtDelta,
                }
              : s
          ),
          cashTransactions: nextCash,
          receptions: [
            {
              id: `rec_${Date.now()}`,
              docNumber,
              date: todayIso(),
              supplierId: recSupplierId,
              supplierName: supplier?.name || 'Поставщик',
              invoiceRef: recInvoiceRef,
              warehouse: recWarehouse,
              currency: 'KRW',
              fxRate: 1,
              logisticsKrw: recLogisticsKrw,
              totalKrw: docTotal,
              paidToSupplierKrw: paidNow,
              paymentAccount: recPaymentAcc,
              status: 'posted',
              createdBy: currentUser?.name || 'Система',
              note: recNote,
              lines: recLines,
            },
            ...prev.receptions,
          ],
        };
      },
      `Проведена приёмка ${docNumber}`,
      `${supplier?.name || ''} · ${recLines.length} поз. · ${fmtKrw(docTotal)}`
    );

    setRecLines([]);
    setRecLogisticsKrw(0);
    setRecPaidKrw(0);
    setRecNote('');
    notify(`Приёмка ${docNumber} проведена, остатки и себестоимость обновлены.`);
  };

  // Cancel / Storno Reception
  const handleCancelReception = (recId: string) => {
    const rec = state.receptions.find((r) => r.id === recId);
    if (!rec || rec.status === 'cancelled') return;

    updateState(
      (prev) => {
        const stornoMoves: ErpStockMovement[] = [];
        const updatedProducts = prev.products.map((p) => {
          const line = rec.lines.find((l) => l.productId === p.id);
          if (!line) return p;
          const nextStock = Math.max(0, p.stock - line.qty);
          stornoMoves.push(
            makeMovement('storno', `${rec.docNumber}-СТ`, p, -line.qty, nextStock, rec.supplierName, line.costKrw, undefined, 'Сторно приёмки')
          );
          return { ...p, stock: nextStock };
        });

        return {
          ...prev,
          products: updatedProducts,
          stockMovements: [...stornoMoves, ...prev.stockMovements],
          receptions: prev.receptions.map((r) => (r.id === recId ? { ...r, status: 'cancelled' } : r)),
        };
      },
      `Сторнирована приёмка ${rec.docNumber}`,
      rec.supplierName
    );
    notify(`Приёмка ${rec.docNumber} сторнирована, остатки списаны.`);
  };

  // Post Sale (POS or Wholesale)
  const handlePostSale = (isPosQuick = false) => {
    if (saleLines.length === 0) {
      notify('Добавьте хотя бы один товар в заказ.');
      return;
    }
    const client = isPosQuick
      ? { id: 'walkin', name: 'Покупатель (Касса POS)', phone: '', city: 'Кванджу' }
      : state.counterparties.find((c) => c.id === saleClientId) || state.counterparties[0];

    const subTotal = saleLines.reduce((a, l) => a + l.qty * l.unitPriceKrw, 0);
    const totalKrw = Math.max(0, subTotal - saleDiscountKrw);
    const costTotalKrw = saleLines.reduce((a, l) => a + l.qty * l.unitCostKrw, 0);
    const paidKrw =
      isPosQuick || salePaymentAcc !== 'В долг (Дебиторка)'
        ? salePaidManual !== null
          ? Math.min(totalKrw, Math.max(0, salePaidManual))
          : totalKrw
        : 0;
    const debtDelta = Math.max(0, totalKrw - paidKrw);

    const netWeightKg = saleLines.reduce((a, l) => a + (l.qty * l.weightGrams) / 1000, 0);
    const grossWeightKg = Math.round(netWeightKg * 1.12 * 10) / 10;
    const boxesCount = Math.max(1, Math.ceil(grossWeightKg / 14));
    const docNumber = `РЛ-${new Date().getFullYear()}-${String(894 + state.sales.length).padStart(4, '0')}`;

    const newSale: ErpSaleDoc = {
      id: `s_${Date.now()}`,
      docNumber,
      date: todayIso(),
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      clientCity: client.city,
      channel: isPosQuick ? 'Склад Кванджу' : saleChannel,
      priceTier: isPosQuick ? 'retail' : salePriceTier,
      discountKrw: saleDiscountKrw,
      totalKrw,
      costTotalKrw,
      paidKrw,
      paymentAccount: salePaymentAcc,
      grossWeightKg,
      boxesCount,
      cargoCarrier: isPosQuick ? 'Самовывоз (Склад Кванджу)' : saleCarrier,
      trackingCode: '',
      fulfillmentStatus: isPosQuick ? 'delivered' : 'new',
      packerId: 'e1',
      managerId: currentUser?.id || 'e2',
      status: 'posted',
      note: saleNote,
      lines: saleLines,
    };

    updateState(
      (prev) => {
        const moves: ErpStockMovement[] = [];
        const updatedProducts = prev.products.map((p) => {
          const lineSum = saleLines.filter((l) => l.productId === p.id).reduce((acc, l) => acc + l.qty, 0);
          if (lineSum === 0) return p;
          const nextStock = Math.max(0, p.stock - lineSum);
          const refLine = saleLines.find((l) => l.productId === p.id)!;
          moves.push(
            makeMovement('sale', docNumber, p, -lineSum, nextStock, client.name, p.costKrw, refLine.unitPriceKrw)
          );
          return { ...p, stock: nextStock };
        });

        const nextCash =
          paidKrw > 0 && salePaymentAcc !== 'В долг (Дебиторка)'
            ? [
                {
                  id: `tx_${Date.now()}`,
                  date: todayIso(),
                  type: 'in' as const,
                  category: 'Оплата заказа' as const,
                  account: salePaymentAcc as Exclude<PaymentAccount, 'В долг (Дебиторка)'>,
                  amountKrw: paidKrw,
                  counterpartyName: client.name,
                  docRef: docNumber,
                  createdBy: currentUser?.name || 'Система',
                  note: isPosQuick ? 'Быстрая касса POS' : saleChannel,
                },
                ...prev.cashTransactions,
              ]
            : prev.cashTransactions;

        return {
          ...prev,
          products: updatedProducts,
          stockMovements: [...moves, ...prev.stockMovements],
          sales: [newSale, ...prev.sales],
          cashTransactions: nextCash,
          counterparties: prev.counterparties.map((c) =>
            c.id === client.id
              ? { ...c, totalOrdersKrw: c.totalOrdersKrw + totalKrw, debtKrw: c.debtKrw + debtDelta }
              : c
          ),
        };
      },
      `Проведена реализация ${docNumber}`,
      `${client.name} · ${fmtKrw(totalKrw)} (${isPosQuick ? 'POS' : saleChannel})`
    );

    setSaleLines([]);
    setSaleDiscountKrw(0);
    setSalePaidManual(null);
    setSaleNote('');
    setInvoiceModalSale(newSale);
    notify(`Заказ ${docNumber} проведён (${fmtKrw(totalKrw)}).`);
  };

  // Cancel / Storno Sale
  const handleCancelSale = (saleId: string) => {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale || sale.status === 'cancelled') return;

    updateState(
      (prev) => {
        const moves: ErpStockMovement[] = [];
        const updatedProducts = prev.products.map((p) => {
          const lineSum = sale.lines.filter((l) => l.productId === p.id).reduce((acc, l) => acc + l.qty, 0);
          if (lineSum === 0) return p;
          const nextStock = p.stock + lineSum;
          moves.push(makeMovement('storno', `${sale.docNumber}-СТ`, p, lineSum, nextStock, sale.clientName, p.costKrw, undefined, 'Сторно продажи'));
          return { ...p, stock: nextStock };
        });
        const debtToReverse = Math.max(0, sale.totalKrw - sale.paidKrw);

        return {
          ...prev,
          products: updatedProducts,
          stockMovements: [...moves, ...prev.stockMovements],
          sales: prev.sales.map((s) =>
            s.id === saleId ? { ...s, status: 'cancelled', fulfillmentStatus: 'cancelled' } : s
          ),
          counterparties: prev.counterparties.map((c) =>
            c.id === sale.clientId
              ? {
                  ...c,
                  totalOrdersKrw: Math.max(0, c.totalOrdersKrw - sale.totalKrw),
                  debtKrw: Math.max(0, c.debtKrw - debtToReverse),
                }
              : c
          ),
        };
      },
      `Сторнирована продажа ${sale.docNumber}`,
      sale.clientName
    );
    notify(`Продажа ${sale.docNumber} отменена, товар возвращён на склад.`);
  };

  // Apply Single Write-Off
  const handlePostWriteOff = (e: React.FormEvent) => {
    e.preventDefault();
    const p = state.products.find((x) => x.id === woProductId);
    if (!p || woQty <= 0) return;
    const docNumber = `СП-${new Date().getFullYear()}-${String(state.writeOffs.length + 41).padStart(4, '0')}`;
    const factStock = Math.max(0, p.stock - woQty);

    updateState(
      (prev) => ({
        ...prev,
        products: prev.products.map((x) => (x.id === p.id ? { ...x, stock: factStock } : x)),
        stockMovements: [
          makeMovement('writeoff', docNumber, p, -woQty, factStock, woReason, p.costKrw, undefined, woNote),
          ...prev.stockMovements,
        ],
        writeOffs: [
          {
            id: `wo_${Date.now()}`,
            docNumber,
            date: todayIso(),
            productId: p.id,
            sku: p.sku,
            title: p.title,
            reason: woReason,
            planStock: p.stock,
            factStock,
            deltaQty: factStock - p.stock,
            costPerUnitKrw: p.costKrw,
            responsible: currentUser?.name || 'Система',
            note: woNote,
          },
          ...prev.writeOffs,
        ],
      }),
      `Акт списания ${docNumber}`,
      `${p.title} · −${woQty} шт (${woReason})`
    );
    setWoQty(1);
    setWoNote('');
    notify(`Списание ${docNumber} проведено.`);
  };

  // Apply Batch Shelf Audit
  const handleApplyShelfAudit = () => {
    const entries = Object.entries(auditCounts);
    if (entries.length === 0) {
      notify('Сначала введите фактическое количество или просканируйте полку.');
      return;
    }
    const diffs = entries
      .map(([id, fact]) => {
        const p = state.products.find((x) => x.id === id);
        if (!p || p.stock === fact) return null;
        return { p, fact, delta: fact - p.stock };
      })
      .filter(Boolean) as Array<{ p: ErpProduct; fact: number; delta: number }>;

    if (diffs.length === 0) {
      notify('Расхождений нет — учёт полностью совпадает с полкой.');
      setAuditCounts({});
      return;
    }

    const docPrefix = `РЕВ-${new Date().getFullYear()}-${String(state.writeOffs.length + 101)}`;
    updateState(
      (prev) => {
        const newMoves: ErpStockMovement[] = [];
        const newWos = diffs.map((d, i) => {
          newMoves.push(
            makeMovement('audit', `${docPrefix}-${i + 1}`, d.p, d.delta, d.fact, 'Ревизия полки', d.p.costKrw)
          );
          return {
            id: `wo_${Date.now()}_${i}`,
            docNumber: `${docPrefix}-${i + 1}`,
            date: todayIso(),
            productId: d.p.id,
            sku: d.p.sku,
            title: d.p.title,
            reason: 'Ревизия склада (сверка План/Факт)' as WriteOffReason,
            planStock: d.p.stock,
            factStock: d.fact,
            deltaQty: d.delta,
            costPerUnitKrw: d.p.costKrw,
            responsible: currentUser?.name || 'Система',
            note: 'Массовая сверка ТСД',
          };
        });

        return {
          ...prev,
          products: prev.products.map((p) => (auditCounts[p.id] !== undefined ? { ...p, stock: auditCounts[p.id] } : p)),
          stockMovements: [...newMoves, ...prev.stockMovements],
          writeOffs: [...newWos, ...prev.writeOffs],
        };
      },
      'Проведена ревизия склада',
      `Обновлено позиций с расхождениями: ${diffs.length}`
    );

    setAuditCounts({});
    notify(`Ревизия применена: ${diffs.length} поз. скорректировано.`);
  };

  // Update Fulfillment Status
  const handleAdvanceFulfillment = (saleId: string, nextStatus: FulfillmentStatus) => {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale) return;
    const tracking = trackingDrafts[saleId] ?? sale.trackingCode;
    updateState(
      (prev) => ({
        ...prev,
        sales: prev.sales.map((s) =>
          s.id === saleId
            ? {
                ...s,
                fulfillmentStatus: nextStatus,
                trackingCode: tracking,
                packerId: currentUser?.id || s.packerId,
              }
            : s
        ),
      }),
      `Обновлён статус сборки ${sale.docNumber}`,
      STATUS_BADGE[nextStatus].label
    );
    notify(`${sale.docNumber} → ${STATUS_BADGE[nextStatus].label}`);
  };

  // Save edited product from Passport Drawer
  const handleSaveProduct = (updated: ErpProduct) => {
    updateState(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === updated.id ? updated : p)),
      }),
      'Обновлена карточка товара',
      `${updated.sku} · ${updated.title}`
    );
    setPassportProduct(updated);
    notify(`Сохранено: ${updated.title}`);
  };

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_ERP_STATE);
    didAutoHydrateRef.current = true;
    notify('Демо-данные сброшены.');
  };

  // Computed KPIs
  const totalCostStock = useMemo(() => state.products.reduce((a, p) => a + p.stock * p.costKrw, 0), [state.products]);
  const totalRetailStock = useMemo(() => state.products.reduce((a, p) => a + p.stock * p.retailKrw, 0), [state.products]);
  const totalUnits = useMemo(() => state.products.reduce((a, p) => a + p.stock, 0), [state.products]);
  const lowStockProducts = useMemo(
    () => state.products.filter((p) => p.stock <= p.minStock),
    [state.products]
  );
  const expSoonProducts = useMemo(
    () => state.products.filter((p) => daysUntil(p.expDate) <= 180 && p.stock > 0),
    [state.products]
  );
  const activeSales = useMemo(() => state.sales.filter((s) => s.status !== 'cancelled'), [state.sales]);
  const totalRevenue = useMemo(() => activeSales.reduce((a, s) => a + s.totalKrw, 0), [activeSales]);
  const totalGrossProfit = useMemo(
    () => activeSales.reduce((a, s) => a + (s.totalKrw - s.costTotalKrw), 0),
    [activeSales]
  );
  const totalReceivables = useMemo(
    () => state.counterparties.reduce((a, c) => a + Math.max(0, c.debtKrw), 0),
    [state.counterparties]
  );
  const packingPendingCount = useMemo(
    () => state.sales.filter((s) => s.status !== 'cancelled' && (s.fulfillmentStatus === 'new' || s.fulfillmentStatus === 'packing')).length,
    [state.sales]
  );

  // Filtered Stock Table
  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return state.products.filter((p) => {
      if (stockWarehouseFilter !== 'ALL' && p.warehouse !== stockWarehouseFilter) return false;
      if (stockFilterMode === 'low' && p.stock > p.minStock) return false;
      if (stockFilterMode === 'exp' && daysUntil(p.expDate) > 180) return false;
      if (stockFilterMode === 'sample' && !p.isSample) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.shelfLocation.toLowerCase().includes(q)
      );
    });
  }, [state.products, stockSearch, stockWarehouseFilter, stockFilterMode]);

  // Omnibox search hits
  const omniboxHits = useMemo(() => {
    const q = omniboxQuery.trim().toLowerCase();
    if (!q) return { products: state.products.slice(0, 6), clients: state.counterparties.slice(0, 3), sales: state.sales.slice(0, 3) };
    return {
      products: state.products
        .filter((p) => p.title.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q))
        .slice(0, 7),
      clients: state.counterparties.filter((c) => c.name.toLowerCase().includes(q) || c.city.toLowerCase().includes(q)).slice(0, 4),
      sales: state.sales.filter((s) => s.docNumber.toLowerCase().includes(q) || s.clientName.toLowerCase().includes(q)).slice(0, 4),
    };
  }, [omniboxQuery, state.products, state.counterparties, state.sales]);

  // Navigation groups filtered by RBAC permissions
  const navGroups: Array<{ label: string; items: Array<{ id: ErpModule; label: string; icon: React.ReactNode; badge?: number; show: boolean }> }> = [
    {
      label: 'Обзор',
      items: [{ id: 'dashboard', label: 'Дашборд', icon: <LayoutDashboard className="w-4 h-4" />, show: true }],
    },
    {
      label: 'Склад и Товары',
      items: [
        { id: 'stock', label: 'Остатки и SKU', icon: <Package className="w-4 h-4" />, badge: lowStockProducts.length || undefined, show: true },
        { id: 'reception', label: 'Приёмка', icon: <ArrowDownToLine className="w-4 h-4" />, show: perms.canManageStockAndReception },
        { id: 'writeoffs', label: 'Ревизия и Списания', icon: <Scale className="w-4 h-4" />, show: perms.canManageWriteOffs },
      ],
    },
    {
      label: 'Продажи и Карго',
      items: [
        { id: 'sales', label: 'Касса и Продажи', icon: <ShoppingCart className="w-4 h-4" />, show: perms.canCreateSales },
        { id: 'packing', label: 'Сборка и Карго', icon: <Box className="w-4 h-4" />, badge: packingPendingCount || undefined, show: perms.canPackOrders || perms.canCreateSales },
        { id: 'documents', label: 'Журнал документов', icon: <FileText className="w-4 h-4" />, show: true },
      ],
    },
    {
      label: 'Финансы и Команда',
      items: [
        { id: 'crm', label: 'CRM и Долги', icon: <Users className="w-4 h-4" />, show: perms.canManageCrm },
        { id: 'cashbox', label: 'Касса и Банки', icon: <Wallet className="w-4 h-4" />, show: perms.canManageCashbox },
        { id: 'hrm', label: 'Зарплата и Смены', icon: <Clock className="w-4 h-4" />, show: true },
      ],
    },
    {
      label: 'Данные',
      items: [{ id: 'excel', label: 'Excel и Миграция', icon: <FileSpreadsheet className="w-4 h-4" />, show: true }],
    },
  ];

  /* ============================================================================
     ENTERPRISE LIGHT PIN LOGIN SCREEN
     ============================================================================ */
  if (!currentUser) {
    return (
      <div className="min-h-[100dvh] bg-[#F4F5F7] text-slate-900 font-sans flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
          {/* Left Panel: Brand & Role Demo Picker */}
          <div className="lg:col-span-7 p-6 sm:p-8 bg-slate-900 text-white flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 font-black flex items-center justify-center text-sm tracking-tight">
                  MK
                </div>
                <div>
                  <div className="font-extrabold text-base tracking-tight">MK ERP / WMS</div>
                  <div className="text-[11px] text-slate-400">Склад Кванджу · Учёт · Карго · Финансы</div>
                </div>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-7 leading-tight">
                Операционная система склада, продаж и карго
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
                Умный сканер штрихкодов (EAN-13 / GS1-128 / DataMatrix с автоопределением товара), живые формулы Excel, сборка по ячейкам и строгий контроль ролей.
              </p>

              <div className="grid grid-cols-3 gap-2.5 mt-6 text-[11px]">
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="font-bold text-white tabular-nums">{state.products.length}</div>
                  <div className="text-slate-400">SKU в базе</div>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="font-bold text-white tabular-nums">{state.sales.length}</div>
                  <div className="text-slate-400">Продаж / Карго</div>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 p-2.5">
                  <div className="font-bold text-emerald-400">EAN / GS1</div>
                  <div className="text-slate-400">iOS + Android</div>
                </div>
              </div>
            </div>

            {!state.settings.productionMode && (
              <div className="space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Быстрый вход по роли (Демо-режим)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {state.employees.slice(0, 4).map((emp) => (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => handleSelectUser(emp)}
                      className="text-left p-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{emp.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {ROLE_PERMISSIONS[emp.role].shortLabel}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[11px] font-bold text-amber-300 shrink-0">
                        {emp.pin}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-white/10">
              <Link to="/" className="hover:text-white inline-flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5" />
                <span>На витрину магазина</span>
              </Link>
              {isAdminAuthenticated && (
                <button
                  type="button"
                  onClick={() => handleSelectUser(state.employees[0])}
                  className="text-amber-300 hover:underline font-semibold cursor-pointer"
                >
                  Войти как владелец →
                </button>
              )}
            </div>
          </div>

          {/* Right Panel: Crisp PIN Pad */}
          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 mb-3">
                <Lock className="w-5 h-5 text-slate-700" />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">Вход по PIN-коду</h2>
              <p className="text-xs text-slate-500 mt-0.5">Введите 4-значный персональный код сотрудника</p>
            </div>

            <div className="flex justify-center gap-3 my-6">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center text-xl font-extrabold transition-all ${
                    pinError
                      ? 'border-rose-500 bg-rose-50 text-rose-700'
                      : pinBuffer[idx]
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-300'
                  }`}
                >
                  {pinBuffer[idx] ? '•' : ''}
                </div>
              ))}
            </div>

            {pinError && <div className="text-center text-xs font-bold text-rose-600 mb-3">{pinError}</div>}

            <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto w-full">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handlePinDigit(d)}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-lg font-bold text-slate-900 cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinBuffer('');
                  setPinError('');
                }}
                className="h-12 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-500 cursor-pointer"
              >
                Сброс
              </button>
              <button
                type="button"
                onClick={() => handlePinDigit('0')}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 text-lg font-bold text-slate-900 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinBuffer((prev) => prev.slice(0, -1))}
                className="h-12 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ============================================================================
     AUTHENTICATED ENTERPRISE LIGHT WORKSPACE
     ============================================================================ */
  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200 select-none">
      <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
            MK
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-sm text-white truncate tracking-tight">MK ERP</div>
            <div className="text-[10px] text-slate-400 truncate">Кванджу · WMS/CRM</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg bg-white/10 text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {navGroups.map((grp) => {
          const visibleItems = grp.items.filter((i) => i.show);
          if (visibleItems.length === 0) return null;
          return (
            <div key={grp.label}>
              <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {grp.label}
              </div>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className={active ? 'text-slate-900' : 'text-slate-400'}>{item.icon}</span>
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                            active ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-amber-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-white/10 space-y-2">
        <div className="flex items-center justify-between px-2 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Cloud className={`w-3.5 h-3.5 ${cloudStatus === 'synced' ? 'text-emerald-400' : cloudStatus === 'syncing' ? 'text-amber-400' : 'text-slate-500'}`} />
            <span>
              {cloudStatus === 'synced' ? 'SQLite синхронизирован' : cloudStatus === 'syncing' ? 'Синхронизация...' : 'Локально (offline)'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 p-2 rounded-lg bg-white/5 border border-white/10">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-white truncate">{currentUser.name}</div>
            <div className="text-[10px] text-amber-300 truncate">{ROLE_PERMISSIONS[currentUser.role].shortLabel}</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Сменить пользователя / Заблокировать"
            className="p-1.5 rounded-md bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
          </button>
        </div>

        <Link
          to="/"
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-semibold text-slate-300"
        >
          <Store className="w-3.5 h-3.5" />
          <span>Открыть витрину</span>
        </Link>
      </div>
    </div>
  );

  // Reception Draft totals
  const recItemsTotal = recLines.reduce((a, l) => a + l.qty * l.costKrw, 0);
  const recGrandTotal = recItemsTotal + recLogisticsKrw;
  const recTotalQty = recLines.reduce((a, l) => a + l.qty, 0);
  const recExpectedQty = recLines.reduce((a, l) => a + (l.expectedQty || l.qty), 0);

  // Sale Draft totals
  const saleSubTotal = saleLines.reduce((a, l) => a + l.qty * l.unitPriceKrw, 0);
  const saleGrandTotal = Math.max(0, saleSubTotal - saleDiscountKrw);
  const saleCostTotal = saleLines.reduce((a, l) => a + l.qty * l.unitCostKrw, 0);
  const saleEstWeightKg = Math.round(saleLines.reduce((a, l) => a + (l.qty * l.weightGrams) / 1000, 0) * 1.12 * 10) / 10;
  const saleEstBoxes = saleLines.length > 0 ? Math.max(1, Math.ceil(saleEstWeightKg / 14)) : 0;

  return (
    <div className="min-h-[100dvh] bg-[#F4F5F7] text-slate-900 font-sans flex">
      {/* Desktop Slim Sidebar */}
      <aside className="hidden lg:block w-[244px] shrink-0 sticky top-0 h-[100dvh] print:hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full shadow-2xl">{renderSidebarContent()}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-6">
        {/* Sticky Enterprise Top Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 h-14 flex items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-slate-900 truncate leading-tight">
                {MODULE_TITLES[activeModule].title}
              </div>
              <div className="hidden sm:block text-[11px] text-slate-500 truncate leading-tight">
                {MODULE_TITLES[activeModule].subtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Command Omnibox Trigger */}
            <button
              type="button"
              onClick={() => {
                setOmniboxOpen(true);
                setTimeout(() => omniboxInputRef.current?.focus(), 40);
              }}
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs text-slate-500 cursor-pointer w-52 lg:w-64"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1 text-left">Поиск SKU, клиента...</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[10px] text-slate-500">
                Ctrl+K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() =>
                setScannerMode(
                  activeModule === 'reception'
                    ? 'reception'
                    : activeModule === 'sales'
                    ? 'sales'
                    : activeModule === 'writeoffs'
                    ? 'audit'
                    : 'lookup'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              <ScanBarcode className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Сканер</span>
              <span className="hidden xl:inline text-[10px] text-slate-400 font-mono ml-0.5">F2</span>
            </button>

            <span
              className={`hidden sm:inline-flex px-2.5 py-1 rounded-md border text-[11px] font-bold ${ROLE_PERMISSIONS[currentUser.role].badgeColor}`}
            >
              {ROLE_PERMISSIONS[currentUser.role].shortLabel}
            </span>
          </div>
        </header>

        {/* Active View Body */}
        <main className="p-3 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto space-y-4 flex-1">
          {/* ==================== 1. DASHBOARD ==================== */}
          {activeModule === 'dashboard' && (
            <div className="space-y-4">
              {/* Executive KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {perms.canSeeCostAndProfit ? 'Склад в закупе' : 'Остаток товаров'}
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                    {perms.canSeeCostAndProfit ? fmtKrw(totalCostStock) : `${totalUnits} шт`}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {state.products.length} SKU · Розница {fmtKrw(totalRetailStock)}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Выручка (проведённые)
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                    {fmtKrw(totalRevenue)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {activeSales.length} реализаций · ~{fmtUsd(totalRevenue, state.rates.usdKrw)}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {perms.canSeeCostAndProfit ? 'Валовая прибыль' : 'Заказы на сборке'}
                  </div>
                  <div
                    className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums mt-1 ${
                      perms.canSeeCostAndProfit ? 'text-emerald-700' : 'text-sky-700'
                    }`}
                  >
                    {perms.canSeeCostAndProfit ? fmtKrw(totalGrossProfit) : `${packingPendingCount} зак.`}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {perms.canSeeCostAndProfit
                      ? `Маржа ${totalRevenue > 0 ? Math.round((totalGrossProfit / totalRevenue) * 100) : 0}%`
                      : 'Ожидают упаковки в карго'}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Дебиторка / Очередь карго
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold font-mono tabular-nums text-rose-700 mt-1">
                    {fmtKrw(totalReceivables)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    На сборке: {packingPendingCount} · Сроков EXP: {expSoonProducts.length}
                  </div>
                </div>
              </div>

              {/* Quick Actions Bar */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setScannerMode('lookup')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4 text-amber-400" />
                  <span>Сканировать товар</span>
                </button>
                {perms.canManageStockAndReception && (
                  <button
                    type="button"
                    onClick={() => setActiveModule('reception')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Новая приёмка</span>
                  </button>
                )}
                {perms.canCreateSales && (
                  <button
                    type="button"
                    onClick={() => {
                      setSalesTab('pos');
                      setActiveModule('sales');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5 text-sky-700" />
                    <span>Открыть кассу POS</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    exportErpExcel(perms.canExportFullExcel ? 'full' : 'wholesale', state, undefined, !perms.canSeeCostAndProfit);
                    notify('Excel отчёт сформирован.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{perms.canExportFullExcel ? 'Книга 6 листов .xlsx' : 'Оптовый прайс .xlsx'}</span>
                </button>
              </div>

              {/* Interactive ECharts Analytics */}
              <ErpCharts state={state} />

              {/* Alerts Center & Audit Log */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>Центр контроля (Склад и Сроки EXP)</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setStockFilterMode('low');
                        setActiveModule('stock');
                      }}
                      className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      Все остатки →
                    </button>
                  </div>
                  {lowStockProducts.length === 0 && expSoonProducts.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-400">Все позиции в норме, просрочек нет.</div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                      {lowStockProducts.slice(0, 6).map((p) => (
                        <button
                          key={`low_${p.id}`}
                          type="button"
                          onClick={() => setPassportProduct(p)}
                          className="w-full py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-slate-50 px-1 rounded cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{p.title}</div>
                            <div className="text-[11px] text-slate-500">
                              Ячейка {p.shelfLocation} · Мин. порог {p.minStock} шт
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-mono font-bold tabular-nums shrink-0">
                            {p.stock} шт
                          </span>
                        </button>
                      ))}
                      {expSoonProducts.slice(0, 4).map((p) => (
                        <button
                          key={`exp_${p.id}`}
                          type="button"
                          onClick={() => setPassportProduct(p)}
                          className="w-full py-2 flex items-center justify-between gap-2 text-left text-xs hover:bg-slate-50 px-1 rounded cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{p.title}</div>
                            <div className="text-[11px] text-slate-500">Остаток {p.stock} шт</div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-mono font-bold shrink-0">
                            EXP {p.expDate}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Журнал последних действий
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveModule('documents')}
                      className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      Все документы →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {state.auditLog.slice(0, 8).map((entry) => (
                      <div key={entry.id} className="py-2 text-xs flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{entry.action}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {entry.actorName} · {entry.details}
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {entry.timestamp.slice(5)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 2. STOCK & SKU ==================== */}
          {activeModule === 'stock' && (
            <div className="space-y-3">
              {/* Filter Bar */}
              <div className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    placeholder="Поиск по названию, бренду, штрихкоду 880..., ячейке..."
                    className={`w-full pl-9 ${INPUT_CLS}`}
                  />
                </div>
                <select
                  value={stockWarehouseFilter}
                  onChange={(e) => setStockWarehouseFilter(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="ALL">Все склады</option>
                  {state.warehouses.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <div className="inline-flex bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                  {[
                    { id: 'all', label: `Все (${state.products.length})` },
                    { id: 'low', label: `Мало (${lowStockProducts.length})` },
                    { id: 'exp', label: `EXP (${expSoonProducts.length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStockFilterMode(f.id as any)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                        stockFilterMode === f.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const chosen =
                      selectedSkuIds.length > 0
                        ? state.products.filter((p) => selectedSkuIds.includes(p.id))
                        : filteredStock.slice(0, 6);
                    setLabelModalProducts(chosen);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Этикетки {selectedSkuIds.length > 0 ? `(${selectedSkuIds.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportErpExcel('stock', state, undefined, !perms.canSeeCostAndProfit);
                    notify('Остатки склада (.xlsx) скачаны.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>.xlsx</span>
                </button>
                {perms.canManageStockAndReception && (
                  <button
                    type="button"
                    onClick={() => setShowAddProductModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Товар</span>
                  </button>
                )}
              </div>

              {/* Stock Table */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 pl-3 pr-1 w-8">
                          <input
                            type="checkbox"
                            checked={filteredStock.length > 0 && selectedSkuIds.length === filteredStock.length}
                            onChange={(e) =>
                              setSelectedSkuIds(e.target.checked ? filteredStock.map((p) => p.id) : [])
                            }
                            className="rounded border-slate-300"
                          />
                        </th>
                        <th className="py-2.5 px-2">Товар / Штрихкод</th>
                        <th className="py-2.5 px-2">Ячейка</th>
                        <th className="py-2.5 px-2">Срок EXP</th>
                        <th className="py-2.5 px-2 text-right">Остаток</th>
                        {perms.canSeeCostAndProfit && <th className="py-2.5 px-2 text-right">Закуп ₩</th>}
                        <th className="py-2.5 px-2 text-right">Опт ₩</th>
                        <th className="py-2.5 pr-4 pl-2 text-right">Розница ₩</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStock.map((p) => {
                        const isLow = p.stock <= p.minStock;
                        const dExp = daysUntil(p.expDate);
                        const checked = selectedSkuIds.includes(p.id);
                        return (
                          <tr
                            key={p.id}
                            className="hover:bg-slate-50 cursor-pointer"
                            onClick={() => setPassportProduct(p)}
                          >
                            <td className="py-2.5 pl-3 pr-1" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedSkuIds((prev) =>
                                    prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                                  )
                                }
                                className="rounded border-slate-300"
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="flex items-center gap-2.5 min-w-[220px]">
                                <div className="w-9 h-9 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                  {p.photoUrl ? (
                                    <img src={p.photoUrl} alt={p.title} className="w-full h-full object-cover" />
                                  ) : (
                                    <Package className="w-4 h-4 text-slate-300" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-900 truncate max-w-[300px]">{p.title}</div>
                                  <div className="text-[11px] text-slate-500 font-mono">
                                    {p.brand} · {p.sku}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-2 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                                {p.shelfLocation}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 whitespace-nowrap font-mono text-[11px]">
                              <span className={dExp <= 180 ? 'text-amber-700 font-bold' : 'text-slate-600'}>
                                {p.expDate}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded font-mono font-bold tabular-nums ${
                                  isLow
                                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                {p.stock} {p.unit}
                              </span>
                            </td>
                            {perms.canSeeCostAndProfit && (
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                {fmtKrw(p.costKrw)}
                              </td>
                            )}
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                              {fmtKrw(p.wholesaleKrw)}
                            </td>
                            <td className="py-2.5 pr-4 pl-2 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                              {fmtKrw(p.retailKrw)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 3. RECEPTION ==================== */}
          {activeModule === 'reception' && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Новая приходная накладная</h3>
                    <div className="text-xs text-slate-500">
                      Сканируйте коробки — система обновит остаток, дату последней поставки и средневзвешенную закупочную цену.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerMode('reception')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Camera className="w-4 h-4 text-amber-400" />
                    <span>Сканер (+1)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <select value={recSupplierId} onChange={(e) => setRecSupplierId(e.target.value)} className={INPUT_CLS}>
                    {state.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={recInvoiceRef}
                    onChange={(e) => setRecInvoiceRef(e.target.value)}
                    placeholder="№ инвойса фабрики"
                    className={`${INPUT_CLS} font-mono`}
                  />
                  <select value={recWarehouse} onChange={(e) => setRecWarehouse(e.target.value)} className={INPUT_CLS}>
                    {state.warehouses.map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step={5000}
                    value={recLogisticsKrw}
                    onChange={(e) => setRecLogisticsKrw(Number(e.target.value) || 0)}
                    placeholder="Доставка / логистика ₩"
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                  />
                  <select value={recPaymentAcc} onChange={(e) => setRecPaymentAcc(e.target.value as PaymentAccount)} className={INPUT_CLS}>
                    {PAYMENT_ACCOUNTS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Product quick picker */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={recPickerQuery}
                    onChange={(e) => setRecPickerQuery(e.target.value)}
                    placeholder="Добавить товар по названию или штрихкоду 880..."
                    className={`w-full pl-9 ${INPUT_CLS}`}
                  />
                  {recPickerQuery.trim() && (
                    <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {state.products
                        .filter(
                          (p) =>
                            p.title.toLowerCase().includes(recPickerQuery.toLowerCase()) ||
                            p.sku.toLowerCase().includes(recPickerQuery.toLowerCase())
                        )
                        .slice(0, 8)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              addProductToReception(p, 1);
                              setRecPickerQuery('');
                            }}
                            className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="truncate font-semibold text-slate-900">
                              {p.title} <span className="text-slate-400 font-mono font-normal">· {p.sku}</span>
                            </span>
                            <span className="text-emerald-700 font-bold shrink-0">+ Добавить</span>
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                {/* Plan/Fact progress */}
                {recLines.length > 0 && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>Прогресс сверки План / Факт</span>
                      <span className="font-mono tabular-nums">
                        {recTotalQty} / {recExpectedQty} шт
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${Math.min(100, Math.round((recTotalQty / Math.max(1, recExpectedQty)) * 100))}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Draft Lines */}
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <th className="py-2 px-3">Товар</th>
                        <th className="py-2 px-2">План</th>
                        <th className="py-2 px-2">Факт (шт)</th>
                        <th className="py-2 px-2">Закуп ₩</th>
                        <th className="py-2 px-2">EXP</th>
                        <th className="py-2 px-2">Ячейка</th>
                        <th className="py-2 px-2 text-right">Сумма ₩</th>
                        <th className="py-2 px-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {recLines.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-slate-400">
                            Отсканируйте штрихкод или найдите товар выше, чтобы начать приёмку.
                          </td>
                        </tr>
                      ) : (
                        recLines.map((l) => (
                          <tr key={l.productId}>
                            <td className="py-2 px-3 min-w-[180px]">
                              <div className="font-semibold text-slate-900 truncate max-w-[240px]">{l.title}</div>
                              <div className="text-[10px] font-mono text-slate-400">{l.sku}</div>
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                min={1}
                                value={l.expectedQty ?? l.qty}
                                onChange={(e) =>
                                  setRecLines((prev) =>
                                    prev.map((x) =>
                                      x.productId === l.productId ? { ...x, expectedQty: Number(e.target.value) || 0 } : x
                                    )
                                  )
                                }
                                className="w-16 px-2 py-1 rounded border border-slate-300 font-mono text-xs tabular-nums"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                min={1}
                                value={l.qty}
                                onChange={(e) =>
                                  setRecLines((prev) =>
                                    prev.map((x) =>
                                      x.productId === l.productId ? { ...x, qty: Number(e.target.value) || 1 } : x
                                    )
                                  )
                                }
                                className="w-16 px-2 py-1 rounded border border-slate-900 font-mono font-bold text-xs tabular-nums"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="number"
                                step={500}
                                value={l.costKrw}
                                onChange={(e) =>
                                  setRecLines((prev) =>
                                    prev.map((x) =>
                                      x.productId === l.productId ? { ...x, costKrw: Number(e.target.value) || 0 } : x
                                    )
                                  )
                                }
                                className="w-24 px-2 py-1 rounded border border-slate-300 font-mono text-xs tabular-nums"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="date"
                                value={l.expDate}
                                onChange={(e) =>
                                  setRecLines((prev) =>
                                    prev.map((x) => (x.productId === l.productId ? { ...x, expDate: e.target.value } : x))
                                  )
                                }
                                className="px-2 py-1 rounded border border-slate-300 font-mono text-[11px]"
                              />
                            </td>
                            <td className="py-2 px-2">
                              <input
                                type="text"
                                value={l.shelfLocation}
                                onChange={(e) =>
                                  setRecLines((prev) =>
                                    prev.map((x) =>
                                      x.productId === l.productId ? { ...x, shelfLocation: e.target.value } : x
                                    )
                                  )
                                }
                                className="w-16 px-2 py-1 rounded border border-slate-300 font-mono text-xs"
                              />
                            </td>
                            <td className="py-2 px-2 text-right font-mono font-bold tabular-nums">
                              {fmtKrw(l.qty * l.costKrw)}
                            </td>
                            <td className="py-2 px-2">
                              <button
                                type="button"
                                onClick={() => setRecLines((prev) => prev.filter((x) => x.productId !== l.productId))}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Reception Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={recNote}
                      onChange={(e) => setRecNote(e.target.value)}
                      placeholder="Примечание к приёмке..."
                      className={`${INPUT_CLS} w-56`}
                    />
                    <input
                      type="number"
                      step={10000}
                      value={recPaidKrw}
                      onChange={(e) => setRecPaidKrw(Number(e.target.value) || 0)}
                      placeholder="Оплачено сейчас ₩"
                      className={`${INPUT_CLS} w-40 font-mono tabular-nums`}
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[10px] font-semibold uppercase text-slate-400">Итого (с логистикой)</div>
                      <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900">
                        {fmtKrw(recGrandTotal)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handlePostReception}
                      className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Провести приёмку
                    </button>
                  </div>
                </div>
              </div>

              {/* Posted Receptions History */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  История приёмки ({state.receptions.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {state.receptions.map((r) => (
                    <div key={r.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">{r.docNumber}</span>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                              r.status === 'cancelled'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {r.status === 'cancelled' ? 'Сторнирован' : 'Проведён'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {r.date} · {r.supplierName} · Инвойс {r.invoiceRef} · {r.lines.length} поз.
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold tabular-nums text-slate-900">{fmtKrw(r.totalKrw)}</span>
                        {r.status === 'posted' && (
                          <button
                            type="button"
                            onClick={() => handleCancelReception(r.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <Undo2 className="w-3 h-3" />
                            <span>Сторно</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==================== 4. SALES (POS + WHOLESALE + JOURNAL) ==================== */}
          {activeModule === 'sales' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
                  {[
                    { id: 'pos', label: 'Быстрая касса (POS)' },
                    { id: 'wholesale', label: 'Оптовая накладная' },
                    { id: 'journal', label: `Журнал продаж (${state.sales.length})` },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSalesTab(t.id as any)}
                      className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                        salesTab === t.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setScannerMode('sales')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  <ScanBarcode className="w-4 h-4 text-amber-400" />
                  <span>Скан (+1 в чек)</span>
                </button>
              </div>

              {salesTab === 'pos' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Product Photo Grid */}
                  <div className="lg:col-span-8 space-y-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={posSearch}
                        onChange={(e) => setPosSearch(e.target.value)}
                        placeholder="Поиск товара для быстрого добавления в чек..."
                        className={`w-full pl-9 ${INPUT_CLS}`}
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                      {state.products
                        .filter((p) => {
                          if (!posSearch.trim()) return true;
                          const q = posSearch.toLowerCase();
                          return p.title.toLowerCase().includes(q) || p.sku.includes(q) || p.brand.toLowerCase().includes(q);
                        })
                        .slice(0, 20)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => addProductToSale(p, 1, false)}
                            className="bg-white rounded-xl border border-slate-200 hover:border-slate-900 p-2.5 text-left transition-all cursor-pointer flex flex-col justify-between shadow-sm"
                          >
                            <div className="aspect-square rounded-lg bg-slate-100 overflow-hidden mb-2 flex items-center justify-center">
                              {p.photoUrl ? (
                                <img src={p.photoUrl} alt={p.title} className="w-full h-full object-cover" />
                              ) : (
                                <Package className="w-6 h-6 text-slate-300" />
                              )}
                            </div>
                            <div className="space-y-0.5">
                              <div className="text-[10px] font-bold uppercase text-slate-400 truncate">{p.brand}</div>
                              <div className="text-xs font-semibold text-slate-900 line-clamp-2 leading-tight min-h-[30px]">
                                {p.title}
                              </div>
                              <div className="flex items-center justify-between pt-1">
                                <span className="font-mono font-extrabold text-xs text-slate-900 tabular-nums">
                                  {fmtKrw(p.retailKrw)}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500">{p.stock} шт</span>
                              </div>
                            </div>
                          </button>
                        ))}
                    </div>
                  </div>

                  {/* POS Sticky Cart */}
                  <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 shadow-sm lg:sticky lg:top-20 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-extrabold text-slate-900">Чек ({saleLines.reduce((a, l) => a + l.qty, 0)} шт)</div>
                      {saleLines.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSaleLines([])}
                          className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                        >
                          Очистить
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {saleLines.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-400">
                          Нажмите на карточку товара или отсканируйте штрихкод.
                        </div>
                      ) : (
                        saleLines.map((l, idx) => (
                          <div key={`${l.productId}_${idx}`} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-slate-900 truncate">{l.title}</div>
                              <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                {fmtKrw(l.unitPriceKrw)} × {l.qty}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setSaleLines((prev) =>
                                    prev
                                      .map((x, i) => (i === idx ? { ...x, qty: x.qty - 1 } : x))
                                      .filter((x) => x.qty > 0)
                                  )
                                }
                                className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="w-6 text-center font-mono font-bold tabular-nums">{l.qty}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setSaleLines((prev) =>
                                    prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x))
                                  )
                                }
                                className="w-6 h-6 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <select
                        value={salePaymentAcc}
                        onChange={(e) => setSalePaymentAcc(e.target.value as PaymentAccount)}
                        className={`w-full ${INPUT_CLS}`}
                      >
                        {PAYMENT_ACCOUNTS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Скидка (₩)</span>
                        <input
                          type="number"
                          step={1000}
                          value={saleDiscountKrw}
                          onChange={(e) => setSaleDiscountKrw(Number(e.target.value) || 0)}
                          className="w-28 px-2 py-1 rounded border border-slate-300 font-mono text-right text-xs tabular-nums"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                        <span className="text-xs font-bold uppercase text-slate-500">К оплате</span>
                        <span className="text-xl font-extrabold font-mono tabular-nums text-slate-900">
                          {fmtKrw(saleGrandTotal)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePostSale(true)}
                        disabled={saleLines.length === 0}
                        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
                      >
                        Пробить чек и открыть накладную
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {salesTab === 'wholesale' && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    <select value={saleClientId} onChange={(e) => setSaleClientId(e.target.value)} className={INPUT_CLS}>
                      {state.counterparties.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.city})
                        </option>
                      ))}
                    </select>
                    <select value={saleChannel} onChange={(e) => setSaleChannel(e.target.value as any)} className={INPUT_CLS}>
                      <option value="Telegram">Telegram</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="Instagram">Instagram</option>
                      <option value="Склад Кванджу">Склад Кванджу</option>
                    </select>
                    <select
                      value={salePriceTier}
                      onChange={(e) => handlePriceTierChange(e.target.value as any)}
                      className={`${INPUT_CLS} font-semibold`}
                    >
                      <option value="wholesale">Крупный опт</option>
                      <option value="small_wholesale">Мелкий опт</option>
                      <option value="retail">Розница</option>
                    </select>
                    <select value={saleCarrier} onChange={(e) => setSaleCarrier(e.target.value as CargoCarrier)} className={INPUT_CLS}>
                      {CARGO_CARRIERS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <select value={salePaymentAcc} onChange={(e) => setSalePaymentAcc(e.target.value as PaymentAccount)} className={INPUT_CLS}>
                      {PAYMENT_ACCOUNTS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Product Search Picker */}
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={salePickerQuery}
                      onChange={(e) => setSalePickerQuery(e.target.value)}
                      placeholder="Добавить товар в оптовую накладную..."
                      className={`w-full pl-9 ${INPUT_CLS}`}
                    />
                    {salePickerQuery.trim() && (
                      <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {state.products
                          .filter(
                            (p) =>
                              p.title.toLowerCase().includes(salePickerQuery.toLowerCase()) ||
                              p.sku.toLowerCase().includes(salePickerQuery.toLowerCase())
                          )
                          .slice(0, 8)
                          .map((p) => (
                            <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50">
                              <span className="truncate font-semibold text-slate-900">
                                {p.title} <span className="text-slate-400 font-normal">({p.stock} шт)</span>
                              </span>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    addProductToSale(p, 1, true);
                                    setSalePickerQuery('');
                                  }}
                                  className="px-2 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Gift className="w-3 h-3" />
                                  <span>Пробник</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    addProductToSale(p, 1, false);
                                    setSalePickerQuery('');
                                  }}
                                  className="px-2.5 py-1 rounded bg-slate-900 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  + В заказ
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Lines Table */}
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                          <th className="py-2 px-3">Товар</th>
                          <th className="py-2 px-2">Кол-во</th>
                          <th className="py-2 px-2">Цена ₩</th>
                          <th className="py-2 px-2 text-right">Вес (кг)</th>
                          <th className="py-2 px-2 text-right">Сумма ₩</th>
                          <th className="py-2 px-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {saleLines.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-400">
                              Добавьте позиции или отсканируйте коробки.
                            </td>
                          </tr>
                        ) : (
                          saleLines.map((l, idx) => (
                            <tr key={`${l.productId}_${idx}`}>
                              <td className="py-2 px-3">
                                <span className="font-semibold text-slate-900">{l.title}</span>
                                {l.isGiftSample && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                                    Подарок
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min={1}
                                  value={l.qty}
                                  onChange={(e) =>
                                    setSaleLines((prev) =>
                                      prev.map((x, i) => (i === idx ? { ...x, qty: Number(e.target.value) || 1 } : x))
                                    )
                                  }
                                  className="w-16 px-2 py-1 rounded border border-slate-300 font-mono text-xs tabular-nums"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  step={500}
                                  value={l.unitPriceKrw}
                                  onChange={(e) =>
                                    setSaleLines((prev) =>
                                      prev.map((x, i) =>
                                        i === idx ? { ...x, unitPriceKrw: Number(e.target.value) || 0 } : x
                                      )
                                    )
                                  }
                                  className="w-24 px-2 py-1 rounded border border-slate-300 font-mono text-xs tabular-nums"
                                />
                              </td>
                              <td className="py-2 px-2 text-right font-mono text-slate-500 tabular-nums">
                                {((l.qty * l.weightGrams) / 1000).toFixed(2)}
                              </td>
                              <td className="py-2 px-2 text-right font-mono font-bold tabular-nums">
                                {fmtKrw(l.qty * l.unitPriceKrw)}
                              </td>
                              <td className="py-2 px-2">
                                <button
                                  type="button"
                                  onClick={() => setSaleLines((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 font-mono tabular-nums">
                        Карго: {saleEstBoxes} кор. · ~{saleEstWeightKg} кг (~${(saleEstWeightKg * state.rates.cargoUsdPerKg).toFixed(0)})
                      </span>
                      {perms.canSeeCostAndProfit && saleLines.length > 0 && (
                        <span className="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-mono font-bold tabular-nums">
                          Маржа: +{fmtKrw(saleGrandTotal - saleCostTotal)}
                        </span>
                      )}
                      <input
                        type="number"
                        step={10000}
                        placeholder="Оплачено ₩ (пусто = всё)"
                        value={salePaidManual ?? ''}
                        onChange={(e) => setSalePaidManual(e.target.value === '' ? null : Number(e.target.value))}
                        className={`${INPUT_CLS} w-44 font-mono tabular-nums`}
                      />
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-[10px] font-semibold uppercase text-slate-400">Итого накладная</div>
                        <div className="text-lg font-extrabold font-mono tabular-nums text-slate-900">
                          {fmtKrw(saleGrandTotal)} <span className="text-xs text-amber-700">({fmtUsd(saleGrandTotal, state.rates.usdKrw)})</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePostSale(false)}
                        className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold cursor-pointer"
                      >
                        Провести и отправить в сборку
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {salesTab === 'journal' && (
                <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                          <th className="py-2.5 px-4">Номер / Дата</th>
                          <th className="py-2.5 px-2">Клиент / Канал</th>
                          <th className="py-2.5 px-2">Карго</th>
                          <th className="py-2.5 px-2">Статус</th>
                          <th className="py-2.5 px-2 text-right">Сумма ₩</th>
                          <th className="py-2.5 px-4 text-right">Действия</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {state.sales.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4">
                              <div className="font-mono font-bold text-slate-900">{s.docNumber}</div>
                              <div className="text-[11px] text-slate-500">{s.date}</div>
                            </td>
                            <td className="py-2.5 px-2">
                              <div className="font-semibold text-slate-900">{s.clientName}</div>
                              <div className="text-[11px] text-slate-500">{s.clientCity} · {s.channel}</div>
                            </td>
                            <td className="py-2.5 px-2 text-[11px] text-slate-600">
                              {s.boxesCount} кор. · {s.grossWeightKg} кг
                            </td>
                            <td className="py-2.5 px-2">
                              <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${STATUS_BADGE[s.fulfillmentStatus].cls}`}>
                                {STATUS_BADGE[s.fulfillmentStatus].label}
                              </span>
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono font-bold tabular-nums text-slate-900">
                              {fmtKrw(s.totalKrw)}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setInvoiceModalSale(s)}
                                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold cursor-pointer"
                                >
                                  Накладная
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCargoModalSale(s)}
                                  className="px-2 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold cursor-pointer"
                                >
                                  Ярлыки
                                </button>
                                {s.status === 'posted' && (
                                  <button
                                    type="button"
                                    onClick={() => handleCancelSale(s.id)}
                                    className="px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold cursor-pointer"
                                  >
                                    Сторно
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== 5. PACKING & CARGO ==================== */}
          {activeModule === 'packing' && (
            <div className="space-y-4">
              <div className="inline-flex flex-wrap bg-white border border-slate-200 rounded-lg p-0.5">
                {(['all', 'new', 'packing', 'packed', 'shipped'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPackFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      packFilter === st ? 'bg-slate-900 text-white' : 'text-slate-600'
                    }`}
                  >
                    {st === 'all' ? 'Все' : STATUS_BADGE[st].label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {state.sales
                  .filter((s) => s.status !== 'cancelled' && (packFilter === 'all' || s.fulfillmentStatus === packFilter))
                  .map((s) => {
                    const sortedLines = [...s.lines].sort((a, b) => {
                      const shelfA = state.products.find((p) => p.id === a.productId)?.shelfLocation || 'Z-99';
                      const shelfB = state.products.find((p) => p.id === b.productId)?.shelfLocation || 'Z-99';
                      return shelfA.localeCompare(shelfB);
                    });

                    return (
                      <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-extrabold text-sm text-slate-900">{s.docNumber}</span>
                              <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${STATUS_BADGE[s.fulfillmentStatus].cls}`}>
                                {STATUS_BADGE[s.fulfillmentStatus].label}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {s.clientName} · {s.cargoCarrier} · {s.boxesCount} кор. · ~{s.grossWeightKg} кг
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setCargoModalSale(s)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold cursor-pointer"
                            >
                              Ярлыки
                            </button>
                            <button
                              type="button"
                              onClick={() => setInvoiceModalSale(s)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold cursor-pointer"
                            >
                              Лист
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                          {sortedLines.map((l, idx) => {
                            const prod = state.products.find((p) => p.id === l.productId);
                            const key = `${s.id}_${l.productId}_${idx}`;
                            const done = Boolean(pickedKeys[key]);
                            return (
                              <label
                                key={key}
                                className={`flex items-center justify-between gap-2 px-3 py-2 text-xs cursor-pointer ${
                                  done ? 'bg-emerald-50/60 line-through text-slate-400' : 'hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={done}
                                    onChange={() => setPickedKeys((prev) => ({ ...prev, [key]: !done }))}
                                    className="rounded border-slate-300"
                                  />
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-700 no-underline shrink-0">
                                    {prod?.shelfLocation || 'A-01'}
                                  </span>
                                  <span className="truncate">{l.title}</span>
                                </span>
                                <span className="font-mono font-bold shrink-0">{l.qty} шт</span>
                              </label>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <input
                            type="text"
                            placeholder="Трек-номер карго..."
                            value={trackingDrafts[s.id] ?? s.trackingCode}
                            onChange={(e) => setTrackingDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            className={`${INPUT_CLS} flex-1 min-w-[150px] font-mono`}
                          />
                          <div className="flex items-center gap-1.5">
                            {s.fulfillmentStatus === 'new' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceFulfillment(s.id, 'packing')}
                                className="px-3 py-2 rounded-lg bg-sky-600 text-white text-xs font-bold cursor-pointer"
                              >
                                В сборку
                              </button>
                            )}
                            {(s.fulfillmentStatus === 'new' || s.fulfillmentStatus === 'packing') && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceFulfillment(s.id, 'packed')}
                                className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                              >
                                Упаковано
                              </button>
                            )}
                            {s.fulfillmentStatus === 'packed' && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceFulfillment(s.id, 'shipped')}
                                className="px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                              >
                                Отправить рейсом
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ==================== 6. UNIFIED DOCUMENTS JOURNAL ==================== */}
          {activeModule === 'documents' && (
            <ErpDocumentsView
              state={state}
              onOpenSaleInvoice={(sale) => setInvoiceModalSale(sale)}
              onCancelReception={handleCancelReception}
              onCancelSale={handleCancelSale}
            />
          )}

          {/* ==================== 7. WRITEOFFS & SHELF AUDIT ==================== */}
          {activeModule === 'writeoffs' && (
            <div className="space-y-4">
              {/* Shelf Revision */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Инвентаризация полок (ТСД План / Факт)</h3>
                    <div className="text-xs text-slate-500">Сканируйте товары на полке или введите факт вручную.</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setScannerMode('audit')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                    >
                      <ScanBarcode className="w-4 h-4 text-amber-400" />
                      <span>Скан полки</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyShelfAudit}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Применить расхождения
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Фильтр по ячейке (A-01), бренду или штрихкоду..."
                  className={`w-full ${INPUT_CLS}`}
                />
                <div className="overflow-x-auto max-h-72 border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Ячейка</th>
                        <th className="py-2 px-2">Товар</th>
                        <th className="py-2 px-2 text-right">План</th>
                        <th className="py-2 px-2 text-right">Факт</th>
                        <th className="py-2 px-3 text-right">Разница</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {state.products
                        .filter((p) => {
                          if (!auditSearch.trim()) return true;
                          const q = auditSearch.toLowerCase();
                          return p.title.toLowerCase().includes(q) || p.shelfLocation.toLowerCase().includes(q) || p.sku.includes(q);
                        })
                        .slice(0, 30)
                        .map((p) => {
                          const hasInput = auditCounts[p.id] !== undefined;
                          const fact = hasInput ? auditCounts[p.id] : p.stock;
                          const diff = fact - p.stock;
                          return (
                            <tr key={p.id}>
                              <td className="py-2 px-3 font-mono font-bold text-slate-700">{p.shelfLocation}</td>
                              <td className="py-2 px-2 font-medium text-slate-900 truncate max-w-[260px]">{p.title}</td>
                              <td className="py-2 px-2 text-right font-mono text-slate-500 tabular-nums">{p.stock}</td>
                              <td className="py-2 px-2 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  value={hasInput ? auditCounts[p.id] : ''}
                                  placeholder={String(p.stock)}
                                  onChange={(e) =>
                                    setAuditCounts((prev) => ({
                                      ...prev,
                                      [p.id]: e.target.value === '' ? p.stock : Math.max(0, Number(e.target.value)),
                                    }))
                                  }
                                  className="w-16 px-2 py-1 rounded border border-slate-300 font-mono text-right text-xs tabular-nums"
                                />
                              </td>
                              <td
                                className={`py-2 px-3 text-right font-mono font-bold tabular-nums ${
                                  diff < 0 ? 'text-rose-700' : diff > 0 ? 'text-emerald-700' : 'text-slate-300'
                                }`}
                              >
                                {diff > 0 ? `+${diff}` : diff}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Write-Off Act Form */}
              <form
                onSubmit={handlePostWriteOff}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">Оформить акт списания</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  <select value={woProductId} onChange={(e) => setWoProductId(e.target.value)} className={`${INPUT_CLS} lg:col-span-2`}>
                    {state.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.stock} шт)
                      </option>
                    ))}
                  </select>
                  <select value={woReason} onChange={(e) => setWoReason(e.target.value as WriteOffReason)} className={INPUT_CLS}>
                    <option value="Бой при карго / транспортировке">Бой при карго</option>
                    <option value="Подарок / пробники в заказ">Подарок / пробники</option>
                    <option value="Тестер / видеообзор в IG·TG">Тестер / видеообзор</option>
                    <option value="Истёк срок годности (EXP)">Истёк срок EXP</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={woQty}
                    onChange={(e) => setWoQty(Number(e.target.value) || 1)}
                    className={`${INPUT_CLS} font-mono tabular-nums`}
                    placeholder="Кол-во"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Списать
                  </button>
                </div>
                <input
                  type="text"
                  value={woNote}
                  onChange={(e) => setWoNote(e.target.value)}
                  placeholder="Комментарий к акту списания..."
                  className={`w-full ${INPUT_CLS}`}
                />
              </form>

              {/* History */}
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-600">
                  Акты списания и ревизий ({state.writeOffs.length})
                </div>
                <div className="divide-y divide-slate-100">
                  {state.writeOffs.map((w) => (
                    <div key={w.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          <span className="font-mono text-slate-500 mr-2">{w.docNumber}</span>
                          {w.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {w.date} · {w.reason} · {w.responsible}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums shrink-0 ${
                          w.deltaQty < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {w.deltaQty > 0 ? `+${w.deltaQty}` : w.deltaQty} шт
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==================== 8–11. DELEGATED VIEWS ==================== */}
          {activeModule === 'crm' && (
            <ErpCrmView
              state={state}
              currentUser={currentUser}
              perms={perms}
              adminJwt={adminJwt}
              updateState={updateState}
              notify={notify}
              onResetDemo={handleResetDemo}
            />
          )}
          {activeModule === 'cashbox' && (
            <ErpCashboxView
              state={state}
              currentUser={currentUser}
              perms={perms}
              adminJwt={adminJwt}
              updateState={updateState}
              notify={notify}
              onResetDemo={handleResetDemo}
            />
          )}
          {activeModule === 'hrm' && (
            <ErpHrmView
              state={state}
              currentUser={currentUser}
              perms={perms}
              adminJwt={adminJwt}
              updateState={updateState}
              notify={notify}
              onResetDemo={handleResetDemo}
            />
          )}
          {activeModule === 'excel' && (
            <ErpExcelAndMigrationView
              state={state}
              currentUser={currentUser}
              perms={perms}
              adminJwt={adminJwt}
              updateState={updateState}
              notify={notify}
              onResetDemo={handleResetDemo}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 px-2 py-1.5 flex items-center justify-around print:hidden">
        {[
          { id: 'dashboard' as ErpModule, label: 'Обзор', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'stock' as ErpModule, label: 'Склад', icon: <Package className="w-4 h-4" /> },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveModule(item.id)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${
              activeModule === item.id ? 'text-slate-900' : 'text-slate-400'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <button
          type="button"
          onClick={() =>
            setScannerMode(activeModule === 'reception' ? 'reception' : activeModule === 'sales' ? 'sales' : 'lookup')
          }
          className="flex flex-col items-center justify-center -mt-4 w-12 h-12 rounded-2xl bg-slate-900 text-amber-400 shadow-lg border-2 border-white cursor-pointer"
          aria-label="Сканер штрихкодов"
        >
          <ScanBarcode className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setActiveModule(perms.canCreateSales ? 'sales' : 'packing')}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold cursor-pointer ${
            activeModule === 'sales' || activeModule === 'packing' ? 'text-slate-900' : 'text-slate-400'
          }`}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>{perms.canCreateSales ? 'Продажи' : 'Сборка'}</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg text-[10px] font-semibold text-slate-400 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>Меню</span>
        </button>
      </nav>

      {/* Omnibox Modal (Ctrl+K) */}
      {omniboxOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4 print:hidden">
          <div className="fixed inset-0" onClick={() => setOmniboxOpen(false)} />
          <div className="relative z-10 w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                ref={omniboxInputRef}
                type="text"
                value={omniboxQuery}
                onChange={(e) => setOmniboxQuery(e.target.value)}
                placeholder="Поиск SKU, штрихкода, клиента или номера накладной..."
                className="flex-1 text-sm outline-none text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setOmniboxOpen(false)}
                className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-mono text-slate-500 cursor-pointer"
              >
                ESC
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3 text-xs">
              {omniboxHits.products.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">Товары склада</div>
                  {omniboxHits.products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setOmniboxOpen(false);
                        setPassportProduct(p);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="truncate font-semibold text-slate-900">
                        {p.title} <span className="text-slate-400 font-mono font-normal">· {p.sku}</span>
                      </span>
                      <span className="font-mono text-slate-600 shrink-0">{p.stock} шт</span>
                    </button>
                  ))}
                </div>
              )}
              {omniboxHits.sales.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">Реализации</div>
                  {omniboxHits.sales.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setOmniboxOpen(false);
                        setInvoiceModalSale(s);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="truncate">
                        <strong className="font-mono">{s.docNumber}</strong> · {s.clientName}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  ))}
                </div>
              )}
              {omniboxHits.clients.length > 0 && (
                <div>
                  <div className="px-2 py-1 text-[10px] font-bold uppercase text-slate-400">Клиенты CRM</div>
                  {omniboxHits.clients.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setOmniboxOpen(false);
                        setActiveModule('crm');
                      }}
                      className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <span className="font-semibold text-slate-900">{c.name}</span>
                      <span className="text-slate-500">{c.city}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Create Product Modal */}
      {showAddProductModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateManualProduct}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="text-sm font-bold">Новая карточка товара (SKU)</div>
              <button type="button" onClick={() => setShowAddProductModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <input value={npSku} onChange={(e) => setNpSku(e.target.value)} placeholder="Штрихкод EAN-13 (авто если пусто)" className={`${INPUT_CLS} font-mono`} />
              <input value={npBrand} onChange={(e) => setNpBrand(e.target.value)} placeholder="Бренд" className={INPUT_CLS} />
              <input required value={npTitle} onChange={(e) => setNpTitle(e.target.value)} placeholder="Наименование товара *" className={`${INPUT_CLS} sm:col-span-2`} />
              <input value={npCategory} onChange={(e) => setNpCategory(e.target.value)} placeholder="Категория" className={INPUT_CLS} />
              <input value={npCountry} onChange={(e) => setNpCountry(e.target.value)} placeholder="Страна" className={INPUT_CLS} />
              <select value={npWarehouse} onChange={(e) => setNpWarehouse(e.target.value)} className={INPUT_CLS}>
                {state.warehouses.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </select>
              <input value={npShelf} onChange={(e) => setNpShelf(e.target.value)} placeholder="Ячейка (A-01)" className={`${INPUT_CLS} font-mono`} />
              <input type="number" value={npCost} onChange={(e) => setNpCost(Number(e.target.value) || 0)} placeholder="Закуп ₩" className={`${INPUT_CLS} font-mono`} />
              <input type="number" value={npWholesale} onChange={(e) => setNpWholesale(Number(e.target.value) || 0)} placeholder="Опт ₩" className={`${INPUT_CLS} font-mono`} />
              <input type="number" value={npRetail} onChange={(e) => setNpRetail(Number(e.target.value) || 0)} placeholder="Розница ₩" className={`${INPUT_CLS} font-mono`} />
              <input type="number" value={npStock} onChange={(e) => setNpStock(Number(e.target.value) || 0)} placeholder="Нач. остаток" className={`${INPUT_CLS} font-mono`} />
              <input type="number" value={npWeight} onChange={(e) => setNpWeight(Number(e.target.value) || 0)} placeholder="Вес (г)" className={`${INPUT_CLS} font-mono`} />
              <input type="date" value={npExp} onChange={(e) => setNpExp(e.target.value)} className={`${INPUT_CLS} font-mono`} />
              <input value={npPhoto} onChange={(e) => setNpPhoto(e.target.value)} placeholder="URL фото (опционально)" className={`${INPUT_CLS} sm:col-span-2`} />
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddProductModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 font-semibold cursor-pointer">
                  Отмена
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-slate-900 text-white font-bold cursor-pointer">
                  Создать карточку
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Cross-Platform Barcode Intelligence Scanner Modal */}
      <BarcodeScannerModal
        isOpen={scannerMode !== null}
        mode={scannerMode || 'lookup'}
        products={state.products}
        onQuickAction={handleScannerQuickAction}
        onCreateFromBarcode={handleCreateFromBarcode}
        onClose={() => setScannerMode(null)}
      />

      {/* Product Passport Slide-Over Drawer */}
      <ErpProductPassportDrawer
        product={passportProduct}
        movements={state.stockMovements}
        perms={perms}
        warehouses={state.warehouses}
        onSave={handleSaveProduct}
        onPrintLabels={(prods) => setLabelModalProducts(prods)}
        onQuickAddReception={(p) => {
          addProductToReception(p, 1);
          setPassportProduct(null);
          setActiveModule('reception');
          notify(`+1 в Приёмку: ${p.title}`);
        }}
        onQuickAddSale={(p) => {
          addProductToSale(p, 1);
          setPassportProduct(null);
          setActiveModule('sales');
          notify(`+1 в Продажу: ${p.title}`);
        }}
        onClose={() => setPassportProduct(null)}
      />

      {/* Thermal Barcode Sticker Sheet Modal */}
      <ThermalLabelsModal
        products={labelModalProducts}
        settings={state.settings}
        onClose={() => setLabelModalProducts(null)}
      />

      {/* Air Cargo Box Labels Modal */}
      <CargoBoxLabelModal
        sale={cargoModalSale}
        settings={state.settings}
        onClose={() => setCargoModalSale(null)}
      />

      {/* Printable Invoice & WhatsApp/Telegram Share Modal */}
      <InvoiceShareModal
        sale={invoiceModalSale}
        rates={state.rates}
        settings={state.settings}
        onExportCargoXlsx={(sale) => {
          exportErpExcel('cargo', state, sale);
          notify(`Packing List ${sale.docNumber} (.xlsx) скачан.`);
        }}
        onOpenCargoLabels={(sale) => {
          setInvoiceModalSale(null);
          setCargoModalSale(sale);
        }}
        onClose={() => setInvoiceModalSale(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-2.5 text-xs font-semibold print:hidden">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="flex-1">{toast}</span>
        </div>
      )}
    </div>
  );
};

export default ErpBetaPage;
