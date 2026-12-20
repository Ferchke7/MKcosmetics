import React, { useState } from 'react';
import { X, Printer, Copy, Check, Send, MessageCircle, FileSpreadsheet, Package } from 'lucide-react';
import { ErpRates, ErpSaleDoc, ErpSettings } from './erpSeedData';

interface InvoiceShareModalProps {
  sale: ErpSaleDoc | null;
  rates: ErpRates;
  settings: ErpSettings;
  onExportCargoXlsx: (sale: ErpSaleDoc) => void;
  onOpenCargoLabels?: (sale: ErpSaleDoc) => void;
  onClose: () => void;
}

function fmtKrw(n: number): string {
  return `${Math.round(n).toLocaleString('ru-RU')} ₩`;
}

export const InvoiceShareModal: React.FC<InvoiceShareModalProps> = ({
  sale,
  rates,
  settings,
  onExportCargoXlsx,
  onOpenCargoLabels,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (!sale) return null;

  const usdTotal = (sale.totalKrw / rates.usdKrw).toFixed(2);
  const cargoEstUsd = (sale.grossWeightKg * rates.cargoUsdPerKg).toFixed(1);
  const debtKrw = Math.max(0, sale.totalKrw - sale.paidKrw);

  const buildMessengerText = () => {
    const linesText = sale.lines
      .map(
        (l, idx) =>
          `${idx + 1}. ${l.title} — ${l.qty} шт × ${fmtKrw(l.unitPriceKrw)} = ${fmtKrw(l.qty * l.unitPriceKrw)}`
      )
      .join('\n');

    return (
      `НАКЛАДНАЯ ${sale.docNumber} | ${settings.companyName}\n` +
      `Дата: ${sale.date}\n` +
      `Клиент: ${sale.clientName} (${sale.clientCity})\n` +
      `Доставка: ${sale.cargoCarrier}${sale.trackingCode ? ` · Трек: ${sale.trackingCode}` : ''}\n` +
      `Мест: ${sale.boxesCount} кор. · Вес брутто: ~${sale.grossWeightKg} кг (карго ~$${cargoEstUsd})\n\n` +
      `Состав заказа:\n${linesText}\n\n` +
      (sale.discountKrw > 0 ? `Скидка: −${fmtKrw(sale.discountKrw)}\n` : '') +
      `ИТОГО ТОВАР: ${fmtKrw(sale.totalKrw)} (~$${usdTotal})\n` +
      `Оплачено (${sale.paymentAccount}): ${fmtKrw(sale.paidKrw)}\n` +
      (debtKrw > 0 ? `Остаток к доплате: ${fmtKrw(debtKrw)}\n` : `Заказ полностью оплачен.\n`) +
      `\nСклад Южная Корея, Кванджу · ${settings.telegram} · ${settings.phone}`
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildMessengerText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const cleanPhone = sale.clientPhone.replace(/[^\d]/g, '');
  const waHref = `https://wa.me/${cleanPhone || '821083905577'}?text=${encodeURIComponent(buildMessengerText())}`;
  const tgHref = `https://t.me/share/url?url=${encodeURIComponent('https://mkkoreacosmetic.com')}&text=${encodeURIComponent(
    buildMessengerText()
  )}`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 font-sans print:bg-white print:p-0">
      <div className="bg-white text-slate-900 w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] print:max-h-none print:shadow-none print:border-0">
        {/* Top Action Bar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div>
            <div className="text-sm font-bold">Накладная и Сборочный лист · {sale.docNumber}</div>
            <div className="text-[11px] text-slate-300">Готово для WhatsApp, Telegram, ярлыков и печати A4</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Document Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <div className="text-lg font-extrabold tracking-tight text-slate-900">{settings.companyName}</div>
              <div className="text-slate-600 mt-0.5">{settings.warehouseAddress}</div>
              <div className="text-slate-500 font-mono text-[11px] mt-0.5">
                WA: {settings.phone} · TG: {settings.telegram}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-base font-extrabold font-mono text-slate-900">{sale.docNumber}</div>
              <div className="text-slate-500">Дата: {sale.date}</div>
              <div className="inline-block mt-1 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px]">
                {sale.cargoCarrier}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Получатель</div>
              <div className="font-bold text-sm text-slate-900 mt-0.5">{sale.clientName}</div>
              <div className="text-slate-600">
                {sale.clientCity} · <span className="font-mono">{sale.clientPhone}</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Карго и упаковка</div>
              <div className="font-bold text-sm text-slate-900 mt-0.5 tabular-nums">
                {sale.boxesCount} кор. · Брутто ~{sale.grossWeightKg} кг
              </div>
              <div className="text-slate-600">
                Трек-код: <span className="font-mono font-semibold text-slate-900">{sale.trackingCode || 'На сборке'}</span>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b-2 border-slate-900 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-2">№</th>
                  <th className="py-2 pr-2">Штрихкод</th>
                  <th className="py-2 pr-2">Наименование</th>
                  <th className="py-2 px-2 text-right">Кол-во</th>
                  <th className="py-2 px-2 text-right">Цена ₩</th>
                  <th className="py-2 pl-2 text-right">Сумма ₩</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {sale.lines.map((l, idx) => (
                  <tr key={`${l.productId}_${idx}`}>
                    <td className="py-2 pr-2 text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="py-2 pr-2 font-mono text-[11px] text-slate-600">{l.sku}</td>
                    <td className="py-2 pr-2 font-semibold text-slate-900">
                      {l.title}
                      {l.isGiftSample && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                          Пробник
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{l.qty}</td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">{fmtKrw(l.unitPriceKrw)}</td>
                    <td className="py-2 pl-2 text-right font-mono font-bold tabular-nums text-slate-900">
                      {fmtKrw(l.qty * l.unitPriceKrw)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t-2 border-slate-900">
            <div className="text-slate-600">
              Оплата: <strong className="text-slate-900">{sale.paymentAccount}</strong> · Внесено:{' '}
              <strong className="font-mono tabular-nums text-slate-900">{fmtKrw(sale.paidKrw)}</strong>
              {debtKrw > 0 && (
                <span className="ml-2 text-rose-700 font-bold tabular-nums">· Долг: {fmtKrw(debtKrw)}</span>
              )}
            </div>
            <div className="text-right">
              {sale.discountKrw > 0 && (
                <div className="text-[11px] text-slate-500 tabular-nums">Скидка: −{fmtKrw(sale.discountKrw)}</div>
              )}
              <div className="text-base font-extrabold tabular-nums text-slate-900">
                ИТОГО: {fmtKrw(sale.totalKrw)} <span className="text-amber-700">(~${usdTotal})</span>
              </div>
              <div className="text-[11px] text-slate-500 tabular-nums">
                Ориентир доставки карго: ~${cargoEstUsd} USD
              </div>
            </div>
          </div>
        </div>

        {/* Share & Print Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Скопировано' : 'Копировать'}</span>
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>
            <a
              href={tgHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Telegram</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCargoLabels && (
              <button
                type="button"
                onClick={() => onOpenCargoLabels(sale)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <Package className="w-3.5 h-3.5 text-amber-700" />
                <span>Ярлыки коробок</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onExportCargoXlsx(sale)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Packing .xlsx</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-700" />
              <span>Печать A4</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
