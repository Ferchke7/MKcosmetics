import React from 'react';
import { X, Printer } from 'lucide-react';
import { ErpProduct, ErpSaleDoc, ErpSettings } from './erpSeedData';
import { generateEan13Svg } from './erpBarcodeService';

function fmtKrw(n: number): string {
  return `${Math.round(n).toLocaleString('ru-RU')} ₩`;
}

/* ============================================================================
   PRINTABLE THERMAL BARCODE STICKER SHEET (58x40mm)
   ============================================================================ */
export const ThermalLabelsModal: React.FC<{
  products: ErpProduct[] | null;
  settings: ErpSettings;
  onClose: () => void;
}> = ({ products, settings, onClose }) => {
  if (!products || products.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden print:shadow-none print:border-0 print:max-h-none">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div>
            <div className="text-sm font-bold">Печать термоэтикеток / Ценников 58×40 мм</div>
            <div className="text-[11px] text-slate-300">
              Реальные сканируемые штрихкоды EAN-13 · Выбрано: {products.length} шт.
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Печать</span>
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 print:grid-cols-2 print:gap-2 print:p-2">
          {products.map((p) => (
            <div
              key={p.id}
              className="border-2 border-slate-900 rounded-lg p-3 bg-white flex flex-col items-center text-center break-inside-avoid"
            >
              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
                {settings.companyName} · {p.shelfLocation}
              </div>
              <div className="text-[11px] font-extrabold text-slate-900 line-clamp-2 leading-tight mt-0.5 min-h-[26px]">
                {p.title}
              </div>
              <div className="w-full flex justify-between items-baseline px-1 my-1 text-[10px]">
                <span className="text-slate-500 font-mono">EXP: {p.expDate}</span>
                <span className="text-sm font-black font-mono text-slate-900">{fmtKrw(p.retailKrw)}</span>
              </div>
              <div
                className="flex justify-center"
                dangerouslySetInnerHTML={{ __html: generateEan13Svg(p.sku, 178, 54) }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   PRINTABLE AIR CARGO BOX LABELS (Box #1 of N)
   ============================================================================ */
export const CargoBoxLabelModal: React.FC<{
  sale: ErpSaleDoc | null;
  settings: ErpSettings;
  onClose: () => void;
}> = ({ sale, settings, onClose }) => {
  if (!sale) return null;
  const boxes = Array.from({ length: Math.max(1, sale.boxesCount) }, (_, i) => i + 1);
  const weightPerBox = (sale.grossWeightKg / boxes.length).toFixed(1);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden print:shadow-none print:border-0">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between print:hidden">
          <div>
            <div className="text-sm font-bold">Маркировочные ярлыки на коробки карго · {sale.docNumber}</div>
            <div className="text-[11px] text-slate-300">Мест: {boxes.length} · Итого вес ~{sale.grossWeightKg} кг</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Печать ярлыков</span>
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {boxes.map((num) => (
            <div
              key={num}
              className="border-2 border-slate-900 rounded-xl p-5 flex items-center justify-between gap-4 break-inside-avoid"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
                  {settings.companyName} · {sale.cargoCarrier}
                </div>
                <div className="text-2xl font-black text-slate-900">
                  BOX #{num} / {boxes.length}
                </div>
                <div className="text-sm font-bold text-slate-900">{sale.clientName}</div>
                <div className="text-xs text-slate-600">
                  {sale.clientCity} · {sale.clientPhone}
                </div>
                <div className="text-xs font-mono text-slate-700 pt-1">
                  Заказ: <strong>{sale.docNumber}</strong> · Трек:{' '}
                  <strong>{sale.trackingCode || 'НАЗНАЧАЕТСЯ'}</strong> · ~{weightPerBox} кг
                </div>
              </div>
              <div
                className="shrink-0"
                dangerouslySetInnerHTML={{
                  __html: generateEan13Svg(`${sale.docNumber.replace(/\D/g, '')}${num}`, 168, 60),
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
