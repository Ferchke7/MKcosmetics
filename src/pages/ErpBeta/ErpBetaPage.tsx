import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Edit3,
  Undo2,
  AlertTriangle,
  Cloud,
  Sparkles,
  Delete,
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import {
  CargoCarrier,
  ErpEmployee,
  ErpProduct,
  ErpSandboxState,
  ErpSaleDoc,
  FulfillmentStatus,
  INITIAL_ERP_STATE,
  PaymentAccount,
  ROLE_PERMISSIONS,
  WriteOffReason,
  upgradeErpState,
} from './erpSeedData';
import { exportErpExcel } from './erpExcelBuilders';
import {
  fetchCloudErpWorkspace,
  getSavedErpKey,
  pushCloudErpWorkspace,
} from './erpSyncService';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import { InvoiceShareModal } from './InvoiceShareModal';
import {
  ErpCashboxView,
  ErpCrmView,
  ErpExcelAndMigrationView,
  ErpHrmView,
} from './ErpFinanceAndHrmViews';

const STORAGE_KEY = 'mk_erp_pro_state_v2';
const SESSION_USER_KEY = 'mk_erp_active_user_v2';

type ErpModule =
  | 'dashboard'
  | 'stock'
  | 'reception'
  | 'sales'
  | 'packing'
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
  return `$${(krw / rate).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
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

const STATUS_BADGE: Record<FulfillmentStatus, { label: string; cls: string }> = {
  new: { label: 'Новый (Ждёт сборки)', cls: 'bg-amber-100 text-amber-900' },
  packing: { label: 'На сборке (Склад)', cls: 'bg-sky-100 text-sky-900' },
  packed: { label: 'Упаковано в карго', cls: 'bg-emerald-100 text-emerald-900' },
  shipped: { label: 'Отправлено рейсом', cls: 'bg-indigo-100 text-indigo-900' },
  delivered: { label: 'Доставлено', cls: 'bg-neutral-200 text-neutral-800' },
  cancelled: { label: 'Отменён (Сторно)', cls: 'bg-rose-100 text-rose-800' },
};

export const ErpBetaPage: React.FC = () => {
  const { token: adminJwt, isAuthenticated: isAdminAuthenticated } = useAuth();

  const [state, setState] = useState<ErpSandboxState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('mk_erp_beta_sandbox_v1');
      if (raw) {
        return upgradeErpState(JSON.parse(raw));
      }
    } catch {
      // ignore
    }
    return INITIAL_ERP_STATE;
  });

  // Active Staff Member (RBAC + PIN Login)
  const [activeUserId, setActiveUserId] = useState<string | null>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_USER_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return isAdminAuthenticated ? 'e0' : null;
  });

  const [selectedLoginEmpId, setSelectedLoginEmpId] = useState<string>('e0');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  // Cloud SQLite Sync status
  const [cloudStatus, setCloudStatus] = useState<'connecting' | 'live' | 'local'>('connecting');
  const remoteVersionRef = useRef<number>(0);
  const skipNextPushRef = useRef<boolean>(false);

  const currentUser: ErpEmployee | null = useMemo(
    () => state.employees.find((e) => e.id === activeUserId) || null,
    [state.employees, activeUserId]
  );

  const perms = useMemo(
    () => (currentUser ? ROLE_PERMISSIONS[currentUser.role] : ROLE_PERMISSIONS.warehouse),
    [currentUser]
  );

  const defaultModuleForRole = (role: ErpEmployee['role']): ErpModule => {
    if (role === 'warehouse') return 'packing';
    if (role === 'sales') return 'sales';
    return 'dashboard';
  };

  const [activeModule, setActiveModule] = useState<ErpModule>('dashboard');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'exp' | 'sets' | 'samples'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [scannerContext, setScannerContext] = useState<null | 'stock' | 'reception' | 'sales' | 'audit'>(null);
  const [invoiceModalSale, setInvoiceModalSale] = useState<ErpSaleDoc | null>(null);
  const [editingProduct, setEditingProduct] = useState<ErpProduct | null>(null);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);

  // Reception Draft State
  const [recSupplierId, setRecSupplierId] = useState('sup1');
  const [recInvoiceRef, setRecInvoiceRef] = useState('INV-2026-12');
  const [recCurrency, setRecCurrency] = useState<'KRW' | 'USD'>('KRW');
  const [recLogisticsKrw, setRecLogisticsKrw] = useState(40000);
  const [recPayAccount, setRecPayAccount] = useState<PaymentAccount>('Hana Bank (KRW)');
  const [recNote, setRecNote] = useState('');
  const [recLines, setRecLines] = useState<
    Array<{ productId: string; qty: number; unitInputPrice: number; expDate: string; shelfLocation: string }>
  >([
    { productId: 'p1', qty: 15, unitInputPrice: 48000, expDate: '2028-11-30', shelfLocation: 'A-01' },
    { productId: 'p4', qty: 10, unitInputPrice: 84000, expDate: '2028-10-15', shelfLocation: 'A-03' },
  ]);

  // Sale Draft State
  const [saleClientId, setSaleClientId] = useState('c1');
  const [saleChannel, setSaleChannel] = useState<'WhatsApp' | 'Telegram' | 'Instagram' | 'Склад Кванджу'>('WhatsApp');
  const [saleTier, setSaleTier] = useState<'wholesale' | 'small_wholesale' | 'retail'>('wholesale');
  const [saleDiscountKrw, setSaleDiscountKrw] = useState(0);
  const [salePayAccount, setSalePayAccount] = useState<PaymentAccount>('USDT (TRC20)');
  const [salePaidInput, setSalePaidInput] = useState<number | 'auto'>('auto');
  const [saleCarrier, setSaleCarrier] = useState<CargoCarrier>('MK Air Cargo (ICN → Алматы)');
  const [salePackerId, setSalePackerId] = useState('e2');
  const [saleNote, setSaleNote] = useState('');
  const [saleLines, setSaleLines] = useState<
    Array<{ productId: string; qty: number; customPriceKrw?: number; isGiftSample?: boolean }>
  >([
    { productId: 'p1', qty: 8 },
    { productId: 'p2', qty: 10 },
  ]);

  // Write-Off & Mobile Shelf Audit State
  const [woSubTab, setWoSubTab] = useState<'audit' | 'writeoff'>('audit');
  const [woProductId, setWoProductId] = useState('p9');
  const [woReason, setWoReason] = useState<WriteOffReason>('Бой при карго / транспортировке');
  const [woQty, setWoQty] = useState(1);
  const [woNote, setWoNote] = useState('');
  const [auditCounts, setAuditCounts] = useState<Record<string, number>>({});

  const notify = (msg: string) => {
    setToast(msg);
    window.clearTimeout((notify as any)._t);
    (notify as any)._t = window.setTimeout(() => setToast(null), 3400);
  };

  // Persist locally immediately
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota
    }
  }, [state]);

  // Initial pull + live background polling from Go SQLite (/api/erp/workspace)
  useEffect(() => {
    if (!state.settings.cloudSyncEnabled) {
      setCloudStatus('local');
      return;
    }
    let mounted = true;

    const pullOnce = async (isInitial = false) => {
      const snap = await fetchCloudErpWorkspace(getSavedErpKey(), adminJwt);
      if (!mounted) return;
      if (!snap) {
        setCloudStatus('local');
        return;
      }
      setCloudStatus('live');
      if (snap.exists && snap.state && snap.version > remoteVersionRef.current) {
        remoteVersionRef.current = snap.version;
        skipNextPushRef.current = true;
        setState(snap.state);
      } else if (isInitial && !snap.exists) {
        const pushed = await pushCloudErpWorkspace(state, 'Initial Seed', getSavedErpKey(), adminJwt);
        if (pushed.ok && pushed.version) {
          remoteVersionRef.current = pushed.version;
        }
      }
    };

    pullOnce(true);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pullOnce(false);
      }
    }, 6000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [adminJwt, state.settings.cloudSyncEnabled]);

  // Debounced push to SQLite whenever state mutates locally
  useEffect(() => {
    if (!state.settings.cloudSyncEnabled) return;
    if (skipNextPushRef.current) {
      skipNextPushRef.current = false;
      return;
    }
    const timer = window.setTimeout(async () => {
      const actor = currentUser?.name || 'ERP Operator';
      const res = await pushCloudErpWorkspace(state, actor, getSavedErpKey(), adminJwt);
      if (res.ok) {
        setCloudStatus('live');
        if (res.version) remoteVersionRef.current = res.version;
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [state]);

  // Helper that updates state AND records an immutable Audit Log entry
  const updateState = (
    updater: (prev: ErpSandboxState) => ErpSandboxState,
    actionLog?: string,
    detailsLog?: string
  ) => {
    setState((prev) => {
      const next = updater(prev);
      if (!actionLog) return next;
      const entry = {
        id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowStamp(),
        actorName: currentUser?.name || 'Оператор',
        actorRole: currentUser?.role || 'owner',
        action: actionLog,
        details: detailsLog || '',
      };
      return {
        ...next,
        auditLog: [entry, ...next.auditLog].slice(0, 80),
      };
    });
  };

  const handleLoginSuccess = (emp: ErpEmployee) => {
    setActiveUserId(emp.id);
    setPinInput('');
    setPinError(false);
    try {
      sessionStorage.setItem(SESSION_USER_KEY, emp.id);
    } catch {
      // ignore
    }
    setActiveModule(defaultModuleForRole(emp.role));
    notify(`Добро пожаловать, ${emp.name} (${ROLE_PERMISSIONS[emp.role].shortLabel})!`);
  };

  const handlePinDigit = (digit: string) => {
    setPinError(false);
    const next = (pinInput + digit).slice(0, 4);
    setPinInput(next);
    if (next.length === 4) {
      const target = state.employees.find((e) => e.id === selectedLoginEmpId);
      if (target && target.pin === next) {
        handleLoginSuccess(target);
      } else {
        setPinError(true);
        if (navigator.vibrate) navigator.vibrate(120);
        setTimeout(() => setPinInput(''), 450);
      }
    }
  };

  const handleLogoutRole = () => {
    setActiveUserId(null);
    setPinInput('');
    try {
      sessionStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // ignore
    }
  };

  // Camera / Hardware Barcode Scan Router
  const handleBarcodeScanned = (code: string) => {
    const clean = code.trim().toLowerCase();
    const matched = state.products.find(
      (p) => p.sku.toLowerCase() === clean || p.sku.toLowerCase().endsWith(clean)
    );

    if (!matched) {
      return { message: `Штрихкод ${code} не найден — создайте карточку новинки` };
    }

    if (scannerContext === 'reception') {
      setRecLines((prev) => {
        const idx = prev.findIndex((l) => l.productId === matched.id);
        if (idx >= 0) {
          return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
        }
        return [
          ...prev,
          {
            productId: matched.id,
            qty: 1,
            unitInputPrice: recCurrency === 'USD' ? Math.round(matched.costKrw / state.rates.usdKrw) : matched.costKrw,
            expDate: matched.expDate,
            shelfLocation: matched.shelfLocation,
          },
        ];
      });
      return { matched, message: `+1 в приёмку: ${matched.title}` };
    }

    if (scannerContext === 'sales') {
      setSaleLines((prev) => {
        const idx = prev.findIndex((l) => l.productId === matched.id && !l.isGiftSample);
        if (idx >= 0) {
          return prev.map((l, i) => (i === idx ? { ...l, qty: l.qty + 1 } : l));
        }
        return [...prev, { productId: matched.id, qty: 1 }];
      });
      return { matched, message: `+1 в заказ: ${matched.title} (${fmtKrw(matched.wholesaleKrw)})` };
    }

    if (scannerContext === 'audit') {
      setAuditCounts((prev) => {
        const cur = prev[matched.id] ?? matched.stock;
        return { ...prev, [matched.id]: cur + 1 };
      });
      return { matched, message: `Ревизия +1 факт (${matched.shelfLocation}): ${matched.title}` };
    }

    setGlobalSearch(matched.sku);
    setActiveModule('stock');
    return { matched, message: `${matched.title} · Ячейка ${matched.shelfLocation} · Остаток ${matched.stock} шт` };
  };

  // Filtered Stock
  const filteredProducts = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return state.products.filter((p) => {
      if (q) {
        const hit =
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.shelfLocation.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (stockFilter === 'low') return p.stock <= p.minStock;
      if (stockFilter === 'exp') return daysUntil(p.expDate) < 150;
      if (stockFilter === 'sets') return p.unit === 'набор' || /набор|set/i.test(p.title);
      if (stockFilter === 'samples') return Boolean(p.isSample);
      return true;
    });
  }, [state.products, globalSearch, stockFilter]);

  // Global KPIs
  const kpis = useMemo(() => {
    const activeSales = state.sales.filter((s) => s.status !== 'cancelled');
    const stockCostKrw = state.products.reduce((a, p) => a + p.stock * p.costKrw, 0);
    const stockRetailKrw = state.products.reduce((a, p) => a + p.stock * p.retailKrw, 0);
    const totalUnits = state.products.reduce((a, p) => a + p.stock, 0);
    const revenueKrw = activeSales.reduce((a, s) => a + s.totalKrw, 0);
    const profitKrw = activeSales.reduce((a, s) => a + (s.totalKrw - s.costTotalKrw), 0);
    const cashBalanceKrw = state.cashTransactions.reduce(
      (a, t) => a + (t.type === 'in' ? t.amountKrw : -t.amountKrw),
      0
    );
    const totalDebtKrw = state.counterparties.reduce((a, c) => a + Math.max(0, c.debtKrw), 0);
    const packingQueueCount = activeSales.filter(
      (s) => s.fulfillmentStatus === 'new' || s.fulfillmentStatus === 'packing'
    ).length;
    const expSoonCount = state.products.filter((p) => daysUntil(p.expDate) < 150).length;
    const lowStockCount = state.products.filter((p) => p.stock <= p.minStock).length;

    return {
      stockCostKrw,
      stockRetailKrw,
      totalUnits,
      revenueKrw,
      profitKrw,
      cashBalanceKrw,
      totalDebtKrw,
      packingQueueCount,
      expSoonCount,
      lowStockCount,
    };
  }, [state]);

  // Available Navigation Items Filtered by Role!
  const navItems = useMemo(() => {
    const all: Array<{
      id: ErpModule;
      label: string;
      short: string;
      icon: React.FC<{ className?: string }>;
      badge?: string | number;
      show: boolean;
    }> = [
      {
        id: 'dashboard',
        label: 'Пульт и P&L',
        short: 'Пульт',
        icon: LayoutDashboard,
        show: perms.canSeeCostAndProfit,
      },
      {
        id: 'stock',
        label: 'Склад и ячейки',
        short: 'Склад',
        icon: Package,
        badge: state.products.length,
        show: true,
      },
      {
        id: 'reception',
        label: 'Приёмка поставок',
        short: 'Приёмка',
        icon: ArrowDownToLine,
        badge: state.receptions.length,
        show: perms.canManageStockAndReception,
      },
      {
        id: 'sales',
        label: 'Продажи и Карго',
        short: 'Продажа',
        icon: ShoppingCart,
        badge: state.sales.filter((s) => s.status !== 'cancelled').length,
        show: perms.canCreateSales,
      },
      {
        id: 'packing',
        label: 'Сборка коробок (ТСД)',
        short: 'Сборка',
        icon: Box,
        badge: kpis.packingQueueCount > 0 ? `${kpis.packingQueueCount}!` : undefined,
        show: perms.canPackOrders || perms.canCreateSales,
      },
      {
        id: 'writeoffs',
        label: 'Ревизия и Списания',
        short: 'Ревизия',
        icon: Scale,
        show: perms.canManageWriteOffs,
      },
      {
        id: 'crm',
        label: 'Клиенты и Долги',
        short: 'CRM',
        icon: Users,
        show: perms.canManageCrm,
      },
      {
        id: 'cashbox',
        label: 'Касса и Счета',
        short: 'Касса',
        icon: Wallet,
        show: perms.canManageCashbox,
      },
      {
        id: 'hrm',
        label: perms.canManageAllPayroll ? 'Табель, ЗП и Роли' : 'Мои смены и KPI',
        short: 'Смены/ЗП',
        icon: Clock,
        show: true,
      },
      {
        id: 'excel',
        label: 'Excel (.xlsx) и Импорт',
        short: 'Excel',
        icon: FileSpreadsheet,
        badge: 'PRO',
        show: true,
      },
    ];
    return all.filter((item) => item.show);
  }, [perms, state.products.length, state.receptions.length, state.sales, kpis.packingQueueCount]);

  /* ==========================================================================
     SCREEN 0: PIN & ROLE TERMINAL LOGIN GATE (MOBILE + DESKTOP)
     ========================================================================== */
  if (!currentUser) {
    const selectedEmp = state.employees.find((e) => e.id === selectedLoginEmpId) || state.employees[0];
    return (
      <div className="min-h-[100dvh] bg-[#14100E] text-[#FAF7F2] flex flex-col justify-between p-4 sm:p-8 font-sans">
        <div className="max-w-4xl mx-auto w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="MK" className="w-10 h-10 rounded-full bg-white p-0.5 object-contain" />
            <div>
              <div className="font-serif text-lg font-bold tracking-wide">MK OS · ERP & WMS</div>
              <div className="text-[11px] text-[#E6C39C]">Склад Южная Корея (Кванджу) · Опт · Карго · Касса</div>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
          >
            <Store className="w-3.5 h-3.5 text-[#E6C39C]" />
            <span>На витрину</span>
          </Link>
        </div>

        <div className="max-w-4xl mx-auto w-full my-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Staff & Role Selector */}
          <div className="lg:col-span-7 space-y-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#E6C39C]">
                ШАГ 1 · ВЫБЕРИТЕ СОТРУДНИКА И РОЛЬ ДОСТУПА
              </div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold mt-1">
                Терминал склада, продаж и финансов
              </h1>
              <p className="text-xs text-white/65 mt-1">
                У каждой роли свой интерфейс и права: кладовщик работает со сканером на телефоне и не видит закупочные цены, менеджер оформляет инвойсы, директор видит весь P&L.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              {state.employees.map((emp) => {
                const rp = ROLE_PERMISSIONS[emp.role];
                const isSelected = emp.id === selectedEmp.id;
                return (
                  <div
                    key={emp.id}
                    onClick={() => {
                      setSelectedLoginEmpId(emp.id);
                      setPinInput('');
                      setPinError(false);
                    }}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#A6784D]/25 border-[#E6C39C] shadow-lg'
                        : 'bg-white/5 hover:bg-white/10 border-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm">{emp.name}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${rp.badgeColor}`}>
                          {rp.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-white/65 mt-0.5 line-clamp-1">{rp.description}</div>
                    </div>

                    {!state.settings.productionMode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleLoginSuccess(emp);
                        }}
                        className="shrink-0 px-3 py-1.5 rounded-xl bg-[#E6C39C] hover:bg-white text-[#161210] text-[11px] font-extrabold cursor-pointer"
                      >
                        Войти 1 кликом →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Touch 4-Digit PIN Pad */}
          <div className="lg:col-span-5 bg-[#1E1916] rounded-3xl border border-white/15 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="text-center space-y-1">
              <div className="text-xs text-[#E6C39C] font-bold">{selectedEmp.name}</div>
              <div className="text-[11px] text-white/60">
                Введите 4-значный PIN-код сотрудника
                {!state.settings.productionMode && (
                  <span className="ml-1 font-mono text-amber-300">(PIN: {selectedEmp.pin})</span>
                )}
              </div>

              <div className="flex items-center justify-center gap-3 py-3">
                {[0, 1, 2, 3].map((i) => {
                  const filled = pinInput.length > i;
                  return (
                    <div
                      key={i}
                      className={`w-11 h-12 rounded-2xl border-2 flex items-center justify-center text-lg font-extrabold transition-all ${
                        pinError
                          ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                          : filled
                          ? 'border-[#E6C39C] bg-[#A6784D]/30 text-white'
                          : 'border-white/20 bg-white/5 text-white/30'
                      }`}
                    >
                      {filled ? '•' : ''}
                    </div>
                  );
                })}
              </div>
              {pinError && <div className="text-xs text-rose-400 font-bold">Неверный PIN-код</div>}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handlePinDigit(d)}
                  className="h-13 py-3 rounded-2xl bg-white/8 hover:bg-white/15 active:scale-95 border border-white/10 text-lg font-extrabold cursor-pointer transition-all"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPinInput('')}
                className="h-13 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-xs font-bold text-white/60 cursor-pointer"
              >
                Сброс
              </button>
              <button
                type="button"
                onClick={() => handlePinDigit('0')}
                className="h-13 py-3 rounded-2xl bg-white/8 hover:bg-white/15 active:scale-95 border border-white/10 text-lg font-extrabold cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPinInput((p) => p.slice(0, -1))}
                className="h-13 py-3 rounded-2xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/80 cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto w-full text-center text-[11px] text-white/45">
          Облачная синхронизация SQLite ПК ↔ Смартфон · Полная изоляция от клиентской корзины и витрины
        </div>
      </div>
    );
  }

  /* ==========================================================================
     OPERATIONAL ACTION HANDLERS (RECEPTION, SALES, PACKING, AUDIT, PRODUCT CRUD)
     ========================================================================== */
  const handlePostReception = () => {
    const valid = recLines.filter((l) => l.qty > 0);
    if (valid.length === 0) {
      notify('Добавьте хотя бы 1 позицию в приёмку!');
      return;
    }
    const supplier = state.suppliers.find((s) => s.id === recSupplierId) || state.suppliers[0];
    const fx = recCurrency === 'USD' ? state.rates.usdKrw : 1;
    const totalQty = valid.reduce((a, l) => a + l.qty, 0);
    const goodsKrw = valid.reduce((a, l) => a + Math.round(l.qty * l.unitInputPrice * fx), 0);
    const grandTotalKrw = goodsKrw + recLogisticsKrw;
    const logPerUnit = totalQty > 0 ? Math.round(recLogisticsKrw / totalQty) : 0;
    const docNum = `ПР-2026-${String(state.receptions.length + 149).padStart(4, '0')}`;

    updateState(
      (prev) => {
        const nextProducts = prev.products.map((p) => {
          const line = valid.find((l) => l.productId === p.id);
          if (!line) return p;
          const unitCostWithLog = Math.round(line.unitInputPrice * fx) + logPerUnit;
          const prevVal = Math.max(0, p.stock) * p.costKrw;
          const newVal = line.qty * unitCostWithLog;
          const newStock = Math.max(0, p.stock) + line.qty;
          const weightedCost = newStock > 0 ? Math.round((prevVal + newVal) / newStock) : unitCostWithLog;
          return {
            ...p,
            stock: p.stock + line.qty,
            costKrw: weightedCost,
            expDate: line.expDate || p.expDate,
            shelfLocation: line.shelfLocation || p.shelfLocation,
          };
        });

        const isDebt = recPayAccount === 'В долг (Дебиторка)';
        const nextSuppliers = prev.suppliers.map((s) =>
          s.id === supplier.id
            ? {
                ...s,
                totalPurchasedKrw: s.totalPurchasedKrw + grandTotalKrw,
                ourDebtKrw: isDebt ? s.ourDebtKrw + grandTotalKrw : s.ourDebtKrw,
              }
            : s
        );

        const nextCash = !isDebt
          ? [
              {
                id: `tx_${Date.now()}`,
                date: todayIso(),
                type: 'out' as const,
                category: 'Оплата фабрике / поставщику' as const,
                account: recPayAccount as Exclude<PaymentAccount, 'В долг (Дебиторка)'>,
                amountKrw: grandTotalKrw,
                counterpartyName: supplier.name,
                docRef: docNum,
                createdBy: currentUser.name,
                note: `Приёмка ${recInvoiceRef}`,
              },
              ...prev.cashTransactions,
            ]
          : prev.cashTransactions;

        const doc = {
          id: `r_${Date.now()}`,
          docNumber: docNum,
          date: todayIso(),
          supplierId: supplier.id,
          supplierName: supplier.name,
          invoiceRef: recInvoiceRef,
          warehouse: 'Кванджу · Основной склад',
          currency: recCurrency,
          fxRate: fx,
          logisticsKrw: recLogisticsKrw,
          totalKrw: grandTotalKrw,
          paidToSupplierKrw: isDebt ? 0 : grandTotalKrw,
          paymentAccount: recPayAccount,
          status: 'posted' as const,
          createdBy: currentUser.name,
          note: recNote,
          lines: valid.map((l) => {
            const p = prev.products.find((x) => x.id === l.productId);
            return {
              productId: l.productId,
              sku: p?.sku || '',
              title: p?.title || '',
              qty: l.qty,
              costKrw: Math.round(l.unitInputPrice * fx) + logPerUnit,
              prevCostKrw: p?.costKrw || 0,
              expDate: l.expDate,
              batchCode: `KR-${todayIso().slice(5)}`,
              shelfLocation: l.shelfLocation,
            };
          }),
        };

        return {
          ...prev,
          products: nextProducts,
          suppliers: nextSuppliers,
          cashTransactions: nextCash,
          receptions: [doc, ...prev.receptions],
        };
      },
      `Проведена приёмка ${docNum}`,
      `${supplier.name} · +${totalQty} ед. на сумму ${fmtKrw(grandTotalKrw)}`
    );
    setRecNote('');
    notify(`Приёмка ${docNum} проведена! Остатки и себестоимость пересчитаны.`);
  };

  const handleCancelReception = (recId: string) => {
    const target = state.receptions.find((r) => r.id === recId);
    if (!target || target.status === 'cancelled') return;
    updateState(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          const l = target.lines.find((x) => x.productId === p.id);
          return l ? { ...p, stock: Math.max(0, p.stock - l.qty), costKrw: l.prevCostKrw || p.costKrw } : p;
        }),
        receptions: prev.receptions.map((r) => (r.id === recId ? { ...r, status: 'cancelled' } : r)),
      }),
      `Сторно приёмки ${target.docNumber}`,
      'Остатки возвращены к прежнему значению'
    );
    notify(`Накладная ${target.docNumber} отменена (сторно).`);
  };

  // Computed Draft Sale Totals
  const saleDraftCalc = useMemo(() => {
    let subtotalKrw = 0;
    let costTotalKrw = 0;
    let netGrams = 0;
    const enriched = saleLines.map((l) => {
      const p = state.products.find((x) => x.id === l.productId) || state.products[0];
      const tierPrice =
        saleTier === 'wholesale'
          ? p.wholesaleKrw
          : saleTier === 'small_wholesale'
          ? p.smallWholesaleKrw
          : p.retailKrw;
      const unitPrice = l.isGiftSample ? 0 : l.customPriceKrw ?? tierPrice;
      const lineTotal = l.qty * unitPrice;
      subtotalKrw += lineTotal;
      costTotalKrw += l.qty * p.costKrw;
      netGrams += l.qty * p.weightGrams;
      return { ...l, product: p, unitPriceKrw: unitPrice, lineTotal };
    });
    const totalKrw = Math.max(0, subtotalKrw - saleDiscountKrw);
    const grossWeightKg = Math.round(((netGrams * 1.08) / 1000) * 100) / 100;
    const boxesCount = Math.max(1, Math.ceil(grossWeightKg / 15));
    const cargoEstUsd = Math.round(grossWeightKg * state.rates.cargoUsdPerKg * 10) / 10;
    return { enriched, subtotalKrw, totalKrw, costTotalKrw, grossWeightKg, boxesCount, cargoEstUsd };
  }, [saleLines, saleTier, saleDiscountKrw, state.products, state.rates.cargoUsdPerKg]);

  const handlePostSale = () => {
    const valid = saleDraftCalc.enriched.filter((l) => l.qty > 0);
    if (valid.length === 0) {
      notify('Добавьте товары в реализацию!');
      return;
    }
    const client = state.counterparties.find((c) => c.id === saleClientId) || state.counterparties[0];
    const isCredit = salePayAccount === 'В долг (Дебиторка)';
    const paidNow = isCredit
      ? 0
      : salePaidInput === 'auto'
      ? saleDraftCalc.totalKrw
      : Math.max(0, Math.min(saleDraftCalc.totalKrw, salePaidInput));
    const debtAdded = Math.max(0, saleDraftCalc.totalKrw - paidNow);
    const docNum = `РЛ-2026-${String(state.sales.length + 894).padStart(4, '0')}`;

    const newSaleDoc: ErpSaleDoc = {
      id: `s_${Date.now()}`,
      docNumber: docNum,
      date: todayIso(),
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      clientCity: `${client.city}, ${client.country}`,
      channel: saleChannel,
      priceTier: saleTier,
      discountKrw: saleDiscountKrw,
      totalKrw: saleDraftCalc.totalKrw,
      costTotalKrw: saleDraftCalc.costTotalKrw,
      paidKrw: paidNow,
      paymentAccount: salePayAccount,
      grossWeightKg: saleDraftCalc.grossWeightKg,
      boxesCount: saleDraftCalc.boxesCount,
      cargoCarrier: saleCarrier,
      trackingCode: '',
      fulfillmentStatus: saleChannel === 'Склад Кванджу' ? 'delivered' : 'new',
      packerId: salePackerId,
      managerId: currentUser.role === 'sales' ? currentUser.id : 'e1',
      status: 'posted',
      note: saleNote,
      lines: valid.map((l) => ({
        productId: l.product.id,
        sku: l.product.sku,
        title: l.isGiftSample ? `${l.product.title} (Подарок)` : l.product.title,
        qty: l.qty,
        unitPriceKrw: l.unitPriceKrw,
        unitCostKrw: l.product.costKrw,
        weightGrams: l.product.weightGrams,
        isGiftSample: l.isGiftSample,
      })),
    };

    updateState(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) => {
          const soldQty = valid.filter((x) => x.product.id === p.id).reduce((a, x) => a + x.qty, 0);
          return soldQty > 0 ? { ...p, stock: Math.max(0, p.stock - soldQty) } : p;
        }),
        counterparties: prev.counterparties.map((c) =>
          c.id === client.id
            ? {
                ...c,
                totalOrdersKrw: c.totalOrdersKrw + saleDraftCalc.totalKrw,
                debtKrw: c.debtKrw + debtAdded,
              }
            : c
        ),
        cashTransactions:
          paidNow > 0 && salePayAccount !== 'В долг (Дебиторка)'
            ? [
                {
                  id: `tx_${Date.now()}`,
                  date: todayIso(),
                  type: 'in',
                  category: 'Оплата заказа',
                  account: salePayAccount,
                  amountKrw: paidNow,
                  counterpartyName: client.name,
                  docRef: docNum,
                  createdBy: currentUser.name,
                  note: `${saleChannel} · ${saleCarrier}`,
                },
                ...prev.cashTransactions,
              ]
            : prev.cashTransactions,
        sales: [newSaleDoc, ...prev.sales],
      }),
      `Проведена отгрузка ${docNum}`,
      `${client.name} · ${fmtKrw(saleDraftCalc.totalKrw)} (${saleDraftCalc.boxesCount} кор.)`
    );

    setSalePaidInput('auto');
    setSaleDiscountKrw(0);
    setSaleNote('');
    setInvoiceModalSale(newSaleDoc);
    notify(`Заказ ${docNum} проведён и отправлен в очередь сборки на склад!`);
  };

  const handleSaveProductModal = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProduct) return;
    updateState(
      (prev) => {
        const exists = prev.products.some((p) => p.id === editingProduct.id);
        return {
          ...prev,
          products: exists
            ? prev.products.map((p) => (p.id === editingProduct.id ? editingProduct : p))
            : [editingProduct, ...prev.products],
        };
      },
      isCreatingProduct ? 'Создана новая карточка товара' : 'Обновлена карточка товара',
      `${editingProduct.title} (${editingProduct.sku})`
    );
    setEditingProduct(null);
    setIsCreatingProduct(false);
    notify('Карточка товара сохранена!');
  };

  const handleApplyShelfRevision = () => {
    const changed = state.products.filter(
      (p) => auditCounts[p.id] !== undefined && auditCounts[p.id] !== p.stock
    );
    if (changed.length === 0) {
      notify('Расхождений План/Факт не обнаружено — остатки 100% совпадают!');
      return;
    }

    updateState(
      (prev) => {
        const newWriteOffs = changed.map((p, idx) => {
          const fact = auditCounts[p.id];
          return {
            id: `w_${Date.now()}_${idx}`,
            docNumber: `ИНВ-${String(prev.writeOffs.length + idx + 51).padStart(3, '0')}`,
            date: todayIso(),
            productId: p.id,
            sku: p.sku,
            title: p.title,
            reason: 'Ревизия склада (сверка План/Факт)' as WriteOffReason,
            planStock: p.stock,
            factStock: fact,
            deltaQty: fact - p.stock,
            costPerUnitKrw: p.costKrw,
            responsible: currentUser.name,
            note: `ТСД-ревизия ячейки ${p.shelfLocation}`,
          };
        });
        return {
          ...prev,
          products: prev.products.map((p) =>
            auditCounts[p.id] !== undefined ? { ...p, stock: Math.max(0, auditCounts[p.id]) } : p
          ),
          writeOffs: [...newWriteOffs, ...prev.writeOffs],
        };
      },
      `Утверждена ревизия склада (${changed.length} поз.)`,
      `Провёл: ${currentUser.name}`
    );
    setAuditCounts({});
    notify(`Ревизия проведена! Выровнено позиций: ${changed.length}.`);
  };

  // Primary 4 Mobile Bottom Tabs + "More" button
  const mobilePrimaryTabs = navItems.slice(0, 4);

  return (
    <div className="min-h-[100dvh] bg-[#F6F2EC] text-[#161210] flex flex-col lg:flex-row font-sans pb-16 lg:pb-0">
      {/* ====================================================================
          DESKTOP SIDEBAR (lg+)
         ==================================================================== */}
      <aside className="hidden lg:flex w-64 bg-[#161210] text-[#FAF7F2] shrink-0 flex-col justify-between p-4 sticky top-0 h-screen overflow-y-auto">
        <div className="space-y-4">
          <div className="flex items-center gap-3 px-1">
            <img src="/logo.png" alt="MK" className="w-10 h-10 rounded-full bg-white p-0.5 object-contain shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-serif font-bold text-base tracking-wide text-white">MK ERP</span>
                <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-[#A6784D]/30 text-[#E6C39C] border border-[#A6784D]/50">
                  PRO
                </span>
              </div>
              <p className="text-[11px] text-white/55 truncate">Склад Кванджу · WMS · CRM</p>
            </div>
          </div>

          {/* Active Role Card */}
          <div className="bg-white/6 rounded-2xl p-3 border border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{currentUser.name}</div>
                <div className="text-[10px] text-[#E6C39C] truncate">{ROLE_PERMISSIONS[currentUser.role].label}</div>
              </div>
              <button
                type="button"
                onClick={handleLogoutRole}
                title="Сменить сотрудника / Блокировка PIN"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 cursor-pointer shrink-0"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex items-center justify-between text-[10px] pt-1 border-t border-white/10">
              <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                <Cloud className="w-3 h-3" />
                {cloudStatus === 'live' ? 'SQLite Live Sync' : 'Автономный кэш'}
              </span>
              <button
                type="button"
                onClick={() => setScannerContext('stock')}
                className="text-[#E6C39C] hover:underline font-bold cursor-pointer flex items-center gap-1"
              >
                <Camera className="w-3 h-3" />
                <span>Сканер</span>
              </button>
            </div>
          </div>

          {/* Nav Links */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#A6784D] text-white shadow-sm'
                      : 'text-white/75 hover:text-white hover:bg-white/6'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        active ? 'bg-black/25 text-white' : 'bg-white/10 text-white/75'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-white/60">
          <Link to="/" className="hover:text-white flex items-center gap-1.5">
            <Store className="w-3.5 h-3.5 text-[#E6C39C]" />
            <span>Магазин</span>
          </Link>
          <Link to="/admin" className="hover:text-white">
            Админка →
          </Link>
        </div>
      </aside>

      {/* ====================================================================
          MOBILE TOP HEADER (< lg)
         ==================================================================== */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#161210] text-white px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <img src="/logo.png" alt="MK" className="w-8 h-8 rounded-full bg-white p-0.5 object-contain shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-xs truncate">{currentUser.name}</span>
              <span className="px-1.5 py-0.5 rounded bg-[#A6784D]/35 text-[#E6C39C] text-[9px] font-bold">
                {ROLE_PERMISSIONS[currentUser.role].shortLabel}
              </span>
            </div>
            <div className="text-[10px] text-emerald-400 flex items-center gap-1">
              <span>● {cloudStatus === 'live' ? 'SQLite Live' : 'Local Sync'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setScannerContext(
                activeModule === 'reception'
                  ? 'reception'
                  : activeModule === 'sales'
                  ? 'sales'
                  : activeModule === 'writeoffs'
                  ? 'audit'
                  : 'stock'
              )
            }
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#A6784D] text-white text-xs font-extrabold cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Сканер</span>
          </button>
          <button
            type="button"
            onClick={handleLogoutRole}
            className="p-2 rounded-xl bg-white/10 text-white/85 cursor-pointer"
            title="Сменить роль"
          >
            <Lock className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* ====================================================================
          MAIN WORKSPACE PANE
         ==================================================================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Sub-Header */}
        <div className="hidden lg:flex bg-white border-b border-[#E6DDD3] px-7 py-3.5 items-center justify-between gap-4 sticky top-0 z-20">
          <div>
            <h1 className="text-lg font-extrabold text-[#161210]">
              {navItems.find((n) => n.id === activeModule)?.label || 'MK ERP Pro'}
            </h1>
            <p className="text-xs text-[#6E6259]">
              Курсы: 1 $ = {state.rates.usdKrw} ₩ · Карго: ${state.rates.cargoUsdPerKg}/кг · Склад Кванджу
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                setScannerContext(
                  activeModule === 'reception'
                    ? 'reception'
                    : activeModule === 'sales'
                    ? 'sales'
                    : activeModule === 'writeoffs'
                    ? 'audit'
                    : 'stock'
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE8DF] border border-[#D8CBBF] text-xs font-bold cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-[#A6784D]" />
              <span>ТСД Сканер штрихкода</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportErpExcel(
                  perms.canExportFullExcel ? 'full' : 'wholesale',
                  state,
                  undefined,
                  !perms.canSeeCostAndProfit
                );
                notify('Книга Excel (.xlsx) с живыми формулами скачана!');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#161210] hover:bg-[#2B231F] text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#E6C39C]" />
              <span>{perms.canExportFullExcel ? 'Полный пакет .xlsx (6 листов)' : 'Оптовый прайс .xlsx'}</span>
            </button>
          </div>
        </div>

        <main className="p-3.5 sm:p-6 lg:p-7 space-y-5 max-w-[1440px] w-full mx-auto">
          {/* ================================================================
              1. EXECUTIVE DASHBOARD & ANALYTICS
             ================================================================ */}
          {activeModule === 'dashboard' && perms.canSeeCostAndProfit && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
                  <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Себестоимость склада</div>
                  <div className="text-lg sm:text-2xl font-extrabold font-mono mt-1">{fmtKrw(kpis.stockCostKrw)}</div>
                  <div className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                    В рознице: {fmtKrw(kpis.stockRetailKrw)} ({kpis.totalUnits} ед.)
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
                  <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Выручка и Чистая прибыль</div>
                  <div className="text-lg sm:text-2xl font-extrabold font-mono mt-1">{fmtKrw(kpis.revenueKrw)}</div>
                  <div className="text-[11px] text-emerald-700 font-bold mt-0.5">
                    Чистая маржа: +{fmtKrw(kpis.profitKrw)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
                  <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Денег в Кассе и Банках</div>
                  <div className="text-lg sm:text-2xl font-extrabold font-mono mt-1">
                    {fmtKrw(kpis.cashBalanceKrw)}
                  </div>
                  <div className="text-[11px] text-[#5E534B] mt-0.5">
                    ≈ {fmtUsd(kpis.cashBalanceKrw, state.rates.usdKrw)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
                  <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Сигналы склада</div>
                  <div className="text-lg sm:text-2xl font-extrabold text-amber-700 mt-1">
                    {kpis.packingQueueCount} на сборке
                  </div>
                  <div className="text-[11px] text-rose-700 font-semibold mt-0.5">
                    Мало: {kpis.lowStockCount} · EXP &lt;5 мес: {kpis.expSoonCount}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Channel Breakdown Visual Bars */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6DDD3] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm">Выручка по каналам продаж (WhatsApp / TG / IG / Склад)</h3>
                    <span className="text-[11px] text-[#8C7F75]">В реальном времени</span>
                  </div>
                  {(['WhatsApp', 'Telegram', 'Instagram', 'Склад Кванджу'] as const).map((ch) => {
                    const chSum = state.sales
                      .filter((s) => s.status !== 'cancelled' && s.channel === ch)
                      .reduce((a, s) => a + s.totalKrw, 0);
                    const pct = kpis.revenueKrw > 0 ? Math.round((chSum / kpis.revenueKrw) * 100) : 0;
                    return (
                      <div key={ch} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold">{ch}</span>
                          <span className="font-mono font-bold">
                            {fmtKrw(chSum)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#FAF7F2] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#A6784D]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Audit Feed */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6DDD3] p-5 space-y-3">
                  <h3 className="font-bold text-sm">Журнал действий сотрудников (Audit Log)</h3>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {state.auditLog.slice(0, 12).map((log) => (
                      <div key={log.id} className="p-2.5 rounded-xl bg-[#FAF7F2] text-xs">
                        <div className="flex items-center justify-between text-[10px] text-[#8C7F75]">
                          <span className="font-bold text-[#161210]">{log.actorName}</span>
                          <span className="font-mono">{log.timestamp}</span>
                        </div>
                        <div className="font-semibold mt-0.5">{log.action}</div>
                        {log.details && <div className="text-[11px] text-[#5E534B]">{log.details}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================
              2. WAREHOUSE STOCK, SHELF BINS & EXP BATCHES
             ================================================================ */}
          {activeModule === 'stock' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#8C7F75] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="Поиск по штрихкоду 880..., бренду, названию или ячейке A-01..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E6DDD3] text-xs outline-none focus:border-[#A6784D]"
                  />
                </div>
                {perms.canManageStockAndReception && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingProduct(true);
                      setEditingProduct({
                        id: `p_${Date.now()}`,
                        sku: `8809${String(Date.now()).slice(-9)}`,
                        title: '',
                        brand: 'The History of Whoo',
                        category: 'Наборы',
                        shelfLocation: 'A-05',
                        unit: 'шт',
                        weightGrams: 250,
                        costKrw: 25000,
                        smallWholesaleKrw: 36000,
                        wholesaleKrw: 33000,
                        retailKrw: 42000,
                        stock: 10,
                        minStock: 5,
                        expDate: '2028-12-31',
                        batchCode: 'NEW-26',
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#161210] text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4 text-[#E6C39C]" />
                    <span>Новый товар</span>
                  </button>
                )}
              </div>

              {/* Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {[
                  { id: 'all', label: `Все (${state.products.length})` },
                  { id: 'sets', label: 'Наборы' },
                  { id: 'low', label: `Мало на складе (${kpis.lowStockCount})` },
                  { id: 'exp', label: `Срок EXP (${kpis.expSoonCount})` },
                  { id: 'samples', label: 'Пробники и саше' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id as any)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 cursor-pointer ${
                      stockFilter === f.id
                        ? 'bg-[#161210] text-white'
                        : 'bg-white border border-[#E6DDD3] text-[#5E534B]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Mobile Stock Cards (< md) */}
              <div className="grid grid-cols-1 gap-2.5 md:hidden">
                {filteredProducts.slice(0, 60).map((p) => {
                  const dLeft = daysUntil(p.expDate);
                  return (
                    <div key={p.id} className="bg-white rounded-2xl border border-[#E6DDD3] p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded bg-[#161210] text-[#E6C39C] font-mono text-[10px] font-bold">
                              Ячейка {p.shelfLocation}
                            </span>
                            <span className="font-mono text-[11px] text-[#8C7F75]">{p.sku}</span>
                          </div>
                          <div className="font-bold text-sm mt-1 leading-snug">{p.title}</div>
                          <div className="text-[11px] text-[#5E534B]">
                            {p.brand} · EXP {p.expDate} · {p.weightGrams} г
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div
                            className={`px-2.5 py-1 rounded-xl text-xs font-extrabold ${
                              p.stock <= p.minStock
                                ? 'bg-rose-100 text-rose-800'
                                : dLeft < 150
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {p.stock} {p.unit}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#EFE8DF] text-xs">
                        <div className="space-x-3">
                          {perms.canSeeCostAndProfit && (
                            <span className="text-[#8C7F75]">
                              Зак: <strong className="font-mono text-[#161210]">{fmtKrw(p.costKrw)}</strong>
                            </span>
                          )}
                          <span>
                            Опт: <strong className="font-mono text-emerald-800">{fmtKrw(p.wholesaleKrw)}</strong>
                          </span>
                          <span>
                            Розн: <strong className="font-mono">{fmtKrw(p.retailKrw)}</strong>
                          </span>
                        </div>
                        {perms.canManageStockAndReception && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsCreatingProduct(false);
                              setEditingProduct({ ...p });
                            }}
                            className="p-1.5 rounded-lg bg-[#FAF7F2] border border-[#E6DDD3] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop High-Density Table (md+) */}
              <div className="hidden md:block bg-white rounded-2xl border border-[#E6DDD3] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF7F2] border-b border-[#E6DDD3] text-[10px] uppercase tracking-wider text-[#8C7F75]">
                      <th className="py-3 px-3">Ячейка</th>
                      <th className="py-3 px-3">Штрихкод</th>
                      <th className="py-3 px-3">Товар и Бренд</th>
                      <th className="py-3 px-3">EXP / Вес</th>
                      {perms.canSeeCostAndProfit && <th className="py-3 px-3">Закупка ₩</th>}
                      <th className="py-3 px-3">Опт ₩</th>
                      <th className="py-3 px-3">Розница ₩</th>
                      <th className="py-3 px-3">Остаток</th>
                      {perms.canManageStockAndReception && <th className="py-3 px-3"></th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE8DF]">
                    {filteredProducts.slice(0, 100).map((p) => (
                      <tr key={p.id} className="hover:bg-[#FAF7F2]/60">
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-[#161210] text-[#E6C39C] font-mono text-[11px] font-bold">
                            {p.shelfLocation}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#5E534B]">{p.sku}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-[#161210]">{p.title}</div>
                          <div className="text-[11px] text-[#8C7F75]">
                            {p.brand} · {p.category}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          <div className={daysUntil(p.expDate) < 150 ? 'text-rose-700 font-bold' : ''}>
                            {p.expDate}
                          </div>
                          <div className="text-[#8C7F75]">{p.weightGrams} г</div>
                        </td>
                        {perms.canSeeCostAndProfit && (
                          <td className="py-2.5 px-3 font-mono text-[#5E534B]">{fmtKrw(p.costKrw)}</td>
                        )}
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">
                          {fmtKrw(p.wholesaleKrw)}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold">{fmtKrw(p.retailKrw)}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                              p.stock <= p.minStock
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {p.stock} {p.unit}
                          </span>
                        </td>
                        {perms.canManageStockAndReception && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setIsCreatingProduct(false);
                                setEditingProduct({ ...p });
                              }}
                              className="p-1.5 rounded-lg hover:bg-[#EFE8DF] text-[#5E534B] cursor-pointer"
                              title="Редактировать карточку"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================================================================
              3. STOCK RECEPTION (ПРИЁМКА ТОВАРОВ С ФАБРИК)
             ================================================================ */}
          {activeModule === 'reception' && perms.canManageStockAndReception && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base">Новая приходная накладная на склад Кванджу</h3>
                    <p className="text-xs text-[#6E6259]">
                      Наведите камеру смартфона на коробки («Сканер +1») или добавьте строки вручную
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerContext('reception')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A6784D] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Сканировать коробки (+1)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Поставщик</label>
                    <select
                      value={recSupplierId}
                      onChange={(e) => setRecSupplierId(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                    >
                      {state.suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Входящий инвойс №</label>
                    <input
                      type="text"
                      value={recInvoiceRef}
                      onChange={(e) => setRecInvoiceRef(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Валюта накладной</label>
                    <select
                      value={recCurrency}
                      onChange={(e) => setRecCurrency(e.target.value as 'KRW' | 'USD')}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-bold"
                    >
                      <option value="KRW">₩ KRW (Корейская вона)</option>
                      <option value="USD">$ USD (курс {state.rates.usdKrw} ₩)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Доставка по Корее (₩)</label>
                    <input
                      type="number"
                      step={5000}
                      value={recLogisticsKrw}
                      onChange={(e) => setRecLogisticsKrw(Number(e.target.value) || 0)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Оплата поставщику</label>
                    <select
                      value={recPayAccount}
                      onChange={(e) => setRecPayAccount(e.target.value as PaymentAccount)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                    >
                      <option value="Hana Bank (KRW)">Hana Bank (KRW)</option>
                      <option value="Наличные Кванджу (₩)">Наличные Кванджу (₩)</option>
                      <option value="USDT (TRC20)">USDT (TRC20)</option>
                      <option value="В долг (Дебиторка)">В долг (Отсрочка фабрики)</option>
                    </select>
                  </div>
                </div>

                {/* Reception Lines (Mobile-Friendly Stack) */}
                <div className="space-y-2">
                  {recLines.map((line, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-[#FAF7F2] p-3 rounded-xl border border-[#EFE8DF] items-center text-xs"
                    >
                      <div className="sm:col-span-5">
                        <select
                          value={line.productId}
                          onChange={(e) => {
                            const p = state.products.find((x) => x.id === e.target.value);
                            setRecLines((prev) =>
                              prev.map((l, i) =>
                                i === idx
                                  ? {
                                      ...l,
                                      productId: e.target.value,
                                      unitInputPrice: p ? p.costKrw : l.unitInputPrice,
                                      shelfLocation: p?.shelfLocation || 'A-01',
                                    }
                                  : l
                              )
                            );
                          }}
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#E6DDD3] font-semibold"
                        >
                          {state.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.shelfLocation}] {p.title} (ост: {p.stock})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-3 sm:col-span-6 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={line.qty}
                          onChange={(e) =>
                            setRecLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, qty: Number(e.target.value) || 0 } : l))
                            )
                          }
                          placeholder="Шт"
                          className="px-2.5 py-2 rounded-lg bg-white border border-[#E6DDD3] font-mono font-bold"
                        />
                        <input
                          type="number"
                          value={line.unitInputPrice}
                          onChange={(e) =>
                            setRecLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, unitInputPrice: Number(e.target.value) || 0 } : l
                              )
                            )
                          }
                          placeholder={recCurrency === 'USD' ? 'Цена $' : 'Закупка ₩'}
                          className="px-2.5 py-2 rounded-lg bg-white border border-[#E6DDD3] font-mono font-bold"
                        />
                        <input
                          type="date"
                          value={line.expDate}
                          onChange={(e) =>
                            setRecLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, expDate: e.target.value } : l))
                            )
                          }
                          className="px-2 py-2 rounded-lg bg-white border border-[#E6DDD3] font-mono text-[11px]"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setRecLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRecLines([
                        ...recLines,
                        {
                          productId: state.products[0]?.id || 'p1',
                          qty: 10,
                          unitInputPrice: state.products[0]?.costKrw || 30000,
                          expDate: '2028-11-30',
                          shelfLocation: 'A-01',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#D8CBBF] text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Добавить строку</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePostReception}
                    className="px-6 py-2.5 rounded-xl bg-[#161210] hover:bg-[#2B231F] text-white text-xs font-extrabold cursor-pointer"
                  >
                    ✓ Провести приёмку и оприходовать на склад
                  </button>
                </div>
              </div>

              {/* Posted Receptions History + Storno */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-[#8C7F75]">Журнал проведённых приёмок</div>
                {state.receptions.map((r) => (
                  <div
                    key={r.id}
                    className={`bg-white rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      r.status === 'cancelled' ? 'opacity-50 border-rose-200' : 'border-[#E6DDD3]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm">{r.docNumber}</span>
                        <span className="text-[#8C7F75]">{r.date}</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E6DDD3] text-[10px] font-bold">
                          {r.status === 'cancelled' ? 'СТОРНИРОВАН' : `Принял: ${r.createdBy}`}
                        </span>
                      </div>
                      <div className="text-[#5E534B] mt-0.5">
                        {r.supplierName} · Позиций: {r.lines.length} · Счёт: {r.paymentAccount}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-extrabold text-sm">{fmtKrw(r.totalKrw)}</span>
                      {r.status === 'posted' && (
                        <button
                          type="button"
                          onClick={() => handleCancelReception(r.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold cursor-pointer"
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
          )}

          {/* ================================================================
              4. POS & WHOLESALE SALES + CARGO CALCULATOR + INVOICE
             ================================================================ */}
          {activeModule === 'sales' && perms.canCreateSales && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-base">Оформление отгрузки (Опт / Розница / Карго)</h3>
                    <p className="text-xs text-[#6E6259]">
                      Автоматический расчёт веса брутто, коробок карго, кассы и чека для WhatsApp/Telegram
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerContext('sales')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A6784D] text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Пикнуть товар в чек (+1)</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Клиент (CRM)</label>
                    <select
                      value={saleClientId}
                      onChange={(e) => setSaleClientId(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-bold"
                    >
                      {state.counterparties.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.city})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Колонка цен</label>
                    <select
                      value={saleTier}
                      onChange={(e) => setSaleTier(e.target.value as any)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-bold"
                    >
                      <option value="wholesale">Крупный опт (₩)</option>
                      <option value="small_wholesale">Мелкий опт (₩)</option>
                      <option value="retail">Розничная цена (₩)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Линия карго / Доставка</label>
                    <select
                      value={saleCarrier}
                      onChange={(e) => setSaleCarrier(e.target.value as CargoCarrier)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                    >
                      <option value="MK Air Cargo (ICN → Алматы)">MK Air Cargo (ICN → Алматы)</option>
                      <option value="MK Air Cargo (ICN → Ташкент)">MK Air Cargo (ICN → Ташкент)</option>
                      <option value="MK Air Cargo (ICN → Москва)">MK Air Cargo (ICN → Москва)</option>
                      <option value="CJ Logistics (По Корее)">CJ Logistics (По Корее)</option>
                      <option value="Самовывоз (Склад Кванджу)">Самовывоз (Склад Кванджу)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Канал и Счёт оплаты</label>
                    <div className="grid grid-cols-2 gap-1.5 mt-1">
                      <select
                        value={saleChannel}
                        onChange={(e) => setSaleChannel(e.target.value as any)}
                        className="px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                      >
                        <option value="WhatsApp">WhatsApp</option>
                        <option value="Telegram">Telegram</option>
                        <option value="Instagram">Instagram</option>
                        <option value="Склад Кванджу">Склад</option>
                      </select>
                      <select
                        value={salePayAccount}
                        onChange={(e) => setSalePayAccount(e.target.value as PaymentAccount)}
                        className="px-2 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                      >
                        <option value="USDT (TRC20)">USDT</option>
                        <option value="Hana Bank (KRW)">Hana KRW</option>
                        <option value="Перевод РФ / КЗ / УЗ">Перевод СНГ</option>
                        <option value="Наличные Кванджу (₩)">Наличные ₩</option>
                        <option value="В долг (Дебиторка)">В долг</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Order Lines */}
                <div className="space-y-2">
                  {saleDraftCalc.enriched.map((line, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-[#FAF7F2] p-3 rounded-xl border border-[#EFE8DF] items-center text-xs"
                    >
                      <div className="sm:col-span-6">
                        <select
                          value={line.productId}
                          onChange={(e) =>
                            setSaleLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, productId: e.target.value, customPriceKrw: undefined } : l
                              )
                            )
                          }
                          className="w-full px-2.5 py-2 rounded-lg bg-white border border-[#E6DDD3] font-semibold"
                        >
                          {state.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.title} — Ост: {p.stock} шт
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-3 sm:col-span-5 gap-2 items-center">
                        <input
                          type="number"
                          min={1}
                          value={line.qty}
                          onChange={(e) =>
                            setSaleLines((prev) =>
                              prev.map((l, i) => (i === idx ? { ...l, qty: Number(e.target.value) || 0 } : l))
                            )
                          }
                          className="px-2.5 py-2 rounded-lg bg-white border border-[#E6DDD3] font-mono font-bold"
                        />
                        <input
                          type="number"
                          step={500}
                          disabled={line.isGiftSample}
                          value={line.unitPriceKrw}
                          onChange={(e) =>
                            setSaleLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, customPriceKrw: Number(e.target.value) || 0 } : l
                              )
                            )
                          }
                          className="px-2.5 py-2 rounded-lg bg-white border border-[#E6DDD3] font-mono font-bold"
                        />
                        <div className="text-right font-mono font-extrabold">
                          {line.isGiftSample ? '0 ₩ (Бонус)' : fmtKrw(line.lineTotal)}
                        </div>
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setSaleLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSaleLines([...saleLines, { productId: state.products[0]?.id || 'p1', qty: 1 }])
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#D8CBBF] text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Товар</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const sample = state.products.find((p) => p.isSample) || state.products[0];
                        if (sample) {
                          setSaleLines([...saleLines, { productId: sample.id, qty: 3, isGiftSample: true }]);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>+ Пробники в подарок (0 ₩)</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#8C7F75]">Внесено сейчас (₩):</span>
                    <input
                      type="number"
                      step={10000}
                      value={salePaidInput === 'auto' ? saleDraftCalc.totalKrw : salePaidInput}
                      onChange={(e) => setSalePaidInput(Number(e.target.value) || 0)}
                      className="w-32 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#D8CBBF] font-mono font-bold"
                    />
                  </div>
                </div>

                {/* Dark Obsidian Cargo & Checkout Summary Bar */}
                <div className="bg-[#161210] text-white rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 text-xs">
                    <div className="text-[#E6C39C] font-bold">
                      📦 Карго: ~{saleDraftCalc.grossWeightKg} кг брутто · {saleDraftCalc.boxesCount} кор. (~$
                      {saleDraftCalc.cargoEstUsd})
                    </div>
                    {perms.canSeeCostAndProfit && (
                      <div className="text-emerald-400">
                        Чистая маржа сделки: +{fmtKrw(saleDraftCalc.totalKrw - saleDraftCalc.costTotalKrw)}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-right">
                      <div className="text-[10px] text-white/60 uppercase">К оплате за товар</div>
                      <div className="text-lg font-extrabold font-mono">
                        {fmtKrw(saleDraftCalc.totalKrw)}{' '}
                        <span className="text-[#E6C39C] text-sm">
                          ({fmtUsd(saleDraftCalc.totalKrw, state.rates.usdKrw)})
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handlePostSale}
                      className="px-5 py-3 rounded-xl bg-[#A6784D] hover:bg-[#91663E] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Провести + Открыть чек WhatsApp
                    </button>
                  </div>
                </div>
              </div>

              {/* Sales History */}
              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase text-[#8C7F75]">Проведённые заказы и инвойсы</div>
                {state.sales.map((s) => {
                  const st = STATUS_BADGE[s.fulfillmentStatus];
                  const debt = Math.max(0, s.totalKrw - s.paidKrw);
                  return (
                    <div
                      key={s.id}
                      className="bg-white rounded-2xl border border-[#E6DDD3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm">{s.docNumber}</span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>
                            {st.label}
                          </span>
                          {debt > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                              Долг {fmtKrw(debt)}
                            </span>
                          )}
                        </div>
                        <div className="text-[#5E534B]">
                          <strong>{s.clientName}</strong> · {s.cargoCarrier} · {s.boxesCount} кор. ({s.grossWeightKg}{' '}
                          кг)
                          {s.trackingCode ? ` · Трек: ${s.trackingCode}` : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-extrabold text-sm mr-1">{fmtKrw(s.totalKrw)}</span>
                        <button
                          type="button"
                          onClick={() => setInvoiceModalSale(s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#161210] text-white text-[11px] font-bold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#E6C39C]" />
                          <span>Чек / WA / Печать</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================================================================
              5. MOBILE WAREHOUSE PICKING & CARGO PACKING QUEUE (СБОРКА ТСД)
             ================================================================ */}
          {activeModule === 'packing' && (
            <div className="space-y-4">
              <div className="bg-[#161210] text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold">Терминал сборки и упаковки авиакарго</div>
                  <div className="text-xs text-white/70">
                    Собирайте товары по ячейкам стеллажей, указывайте точное число коробок и присваивайте карго-код
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#A6784D] text-xs font-extrabold shrink-0">
                  Активных: {kpis.packingQueueCount}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {state.sales
                  .filter((s) => s.status !== 'cancelled')
                  .map((s) => {
                    const st = STATUS_BADGE[s.fulfillmentStatus];
                    return (
                      <div key={s.id} className="bg-white rounded-2xl border border-[#E6DDD3] p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm">{s.docNumber}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${st.cls}`}>
                                {st.label}
                              </span>
                            </div>
                            <div className="text-[#5E534B] mt-0.5">
                              {s.clientName} · {s.cargoCarrier}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setInvoiceModalSale(s)}
                            className="px-2.5 py-1 rounded-lg bg-[#FAF7F2] border border-[#E6DDD3] font-semibold cursor-pointer"
                          >
                            Лист A4
                          </button>
                        </div>

                        {/* Pick List with Exact Shelf Locations */}
                        <div className="bg-[#FAF7F2] rounded-xl p-3 space-y-1.5 border border-[#EFE8DF]">
                          {s.lines.map((l, idx) => {
                            const prod = state.products.find((p) => p.id === l.productId);
                            return (
                              <div key={idx} className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex items-center gap-1.5">
                                  <span className="px-1.5 py-0.5 rounded bg-[#161210] text-[#E6C39C] font-mono text-[10px] font-bold shrink-0">
                                    {prod?.shelfLocation || 'A-01'}
                                  </span>
                                  <span className="truncate font-medium">{l.title}</span>
                                </div>
                                <span className="font-mono font-extrabold shrink-0">{l.qty} шт</span>
                              </div>
                            );
                          })}
                        </div>

                        {s.note && (
                          <div className="text-[11px] text-amber-900 bg-amber-50 px-3 py-1.5 rounded-lg border border-amber-200">
                            💬 {s.note}
                          </div>
                        )}

                        {/* Boxes & Tracking Controls */}
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Коробок карго</label>
                            <input
                              type="number"
                              min={1}
                              value={s.boxesCount}
                              onChange={(e) => {
                                const val = Math.max(1, Number(e.target.value) || 1);
                                updateState((prev) => ({
                                  ...prev,
                                  sales: prev.sales.map((x) => (x.id === s.id ? { ...x, boxesCount: val } : x)),
                                }));
                              }}
                              className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Трек / Код мешка</label>
                            <input
                              type="text"
                              placeholder="ALA-9050-MK"
                              value={s.trackingCode}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateState((prev) => ({
                                  ...prev,
                                  sales: prev.sales.map((x) => (x.id === s.id ? { ...x, trackingCode: val } : x)),
                                }));
                              }}
                              className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#E6DDD3] font-mono"
                            />
                          </div>
                        </div>

                        {/* 1-Tap Status Workflow */}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.fulfillmentStatus === 'new' && (
                            <button
                              type="button"
                              onClick={() => {
                                updateState(
                                  (prev) => ({
                                    ...prev,
                                    sales: prev.sales.map((x) =>
                                      x.id === s.id
                                        ? { ...x, fulfillmentStatus: 'packing', packerId: currentUser.id }
                                        : x
                                    ),
                                  }),
                                  `Заказ ${s.docNumber} взят на сборку`,
                                  currentUser.name
                                );
                                notify(`Вы взяли ${s.docNumber} в сборку!`);
                              }}
                              className="w-full py-2 rounded-xl bg-sky-600 text-white font-extrabold cursor-pointer"
                            >
                              Взять заказ в сборку
                            </button>
                          )}
                          {s.fulfillmentStatus === 'packing' && (
                            <button
                              type="button"
                              onClick={() => {
                                updateState(
                                  (prev) => ({
                                    ...prev,
                                    sales: prev.sales.map((x) =>
                                      x.id === s.id
                                        ? { ...x, fulfillmentStatus: 'packed', packerId: currentUser.id }
                                        : x
                                    ),
                                  }),
                                  `Упакован заказ ${s.docNumber} (${s.boxesCount} кор.)`,
                                  `Начислено в KPI упаковщика: ${currentUser.name}`
                                );
                                notify(`Заказ упакован! +${s.boxesCount} коробок зачислено в ваш KPI!`);
                              }}
                              className="w-full py-2 rounded-xl bg-emerald-600 text-white font-extrabold cursor-pointer"
                            >
                              ✓ Упаковано ({s.boxesCount} кор. → в мой KPI)
                            </button>
                          )}
                          {s.fulfillmentStatus === 'packed' && (
                            <button
                              type="button"
                              onClick={() => {
                                updateState(
                                  (prev) => ({
                                    ...prev,
                                    sales: prev.sales.map((x) =>
                                      x.id === s.id ? { ...x, fulfillmentStatus: 'shipped' } : x
                                    ),
                                  }),
                                  `Отгружено в карго: ${s.docNumber}`,
                                  s.trackingCode || s.cargoCarrier
                                );
                                notify(`${s.docNumber} передан перевозчику!`);
                              }}
                              className="w-full py-2 rounded-xl bg-[#161210] text-white font-extrabold cursor-pointer"
                            >
                              ✈️ Передано в карго / Отправлено
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* ================================================================
              6. MOBILE SHELF REVISION (ТСД) & WRITE-OFFS
             ================================================================ */}
          {activeModule === 'writeoffs' && perms.canManageWriteOffs && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWoSubTab('audit')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      woSubTab === 'audit'
                        ? 'bg-[#161210] text-white'
                        : 'bg-white border border-[#E6DDD3] text-[#5E534B]'
                    }`}
                  >
                    📱 Ревизия полок с телефона (План/Факт)
                  </button>
                  <button
                    type="button"
                    onClick={() => setWoSubTab('writeoff')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      woSubTab === 'writeoff'
                        ? 'bg-[#161210] text-white'
                        : 'bg-white border border-[#E6DDD3] text-[#5E534B]'
                    }`}
                  >
                    Акты списания ({state.writeOffs.length})
                  </button>
                </div>

                {woSubTab === 'audit' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setScannerContext('audit')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#A6784D] text-white text-xs font-extrabold cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Сканировать полку (+1)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyShelfRevision}
                      className="px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      ✓ Выровнять остатки по факту
                    </button>
                  </div>
                )}
              </div>

              {woSubTab === 'audit' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {state.products.slice(0, 40).map((p) => {
                    const fact = auditCounts[p.id] ?? p.stock;
                    const delta = fact - p.stock;
                    return (
                      <div
                        key={p.id}
                        className={`bg-white rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-xs ${
                          delta !== 0 ? 'border-amber-400 bg-amber-50/30' : 'border-[#E6DDD3]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-[#161210] text-[#E6C39C] font-mono text-[10px] font-bold">
                              {p.shelfLocation}
                            </span>
                            <span className="font-mono text-[11px] text-[#8C7F75]">{p.sku}</span>
                          </div>
                          <div className="font-bold text-sm truncate mt-0.5">{p.title}</div>
                          <div className="text-[11px] text-[#5E534B]">
                            Учёт (План): <strong>{p.stock} шт</strong>
                            {delta !== 0 && (
                              <span className={`ml-2 font-bold ${delta > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                ({delta > 0 ? `+${delta} излишек` : `${delta} недостача`})
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setAuditCounts({ ...auditCounts, [p.id]: Math.max(0, fact - 1) })}
                            className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#D8CBBF] text-base font-bold cursor-pointer"
                          >
                            −
                          </button>
                          <input
                            type="number"
                            value={fact}
                            onChange={(e) =>
                              setAuditCounts({ ...auditCounts, [p.id]: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-14 h-9 text-center rounded-xl bg-white border border-[#D8CBBF] font-mono font-extrabold text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setAuditCounts({ ...auditCounts, [p.id]: fact + 1 })}
                            className="w-9 h-9 rounded-xl bg-[#161210] text-white text-base font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <select
                      value={woProductId}
                      onChange={(e) => setWoProductId(e.target.value)}
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                    >
                      {state.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} (ост: {p.stock})
                        </option>
                      ))}
                    </select>
                    <select
                      value={woReason}
                      onChange={(e) => setWoReason(e.target.value as WriteOffReason)}
                      className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
                    >
                      <option value="Бой при карго / транспортировке">Бой при карго</option>
                      <option value="Подарок / пробники в заказ">Пробники в заказ</option>
                      <option value="Тестер / видеообзор в IG·TG">Тестер / видеообзор</option>
                      <option value="Истёк срок годности (EXP)">Истёк срок EXP</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={woQty}
                      onChange={(e) => setWoQty(Math.max(1, Number(e.target.value) || 1))}
                      className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const p = state.products.find((x) => x.id === woProductId);
                        if (!p) return;
                        const fact = Math.max(0, p.stock - woQty);
                        updateState(
                          (prev) => ({
                            ...prev,
                            products: prev.products.map((x) => (x.id === p.id ? { ...x, stock: fact } : x)),
                            writeOffs: [
                              {
                                id: `w_${Date.now()}`,
                                docNumber: `СП-2026-${String(prev.writeOffs.length + 51).padStart(3, '0')}`,
                                date: todayIso(),
                                productId: p.id,
                                sku: p.sku,
                                title: p.title,
                                reason: woReason,
                                planStock: p.stock,
                                factStock: fact,
                                deltaQty: -woQty,
                                costPerUnitKrw: p.costKrw,
                                responsible: currentUser.name,
                                note: woNote,
                              },
                              ...prev.writeOffs,
                            ],
                          }),
                          `Акт списания: ${p.title} (−${woQty} шт)`,
                          woReason
                        );
                        setWoNote('');
                        notify('Акт списания проведён!');
                      }}
                      className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Списать со склада
                    </button>
                  </div>

                  <div className="space-y-2">
                    {state.writeOffs.map((w) => (
                      <div
                        key={w.id}
                        className="bg-white rounded-2xl border border-[#E6DDD3] p-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <div className="font-bold">
                            {w.docNumber} · {w.title}
                          </div>
                          <div className="text-[#5E534B]">
                            {w.date} · {w.reason} · План {w.planStock} → Факт {w.factStock} · {w.responsible}
                          </div>
                        </div>
                        <span
                          className={`font-mono font-extrabold ${
                            w.deltaQty < 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {w.deltaQty > 0 ? `+${w.deltaQty}` : w.deltaQty} шт
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================================================================
              7–10. CRM, CASHBOX, HRM/SHIFTS & EXCEL/MIGRATION VIEWS
             ================================================================ */}
          {activeModule === 'crm' && perms.canManageCrm && (
            <ErpCrmView
              state={state}
              currentUser={currentUser}
              perms={perms}
              adminJwt={adminJwt}
              updateState={updateState}
              notify={notify}
              onResetDemo={() => setState(INITIAL_ERP_STATE)}
            />
          )}

          {activeModule === 'cashbox' && perms.canManageCashbox && (
            <ErpCashboxView
              state={state}
              currentUser={currentUser}
              perms={perms}
              adminJwt={adminJwt}
              updateState={updateState}
              notify={notify}
              onResetDemo={() => setState(INITIAL_ERP_STATE)}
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
              onResetDemo={() => setState(INITIAL_ERP_STATE)}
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
              onResetDemo={() => {
                setState(INITIAL_ERP_STATE);
                notify('Демо-данные склада Кванджу сброшены к исходным!');
              }}
            />
          )}
        </main>
      </div>

      {/* ====================================================================
          MOBILE FIXED BOTTOM NAVIGATION BAR (< lg)
         ==================================================================== */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#161210] border-t border-white/15 px-2 py-1.5 grid grid-cols-5 gap-1">
        {mobilePrimaryTabs.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveModule(item.id);
                setMobileDrawerOpen(false);
              }}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold cursor-pointer ${
                active ? 'bg-[#A6784D] text-white' : 'text-white/65'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-full px-1">{item.short}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold cursor-pointer ${
            mobileDrawerOpen ? 'bg-[#A6784D] text-white' : 'text-white/65'
          }`}
        >
          <Menu className="w-4 h-4 mb-0.5" />
          <span>Все разделы</span>
        </button>
      </nav>

      {/* Mobile All-Modules Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end">
          <div className="bg-[#161210] text-white w-full rounded-t-3xl p-5 space-y-4 border-t border-[#A6784D]/40">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">Все модули ({ROLE_PERMISSIONS[currentUser.role].label})</div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-xl bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveModule(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`p-3 rounded-2xl border text-left text-xs font-bold flex items-center gap-2.5 ${
                      activeModule === item.id
                        ? 'bg-[#A6784D] border-[#E6C39C] text-white'
                        : 'bg-white/6 border-white/10 text-white/85'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[#E6C39C]" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-white/10 flex justify-between text-xs text-white/70">
              <Link to="/" className="text-[#E6C39C] font-bold">
                ← Перейти в магазин
              </Link>
              <button type="button" onClick={handleLogoutRole} className="text-rose-300 font-bold">
                Сменить сотрудника (PIN)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          PRODUCT CREATE / EDIT MODAL
         ==================================================================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSaveProductModal}
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 space-y-3 border border-[#E6DDD3] max-h-[92dvh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {isCreatingProduct ? 'Новая карточка товара на складе' : 'Редактирование карточки'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-1.5 rounded-xl bg-[#FAF7F2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Наименование *</label>
                <input
                  type="text"
                  required
                  value={editingProduct.title}
                  onChange={(e) => setEditingProduct({ ...editingProduct, title: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-semibold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Штрихкод EAN-13 / SKU</label>
                <input
                  type="text"
                  required
                  value={editingProduct.sku}
                  onChange={(e) => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Ячейка стеллажа</label>
                <input
                  type="text"
                  value={editingProduct.shelfLocation}
                  onChange={(e) => setEditingProduct({ ...editingProduct, shelfLocation: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Бренд</label>
                <input
                  type="text"
                  value={editingProduct.brand}
                  onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3]"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Вес брутто ед. (г)</label>
                <input
                  type="number"
                  value={editingProduct.weightGrams}
                  onChange={(e) => setEditingProduct({ ...editingProduct, weightGrams: Number(e.target.value) || 200 })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono"
                />
              </div>
              {perms.canSeeCostAndProfit && (
                <div>
                  <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Закупка (₩)</label>
                  <input
                    type="number"
                    value={editingProduct.costKrw}
                    onChange={(e) => setEditingProduct({ ...editingProduct, costKrw: Number(e.target.value) || 0 })}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold"
                  />
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Крупный опт (₩)</label>
                <input
                  type="number"
                  value={editingProduct.wholesaleKrw}
                  onChange={(e) => setEditingProduct({ ...editingProduct, wholesaleKrw: Number(e.target.value) || 0 })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Розница (₩)</label>
                <input
                  type="number"
                  value={editingProduct.retailKrw}
                  onChange={(e) => setEditingProduct({ ...editingProduct, retailKrw: Number(e.target.value) || 0 })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Срок годности EXP</label>
                <input
                  type="date"
                  value={editingProduct.expDate}
                  onChange={(e) => setEditingProduct({ ...editingProduct, expDate: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono"
                />
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2 rounded-xl bg-[#FAF7F2] font-semibold cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#161210] text-white font-extrabold cursor-pointer"
              >
                Сохранить товар
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Camera / Hardware Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={scannerContext !== null}
        modeLabel={
          scannerContext === 'reception'
            ? 'Поточная приёмка (+1 шт в накладную)'
            : scannerContext === 'sales'
            ? 'Касса / Отгрузка (+1 шт в заказ)'
            : scannerContext === 'audit'
            ? 'Ревизия полки (+1 фактический остаток)'
            : 'Поиск карточки товара и ячейки'
        }
        products={state.products}
        continuous={scannerContext !== 'stock'}
        onScanCode={handleBarcodeScanned}
        onClose={() => setScannerContext(null)}
      />

      {/* Printable Invoice & WhatsApp/Telegram Share Modal */}
      <InvoiceShareModal
        sale={invoiceModalSale}
        rates={state.rates}
        settings={state.settings}
        onExportCargoXlsx={(sale) => {
          exportErpExcel('cargo', state, sale);
          notify(`Packing List ${sale.docNumber} (.xlsx) скачан!`);
        }}
        onClose={() => setInvoiceModalSale(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-50 bg-[#161210] text-[#FAF7F2] px-4 py-3 rounded-2xl shadow-2xl border border-[#A6784D]/50 flex items-center gap-2.5 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};

export default ErpBetaPage;
