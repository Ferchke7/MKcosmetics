import React, { useState } from 'react';
import {
  Users,
  Wallet,
  Plus,
  Download,
  RefreshCw,
  Upload,
  ShieldCheck,
  Clock,
  CheckCircle2,
  KeyRound,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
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

  // Debt payment modal state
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
    notify('Клиент сохранён в базе CRM!');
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
    notify(`Долг ${client.name} уменьшен на ${fmtKrw(payAmount)}, деньги зачислены в Кассу!`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
          <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Клиентов в базе CRM</div>
          <div className="text-xl font-extrabold mt-1">{state.counterparties.length} партнёров</div>
          <div className="text-[11px] text-[#5E534B] mt-0.5">Казахстан · Узбекистан · РФ · Корея</div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
          <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Нам должны оптовики (Дебиторка)</div>
          <div className="text-xl font-extrabold text-rose-700 mt-1">{fmtKrw(totalReceivables)}</div>
          <div className="text-[11px] text-[#5E534B] mt-0.5">
            ~${Math.round(totalReceivables / state.rates.usdKrw).toLocaleString('en-US')} USD
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
          <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Наш долг фабрикам Сеула</div>
          <div className="text-xl font-extrabold text-amber-800 mt-1">{fmtKrw(totalSupplierDebt)}</div>
          <div className="text-[11px] text-[#5E534B] mt-0.5">{state.suppliers.length} официальных поставщика</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('clients')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'clients' ? 'bg-[#161210] text-white' : 'bg-white border border-[#E6DDD3] text-[#5E534B]'
            }`}
          >
            Покупатели и Оптовики ({state.counterparties.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'suppliers' ? 'bg-[#161210] text-white' : 'bg-white border border-[#E6DDD3] text-[#5E534B]'
            }`}
          >
            Фабрики и Поставщики ({state.suppliers.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportErpExcel('crm', state);
              notify('Акт сверки взаиморасчётов (.xlsx) скачан!');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8CBBF] text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Акт сверки .xlsx</span>
          </button>
          {tab === 'clients' && (
            <button
              type="button"
              onClick={() => setShowAddClient(!showAddClient)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#A6784D] text-white text-xs font-bold cursor-pointer"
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
          className="bg-white rounded-2xl border border-[#A6784D]/50 p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3"
        >
          <input
            type="text"
            required
            placeholder="Имя / Компания *"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
          />
          <input
            type="text"
            placeholder="Телефон WhatsApp"
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-mono"
          />
          <input
            type="text"
            placeholder="@telegram / @insta"
            value={newHandle}
            onChange={(e) => setNewHandle(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs"
          />
          <input
            type="text"
            placeholder="Город"
            value={newCity}
            onChange={(e) => setNewCity(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
          >
            <option value="VIP Опт">VIP Опт</option>
            <option value="Мелкий опт">Мелкий опт</option>
            <option value="Розница">Розница</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#161210] text-white text-xs font-bold cursor-pointer"
          >
            Сохранить
          </button>
        </form>
      )}

      {tab === 'clients' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {state.counterparties.map((c) => (
            <div key={c.id} className="bg-white rounded-2xl border border-[#E6DDD3] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm">{c.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E6DDD3] text-[10px] font-bold text-[#A6784D]">
                      {c.type}
                    </span>
                  </div>
                  <div className="text-xs text-[#5E534B] mt-0.5">
                    {c.city}, {c.country} · <span className="font-mono">{c.phone}</span> · {c.handle}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Баланс долга</div>
                  <div className={`font-mono font-extrabold text-sm ${c.debtKrw > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {c.debtKrw > 0 ? `Долг ${fmtKrw(c.debtKrw)}` : '0 ₩ (Чисто)'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EFE8DF] text-xs">
                <span className="text-[#5E534B]">
                  Оборот: <strong className="font-mono text-[#161210]">{fmtKrw(c.totalOrdersKrw)}</strong> · Лимит:{' '}
                  <span className="font-mono">{fmtKrw(c.creditLimitKrw)}</span>
                </span>
                {c.debtKrw > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayingClientId(payingClientId === c.id ? null : c.id);
                      setPayAmount(c.debtKrw);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Принять оплату долга
                  </button>
                )}
              </div>

              {payingClientId === c.id && (
                <div className="bg-[#FAF7F2] rounded-xl p-3 border border-emerald-500/40 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    step={10000}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
                    className="w-32 px-2.5 py-1.5 rounded-lg bg-white border border-[#D8CBBF] text-xs font-mono font-bold"
                  />
                  <select
                    value={payAccount}
                    onChange={(e) => setPayAccount(e.target.value as any)}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#D8CBBF] text-xs font-semibold"
                  >
                    <option value="USDT (TRC20)">USDT (TRC20)</option>
                    <option value="Hana Bank (KRW)">Hana Bank (KRW)</option>
                    <option value="Перевод РФ / КЗ / УЗ">Перевод РФ / КЗ / УЗ</option>
                    <option value="Наличные Кванджу (₩)">Наличные Кванджу (₩)</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleReceiveDebtPayment(c.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#161210] text-white text-xs font-bold cursor-pointer"
                  >
                    Зачислить в Кассу
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {state.suppliers.map((s) => (
            <div key={s.id} className="bg-white rounded-2xl border border-[#E6DDD3] p-4 space-y-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#A6784D]" />
                <span className="font-bold text-sm">{s.name}</span>
              </div>
              <div className="text-xs text-[#5E534B]">
                {s.city} · {s.contact} · <span className="font-mono">{s.phone}</span>
              </div>
              <div className="pt-2 border-t border-[#EFE8DF] flex items-center justify-between text-xs">
                <span className="text-[#8C7F75]">Закуплено: {fmtKrw(s.totalPurchasedKrw)}</span>
                <span className={`font-mono font-bold ${s.ourDebtKrw > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                  {s.ourDebtKrw > 0 ? `К оплате: ${fmtKrw(s.ourDebtKrw)}` : 'Оплачено'}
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
   CASHBOX & TREASURY (КАССА И БАНКИ КОРЕИ)
   ============================================================================ */
export const ErpCashboxView: React.FC<SubViewProps> = ({ state, currentUser, updateState, notify }) => {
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
      txType === 'in' ? 'Приходный кассовый ордер' : 'Расходный кассовый ордер',
      `${txAccount} · ${txType === 'in' ? '+' : '-'}${fmtKrw(txAmount)} (${txCategory})`
    );
    setTxNote('');
    notify('Кассовая операция проведена!');
  };

  return (
    <div className="space-y-4">
      {/* 4 Treasury Account Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {accounts.map((acc) => {
          const bal = getBalance(acc);
          return (
            <div key={acc} className="bg-white rounded-2xl border border-[#E6DDD3] p-4">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-[#8C7F75]">{acc}</span>
                <Wallet className="w-3.5 h-3.5 text-[#A6784D]" />
              </div>
              <div className={`text-lg sm:text-xl font-extrabold font-mono mt-1.5 ${bal < 0 ? 'text-rose-700' : 'text-[#161210]'}`}>
                {fmtKrw(bal)}
              </div>
              <div className="text-[11px] text-[#8C7F75] mt-0.5">
                ~${Math.round(bal / state.rates.usdKrw).toLocaleString('en-US')} USD
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Cash Transaction Form */}
      <form
        onSubmit={handleCreateTx}
        className="bg-white rounded-2xl border border-[#E6DDD3] p-4 space-y-3"
      >
        <div className="text-xs font-bold uppercase tracking-wider text-[#8C7F75]">
          Быстрое внесение прихода / расхода (ДДС)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <select
            value={txType}
            onChange={(e) => setTxType(e.target.value as 'in' | 'out')}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-bold"
          >
            <option value="in">+ Приход денег</option>
            <option value="out">− Расход денег</option>
          </select>
          <select
            value={txAccount}
            onChange={(e) => setTxAccount(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
          >
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            value={txCategory}
            onChange={(e) => setTxCategory(e.target.value as any)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
          >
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
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-mono font-bold"
          />
          <input
            type="text"
            value={txCounterparty}
            onChange={(e) => setTxCounterparty(e.target.value)}
            placeholder="Кому / От кого"
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#161210] text-white text-xs font-bold cursor-pointer"
          >
            Провести по кассе
          </button>
        </div>
      </form>

      {/* Cashflow Ledger */}
      <div className="bg-white rounded-2xl border border-[#E6DDD3] overflow-hidden">
        <div className="divide-y divide-[#EFE8DF]">
          {state.cashTransactions.map((tx) => (
            <div key={tx.id} className="p-3.5 sm:px-5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    tx.type === 'in' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {tx.type === 'in' ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="font-bold truncate">
                    {tx.category} · <span className="text-[#5E534B] font-normal">{tx.counterpartyName}</span>
                  </div>
                  <div className="text-[11px] text-[#8C7F75] truncate">
                    {tx.date} · {tx.account} · {tx.docRef} · Провёл: {tx.createdBy}
                    {tx.note ? ` · ${tx.note}` : ''}
                  </div>
                </div>
              </div>
              <div
                className={`font-mono font-extrabold text-sm shrink-0 ${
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
   HRM, MOBILE SHIFT CLOCK-IN, PAYROLL & RBAC STAFF MANAGER
   ============================================================================ */
export const ErpHrmView: React.FC<SubViewProps> = ({ state, currentUser, perms, updateState, notify }) => {
  const [showAddStaff, setShowAddStaff] = useState(false);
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
      notify('Смена закрыта и засчитана в табель!');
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
        'Открыта рабочая смена с телефона',
        `${currentUser.name} · Приход в ${nowTime}`
      );
      notify(`Смена открыта в ${nowTime}! Удачной работы.`);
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
    notify('Сотрудник создан! Теперь он может входить с телефона по своему PIN.');
  };

  return (
    <div className="space-y-4">
      {/* Mobile-Friendly Shift Clock-In Banner */}
      <div className="bg-[#161210] text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#A6784D]/25 border border-[#A6784D]/50 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-[#E6C39C]" />
          </div>
          <div>
            <div className="text-sm font-bold">
              Табель смен: {currentUser.name} ({ROLE_PERMISSIONS[currentUser.role].shortLabel})
            </div>
            <div className="text-xs text-white/70">
              {activeShiftForCurrent
                ? `🟢 Сейчас на смене с ${activeShiftForCurrent.clockIn} · Отработано в месяце: ${currentUser.shiftsWorked} см.`
                : `Смена не открыта · Отработано в месяце: ${currentUser.shiftsWorked} см.`}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleShift}
          className={`px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 ${
            activeShiftForCurrent
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-emerald-500 hover:bg-emerald-400 text-black'
          }`}
        >
          {activeShiftForCurrent ? '⏹ Завершить смену (+1 в табель)' : '▶ Начать смену на складе'}
        </button>
      </div>

      {/* Top Actions for Owner / Accountant */}
      {perms.canManageAllPayroll && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-[#5E534B]">
            Формула ФОТ: <strong>Оклад / Смены + % с оплаченных заказов + Сборка коробок карго − Авансы</strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                exportErpExcel('payroll', state);
                notify('Зарплатная ведомость (.xlsx) скачана!');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#D8CBBF] text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Ведомость ЗП .xlsx</span>
            </button>
            {perms.canManageSettingsAndStaff && (
              <button
                type="button"
                onClick={() => setShowAddStaff(!showAddStaff)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#A6784D] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Добавить сотрудника и PIN</span>
              </button>
            )}
          </div>
        </div>
      )}

      {showAddStaff && perms.canManageSettingsAndStaff && (
        <form
          onSubmit={handleAddStaff}
          className="bg-white rounded-2xl border border-[#A6784D]/50 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3"
        >
          <input
            type="text"
            required
            placeholder="ФИО сотрудника *"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-semibold"
          />
          <select
            value={staffRole}
            onChange={(e) => setStaffRole(e.target.value as ErpRole)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-bold"
          >
            <option value="warehouse">Кладовщик / ТСД (Смартфон)</option>
            <option value="sales">Менеджер продаж (TG/WA)</option>
            <option value="accountant">Бухгалтер / Финансист</option>
            <option value="owner">Совладелец / Директор</option>
          </select>
          <input
            type="text"
            placeholder="Должность"
            value={staffJob}
            onChange={(e) => setStaffJob(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs"
          />
          <input
            type="text"
            maxLength={4}
            placeholder="4-значный PIN"
            value={staffPin}
            onChange={(e) => setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs font-mono font-bold"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-[#161210] text-white text-xs font-bold cursor-pointer"
          >
            Создать доступ
          </button>
        </form>
      )}

      {/* Responsive Employee Payroll Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
            <div key={emp.id} className="bg-white rounded-2xl border border-[#E6DDD3] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm">{emp.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[#161210] text-[#E6C39C] text-[10px] font-bold">
                      {ROLE_PERMISSIONS[emp.role].shortLabel}
                    </span>
                    {perms.canManageSettingsAndStaff && (
                      <span className="px-2 py-0.5 rounded-md bg-[#FAF7F2] border border-[#E6DDD3] font-mono text-[10px] text-[#5E534B]">
                        PIN: {emp.pin}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#5E534B] mt-0.5">
                    {emp.jobTitle} · {emp.bankInfo}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase text-[#8C7F75]">На руки к выплате</div>
                  <div className="font-mono font-extrabold text-base text-[#161210]">{fmtKrw(netPay)}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#FAF7F2] rounded-xl p-3 text-xs">
                <div>
                  <div className="text-[10px] text-[#8C7F75]">Смены / Оклад</div>
                  <div className="font-mono font-bold mt-0.5">
                    {emp.shiftsWorked} см. · {fmtKrw(basePay)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8C7F75]">KPI Продаж ({emp.commissionPct}%)</div>
                  <div className="font-mono font-bold text-emerald-700 mt-0.5">+{fmtKrw(salesKpi)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8C7F75]">Коробки ({totalBoxes} шт)</div>
                  <div className="font-mono font-bold text-emerald-700 mt-0.5">+{fmtKrw(boxKpi)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8C7F75]">Аванс выдан</div>
                  <div className="font-mono font-bold text-rose-700 mt-0.5">−{fmtKrw(emp.advanceKrw)}</div>
                </div>
              </div>

              {perms.canManageAllPayroll && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <div className="flex items-center gap-1.5">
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
                      className="px-2.5 py-1 rounded-lg bg-[#FAF7F2] border border-[#D8CBBF] font-semibold cursor-pointer"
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
                          'Выдан аванс сотруднику (списано из Кассы)',
                          `${emp.name} · 200 000 ₩`
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#FAF7F2] border border-[#D8CBBF] font-semibold cursor-pointer"
                    >
                      Выдать аванс 200k ₩
                    </button>
                  </div>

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
                    className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                      emp.paidStatus === 'Выплачено'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {emp.paidStatus}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   DEEP EXCEL (.XLSX) STUDIO & 1-CLICK БИЗНЕС.РУ MIGRATION WIZARD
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
    setSyncProgress('Подключение к каталогу витрины...');
    try {
      const res = await syncFullStorefrontCatalogIntoErp(state.products, (loaded, total) => {
        setSyncProgress(`Загружено ${loaded} из ${total} позиций...`);
      });
      updateState(
        (prev) => ({ ...prev, products: res.merged }),
        'Полный импорт товаров витрины (b-catalog)',
        `Добавлено: ${res.addedCount}, обновлено: ${res.updatedCount}`
      );
      notify(`Готово! В складе теперь ${res.merged.length} реальных товаров (+${res.addedCount} новых).`);
    } catch {
      notify('Не удалось связаться с API витрины — проверьте соединение.');
    } finally {
      setSyncingStore(false);
      setSyncProgress('');
    }
  };

  const handlePasteImport = () => {
    if (!pasteText.trim()) return;
    const res = importProductsFromSpreadsheetText(pasteText, state.products);
    updateState(
      (prev) => ({ ...prev, products: res.merged }),
      'Импорт таблицы остатков из Бизнес.Ру / Excel',
      `Новых: ${res.importedCount}, обновлено: ${res.updatedCount}`
    );
    setPasteText('');
    notify(`Импортировано! Добавлено: ${res.importedCount}, обновлено: ${res.updatedCount}.`);
  };

  const handleJsonBackupDownload = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MK_ERP_Backup_${todayIso()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notify('Полный резервный бэкап (.json) сохранён!');
  };

  const handleJsonRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const upgraded = upgradeErpState(parsed);
        updateState(() => upgraded, 'Восстановление базы из резервной копии JSON', file.name);
        notify(`База успешно восстановлена (${upgraded.products.length} товаров)!`);
      } catch {
        notify('Ошибка чтения файла резервной копии.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      {/* 1-Click Migration Hero Card ("Вжух — и переехали с Бизнес.Ру!") */}
      {perms.canManageStockAndReception && (
        <div className="bg-[#161210] text-white rounded-3xl p-5 sm:p-6 border border-[#A6784D]/40 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E6C39C]">
                БЫСТРЫЙ ПЕРЕЕЗД С БИЗНЕС.РУ ЗА 10 СЕКУНД
              </div>
              <h3 className="text-lg font-extrabold">
                Подтянуть все 1 300+ реальных товаров магазина и остатки в 1 клик
              </h3>
              <p className="text-xs text-white/75 max-w-2xl">
                Автоматически загружает все карточки с витрины (фото, реальные названия, бренды, цены в ₩ и граммовку из скобок для карго), не затирая уже настроенные ячейки и закупочные цены.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingStore}
              onClick={handleFullCatalogPull}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#A6784D] hover:bg-[#91663E] text-white text-xs font-extrabold cursor-pointer shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${syncingStore ? 'animate-spin' : ''}`} />
              <span>{syncingStore ? syncProgress || 'Импорт...' : '⚡ Загрузить весь каталог с витрины'}</span>
            </button>
          </div>

          {/* Copy-Paste Spreadsheet Importer */}
          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="text-xs font-semibold text-white/90">
              Или вставьте скопированные строки прямо из выгрузки Excel Бизнес.Ру (Штрихкод | Название | Бренд | Остаток | Закупка ₩ | Опт ₩ | Розница ₩ | EXP):
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                rows={2}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="8801051942019	O HUI Age Recovery Set	O HUI	50	48000	64000	75000	2028-11-30"
                className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs text-white placeholder:text-white/35 font-mono outline-none focus:border-[#E6C39C]"
              />
              <button
                type="button"
                onClick={handlePasteImport}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 text-black text-xs font-extrabold cursor-pointer shrink-0"
              >
                Импортировать строки
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Currency & Cargo Rates */}
      <div className="bg-white rounded-2xl border border-[#E6DDD3] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Курс USD (₩ за 1 $)</label>
          <input
            type="number"
            value={state.rates.usdKrw}
            onChange={(e) =>
              updateState((prev) => ({
                ...prev,
                rates: { ...prev.rates, usdKrw: Number(e.target.value) || 1380 },
              }))
            }
            className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold text-sm"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Курс RUB (₩ за 1 ₽)</label>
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
            className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold text-sm"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase text-[#8C7F75]">Тариф авиакарго ($ USD / кг)</label>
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
            className="w-full mt-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] font-mono font-bold text-sm"
          />
        </div>
      </div>

      {/* Excel Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {[
          {
            mode: 'wholesale' as const,
            show: true,
            tag: 'ГЛАВНЫЙ ИНСТРУМЕНТ ОПТОВИКОВ',
            title: 'Оптовый бланк-прайс с формулами заказа (.xlsx)',
            desc: 'Клиент вписывает штуки в жёлтую колонку «ВАШ ЗАКАЗ» — Excel сам считает сумму в ₩, $ USD, вес брутто и цену авиакарго!',
            btn: 'Скачать Оптовый Прайс .xlsx',
            color: 'bg-[#161210] text-white',
          },
          {
            mode: 'cargo' as const,
            show: true,
            tag: 'ТАМОЖНЯ И КАРГО',
            title: 'Packing List & Инвойс по коробкам (.xlsx)',
            desc: 'Коды ТН ВЭД 3304.99, разбивка Box #1..N, вес нетто/брутто и сумма в USD для сдачи груза карго-компании.',
            btn: 'Скачать Packing List .xlsx',
            color: 'bg-emerald-800 text-white',
          },
          {
            mode: 'stock' as const,
            show: true,
            tag: 'СКЛАД И РЕВИЗИЯ',
            title: 'Ведомость остатков, ячеек и сроков EXP (.xlsx)',
            desc: 'Полная инвентаризационная карта склада Кванджу с подсветкой истекающих партий и минимальных остатков.',
            btn: 'Скачать Остатки Склада .xlsx',
            color: 'bg-[#A6784D] text-white',
          },
          {
            mode: 'full' as const,
            show: perms.canExportFullExcel,
            tag: 'ПОЛНЫЙ АРХИВ ДИРЕКТОРА (6 ЛИСТОВ)',
            title: 'Единая книга управления MK ERP (6 листов .xlsx)',
            desc: 'Прайс, Склад, Карго, Отчёт P&L с маржой, Акт сверки долгов CRM и Зарплатная ведомость HRM в одном файле.',
            btn: '⚡ Скачать полную книгу (6 листов)',
            color: 'bg-sky-800 text-white',
          },
        ]
          .filter((x) => x.show)
          .map((card) => (
            <div
              key={card.mode}
              className="bg-white rounded-2xl border border-[#E6DDD3] p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#A6784D]">{card.tag}</div>
                <h4 className="font-bold text-sm sm:text-base mt-1">{card.title}</h4>
                <p className="text-xs text-[#5E534B] mt-1 leading-relaxed">{card.desc}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#EFE8DF]">
                <span className="text-[11px] text-[#8C7F75]">OpenXML .xlsx · Живые формулы</span>
                <button
                  type="button"
                  onClick={() => {
                    exportErpExcel(card.mode, state, undefined, !perms.canSeeCostAndProfit);
                    notify(`${card.btn} готов!`);
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${card.color}`}
                >
                  {card.btn}
                </button>
              </div>
            </div>
          ))}
      </div>

      {/* Production Lock, Cloud Key & Backup Controls (Owner Only) */}
      {perms.canManageSettingsAndStaff && (
        <div className="bg-white rounded-2xl border border-[#E6DDD3] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <div>
                <div className="font-bold text-sm">Боевой режим и Облачная синхронизация SQLite (ПК ↔ Смартфоны)</div>
                <div className="text-xs text-[#5E534B]">
                  При включении «Боевого режима» с экрана входа скрываются демо-подсказки PIN-кодов.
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
                  nextMode ? 'Включён Боевой режим (строгий PIN)' : 'Включён Демо-режим презентации'
                );
                notify(
                  nextMode
                    ? 'Боевой режим активирован! Демо-подсказки PIN скрыты.'
                    : 'Демо-режим включён (доступен быстрый показ ролей).'
                );
              }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                state.settings.productionMode
                  ? 'bg-emerald-700 text-white'
                  : 'bg-[#FAF7F2] border border-[#D8CBBF] text-[#161210]'
              }`}
            >
              {state.settings.productionMode ? '🔒 Боевой режим: ВКЛЮЧЕН' : 'Переключить в Боевой режим'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-[#EFE8DF]">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#A6784D] shrink-0" />
              <input
                type="password"
                value={newCloudKey}
                onChange={(e) => setNewCloudKey(e.target.value)}
                placeholder="Новый секретный ключ синхронизации склада"
                className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E6DDD3] text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (newCloudKey.trim().length < 4) {
                    notify('Минимум 4 символа для ключа синхронизации.');
                    return;
                  }
                  const ok = await changeCloudErpKey(getSavedErpKey(), newCloudKey.trim(), adminJwt);
                  if (ok) {
                    setNewCloudKey('');
                    notify('Ключ облачной синхронизации SQLite обновлён!');
                  } else {
                    setSavedErpKey(newCloudKey.trim());
                    setNewCloudKey('');
                    notify('Ключ сохранён на этом устройстве!');
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#161210] text-white text-xs font-bold cursor-pointer"
              >
                Сменить ключ
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleJsonBackupDownload}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#D8CBBF] text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Бэкап .json</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#D8CBBF] text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Восстановить .json</span>
                <input type="file" accept=".json" onChange={handleJsonRestore} className="hidden" />
              </label>
              <button
                type="button"
                onClick={onResetDemo}
                className="px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold cursor-pointer"
              >
                Сброс демо-данных
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
