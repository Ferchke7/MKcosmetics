export type ErpRole = 'owner' | 'warehouse' | 'sales' | 'accountant';

export interface RolePermissions {
  label: string;
  shortLabel: string;
  badgeColor: string;
  description: string;
  canSeeCostAndProfit: boolean;
  canManageStockAndReception: boolean;
  canPackOrders: boolean;
  canCreateSales: boolean;
  canManageWriteOffs: boolean;
  canManageCrm: boolean;
  canManageCashbox: boolean;
  canManageAllPayroll: boolean;
  canExportFullExcel: boolean;
  canManageSettingsAndStaff: boolean;
}

export const ROLE_PERMISSIONS: Record<ErpRole, RolePermissions> = {
  owner: {
    label: 'Владелец / Директор',
    shortLabel: 'Директор',
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    description: 'Полный доступ: себестоимость, P&L, касса, склад, ЗП всей команды, роли и импорт базы',
    canSeeCostAndProfit: true,
    canManageStockAndReception: true,
    canPackOrders: true,
    canCreateSales: true,
    canManageWriteOffs: true,
    canManageCrm: true,
    canManageCashbox: true,
    canManageAllPayroll: true,
    canExportFullExcel: true,
    canManageSettingsAndStaff: true,
  },
  warehouse: {
    label: 'Кладовщик / ТСД Склад',
    shortLabel: 'Кладовщик',
    badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description: 'Сканер штрихкодов, приёмка, сборка коробок карго, ревизия полок и свои смены (закупка скрыта)',
    canSeeCostAndProfit: false,
    canManageStockAndReception: true,
    canPackOrders: true,
    canCreateSales: false,
    canManageWriteOffs: true,
    canManageCrm: false,
    canManageCashbox: false,
    canManageAllPayroll: false,
    canExportFullExcel: false,
    canManageSettingsAndStaff: false,
  },
  sales: {
    label: 'Менеджер продаж (TG/WA/IG)',
    shortLabel: 'Продажи',
    badgeColor: 'bg-sky-50 text-sky-800 border-sky-200',
    description: 'POS и оптовые заказы, инвойсы в WhatsApp/Telegram, оптовый прайс .xlsx, клиенты и личный KPI',
    canSeeCostAndProfit: false,
    canManageStockAndReception: false,
    canPackOrders: false,
    canCreateSales: true,
    canManageWriteOffs: false,
    canManageCrm: true,
    canManageCashbox: false,
    canManageAllPayroll: false,
    canExportFullExcel: false,
    canManageSettingsAndStaff: false,
  },
  accountant: {
    label: 'Бухгалтер / Финансист',
    shortLabel: 'Финансы',
    badgeColor: 'bg-violet-50 text-violet-800 border-violet-200',
    description: 'Касса и банки (Hana Bank / USDT / Наличные), долги, ведомость ЗП, отчёт P&L и выгрузки Excel',
    canSeeCostAndProfit: true,
    canManageStockAndReception: false,
    canPackOrders: false,
    canCreateSales: true,
    canManageWriteOffs: false,
    canManageCrm: true,
    canManageCashbox: true,
    canManageAllPayroll: true,
    canExportFullExcel: true,
    canManageSettingsAndStaff: false,
  },
};

export type PaymentAccount =
  | 'Hana Bank (KRW)'
  | 'Наличные Кванджу (₩)'
  | 'USDT (TRC20)'
  | 'Перевод РФ / КЗ / УЗ'
  | 'В долг (Дебиторка)';

export type CargoCarrier =
  | 'MK Air Cargo (ICN → Алматы)'
  | 'MK Air Cargo (ICN → Ташкент)'
  | 'MK Air Cargo (ICN → Москва)'
  | 'CJ Logistics (По Корее)'
  | 'EMS Korea Post'
  | 'Самовывоз (Склад Кванджу)';

export type FulfillmentStatus = 'new' | 'packing' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

export interface ErpProduct {
  id: string;
  sku: string; // Korean EAN-13 barcode (880...) or internal article
  title: string;
  brand: string;
  category: string;
  warehouse: string;
  shelfLocation: string; // e.g. "A-01", "B-03"
  unit: 'шт' | 'набор' | 'уп';
  weightGrams: number;
  costKrw: number;
  smallWholesaleKrw: number;
  wholesaleKrw: number;
  retailKrw: number;
  stock: number;
  reservedQty?: number;
  minStock: number;
  expDate: string; // YYYY-MM-DD
  batchCode: string;
  country?: string;
  lastSupplier?: string;
  lastReceivedDate?: string;
  description?: string;
  photoUrl?: string;
  isSample?: boolean;
}

export type StockMovementType = 'reception' | 'sale' | 'writeoff' | 'audit' | 'storno' | 'initial';

export interface ErpStockMovement {
  id: string;
  timestamp: string; // YYYY-MM-DD HH:mm
  type: StockMovementType;
  docNumber: string;
  productId: string;
  sku: string;
  title: string;
  deltaQty: number;
  balanceAfter: number;
  unitCostKrw: number;
  unitPriceKrw?: number;
  counterparty: string;
  operator: string;
  warehouse: string;
  note?: string;
}

