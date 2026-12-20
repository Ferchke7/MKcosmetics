import React, { useMemo, useState } from 'react';
import {
  FileText,
  Search,
  Printer,
  Undo2,
  ArrowDownToLine,
  ShoppingCart,
  Scale,
  Wallet,
} from 'lucide-react';
import { ErpSaleDoc, ErpSandboxState } from './erpSeedData';

interface ErpDocumentsViewProps {
  state: ErpSandboxState;
  onOpenSaleInvoice: (sale: ErpSaleDoc) => void;
  onCancelReception: (recId: string) => void;
  onCancelSale: (saleId: string) => void;
}

function fmtKrw(n: number): string {
  return `${Math.round(n).toLocaleString('ru-RU')} ₩`;
}

type DocRow = {
  id: string;
  docType: 'reception' | 'sale' | 'writeoff' | 'cash';
  docNumber: string;
  date: string;
  counterparty: string;
  amountKrw: number;
  status: string;
  statusCls: string;
  author: string;
  details: string;
  canStorno?: boolean;
  saleRef?: ErpSaleDoc;
};

export const ErpDocumentsView: React.FC<ErpDocumentsViewProps> = ({
  state,
  onOpenSaleInvoice,
  onCancelReception,
  onCancelSale,
}) => {
  const [filterType, setFilterType] = useState<'all' | 'reception' | 'sale' | 'writeoff' | 'cash'>('all');
  const [query, setQuery] = useState('');

  const rows = useMemo<DocRow[]>(() => {
    const all: DocRow[] = [];

    state.receptions.forEach((r) => {
      all.push({
        id: `r_${r.id}`,
        docType: 'reception',
        docNumber: r.docNumber,
        date: r.date,
        counterparty: r.supplierName,
        amountKrw: r.totalKrw,
        status: r.status === 'cancelled' ? 'Сторнирован' : 'Проведён',
        statusCls: r.status === 'cancelled' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
        author: r.createdBy,
        details: `Инвойс ${r.invoiceRef} · ${r.lines.length} поз. · ${r.paymentAccount}`,
        canStorno: r.status === 'posted',
      });
    });

    state.sales.forEach((s) => {
      all.push({
        id: `s_${s.id}`,
        docType: 'sale',
        docNumber: s.docNumber,
        date: s.date,
        counterparty: s.clientName,
        amountKrw: s.totalKrw,
        status:
          s.status === 'cancelled'
            ? 'Отменён'
            : s.paidKrw >= s.totalKrw
            ? 'Оплачен'
            : `Долг ${fmtKrw(s.totalKrw - s.paidKrw)}`,
        statusCls:
          s.status === 'cancelled'
            ? 'bg-rose-50 text-rose-700 border-rose-200'
            : s.paidKrw >= s.totalKrw
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-amber-50 text-amber-800 border-amber-200',
        author: s.channel,
        details: `${s.boxesCount} кор. · ${s.grossWeightKg} кг · ${s.cargoCarrier}`,
        canStorno: s.status === 'posted',
        saleRef: s,
      });
    });

    state.writeOffs.forEach((w) => {
      all.push({
        id: `w_${w.id}`,
        docType: 'writeoff',
        docNumber: w.docNumber,
        date: w.date,
        counterparty: w.reason,
        amountKrw: Math.abs(w.deltaQty) * w.costPerUnitKrw,
        status: w.deltaQty >= 0 ? `+${w.deltaQty} излишек` : `${w.deltaQty} списано`,
        statusCls: w.deltaQty >= 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200',
        author: w.responsible,
        details: `${w.title} (План ${w.planStock} → Факт ${w.factStock})`,
      });
    });

    state.cashTransactions.forEach((t) => {
      all.push({
        id: `tx_${t.id}`,
        docType: 'cash',
        docNumber: t.docRef,
        date: t.date,
        counterparty: t.counterpartyName,
        amountKrw: t.type === 'in' ? t.amountKrw : -t.amountKrw,
        status: t.type === 'in' ? 'ПКО (Приход)' : 'РКО (Расход)',
        statusCls: t.type === 'in' ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-slate-100 text-slate-700 border-slate-200',
        author: t.createdBy,
        details: `${t.category} · ${t.account}`,
      });
    });

    return all
      .filter((row) => {
        if (filterType !== 'all' && row.docType !== filterType) return false;
        if (query.trim()) {
          const q = query.toLowerCase();
          return (
            row.docNumber.toLowerCase().includes(q) ||
            row.counterparty.toLowerCase().includes(q) ||
            row.details.toLowerCase().includes(q) ||
            row.author.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state, filterType, query]);

  const typeMeta = {
    reception: { label: 'Приёмка', icon: ArrowDownToLine, color: 'text-emerald-700 bg-emerald-50' },
    sale: { label: 'Продажа', icon: ShoppingCart, color: 'text-sky-700 bg-sky-50' },
    writeoff: { label: 'Ревизия/Акт', icon: Scale, color: 'text-amber-700 bg-amber-50' },
    cash: { label: 'Касса', icon: Wallet, color: 'text-violet-700 bg-violet-50' },
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'all', label: 'Все документы' },
            { id: 'sale', label: 'Реализации' },
            { id: 'reception', label: 'Приёмки' },
            { id: 'writeoff', label: 'Акты и Ревизии' },
            { id: 'cash', label: 'Касса (ПКО/РКО)' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterType(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer border transition-colors ${
                filterType === t.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Номер документа, клиент, счёт..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs outline-none focus:border-slate-900"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3">Тип</th>
              <th className="py-2.5 px-3">Номер / Дата</th>
              <th className="py-2.5 px-3">Контрагент и детали</th>
              <th className="py-2.5 px-3">Статус</th>
              <th className="py-2.5 px-3 text-right">Сумма (₩)</th>
              <th className="py-2.5 px-3 text-right">Действия</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const meta = typeMeta[row.docType];
              const Icon = meta.icon;
              return (
                <tr key={row.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-3">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold text-[11px] ${meta.color}`}>
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="font-mono font-bold text-slate-900">{row.docNumber}</div>
                    <div className="text-[10px] text-slate-400 font-mono">{row.date}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{row.counterparty}</div>
                    <div className="text-[11px] text-slate-500">{row.details}</div>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${row.statusCls}`}>
                      {row.status}
                    </span>
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap ${
                      row.amountKrw < 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {fmtKrw(row.amountKrw)}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {row.saleRef && (
                        <button
                          type="button"
                          onClick={() => onOpenSaleInvoice(row.saleRef!)}
                          className="p-1.5 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                          title="Инвойс / Печать A4 / WhatsApp"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {row.canStorno && row.docType === 'reception' && (
                        <button
                          type="button"
                          onClick={() => onCancelReception(row.id.replace('r_', ''))}
                          className="p-1.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="Сторнировать приёмку"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {row.canStorno && row.docType === 'sale' && (
                        <button
                          type="button"
                          onClick={() => onCancelSale(row.id.replace('s_', ''))}
                          className="p-1.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 cursor-pointer"
                          title="Отменить (сторно) продажу с возвратом остатка"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-slate-400">
                  <FileText className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                  Документы не найдены
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
