import React, { useState } from 'react';
import { X, Printer, Copy, Check, Send, MessageCircle, FileSpreadsheet } from 'lucide-react';
import { ErpRates, ErpSaleDoc, ErpSettings } from './erpSeedData';

interface InvoiceShareModalProps {
  sale: ErpSaleDoc | null;
  rates: ErpRates;
  settings: ErpSettings;
  onExportCargoXlsx: (sale: ErpSaleDoc) => void;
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
      `🧾 *НАКЛАДНАЯ ${sale.docNumber} | ${settings.companyName}*\n` +
      `📅 Дата: ${sale.date}\n` +
      `👤 Клиент: ${sale.clientName} (${sale.clientCity})\n` +
      `✈️ Доставка: ${sale.cargoCarrier}${sale.trackingCode ? ` · Трек: ${sale.trackingCode}` : ''}\n` +
      `📦 Мест: ${sale.boxesCount} кор. · Вес брутто: ~${sale.grossWeightKg} кг (карго ~$${cargoEstUsd})\n\n` +
      `*Состав заказа:*\n${linesText}\n\n` +
      (sale.discountKrw > 0 ? `🎁 Скидка: −${fmtKrw(sale.discountKrw)}\n` : '') +
      `💰 *ИТОГО ТОВАР: ${fmtKrw(sale.totalKrw)} (~$${usdTotal})*\n` +
      `✅ Оплачено (${sale.paymentAccount}): ${fmtKrw(sale.paidKrw)}\n` +
      (debtKrw > 0 ? `⏳ Остаток к доплате: *${fmtKrw(debtKrw)}*\n` : `✨ *Заказ полностью оплачен!*\n`) +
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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 print:bg-white print:p-0">
      <div className="bg-white text-[#161210] w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl border border-[#E6DDD3] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh] print:max-h-none print:shadow-none print:border-0">
        {/* Top Action Bar (hidden when printing) */}
        <div className="px-5 py-3.5 bg-[#161210] text-white flex items-center justify-between print:hidden">
          <div>
            <div className="text-sm font-bold">Накладная и Сборочный лист · {sale.docNumber}</div>
            <div className="text-[11px] text-[#E6C39C]">Готово для WhatsApp, Telegram и печати A4</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Document Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-5 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#E6DDD3]">
            <div>
              <div className="font-serif text-xl font-bold tracking-wide">{settings.companyName}</div>
              <div className="text-[#5E534B]">{settings.warehouseAddress}</div>
              <div className="text-[#5E534B] font-mono mt-0.5">
                WA: {settings.phone} · TG: {settings.telegram}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-base font-extrabold">{sale.docNumber}</div>
              <div className="text-[#5E534B]">Дата: {sale.date}</div>
              <div className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E6DDD3] font-semibold">
                {sale.cargoCarrier}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAF7F2] rounded-2xl p-3.5 border border-[#E6DDD3]">
            <div>
              <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Получатель</div>
              <div className="font-bold text-sm mt-0.5">{sale.clientName}</div>
              <div className="text-[#5E534B]">
                {sale.clientCity} · {sale.clientPhone}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[#8C7F75]">Параметры карго и упаковки</div>
              <div className="font-bold text-sm mt-0.5">
                {sale.boxesCount} кор. · Брутто ~{sale.grossWeightKg} кг
              </div>
              <div className="text-[#5E534B]">
                Трек-код: <span className="font-mono font-semibold">{sale.trackingCode || 'На сборке'}</span>
              </div>
            </div>
          </div>

          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#161210] text-[10px] uppercase tracking-wider text-[#5E534B]">
                <th className="py-2 pr-2">№</th>
                <th className="py-2 pr-2">Штрихкод</th>
                <th className="py-2 pr-2">Наименование</th>
                <th className="py-2 px-2 text-right">Кол-во</th>
                <th className="py-2 px-2 text-right">Цена ₩</th>
                <th className="py-2 pl-2 text-right">Сумма ₩</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFE8DF]">
              {sale.lines.map((l, idx) => (
                <tr key={`${l.productId}_${idx}`}>
                  <td className="py-2 pr-2 text-[#8C7F75]">{idx + 1}</td>
                  <td className="py-2 pr-2 font-mono text-[11px]">{l.sku}</td>
                  <td className="py-2 pr-2 font-semibold">{l.title}</td>
                  <td className="py-2 px-2 text-right font-mono">{l.qty}</td>
                  <td className="py-2 px-2 text-right font-mono">{fmtKrw(l.unitPriceKrw)}</td>
                  <td className="py-2 pl-2 text-right font-mono font-bold">
                    {fmtKrw(l.qty * l.unitPriceKrw)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t-2 border-[#161210]">
            <div className="text-[#5E534B]">
              Оплата: <strong>{sale.paymentAccount}</strong> · Внесено: <strong>{fmtKrw(sale.paidKrw)}</strong>
              {debtKrw > 0 && (
                <span className="ml-2 text-rose-700 font-bold">· Долг: {fmtKrw(debtKrw)}</span>
              )}
            </div>
            <div className="text-right">
              {sale.discountKrw > 0 && (
                <div className="text-[11px] text-[#8C7F75]">Скидка: −{fmtKrw(sale.discountKrw)}</div>
              )}
              <div className="text-base font-extrabold">
                ИТОГО: {fmtKrw(sale.totalKrw)} <span className="text-[#A6784D]">(~${usdTotal})</span>
              </div>
            </div>
          </div>
        </div>

        {/* Share & Print Footer Actions */}
        <div className="px-5 py-3.5 bg-[#FAF7F2] border-t border-[#E6DDD3] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#161210] text-white text-xs font-bold cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Скопировано!' : 'Скопировать чек'}</span>
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E8E4E] text-white text-xs font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>В WhatsApp</span>
            </a>
            <a
              href={tgHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D88C8] text-white text-xs font-bold"
            >
              <Send className="w-3.5 h-3.5" />
              <span>В Telegram</span>
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onExportCargoXlsx(sale)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8CBBF] text-[#161210] text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              <span>Packing .xlsx</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#D8CBBF] text-[#161210] text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Печать A4</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