export interface ErpSupplier {
  id: string;
  name: string;
  contact: string;
  phone: string;
  city: string;
  ourDebtKrw: number;
  totalPurchasedKrw: number;
}

export interface ErpReceptionLine {
  productId: string;
  sku: string;
  title: string;
  qty: number;
  expectedQty?: number;
  costKrw: number;
  prevCostKrw: number;
  expDate: string;
  batchCode: string;
  shelfLocation: string;
}

export interface ErpReceptionDoc {
  id: string;
  docNumber: string;
  date: string;
  supplierId: string;
  supplierName: string;
  invoiceRef: string;
  warehouse: string;
  currency: 'KRW' | 'USD';
  fxRate: number;
  logisticsKrw: number;
  totalKrw: number;
  paidToSupplierKrw: number;
  paymentAccount: PaymentAccount;
  status: 'posted' | 'cancelled';
  createdBy: string;
  note: string;
  lines: ErpReceptionLine[];
}

export interface ErpSaleLine {
  productId: string;
  sku: string;
  title: string;
  qty: number;
  unitPriceKrw: number;
  unitCostKrw: number;
  weightGrams: number;
  isGiftSample?: boolean;
}

export interface ErpSaleDoc {
  id: string;
  docNumber: string;
  date: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientCity: string;
  channel: 'WhatsApp' | 'Telegram' | 'Instagram' | 'Склад Кванджу';
  priceTier: 'wholesale' | 'small_wholesale' | 'retail';
  discountKrw: number;
  totalKrw: number;
  costTotalKrw: number;
  paidKrw: number;
  paymentAccount: PaymentAccount;
  grossWeightKg: number;
  boxesCount: number;
  cargoCarrier: CargoCarrier;
  trackingCode: string;
  fulfillmentStatus: FulfillmentStatus;
  packerId: string;
  managerId: string;
  status: 'posted' | 'cancelled';
  note: string;
  lines: ErpSaleLine[];
}

export type WriteOffReason =
  | 'Бой при карго / транспортировке'
  | 'Подарок / пробники в заказ'
  | 'Тестер / видеообзор в IG·TG'
  | 'Истёк срок годности (EXP)'
  | 'Ревизия склада (сверка План/Факт)';

export interface ErpWriteOffDoc {
  id: string;
  docNumber: string;
  date: string;
  productId: string;
  sku: string;
  title: string;
  reason: WriteOffReason;
  planStock: number;
  factStock: number;
  deltaQty: number;
  costPerUnitKrw: number;
  responsible: string;
  note: string;
}

export interface ErpCounterparty {
  id: string;
  name: string;
  handle: string;
  phone: string;
  city: string;
  country: string;
  type: 'VIP Опт' | 'Мелкий опт' | 'Розница';
  creditLimitKrw: number;
  totalOrdersKrw: number;
  debtKrw: number;
  notes: string;
}

export interface ErpCashTx {
  id: string;
  date: string;
  type: 'in' | 'out';
  category:
    | 'Оплата заказа'
    | 'Погашение долга клиентом'
    | 'Оплата фабрике / поставщику'
    | 'Логистика и коробки карго'
    | 'Выплата ЗП / Аванс'
    | 'Аренда и хозрасходы Кванджу';
  account: Exclude<PaymentAccount, 'В долг (Дебиторка)'>;
  amountKrw: number;
  counterpartyName: string;
  docRef: string;
  createdBy: string;
  note: string;
}

export interface ErpShiftLog {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  clockIn: string;
  clockOut?: string;
  hours: number;
  status: 'active' | 'closed';
}

export interface ErpEmployee {
  id: string;
  name: string;
  role: ErpRole;
  jobTitle: string;
  department: 'Продажи' | 'Склад Кванджу' | 'Упаковка карго' | 'Управление и Финансы';
  pin: string;
  phone: string;
  bankInfo: string;
  shiftsWorked: number;
  shiftRateKrw: number;
  baseSalaryKrw: number;
  commissionPct: number;
  ratePerBoxKrw: number;
  manualBoxes: number;
  bonusKrw: number;
  advanceKrw: number;
  paidStatus: 'К выплате' | 'Частично' | 'Выплачено';
  isActive: boolean;
}

export interface ErpAuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: ErpRole;
  action: string;
  details: string;
}

export interface ErpRates {
  usdKrw: number;
  rubKrw: number;
  kztKrw: number;
  uzsPerKrw: number;
  cargoUsdPerKg: number;
}

export interface ErpSettings {
  companyName: string;
  warehouseAddress: string;
  phone: string;
  telegram: string;
  instagram: string;
  productionMode: boolean;
  cloudSyncEnabled: boolean;
  autoSyncedCatalog?: boolean;
}

export interface ErpSandboxState {
  schemaVersion: number;
  warehouses: string[];
  products: ErpProduct[];
  stockMovements: ErpStockMovement[];
  suppliers: ErpSupplier[];
  receptions: ErpReceptionDoc[];
  sales: ErpSaleDoc[];
  writeOffs: ErpWriteOffDoc[];
  counterparties: ErpCounterparty[];
  cashTransactions: ErpCashTx[];
  shifts: ErpShiftLog[];
  employees: ErpEmployee[];
  auditLog: ErpAuditEntry[];
  rates: ErpRates;
  settings: ErpSettings;
}

