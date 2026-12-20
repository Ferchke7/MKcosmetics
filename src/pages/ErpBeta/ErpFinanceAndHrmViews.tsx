import React, { useState } from 'react';
import {
  Wallet,
  Plus,
  Download,
  RefreshCw,
  Upload,
  ShieldCheck,
  Clock,
  KeyRound,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
  Printer,
  Check,
  X,
  FileSpreadsheet,
  TrendingUp,
} from 'lucide-react';
import {
  ErpEmployee,
  ErpRole,
  ErpSandboxState,
  PaymentAccount,
  ROLE_PERMISSIONS,
  RolePermissions,
  upgradeErpState,
} from './erpSeedData';
import { exportErpExcel } from './erpExcelBuilders';
import {
  changeCloudErpKey,
  getSavedErpKey,
  importProductsFromSpreadsheetText,
  setSavedErpKey,
  syncFullStorefrontCatalogIntoErp,
} from './erpSyncService';

function fmtKrw(n: number): string {
  return `${Math.round(n).toLocaleString('ru-RU')} ₩`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface SubViewProps {
  state: ErpSandboxState;
  currentUser: ErpEmployee;
  perms: RolePermissions;
  adminJwt?: string | null;
  updateState: (updater: (prev: ErpSandboxState) => ErpSandboxState, actionLog?: string, detailsLog?: string) => void;
  notify: (msg: string) => void;
  onResetDemo: () => void;
}

const INPUT_CLS =
  'px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900';

/* ============================================================================
   CRM: CLIENTS, SUPPLIERS & DEBT SETTLEMENT
   ============================================================================ */
export const ErpCrmView: React.FC<SubViewProps> = ({ state, currentUser, updateState, notify }) => {
  const [tab, setTab] = useState<'clients' | 'suppliers'>('clients');
  const [showAddClient, setShowAddClient] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newHandle, setNewHandle] = useState('');
  const [newCity, setNewCity] = useState('Алматы');
  const [newCountry, setNewCountry] = useState('Казахстан');
  const [newType, setNewType] = useState<'VIP Опт' | 'Мелкий опт' | 'Розница'>('VIP Опт');
  const [newLimit, setNewLimit] = useState(2000000);

  const [payingClientId, setPayingClientId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState(500000);
  const [payAccount, setPayAccount] = useState<Exclude<PaymentAccount, 'В долг (Дебиторка)'>>('USDT (TRC20)');

  const totalReceivables = state.counterparties.reduce((a, c) => a + Math.max(0, c.debtKrw), 0);
  const totalSupplierDebt = state.suppliers.reduce((a, s) => a + Math.max(0, s.ourDebtKrw), 0);

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    updateState(
      (prev) => ({
        ...prev,
        counterparties: [
          {
            id: `c_${Date.now()}`,
            name: newName.trim(),
            phone: newPhone.trim() || '+7 700 000 0000',
            handle: newHandle.trim() || '@client',
            city: newCity.trim(),
            country: newCountry.trim(),
            type: newType,
            creditLimitKrw: newLimit,
            totalOrdersKrw: 0,
            debtKrw: 0,
            notes: 'Добавлен менеджером в MK ERP',
          },
          ...prev.counterparties,
        ],
      }),
      'Добавлен новый контрагент CRM',
      `${newName.trim()} (${newCity})`
    );
    setNewName('');
    setNewPhone('');
    setNewHandle('');
    setShowAddClient(false);
    notify('Клиент сохранён в базе CRM.');
  };

  const handleReceiveDebtPayment = (clientId: string) => {
    const client = state.counterparties.find((c) => c.id === clientId);
    if (!client || payAmount <= 0) return;

    updateState(
      (prev) => ({
        ...prev,
        counterparties: prev.counterparties.map((c) =>
          c.id === clientId ? { ...c, debtKrw: Math.max(0, c.debtKrw - payAmount) } : c
        ),
        cashTransactions: [
          {
            id: `tx_${Date.now()}`,
            date: todayIso(),
            type: 'in',
            category: 'Погашение долга клиентом',
            account: payAccount,
            amountKrw: payAmount,
            counterpartyName: client.name,
            docRef: 'СВЕРКА-ДОЛГ',
            createdBy: currentUser.name,
            note: `Погашение дебиторской задолженности (${payAccount})`,
          },
          ...prev.cashTransactions,
        ],
      }),
      'Принята оплата долга от клиента',
      `${client.name} · +${fmtKrw(payAmount)} на ${payAccount}`
    );
    setPayingClientId(null);
    notify(`Долг ${client.name} уменьшен на ${fmtKrw(payAmount)}, сумма зачислена в кассу.`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Клиентов в базе CRM</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {state.counterparties.length} партнёров
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Казахстан · Узбекистан · РФ · Корея</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Дебиторка (нам должны)</div>
          <div className="text-2xl font-extrabold text-rose-700 mt-1 font-mono tabular-nums">
            {fmtKrw(totalReceivables)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            ~${Math.round(totalReceivables / state.rates.usdKrw).toLocaleString('en-US')} USD
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Кредиторка (фабрикам)</div>
          <div className="text-2xl font-extrabold text-amber-700 mt-1 font-mono tabular-nums">
            {fmtKrw(totalSupplierDebt)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{state.suppliers.length} официальных поставщика</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex bg-white border border-slate-200 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setTab('clients')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'clients' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Покупатели ({state.counterparties.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
              tab === 'suppliers' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Поставщики ({state.suppliers.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportErpExcel('crm', state);
              notify('Акт сверки взаиморасчётов (.xlsx) скачан.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Акт сверки .xlsx</span>
          </button>
          {tab === 'clients' && (
            <button
              type="button"
              onClick={() => setShowAddClient(!showAddClient)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Новый клиент</span>
            </button>
          )}
        </div>
      </div>

      {showAddClient && (
        <form
          onSubmit={handleAddClient}
          className="bg-white rounded-xl border border-slate-300 p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 shadow-sm"
        >
          <input
            type="text"
            required
            placeholder="Имя / Компания *"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className={INPUT_CLS}
          />
          <input
            type="text"
            placeholder="Телефон WhatsApp"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            className={`${INPUT_CLS} font-mono`}
          />
          <input
            type="text"
            placeholder="@telegram / @insta"
            value={newHandle}
            onChange={(e) => setNewHandle(e.target.value)}
            className={INPUT_CLS}
          />
          <input
            type="text"
            placeholder="Город"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className={INPUT_CLS}
          />
          <input
            type="text"
            placeholder="Страна"
            value={newCountry}
            onChange={(e) => setNewCountry(e.target.value)}
            className={INPUT_CLS}
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as any)}
            className={`${INPUT_CLS} font-semibold`}
          >
            <option value="VIP Опт">VIP Опт</option>
            <option value="Мелкий опт">Мелкий опт</option>
            <option value="Розница">Розница</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Сохранить
          </button>
        </form>
      )}

      {tab === 'clients' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {state.counterparties.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900">{c.name}</span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700">
                      {c.type}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {c.city}, {c.country} · <span className="font-mono">{c.phone}</span> · {c.handle}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Баланс долга</div>
                  <div
                    className={`font-mono font-extrabold text-sm tabular-nums ${
                      c.debtKrw > 0 ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {c.debtKrw > 0 ? fmtKrw(c.debtKrw) : '0 ₩'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs">
                <span className="text-slate-500 tabular-nums">
                  Оборот: <strong className="font-mono text-slate-900">{fmtKrw(c.totalOrdersKrw)}</strong> · Лимит:{' '}
                  <span className="font-mono">{fmtKrw(c.creditLimitKrw)}</span>
                </span>
                {c.debtKrw > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayingClientId(payingClientId === c.id ? null : c.id);
                      setPayAmount(c.debtKrw);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Принять оплату
                  </button>
                )}
              </div>

              {payingClientId === c.id && (
                <div className="bg-slate-50 rounded-lg p-3 border border-emerald-200 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    step={10000}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                    className="w-32 px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-mono font-bold tabular-nums"
                  />
                  <select
                    value={payAccount}
                    onChange={(e) => setPayAccount(e.target.value as any)}
                    className="px-2.5 py-1.5 rounded-md bg-white border border-slate-300 text-xs font-semibold"
                  >
                    <option value="USDT (TRC20)">USDT (TRC20)</option>
                    <option value="Hana Bank (KRW)">Hana Bank (KRW)</option>
                    <option value="Перевод РФ / КЗ / УЗ">Перевод РФ / КЗ / УЗ</option>
                    <option value="Наличные Кванджу (₩)">Наличные Кванджу (₩)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleReceiveDebtPayment(c.id)}
                    className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                  >
                    Зачислить в кассу
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {state.suppliers.map((s) => (
            <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5 shadow-sm">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4 text-slate-700" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-900 leading-snug">{s.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {s.city} · {s.contact}
                  </div>
                </div>
              </div>
              <div className="text-[11px] font-mono text-slate-600">{s.phone}</div>
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 tabular-nums">Закупки: {fmtKrw(s.totalPurchasedKrw)}</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    s.ourDebtKrw > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {s.ourDebtKrw > 0 ? `Долг ${fmtKrw(s.ourDebtKrw)}` : 'Оплачено'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   CASHBOX, TREASURY & P&L BREAKDOWN
   ============================================================================ */
export const ErpCashboxView: React.FC<SubViewProps> = ({ state, currentUser, perms, updateState, notify }) => {
  const [txType, setTxType] = useState<'in' | 'out'>('out');
  const [txCategory, setTxCategory] = useState<ErpSandboxState['cashTransactions'][0]['category']>(
    'Аренда и хозрасходы Кванджу'
  );
  const [txAccount, setTxAccount] = useState<Exclude<PaymentAccount, 'В долг (Дебиторка)'>>('Hana Bank (KRW)');
  const [txAmount, setTxAmount] = useState(150000);
  const [txCounterparty, setTxCounterparty] = useState('Склад Кванджу (Коробки и скотч)');
  const [txNote, setTxNote] = useState('');

  const accounts: Array<Exclude<PaymentAccount, 'В долг (Дебиторка)'>> = [
    'Hana Bank (KRW)',
    'Наличные Кванджу (₩)',
    'USDT (TRC20)',
    'Перевод РФ / КЗ / УЗ',
  ];

  const getBalance = (acc: string) =>
    state.cashTransactions
      .filter((t) => t.account === acc)
      .reduce((sum, t) => sum + (t.type === 'in' ? t.amountKrw : -t.amountKrw), 0);

  const activeSales = state.sales.filter((s) => s.status !== 'cancelled');
  const totalRevenue = activeSales.reduce((a, s) => a + s.totalKrw, 0);
  const totalCogs = activeSales.reduce((a, s) => a + s.costTotalKrw, 0);
  const grossProfit = totalRevenue - totalCogs;
  const opex = state.cashTransactions
    .filter(
      (t) =>
        t.type === 'out' &&
        (t.category === 'Аренда и хозрасходы Кванджу' ||
          t.category === 'Логистика и коробки карго' ||
          t.category === 'Выплата ЗП / Аванс')
    )
    .reduce((a, t) => a + t.amountKrw, 0);
  const netProfit = grossProfit - opex;
  const grossMarginPct = totalRevenue > 0 ? ((grossProfit / totalRevenue) * 100).toFixed(1) : '0.0';

  const handleCreateTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (txAmount <= 0) return;
    updateState(
      (prev) => ({
        ...prev,
        cashTransactions: [
          {
            id: `tx_${Date.now()}`,
            date: todayIso(),
            type: txType,
            category: txCategory,
            account: txAccount,
            amountKrw: txAmount,
            counterpartyName: txCounterparty.trim() || 'Операция кассы',
            docRef: `КАС-${String(prev.cashTransactions.length + 101)}`,
            createdBy: currentUser.name,
            note: txNote.trim(),
          },
          ...prev.cashTransactions,
        ],
      }),
      txType === 'in' ? 'Приходный кассовый ордер (ПКО)' : 'Расходный кассовый ордер (РКО)',
      `${txAccount} · ${txType === 'in' ? '+' : '−'}${fmtKrw(txAmount)} (${txCategory})`
    );
    setTxNote('');
    notify('Кассовая операция проведена.');
  };

  return (
    <div className="space-y-4">
      {/* 4 Treasury Account Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {accounts.map((acc) => {
          const bal = getBalance(acc);
          return (
            <div key={acc} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 truncate">{acc}</span>
                <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </div>
              <div
                className={`text-lg sm:text-xl font-extrabold font-mono tabular-nums mt-1.5 ${
                  bal < 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {fmtKrw(bal)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                ~${Math.round(bal / state.rates.usdKrw).toLocaleString('en-US')} USD
              </div>
            </div>
          );
        })}
      </div>

      {/* Compact P&L Strip */}
      {perms.canSeeCostAndProfit && (
        <div className="bg-slate-900 text-white rounded-xl p-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" />
              <span>Выручка (продажи)</span>
            </div>
            <div className="text-lg font-extrabold font-mono tabular-nums mt-1">{fmtKrw(totalRevenue)}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Себестоимость (COGS)</div>
            <div className="text-lg font-extrabold font-mono tabular-nums text-slate-200 mt-1">{fmtKrw(totalCogs)}</div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Валовая прибыль</div>
            <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-400 mt-1">
              {fmtKrw(grossProfit)} <span className="text-xs font-semibold text-emerald-300">({grossMarginPct}%)</span>
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Операц. прибыль (после OPEX)
            </div>
            <div
              className={`text-lg font-extrabold font-mono tabular-nums mt-1 ${
                netProfit >= 0 ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              {fmtKrw(netProfit)}
            </div>
          </div>
        </div>
      )}

      {/* Add Cash Transaction Form */}
      <form
        onSubmit={handleCreateTx}
        className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Новый кассовый ордер (ПКО / РКО)
          </span>
          {perms.canExportFullExcel && (
            <button
              type="button"
              onClick={() => {
                exportErpExcel('pnl', state);
                notify('Отчёт P&L и ДДС (.xlsx) скачан.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>P&L .xlsx</span>
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select value={txType} onChange={(e) => setTxType(e.target.value as 'in' | 'out')} className={`${INPUT_CLS} font-semibold`}>
            <option value="in">+ Приход (ПКО)</option>
            <option value="out">− Расход (РКО)</option>
          </select>
          <select value={txAccount} onChange={(e) => setTxAccount(e.target.value as any)} className={INPUT_CLS}>
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select value={txCategory} onChange={(e) => setTxCategory(e.target.value as any)} className={INPUT_CLS}>
            <option value="Оплата заказа">Оплата заказа</option>
            <option value="Погашение долга клиентом">Погашение долга клиентом</option>
            <option value="Оплата фабрике / поставщику">Оплата фабрике / поставщику</option>
            <option value="Логистика и коробки карго">Логистика и коробки карго</option>
            <option value="Выплата ЗП / Аванс">Выплата ЗП / Аванс</option>
            <option value="Аренда и хозрасходы Кванджу">Аренда и хозрасходы Кванджу</option>
          </select>
          <input
            type="number"
            step={5000}
            value={txAmount}
            onChange={(e) => setTxAmount(Number(e.target.value) || 0)}
            placeholder="Сумма ₩"
            className={`${INPUT_CLS} font-mono font-bold tabular-nums`}
          />
          <input
            type="text"
            value={txCounterparty}
            onChange={(e) => setTxCounterparty(e.target.value)}
            placeholder="Кому / От кого"
            className={INPUT_CLS}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Провести ордер
          </button>
        </div>
      </form>

      {/* Cashflow Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Журнал движения денежных средств ({state.cashTransactions.length})
        </div>
        <div className="divide-y divide-slate-100">
          {state.cashTransactions.map((tx) => (
            <div key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                    tx.type === 'in'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {tx.type === 'in' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {tx.category} <span className="text-slate-400">·</span>{' '}
                    <span className="text-slate-600 font-normal">{tx.counterpartyName}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {tx.date} · {tx.account} · <span className="font-mono">{tx.docRef}</span> · {tx.createdBy}
                    {tx.note ? ` · ${tx.note}` : ''}
                  </div>
                </div>
              </div>
              <div
                className={`font-mono font-bold text-sm tabular-nums shrink-0 ${
                  tx.type === 'in' ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {tx.type === 'in' ? '+' : '−'}
                {fmtKrw(tx.amountKrw)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   HRM, MOBILE SHIFT CLOCK-IN, PAYROLL, PAYSLIP & RBAC MATRIX
   ============================================================================ */
export const ErpHrmView: React.FC<SubViewProps> = ({ state, currentUser, perms, updateState, notify }) => {
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [showRbacMatrix, setShowRbacMatrix] = useState(false);
  const [payslipEmp, setPayslipEmp] = useState<{
    emp: ErpEmployee;
    basePay: number;
    salesKpi: number;
    paidSales: number;
    totalBoxes: number;
    boxKpi: number;
    netPay: number;
  } | null>(null);

  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<ErpRole>('warehouse');
  const [staffJob, setStaffJob] = useState('Кладовщик-комплектовщик');
  const [staffPin, setStaffPin] = useState('5555');
  const [staffBase, setStaffBase] = useState(1800000);

  const visibleEmployees = perms.canManageAllPayroll
    ? state.employees.filter((e) => e.role !== 'owner' || e.baseSalaryKrw > 0)
    : state.employees.filter((e) => e.id === currentUser.id);

  const activeShiftForCurrent = state.shifts.find(
    (s) => s.employeeId === currentUser.id && s.status === 'active'
  );

  const toggleShift = () => {
    const nowTime = new Date().toTimeString().slice(0, 5);
    if (activeShiftForCurrent) {
      updateState(
        (prev) => ({
          ...prev,
          shifts: prev.shifts.map((s) =>
            s.id === activeShiftForCurrent.id ? { ...s, clockOut: nowTime, status: 'closed', hours: 8 } : s
          ),
          employees: prev.employees.map((e) =>
            e.id === currentUser.id ? { ...e, shiftsWorked: e.shiftsWorked + 1 } : e
          ),
        }),
        'Завершена рабочая смена',
        `${currentUser.name} · Выход в ${nowTime} (+1 смена в табель)`
      );
      notify('Смена закрыта и засчитана в табель.');
    } else {
      updateState(
        (prev) => ({
          ...prev,
          shifts: [
            {
              id: `sh_${Date.now()}`,
              employeeId: currentUser.id,
              employeeName: currentUser.name,
              date: todayIso(),
              clockIn: nowTime,
              hours: 0,
              status: 'active',
            },
            ...prev.shifts,
          ],
        }),
        'Открыта рабочая смена',
        `${currentUser.name} · Приход в ${nowTime}`
      );
      notify(`Смена открыта в ${nowTime}.`);
    }
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffName.trim() || staffPin.length < 4) return;
    updateState(
      (prev) => ({
        ...prev,
        employees: [
          ...prev.employees,
          {
            id: `emp_${Date.now()}`,
            name: staffName.trim(),
            role: staffRole,
            jobTitle: staffJob.trim(),
            department: staffRole === 'sales' ? 'Продажи' : 'Склад Кванджу',
            pin: staffPin.slice(0, 4),
            phone: '+82 10 0000 0000',
            bankInfo: 'Hana Bank KRW',
            shiftsWorked: 0,
            shiftRateKrw: staffRole === 'warehouse' ? 85000 : 0,
            baseSalaryKrw: staffBase,
            commissionPct: staffRole === 'sales' ? 2.5 : 0,
            ratePerBoxKrw: staffRole === 'warehouse' ? 5000 : 0,
            manualBoxes: 0,
            bonusKrw: 0,
            advanceKrw: 0,
            paidStatus: 'К выплате',
            isActive: true,
          },
        ],
      }),
      'Добавлен сотрудник с PIN-доступом',
      `${staffName.trim()} (${ROLE_PERMISSIONS[staffRole].label})`
    );
    setStaffName('');
    setShowAddStaff(false);
    notify('Сотрудник создан и может входить по PIN.');
  };

  const rbacRows: Array<{ label: string; key: keyof RolePermissions }> = [
    { label: 'Видеть закупочные цены и прибыль', key: 'canSeeCostAndProfit' },
    { label: 'Склад, приёмка, редактирование SKU', key: 'canManageStockAndReception' },
    { label: 'Сборка и маркировка коробок карго', key: 'canPackOrders' },
    { label: 'Касса POS и оптовые продажи', key: 'canCreateSales' },
    { label: 'Ревизия полок и списания', key: 'canManageWriteOffs' },
    { label: 'CRM и приём оплат долгов', key: 'canManageCrm' },
    { label: 'Касса, банки и P&L', key: 'canManageCashbox' },
    { label: 'Ведомость зарплаты всей команды', key: 'canManageAllPayroll' },
    { label: 'Полная книга Excel (6 листов)', key: 'canExportFullExcel' },
    { label: 'Управление ролями и боевым режимом', key: 'canManageSettingsAndStaff' },
  ];

  const roles: ErpRole[] = ['owner', 'warehouse', 'sales', 'accountant'];

  return (
    <div className="space-y-4">
      {/* Shift Clock-In Banner */}
      <div className="bg-slate-900 text-white rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="text-sm font-bold">
              Табель смен: {currentUser.name}{' '}
              <span className="text-slate-400 font-normal">({ROLE_PERMISSIONS[currentUser.role].shortLabel})</span>
            </div>
            <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5">
              <span
                className={`w-2 h-2 rounded-full ${activeShiftForCurrent ? 'bg-emerald-400' : 'bg-slate-500'}`}
              />
              <span>
                {activeShiftForCurrent
                  ? `На смене с ${activeShiftForCurrent.clockIn} · Отработано: ${currentUser.shiftsWorked} см.`
                  : `Смена закрыта · Отработано в месяце: ${currentUser.shiftsWorked} см.`}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleShift}
          className={`px-4 py-2.5 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
            activeShiftForCurrent
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
          }`}
        >
          {activeShiftForCurrent ? 'Завершить смену (+1 в табель)' : 'Начать смену на складе'}
        </button>
      </div>

      {/* Top Actions */}
      {perms.canManageAllPayroll && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-600">
            Формула ФОТ: <strong className="text-slate-900">Оклад / Смены + % продаж + Коробки карго − Авансы</strong>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowRbacMatrix((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
              <span>{showRbacMatrix ? 'Скрыть матрицу прав' : 'Матрица ролей RBAC'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                exportErpExcel('payroll', state);
                notify('Зарплатная ведомость (.xlsx) скачана.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Ведомость .xlsx</span>
            </button>
            {perms.canManageSettingsAndStaff && (
              <button
                type="button"
                onClick={() => setShowAddStaff(!showAddStaff)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить сотрудника</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* RBAC Matrix */}
      {showRbacMatrix && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Матрица разграничения прав доступа (RBAC)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500">
                  <th className="py-2.5 px-4">Раздел / Право</th>
                  {roles.map((r) => (
                    <th key={r} className="py-2.5 px-3 text-center">
                      {ROLE_PERMISSIONS[r].shortLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rbacRows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-medium text-slate-800">{row.label}</td>
                    {roles.map((r) => (
                      <td key={r} className="py-2 px-3 text-center">
                        {ROLE_PERMISSIONS[r][row.key] ? (
                          <Check className="w-4 h-4 text-emerald-600 inline-block" />
                        ) : (
                          <X className="w-3.5 h-3.5 text-slate-300 inline-block" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showAddStaff && perms.canManageSettingsAndStaff && (
        <form
          onSubmit={handleAddStaff}
          className="bg-white rounded-xl border border-slate-300 p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 shadow-sm"
        >
          <input
            type="text"
            required
            placeholder="ФИО сотрудника *"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className={INPUT_CLS}
          />
          <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as ErpRole)} className={`${INPUT_CLS} font-semibold`}>
            <option value="warehouse">Кладовщик / ТСД</option>
            <option value="sales">Менеджер продаж</option>
            <option value="accountant">Бухгалтер / Финансы</option>
            <option value="owner">Директор</option>
          </select>
          <input
            type="text"
            placeholder="Должность"
            value={staffJob}
            onChange={(e) => setStaffJob(e.target.value)}
            className={INPUT_CLS}
          />
          <input
            type="text"
            maxLength={4}
            placeholder="4-значный PIN"
            value={staffPin}
            onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className={`${INPUT_CLS} font-mono font-bold`}
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
          >
            Создать доступ
          </button>
        </form>
      )}

      {/* Employee Payroll Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleEmployees.map((emp) => {
          const paidSalesForEmp = state.sales
            .filter((s) => s.status !== 'cancelled' && s.managerId === emp.id)
            .reduce((acc, s) => acc + s.paidKrw, 0);
          const docBoxes = state.sales
            .filter((s) => s.status !== 'cancelled' && s.packerId === emp.id && s.fulfillmentStatus !== 'new')
            .reduce((acc, s) => acc + s.boxesCount, 0);

          const basePay = emp.shiftRateKrw > 0 ? emp.shiftsWorked * emp.shiftRateKrw : emp.baseSalaryKrw;
          const salesKpi = Math.round((paidSalesForEmp * emp.commissionPct) / 100);
          const totalBoxes = emp.manualBoxes + docBoxes;
          const boxKpi = totalBoxes * emp.ratePerBoxKrw;
          const netPay = basePay + salesKpi + boxKpi + emp.bonusKrw - emp.advanceKrw;

          return (
            <div key={emp.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-slate-900">{emp.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${ROLE_PERMISSIONS[emp.role].badgeColor}`}
                    >
                      {ROLE_PERMISSIONS[emp.role].shortLabel}
                    </span>
                    {perms.canManageSettingsAndStaff && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-600">
                        PIN {emp.pin}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {emp.jobTitle} · {emp.bankInfo}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">К выплате</div>
                  <div className="font-mono font-extrabold text-base tabular-nums text-slate-900">{fmtKrw(netPay)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                <div>
                  <div className="text-[10px] text-slate-500">Смены / Оклад</div>
                  <div className="font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                    {emp.shiftsWorked} см. · {fmtKrw(basePay)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">KPI ({emp.commissionPct}%)</div>
                  <div className="font-mono font-bold tabular-nums text-emerald-700 mt-0.5">+{fmtKrw(salesKpi)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Коробки ({totalBoxes})</div>
                  <div className="font-mono font-bold tabular-nums text-emerald-700 mt-0.5">+{fmtKrw(boxKpi)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Аванс</div>
                  <div className="font-mono font-bold tabular-nums text-rose-700 mt-0.5">−{fmtKrw(emp.advanceKrw)}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPayslipEmp({ emp, basePay, salesKpi, paidSales: paidSalesForEmp, totalBoxes, boxKpi, netPay })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-50 font-semibold text-slate-800 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Листок</span>
                  </button>
                  {perms.canManageAllPayroll && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          updateState(
                            (prev) => ({
                              ...prev,
                              employees: prev.employees.map((x) =>
                                x.id === emp.id ? { ...x, shiftsWorked: x.shiftsWorked + 1 } : x
                              ),
                            }),
                            'Корректировка табеля (+1 смена)',
                            emp.name
                          )
                        }
                        className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 cursor-pointer"
                      >
                        +1 смена
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateState(
                            (prev) => ({
                              ...prev,
                              employees: prev.employees.map((x) =>
                                x.id === emp.id ? { ...x, advanceKrw: x.advanceKrw + 200000 } : x
                              ),
                              cashTransactions: [
                                {
                                  id: `tx_${Date.now()}`,
                                  date: todayIso(),
                                  type: 'out',
                                  category: 'Выплата ЗП / Аванс',
                                  account: 'Hana Bank (KRW)',
                                  amountKrw: 200000,
                                  counterpartyName: emp.name,
                                  docRef: 'АВАНС-HRM',
                                  createdBy: currentUser.name,
                                  note: 'Выдача аванса на карту',
                                },
                                ...prev.cashTransactions,
                              ],
                            }),
                            'Выдан аванс сотруднику',
                            `${emp.name} · 200 000 ₩`
                          )
                        }
                        className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 font-semibold text-slate-800 cursor-pointer"
                      >
                        Аванс 200k ₩
                      </button>
                    </>
                  )}
                </div>

                {perms.canManageAllPayroll && (
                  <button
                    type="button"
                    onClick={() =>
                      updateState(
                        (prev) => ({
                          ...prev,
                          employees: prev.employees.map((x) =>
                            x.id === emp.id
                              ? { ...x, paidStatus: x.paidStatus === 'Выплачено' ? 'К выплате' : 'Выплачено' }
                              : x
                          ),
                        }),
                        'Изменён статус выплаты ЗП',
                        emp.name
                      )
                    }
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-bold cursor-pointer ${
                      emp.paidStatus === 'Выплачено'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {emp.paidStatus}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Printable Payslip Modal */}
      {payslipEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4 print:bg-white print:p-0">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden print:shadow-none print:border-0">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between print:hidden">
              <div className="text-sm font-bold">Расчётный листок · {payslipEmp.emp.name}</div>
              <button
                type="button"
                onClick={() => setPayslipEmp(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="pb-3 border-b border-slate-200">
                <div className="font-extrabold text-base text-slate-900">{state.settings.companyName}</div>
                <div className="text-slate-500">Расчётный листок сотрудника · {todayIso()}</div>
              </div>
              <div className="space-y-1">
                <div className="font-bold text-sm text-slate-900">{payslipEmp.emp.name}</div>
                <div className="text-slate-600">{payslipEmp.emp.jobTitle}</div>
                <div className="text-slate-500 font-mono">{payslipEmp.emp.bankInfo}</div>
              </div>
              <table className="w-full text-xs">
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 text-slate-600">Оклад / Смены ({payslipEmp.emp.shiftsWorked} см.)</td>
                    <td className="py-2 text-right font-mono font-semibold tabular-nums">{fmtKrw(payslipEmp.basePay)}</td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">
                      Комиссия с продаж ({payslipEmp.emp.commissionPct}% от {fmtKrw(payslipEmp.paidSales)})
                    </td>
                    <td className="py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      +{fmtKrw(payslipEmp.salesKpi)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 text-slate-600">
                      Сборка карго ({payslipEmp.totalBoxes} кор. × {fmtKrw(payslipEmp.emp.ratePerBoxKrw)})
                    </td>
                    <td className="py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                      +{fmtKrw(payslipEmp.boxKpi)}
                    </td>
                  </tr>
                  {payslipEmp.emp.bonusKrw > 0 && (
                    <tr>
                      <td className="py-2 text-slate-600">Премия</td>
                      <td className="py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                        +{fmtKrw(payslipEmp.emp.bonusKrw)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td className="py-2 text-slate-600">Удержано (аванс)</td>
                    <td className="py-2 text-right font-mono font-semibold text-rose-700 tabular-nums">
                      −{fmtKrw(payslipEmp.emp.advanceKrw)}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div className="pt-3 border-t-2 border-slate-900 flex items-center justify-between">
                <span className="font-bold text-slate-900">ИТОГО К ВЫПЛАТЕ</span>
                <span className="font-mono font-extrabold text-lg tabular-nums text-slate-900">
                  {fmtKrw(payslipEmp.netPay)}
                </span>
              </div>
              <div className="flex justify-end gap-2 pt-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Печать / PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   EXCEL (.XLSX) STUDIO & БИЗНЕС.РУ MIGRATION WIZARD
   ============================================================================ */
export const ErpExcelAndMigrationView: React.FC<SubViewProps> = ({
  state,
  perms,
  adminJwt,
  updateState,
  notify,
  onResetDemo,
}) => {
  const [syncingStore, setSyncingStore] = useState(false);
  const [syncProgress, setSyncProgress] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [newCloudKey, setNewCloudKey] = useState('');

  const handleFullCatalogPull = async () => {
    setSyncingStore(true);
    setSyncProgress('Подключение к каталогу...');
    try {
      const res = await syncFullStorefrontCatalogIntoErp(state.products, (loaded, total) => {
        setSyncProgress(`Загружено ${loaded} из ${total}...`);
      });
      updateState(
        (prev) => ({
          ...prev,
          products: res.merged,
          settings: { ...prev.settings, autoSyncedCatalog: true },
        }),
        'Полный импорт товаров витрины',
        `Добавлено: ${res.addedCount}, обновлено: ${res.updatedCount}`
      );
      notify(`Готово. В складе ${res.merged.length} товаров (+${res.addedCount} новых).`);
    } catch {
      notify('Не удалось связаться с API витрины.');
    } finally {
      setSyncingStore(false);
      setSyncProgress('');
    }
  };

  const handleTextImport = (text: string, label: string) => {
    if (!text.trim()) return;
    const res = importProductsFromSpreadsheetText(text, state.products);
    updateState(
      (prev) => ({ ...prev, products: res.merged }),
      label,
      `Новых: ${res.importedCount}, обновлено: ${res.updatedCount}`
    );
    notify(`Импортировано: +${res.importedCount} новых, обновлено ${res.updatedCount}.`);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      handleTextImport(String(reader.result || ''), `Загрузка файла CSV/TSV (${file.name})`);
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleJsonBackupDownload = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MK_ERP_Backup_${todayIso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('Резервный бэкап (.json) сохранён.');
  };

  const handleJsonRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const upgraded = upgradeErpState(parsed);
        updateState(() => upgraded, 'Восстановление базы из JSON', file.name);
        notify(`База восстановлена (${upgraded.products.length} товаров).`);
      } catch {
        notify('Ошибка чтения JSON файла.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-4">
      {/* Migration Card */}
      {perms.canManageStockAndReception && (
        <div className="bg-slate-900 text-white rounded-xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Миграция с Бизнес.Ру / МойСклад / Excel
              </div>
              <h3 className="text-base sm:text-lg font-extrabold">
                Синхронизация всех реальных товаров магазина в 1 клик
              </h3>
              <p className="text-xs text-slate-300 max-w-2xl">
                Подтягивает карточки с витрины (фото, названия, бренды, цены в ₩ и вес из скобок для карго), сохраняя уже заданные ячейки и закупочные цены.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingStore}
              onClick={handleFullCatalogPull}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncingStore ? 'animate-spin' : ''}`} />
              <span>{syncingStore ? syncProgress || 'Импорт...' : 'Синхронизировать каталог'}</span>
            </button>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                Формат вставки или файла: <strong className="text-white font-mono">Штрихкод | Название | Бренд | Остаток | Закупка | Опт | Розница | EXP</strong>
              </span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Загрузить .csv / .tsv</span>
                <input type="file" accept=".csv,.tsv,.txt" onChange={handleCsvUpload} className="hidden" />
              </label>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="8801051942019	O HUI Age Recovery Set	O HUI	50	48000	64000	75000	2028-11-30"
                className="flex-1 rounded-lg bg-white/10 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-400 font-mono outline-none focus:border-amber-400"
              />
              <button
                type="button"
                onClick={() => {
                  handleTextImport(pasteText, 'Импорт таблицы из Бизнес.Ру / Excel');
                  setPasteText('');
                }}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0"
              >
                Импортировать
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Currency & Cargo Rates */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-sm">
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Курс USD (₩ за 1 $)</label>
          <input
            type="number"
            value={state.rates.usdKrw}
            onChange={(e) =>
              updateState((prev) => ({
                ...prev,
                rates: { ...prev.rates, usdKrw: Number(e.target.value) || 1380 },
              }))
            }
            className={`w-full mt-1 ${INPUT_CLS} font-mono font-bold text-sm tabular-nums`}
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Курс RUB (₩ за 1 ₽)</label>
          <input
            type="number"
            step={0.1}
            value={state.rates.rubKrw}
            onChange={(e) =>
              updateState((prev) => ({
                ...prev,
                rates: { ...prev.rates, rubKrw: Number(e.target.value) || 14.2 },
              }))
            }
            className={`w-full mt-1 ${INPUT_CLS} font-mono font-bold text-sm tabular-nums`}
          />
        </div>
        <div>
          <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Тариф карго ($ / кг)</label>
          <input
            type="number"
            step={0.5}
            value={state.rates.cargoUsdPerKg}
            onChange={(e) =>
              updateState((prev) => ({
                ...prev,
                rates: { ...prev.rates, cargoUsdPerKg: Number(e.target.value) || 6.5 },
              }))
            }
            className={`w-full mt-1 ${INPUT_CLS} font-mono font-bold text-sm tabular-nums`}
          />
        </div>
      </div>

      {/* Excel Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {[
          {
            mode: 'wholesale' as const,
            show: true,
            tag: 'Оптовый канал',
            title: 'Оптовый бланк-прайс с формулами заказа (.xlsx)',
            desc: 'Клиент вписывает количество в жёлтую колонку — сумма в ₩, USD, вес брутто и ориентир карго пересчитываются автоматически.',
            btn: 'Скачать Прайс .xlsx',
            cls: 'bg-slate-900 hover:bg-slate-800 text-white',
          },
          {
            mode: 'cargo' as const,
            show: true,
            tag: 'Логистика и таможня',
            title: 'Packing List & Инвойс по коробкам (.xlsx)',
            desc: 'Коды ТН ВЭД 3304.99, разбивка по местам, вес нетто/брутто и сумма в USD для сдачи груза карго-компании.',
            btn: 'Скачать Packing List',
            cls: 'bg-emerald-700 hover:bg-emerald-800 text-white',
          },
          {
            mode: 'stock' as const,
            show: true,
            tag: 'Склад и ревизия',
            title: 'Ведомость остатков, ячеек и сроков EXP (.xlsx)',
            desc: 'Инвентаризационная карта склада с подсветкой истекающих партий и товаров ниже минимального порога.',
            btn: 'Скачать Остатки',
            cls: 'bg-amber-600 hover:bg-amber-700 text-white',
          },
          {
            mode: 'full' as const,
            show: perms.canExportFullExcel,
            tag: 'Полный архив (6 листов)',
            title: 'Единая книга управления MK ERP (.xlsx)',
            desc: 'Прайс, Склад, Карго, P&L с маржой, Акт сверки долгов CRM и Зарплатная ведомость HRM в одном файле.',
            btn: 'Скачать 6 листов .xlsx',
            cls: 'bg-sky-700 hover:bg-sky-800 text-white',
          },
        ]
          .filter((x) => x.show)
          .map((card) => (
            <div
              key={card.mode}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{card.tag}</span>
                </div>
                <h4 className="font-bold text-sm text-slate-900 mt-1">{card.title}</h4>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{card.desc}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-[11px] text-slate-400">OpenXML .xlsx · Живые формулы</span>
                <button
                  type="button"
                  onClick={() => {
                    exportErpExcel(card.mode, state, undefined, !perms.canSeeCostAndProfit);
                    notify(`${card.btn} сформирован.`);
                  }}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${card.cls}`}
                >
                  {card.btn}
                </button>
              </div>
            </div>
          ))}
      </div>

      {/* Production Lock, Cloud Key & Backup Controls */}
      {perms.canManageSettingsAndStaff && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <div className="font-bold text-sm text-slate-900">Боевой режим и облачная синхронизация SQLite</div>
                <div className="text-xs text-slate-500">
                  При включении боевого режима с экрана входа скрываются демо-подсказки PIN-кодов.
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const nextMode = !state.settings.productionMode;
                updateState(
                  (prev) => ({
                    ...prev,
                    settings: { ...prev.settings, productionMode: nextMode },
                  }),
                  nextMode ? 'Включён Боевой режим' : 'Включён Демо-режим'
                );
                notify(nextMode ? 'Боевой режим активирован.' : 'Демо-режим активирован.');
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                state.settings.productionMode
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 border border-slate-300 text-slate-800 hover:bg-slate-200'
              }`}
            >
              {state.settings.productionMode ? 'Боевой режим: ВКЛ' : 'Включить боевой режим'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="password"
                value={newCloudKey}
                onChange={(e) => setNewCloudKey(e.target.value)}
                placeholder="Новый ключ синхронизации склада"
                className={`flex-1 ${INPUT_CLS}`}
              />
              <button
                type="button"
                onClick={async () => {
                  if (newCloudKey.trim().length < 4) {
                    notify('Минимум 4 символа.');
                    return;
                  }
                  const ok = await changeCloudErpKey(getSavedErpKey(), newCloudKey.trim(), adminJwt);
                  if (ok) {
                    setNewCloudKey('');
                    notify('Ключ облачной синхронизации обновлён.');
                  } else {
                    setSavedErpKey(newCloudKey.trim());
                    setNewCloudKey('');
                    notify('Ключ сохранён локально.');
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                Сменить
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleJsonBackupDownload}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Бэкап .json</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Восстановить</span>
                <input type="file" accept=".json" onChange={handleJsonRestore} className="hidden" />
              </label>
              <button
                type="button"
                onClick={onResetDemo}
                className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
              >
                Сброс демо
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