export const INITIAL_ERP_STATE: ErpSandboxState = {
  schemaVersion: 3,
  warehouses: ['Кванджу · Основной', 'Сеул · Транзит', 'Карантин / Брак'],
  rates: {
    usdKrw: 1380,
    rubKrw: 14.2,
    kztKrw: 2.75,
    uzsPerKrw: 9.2,
    cargoUsdPerKg: 6.5,
  },
  settings: {
    companyName: 'MK KOREA COSMETIC',
    warehouseAddress: 'Кванджу, Республика Корея (Gwangju Warehouse Hub)',
    phone: '+82 10 8390 5577',
    telegram: '@mkcosmetkor',
    instagram: '@muhabbat.kim.mk',
    productionMode: false,
    cloudSyncEnabled: true,
    autoSyncedCatalog: false,
  },
  suppliers: [
    {
      id: 'sup1',
      name: 'LG Household & Health Care (Whoo / O HUI / SU:M37)',
      contact: 'Kim Sang-Ho (B2B Export)',
      phone: '+82 2 6924 1000',
      city: 'Сеул',
      ourDebtKrw: 0,
      totalPurchasedKrw: 48500000,
    },
    {
      id: 'sup2',
      name: 'Amorepacific Official Wholesale (Sulwhasoo / HERA)',
      contact: 'Lee Ji-Eun',
      phone: '+82 2 6040 5114',
      city: 'Сеул',
      ourDebtKrw: 1400000,
      totalPurchasedKrw: 36200000,
    },
    {
      id: 'sup3',
      name: 'Derma & Aesthetic Hub Korea (Medi-Peel / Numbuzin / TTT)',
      contact: 'Park Hyun',
      phone: '+82 10 4421 8890',
      city: 'Инчхон',
      ourDebtKrw: 0,
      totalPurchasedKrw: 19400000,
    },
  ],
  products: [
    {
      id: 'p1',
      sku: '8801051942019',
      title: 'O HUI Age Recovery 3pcs Special Set',
      brand: 'O HUI',
      category: 'Наборы',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'A-01',
      unit: 'набор',
      weightGrams: 1320,
      costKrw: 48000,
      smallWholesaleKrw: 68000,
      wholesaleKrw: 64000,
      retailKrw: 75000,
      stock: 42,
      minStock: 10,
      expDate: '2028-11-30',
      batchCode: 'LG-2611A',
      country: 'Южная Корея',
      lastSupplier: 'LG Household & Health Care',
      lastReceivedDate: '2026-12-18',
    },
    {
      id: 'p2',
      sku: '8809643018128',
      title: 'TOM-TIT-TOT (TTT) S7 Repair Cream 100ml',
      brand: 'TOM-TIT-TOT',
      category: 'Крема',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'B-02',
      unit: 'шт',
      weightGrams: 260,
      costKrw: 29000,
      smallWholesaleKrw: 44000,
      wholesaleKrw: 41000,
      retailKrw: 51000,
      stock: 86,
      minStock: 15,
      expDate: '2028-08-15',
      batchCode: 'TTT-808',
      country: 'Южная Корея',
      lastSupplier: 'Derma & Aesthetic Hub Korea',
      lastReceivedDate: '2026-12-12',
    },
    {
      id: 'p3',
      sku: '8801042581094',
      title: 'Sulwhasoo Concentrated Ginseng Renewing 2pcs Set',
      brand: 'Sulwhasoo',
      category: 'Наборы',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'A-02',
      unit: 'набор',
      weightGrams: 1080,
      costKrw: 128000,
      smallWholesaleKrw: 166000,
      wholesaleKrw: 158000,
      retailKrw: 180000,
      stock: 14,
      minStock: 8,
      expDate: '2028-05-20',
      batchCode: 'AP-520G',
      country: 'Южная Корея',
      lastSupplier: 'Amorepacific Official Wholesale',
      lastReceivedDate: '2026-12-10',
    },
    {
      id: 'p4',
      sku: '8801051703115',
      title: 'The History of Whoo Cheongidan Pro-Radiance Special Set',
      brand: 'The History of Whoo',
      category: 'Наборы',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'A-03',
      unit: 'набор',
      weightGrams: 1450,
      costKrw: 84000,
      smallWholesaleKrw: 118000,
      wholesaleKrw: 112000,
      retailKrw: 130000,
      stock: 4,
      minStock: 8,
      expDate: '2027-04-10',
      batchCode: 'WH-0410',
      country: 'Южная Корея',
      lastSupplier: 'LG Household & Health Care',
      lastReceivedDate: '2026-12-18',
    },
    {
      id: 'p5',
      sku: '8801042911044',
      title: 'Sulwhasoo Perfecting Lip Oil No.01 Amber',
      brand: 'Sulwhasoo',
      category: 'Помады и Бальзамы для губ',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'C-01',
      unit: 'шт',
      weightGrams: 85,
      costKrw: 21000,
      smallWholesaleKrw: 31000,
      wholesaleKrw: 29000,
      retailKrw: 35000,
      stock: 5,
      minStock: 10,
      expDate: '2027-01-25',
      batchCode: 'AP-LIP1',
      country: 'Южная Корея',
      lastSupplier: 'Amorepacific Official Wholesale',
      lastReceivedDate: '2026-11-28',
    },
    {
      id: 'p6',
      sku: '8809643055017',
      title: 'TOM-TIT-TOT C5 Placenta Essence 145ml',
      brand: 'TOM-TIT-TOT',
      category: 'Эссенции и Эмульсии',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'B-03',
      unit: 'шт',
      weightGrams: 260,
      costKrw: 23500,
      smallWholesaleKrw: 37000,
      wholesaleKrw: 34000,
      retailKrw: 42000,
      stock: 64,
      minStock: 12,
      expDate: '2028-09-30',
      batchCode: 'TTT-930',
      country: 'Южная Корея',
      lastSupplier: 'Derma & Aesthetic Hub Korea',
      lastReceivedDate: '2026-12-14',
    },
    {
      id: 'p7',
      sku: '8801051440225',
      title: 'SU:M37 Water-Full Timeless 3pcs Special Set',
      brand: 'SU:M37',
      category: 'Наборы',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'A-04',
      unit: 'набор',
      weightGrams: 1150,
      costKrw: 52000,
      smallWholesaleKrw: 74000,
      wholesaleKrw: 69000,
      retailKrw: 82000,
      stock: 19,
      minStock: 8,
      expDate: '2028-06-18',
      batchCode: 'SM-618',
      country: 'Южная Корея',
      lastSupplier: 'LG Household & Health Care',
      lastReceivedDate: '2026-12-18',
    },
    {
      id: 'p8',
      sku: '8801042109335',
      title: 'HERA Black Cushion SPF34 PA++ (21N1 Vanilla + Refill)',
      brand: 'HERA',
      category: 'Пудры и Кушоны',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'C-04',
      unit: 'шт',
      weightGrams: 190,
      costKrw: 31000,
      smallWholesaleKrw: 44000,
      wholesaleKrw: 41000,
      retailKrw: 49000,
      stock: 37,
      minStock: 10,
      expDate: '2028-10-12',
      batchCode: 'HR-21N1',
      country: 'Южная Корея',
      lastSupplier: 'Amorepacific Official Wholesale',
      lastReceivedDate: '2026-12-09',
    },
    {
      id: 'p9',
      sku: '8809652580557',
      title: 'Numbuzin No.5 Glutathione Vitamin Mask (5ea Box)',
      brand: 'Numbuzin',
      category: 'Маски',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'D-01',
      unit: 'уп',
      weightGrams: 200,
      costKrw: 8900,
      smallWholesaleKrw: 13500,
      wholesaleKrw: 12000,
      retailKrw: 16000,
      stock: 95,
      minStock: 25,
      expDate: '2028-12-01',
      batchCode: 'NBZ-505',
      country: 'Южная Корея',
      lastSupplier: 'Derma & Aesthetic Hub Korea',
      lastReceivedDate: '2026-12-15',
    },
    {
      id: 'p10',
      sku: '8801051000993',
      title: 'Набор люкс-саше Whoo + Sulwhasoo (10 шт.)',
      brand: 'The History of Whoo',
      category: 'Пробники и миниатюры',
      warehouse: 'Кванджу · Основной',
      shelfLocation: 'S-01',
      unit: 'уп',
      weightGrams: 45,
      costKrw: 3500,
      smallWholesaleKrw: 6000,
      wholesaleKrw: 5000,
      retailKrw: 8000,
      stock: 140,
      minStock: 30,
      expDate: '2028-03-01',
      batchCode: 'SMP-01',
      country: 'Южная Корея',
      lastSupplier: 'LG Household & Health Care',
      lastReceivedDate: '2026-12-18',
      isSample: true,
    },
  ],
  stockMovements: [
    {
      id: 'mv1',
      timestamp: '2026-12-18 11:20',
      type: 'reception',
      docNumber: 'ПР-2026-0148',
      productId: 'p1',
      sku: '8801051942019',
      title: 'O HUI Age Recovery 3pcs Special Set',
      deltaQty: 30,
      balanceAfter: 54,
      unitCostKrw: 48000,
      counterparty: 'LG Household & Health Care',
      operator: 'Ким Минсу',
      warehouse: 'Кванджу · Основной',
      note: 'Инвойс LG-INV-88412',
    },
    {
      id: 'mv2',
      timestamp: '2026-12-19 14:40',
      type: 'sale',
      docNumber: 'РЛ-2026-0892',
      productId: 'p1',
      sku: '8801051942019',
      title: 'O HUI Age Recovery 3pcs Special Set',
      deltaQty: -12,
      balanceAfter: 42,
      unitCostKrw: 48000,
      unitPriceKrw: 64000,
      counterparty: 'Айгерим · Опт Алматы',
      operator: 'Алина Пак',
      warehouse: 'Кванджу · Основной',
    },
    {
      id: 'mv3',
      timestamp: '2026-12-19 16:05',
      type: 'writeoff',
      docNumber: 'СП-2026-049',
      productId: 'p5',
      sku: '8801042911044',
      title: 'Sulwhasoo Perfecting Lip Oil No.01 Amber',
      deltaQty: -1,
      balanceAfter: 5,
      unitCostKrw: 21000,
      counterparty: 'Списание (Бой)',
      operator: 'Ким Минсу',
      warehouse: 'Кванджу · Основной',
      note: 'Замята внешняя коробка',
    },
    {
      id: 'mv4',
      timestamp: '2026-12-20 10:15',
      type: 'sale',
      docNumber: 'РЛ-2026-0893',
      productId: 'p7',
      sku: '8801051440225',
      title: 'SU:M37 Water-Full Timeless 3pcs Special Set',
      deltaQty: -10,
      balanceAfter: 19,
      unitCostKrw: 52000,
      unitPriceKrw: 69000,
      counterparty: 'Дилноза · Бутик Ташкент',
      operator: 'Алина Пак',
      warehouse: 'Кванджу · Основной',
    },
  ],
  receptions: [
    {
      id: 'r1',
      docNumber: 'ПР-2026-0148',
      date: '2026-12-18',
      supplierId: 'sup1',
      supplierName: 'LG Household & Health Care (Whoo / O HUI / SU:M37)',
      invoiceRef: 'LG-INV-88412',
      warehouse: 'Кванджу · Основной',
      currency: 'KRW',
      fxRate: 1,
      logisticsKrw: 45000,
      totalKrw: 4465000,
      paidToSupplierKrw: 4465000,
      paymentAccount: 'Hana Bank (KRW)',
      status: 'posted',
      createdBy: 'Ким Минсу',
      note: 'Прямая паллета из Сеула, все голограммы проверены сканером',
      lines: [
        {
          productId: 'p1',
          sku: '8801051942019',
          title: 'O HUI Age Recovery 3pcs Special Set',
          qty: 30,
          expectedQty: 30,
          costKrw: 48000,
          prevCostKrw: 47500,
          expDate: '2028-11-30',
          batchCode: 'LG-2611A',
          shelfLocation: 'A-01',
        },
        {
          productId: 'p4',
          sku: '8801051703115',
          title: 'The History of Whoo Cheongidan Pro-Radiance Special Set',
          qty: 20,
          expectedQty: 20,
          costKrw: 84000,
          prevCostKrw: 84000,
          expDate: '2028-10-15',
          batchCode: 'WH-1015',
          shelfLocation: 'A-03',
        },
        {
          productId: 'p7',
          sku: '8801051440225',
          title: 'SU:M37 Water-Full Timeless 3pcs Special Set',
          qty: 25,
          expectedQty: 25,
          costKrw: 52000,
          prevCostKrw: 52000,
          expDate: '2028-06-18',
          batchCode: 'SM-618',
          shelfLocation: 'A-04',
        },
      ],
    },
  ],
  sales: [
    {
      id: 's0',
      docNumber: 'РЛ-2026-0889',
      date: '2026-12-15',
      clientId: 'c3',
      clientName: 'Марина · Сеть студий Москва',
      clientPhone: '+7 926 710 3911',
      clientCity: 'Москва, Россия',
      channel: 'Telegram',
      priceTier: 'wholesale',
      discountKrw: 50000,
      totalKrw: 2890000,
      costTotalKrw: 2140000,
      paidKrw: 1740000,
      paymentAccount: 'Перевод РФ / КЗ / УЗ',
      grossWeightKg: 31.4,
      boxesCount: 2,
      cargoCarrier: 'MK Air Cargo (ICN → Москва)',
      trackingCode: 'MOW-8812-MK',
      fulfillmentStatus: 'shipped',
      packerId: 'e4',
      managerId: 'e1',
      status: 'posted',
      note: 'Остаток 1 150 000 ₩ после прохождения таможни',
      lines: [
        {
          productId: 'p3',
          sku: '8801042581094',
          title: 'Sulwhasoo Concentrated Ginseng Renewing 2pcs Set',
          qty: 10,
          unitPriceKrw: 158000,
          unitCostKrw: 128000,
          weightGrams: 1080,
        },
        {
          productId: 'p2',
          sku: '8809643018128',
          title: 'TOM-TIT-TOT (TTT) S7 Repair Cream 100ml',
          qty: 20,
          unitPriceKrw: 41000,
          unitCostKrw: 29000,
          weightGrams: 260,
        },
        {
          productId: 'p6',
          sku: '8809643055017',
          title: 'TOM-TIT-TOT C5 Placenta Essence 145ml',
          qty: 15,
          unitPriceKrw: 34000,
          unitCostKrw: 23500,
          weightGrams: 260,
        },
      ],
    },
    {
      id: 's1',
      docNumber: 'РЛ-2026-0892',
      date: '2026-12-19',
      clientId: 'c1',
      clientName: 'Айгерим · Опт Алматы',
      clientPhone: '+7 701 555 8210',
      clientCity: 'Алматы, Казахстан',
      channel: 'WhatsApp',
      priceTier: 'wholesale',
      discountKrw: 0,
      totalKrw: 2331000,
      costTotalKrw: 1796500,
      paidKrw: 1800000,
      paymentAccount: 'USDT (TRC20)',
      grossWeightKg: 26.8,
      boxesCount: 2,
      cargoCarrier: 'MK Air Cargo (ICN → Алматы)',
      trackingCode: 'ALA-9042-MK',
      fulfillmentStatus: 'packed',
      packerId: 'e2',
      managerId: 'e1',
      status: 'posted',
      note: '2 усиленные коробки с уголками, вложены бонусные саше',
      lines: [
        {
          productId: 'p1',
          sku: '8801051942019',
          title: 'O HUI Age Recovery 3pcs Special Set',
          qty: 12,
          unitPriceKrw: 64000,
          unitCostKrw: 48000,
          weightGrams: 1320,
        },
        {
          productId: 'p3',
          sku: '8801042581094',
          title: 'Sulwhasoo Concentrated Ginseng Renewing 2pcs Set',
          qty: 6,
          unitPriceKrw: 158000,
          unitCostKrw: 128000,
          weightGrams: 1080,
        },
        {
          productId: 'p2',
          sku: '8809643018128',
          title: 'TOM-TIT-TOT (TTT) S7 Repair Cream 100ml',
          qty: 15,
          unitPriceKrw: 41000,
          unitCostKrw: 29000,
          weightGrams: 260,
        },
        {
          productId: 'p10',
          sku: '8801051000993',
          title: 'Набор люкс-саше Whoo + Sulwhasoo (Подарок)',
          qty: 5,
          unitPriceKrw: 0,
          unitCostKrw: 3500,
          weightGrams: 45,
          isGiftSample: true,
        },
      ],
    },
    {
      id: 's2',
      docNumber: 'РЛ-2026-0893',
      date: '2026-12-20',
      clientId: 'c2',
      clientName: 'Дилноза · Бутик Ташкент',
      clientPhone: '+998 90 912 4433',
      clientCity: 'Ташкент, Узбекистан',
      channel: 'Telegram',
      priceTier: 'wholesale',
      discountKrw: 20000,
      totalKrw: 1546000,
      costTotalKrw: 1126000,
      paidKrw: 1546000,
      paymentAccount: 'Перевод РФ / КЗ / УЗ',
      grossWeightKg: 14.2,
      boxesCount: 1,
      cargoCarrier: 'MK Air Cargo (ICN → Ташкент)',
      trackingCode: '',
      fulfillmentStatus: 'packing',
      packerId: 'e2',
      managerId: 'e1',
      status: 'posted',
      note: 'Срочная сборка на вечерний рейс Инчхон — Ташкент!',
      lines: [
        {
          productId: 'p7',
          sku: '8801051440225',
          title: 'SU:M37 Water-Full Timeless 3pcs Special Set',
          qty: 10,
          unitPriceKrw: 69000,
          unitCostKrw: 52000,
          weightGrams: 1150,
        },
        {
          productId: 'p8',
          sku: '8801042109335',
          title: 'HERA Black Cushion SPF34 PA++ (21N1 Vanilla + Refill)',
          qty: 20,
          unitPriceKrw: 41000,
          unitCostKrw: 31000,
          weightGrams: 190,
        },
        {
          productId: 'p9',
          sku: '8809652580557',
          title: 'Numbuzin No.5 Glutathione Vitamin Mask (5ea Box)',
          qty: 3,
          unitPriceKrw: 12000,
          unitCostKrw: 8900,
          weightGrams: 200,
        },
      ],
    },
  ],
  writeOffs: [
    {
      id: 'w1',
      docNumber: 'СП-2026-049',
      date: '2026-12-19',
      productId: 'p5',
      sku: '8801042911044',
      title: 'Sulwhasoo Perfecting Lip Oil No.01 Amber',
      reason: 'Бой при карго / транспортировке',
      planStock: 6,
      factStock: 5,
      deltaQty: -1,
      costPerUnitKrw: 21000,
      responsible: 'Ким Минсу',
      note: 'Замята внешняя коробка при разгрузке паллеты',
    },
    {
      id: 'w2',
      docNumber: 'СП-2026-050',
      date: '2026-12-18',
      productId: 'p10',
      sku: '8801051000993',
      title: 'Набор люкс-саше Whoo + Sulwhasoo (10 шт.)',
      reason: 'Тестер / видеообзор в IG·TG',
      planStock: 145,
      factStock: 140,
      deltaQty: -5,
      costPerUnitKrw: 3500,
      responsible: 'Мухаббат Ким',
      note: 'Распаковка и свотчи для Reels в @muhabbat.kim.mk',
    },
  ],
  counterparties: [
    {
      id: 'c1',
      name: 'Айгерим · Опт Алматы',
      handle: '@aigerim_kbeauty',
      phone: '+7 701 555 8210',
      city: 'Алматы',
      country: 'Казахстан',
      type: 'VIP Опт',
      creditLimitKrw: 3000000,
      totalOrdersKrw: 18450000,
      debtKrw: 531000,
      notes: 'Отправка каждый четверг через авиакарго Алматы',
    },
    {
      id: 'c2',
      name: 'Дилноза · Бутик Ташкент',
      handle: '@dilnoza_cosmetics_uz',
      phone: '+998 90 912 4433',
      city: 'Ташкент',
      country: 'Узбекистан',
      type: 'VIP Опт',
      creditLimitKrw: 2000000,
      totalOrdersKrw: 14120000,
      debtKrw: 0,
      notes: 'Любит линейки Whoo и SU:M37, всегда оплачивает 100%',
    },
    {
      id: 'c3',
      name: 'Марина · Сеть студий Москва',
      handle: '@marina_seoul_msk',
      phone: '+7 926 710 3911',
      city: 'Москва',
      country: 'Россия',
      type: 'VIP Опт',
      creditLimitKrw: 5000000,
      totalOrdersKrw: 24900000,
      debtKrw: 1150000,
      notes: 'Доплата после получения трек-номера карго',
    },
    {
      id: 'c4',
      name: 'Розничный клиент (Самовывоз Кванджу)',
      handle: '@mkcosmetkor',
      phone: '+82 10 0000 0000',
      city: 'Кванджу',
      country: 'Южная Корея',
      type: 'Розница',
      creditLimitKrw: 0,
      totalOrdersKrw: 4280000,
      debtKrw: 0,
      notes: 'Прямые продажи со склада и курьер CJ по Корее',
    },
  ],
  cashTransactions: [
    {
      id: 'tx0',
      date: '2026-12-15',
      type: 'in',
      category: 'Оплата заказа',
      account: 'Перевод РФ / КЗ / УЗ',
      amountKrw: 1740000,
      counterpartyName: 'Марина · Сеть студий Москва',
      docRef: 'РЛ-2026-0889',
      createdBy: 'Алина Пак',
      note: 'Предоплата за поставку Москва',
    },
    {
      id: 'tx1',
      date: '2026-12-18',
      type: 'out',
      category: 'Оплата фабрике / поставщику',
      account: 'Hana Bank (KRW)',
      amountKrw: 4465000,
      counterpartyName: 'LG Household & Health Care',
      docRef: 'ПР-2026-0148',
      createdBy: 'Мухаббат Ким',
      note: 'Оплата поставки наборов Whoo и O HUI',
    },
    {
      id: 'tx2',
      date: '2026-12-19',
      type: 'in',
      category: 'Оплата заказа',
      account: 'USDT (TRC20)',
      amountKrw: 1800000,
      counterpartyName: 'Айгерим · Опт Алматы',
      docRef: 'РЛ-2026-0892',
      createdBy: 'Алина Пак',
      note: 'Аванс по оптовому инвойсу ($1,304 USDT)',
    },
    {
      id: 'tx3',
      date: '2026-12-20',
      type: 'in',
      category: 'Оплата заказа',
      account: 'Перевод РФ / КЗ / УЗ',
      amountKrw: 1546000,
      counterpartyName: 'Дилноза · Бутик Ташкент',
      docRef: 'РЛ-2026-0893',
      createdBy: 'Алина Пак',
      note: '100% предоплата за заказ Ташкент',
    },
  ],
  shifts: [
    {
      id: 'sh1',
      employeeId: 'e2',
      employeeName: 'Ким Минсу',
      date: '2026-12-20',
      clockIn: '09:02',
      hours: 6.5,
      status: 'active',
    },
    {
      id: 'sh2',
      employeeId: 'e1',
      employeeName: 'Алина Пак',
      date: '2026-12-19',
      clockIn: '09:30',
      clockOut: '18:30',
      hours: 9,
      status: 'closed',
    },
  ],
  employees: [
    {
      id: 'e0',
      name: 'Мухаббат Ким',
      role: 'owner',
      jobTitle: 'Основатель и Генеральный директор',
      department: 'Управление и Финансы',
      pin: '0000',
      phone: '+82 10 8390 5577',
      bankInfo: 'Hana Bank · Корпоративный',
      shiftsWorked: 26,
      shiftRateKrw: 0,
      baseSalaryKrw: 0,
      commissionPct: 0,
      ratePerBoxKrw: 0,
      manualBoxes: 0,
      bonusKrw: 0,
      advanceKrw: 0,
      paidStatus: 'Выплачено',
      isActive: true,
    },
    {
      id: 'e2',
      name: 'Ким Минсу',
      role: 'warehouse',
      jobTitle: 'Старший кладовщик-комплектовщик (ТСД)',
      department: 'Склад Кванджу',
      pin: '1111',
      phone: '+82 10 5192 4401',
      bankInfo: 'KB Kookmin · **** 4821',
      shiftsWorked: 24,
      shiftRateKrw: 90000,
      baseSalaryKrw: 2160000,
      commissionPct: 0,
      ratePerBoxKrw: 5000,
      manualBoxes: 145,
      bonusKrw: 50000,
      advanceKrw: 1000000,
      paidStatus: 'К выплате',
      isActive: true,
    },
    {
      id: 'e1',
      name: 'Алина Пак',
      role: 'sales',
      jobTitle: 'Старший менеджер опта (WhatsApp / Telegram)',
      department: 'Продажи',
      pin: '2222',
      phone: '+82 10 7384 9912',
      bankInfo: 'Hana Bank · **** 9014',
      shiftsWorked: 22,
      shiftRateKrw: 0,
      baseSalaryKrw: 1800000,
      commissionPct: 2.5,
      ratePerBoxKrw: 0,
      manualBoxes: 0,
      bonusKrw: 150000,
      advanceKrw: 800000,
      paidStatus: 'К выплате',
      isActive: true,
    },
    {
      id: 'e3',
      name: 'Елена Чой',
      role: 'accountant',
      jobTitle: 'Финансист и расчётчица (Касса / Карго / ЗП)',
      department: 'Управление и Финансы',
      pin: '3333',
      phone: '+82 10 6621 3019',
      bankInfo: 'Shinhan Bank · **** 1108',
      shiftsWorked: 20,
      shiftRateKrw: 0,
      baseSalaryKrw: 2000000,
      commissionPct: 0,
      ratePerBoxKrw: 0,
      manualBoxes: 0,
      bonusKrw: 0,
      advanceKrw: 500000,
      paidStatus: 'К выплате',
      isActive: true,
    },
    {
      id: 'e4',
      name: 'Пак Чжихун',
      role: 'warehouse',
      jobTitle: 'Упаковщик авиакарго (Сменный)',
      department: 'Упаковка карго',
      pin: '4444',
      phone: '+82 10 2941 7753',
      bankInfo: 'Woori Bank · **** 7732',
      shiftsWorked: 16,
      shiftRateKrw: 80000,
      baseSalaryKrw: 1280000,
      commissionPct: 0,
      ratePerBoxKrw: 5000,
      manualBoxes: 98,
      bonusKrw: 0,
      advanceKrw: 300000,
      paidStatus: 'Выплачено',
      isActive: true,
    },
  ],
  auditLog: [
    {
      id: 'aud1',
      timestamp: '2026-12-20 09:02',
      actorName: 'Ким Минсу',
      actorRole: 'warehouse',
      action: 'Открыта смена на складе',
      details: 'Склад Кванджу · Мобильный ТСД',
    },
    {
      id: 'aud2',
      timestamp: '2026-12-20 10:15',
      actorName: 'Алина Пак',
      actorRole: 'sales',
      action: 'Проведена оптовая реализация РЛ-2026-0893',
      details: 'Дилноза · Бутик Ташкент · 1 546 000 ₩ (передано на сборку)',
    },
  ],
};

export function upgradeErpState(raw: any): ErpSandboxState {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.products)) {
    return INITIAL_ERP_STATE;
  }
  return {
    schemaVersion: 3,
    warehouses:
      Array.isArray(raw.warehouses) && raw.warehouses.length > 0
        ? raw.warehouses
        : INITIAL_ERP_STATE.warehouses,
    rates: { ...INITIAL_ERP_STATE.rates, ...(raw.rates || {}) },
    settings: { ...INITIAL_ERP_STATE.settings, ...(raw.settings || {}) },
    suppliers: Array.isArray(raw.suppliers) && raw.suppliers.length > 0 ? raw.suppliers : INITIAL_ERP_STATE.suppliers,
    products: raw.products.map((p: any, idx: number) => ({
      id: p.id || `p_${idx}`,
      sku: String(p.sku || `88000000${1000 + idx}`),
      title: String(p.title || 'Товар'),
      brand: String(p.brand || 'K-Beauty'),
      category: String(p.category || 'Каталог'),
      warehouse: String(p.warehouse || 'Кванджу · Основной'),
      shelfLocation: String(p.shelfLocation || `A-0${(idx % 9) + 1}`),
      unit: p.unit || 'шт',
      weightGrams: Number(p.weightGrams) || 220,
      costKrw: Number(p.costKrw) || 0,
      smallWholesaleKrw:
        Number(p.smallWholesaleKrw) ||
        Math.round(((Number(p.wholesaleKrw) || 0) + (Number(p.retailKrw) || 0)) / 2 / 500) * 500,
      wholesaleKrw: Number(p.wholesaleKrw) || 0,
      retailKrw: Number(p.retailKrw) || 0,
      stock: Number(p.stock) || 0,
      reservedQty: Number(p.reservedQty) || 0,
      minStock: Number(p.minStock) || 5,
      expDate: String(p.expDate || '2028-06-30'),
      batchCode: String(p.batchCode || 'KR-2026'),
      country: p.country || (String(p.sku || '').startsWith('880') ? 'Южная Корея' : undefined),
      lastSupplier: p.lastSupplier,
      lastReceivedDate: p.lastReceivedDate,
      description: p.description,
      photoUrl: p.photoUrl,
      isSample: Boolean(p.isSample),
    })),
    stockMovements: Array.isArray(raw.stockMovements) ? raw.stockMovements : INITIAL_ERP_STATE.stockMovements,
    receptions: Array.isArray(raw.receptions) ? raw.receptions : INITIAL_ERP_STATE.receptions,
    sales: Array.isArray(raw.sales) ? raw.sales : INITIAL_ERP_STATE.sales,
    writeOffs: Array.isArray(raw.writeOffs) ? raw.writeOffs : INITIAL_ERP_STATE.writeOffs,
    counterparties: Array.isArray(raw.counterparties) ? raw.counterparties : INITIAL_ERP_STATE.counterparties,
    cashTransactions: Array.isArray(raw.cashTransactions) ? raw.cashTransactions : INITIAL_ERP_STATE.cashTransactions,
    shifts: Array.isArray(raw.shifts) ? raw.shifts : INITIAL_ERP_STATE.shifts,
    employees:
      Array.isArray(raw.employees) && raw.employees.length > 0 && raw.employees[0].pin
        ? raw.employees
        : INITIAL_ERP_STATE.employees,
    auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : INITIAL_ERP_STATE.auditLog,
  };
}
