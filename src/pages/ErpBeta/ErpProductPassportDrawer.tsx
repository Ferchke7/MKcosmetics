import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Package,
  Printer,
  History,
  Tag,
  Edit3,
  Save,
  MapPin,
  Calendar,
  Globe2,
  Truck,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';
import { ErpProduct, ErpStockMovement, RolePermissions } from './erpSeedData';
import { generateEan13Svg } from './erpBarcodeService';

interface ErpProductPassportDrawerProps {
  product: ErpProduct | null;
  movements: ErpStockMovement[];
  perms: RolePermissions;
  warehouses: string[];
  onSave: (updated: ErpProduct) => void;
  onPrintLabels: (products: ErpProduct[]) => void;
  onQuickAddReception: (product: ErpProduct) => void;
  onQuickAddSale: (product: ErpProduct) => void;
  onClose: () => void;
}

function fmtKrw(n: number): string {
  return `${Math.round(n).toLocaleString('ru-RU')} ₩`;
}

const MV_LABELS: Record<ErpStockMovement['type'], { label: string; cls: string }> = {
  reception: { label: 'Приёмка', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  sale: { label: 'Продажа', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  writeoff: { label: 'Списание', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  audit: { label: 'Ревизия', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  storno: { label: 'Сторно', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  initial: { label: 'Нач. остаток', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const ErpProductPassportDrawer: React.FC<ErpProductPassportDrawerProps> = ({
  product,
  movements,
  perms,
  warehouses,
  onSave,
  onPrintLabels,
  onQuickAddReception,
  onQuickAddSale,
  onClose,
}) => {
  const [tab, setTab] = useState<'overview' | 'movements' | 'edit'>('overview');
  const [draft, setDraft] = useState<ErpProduct | null>(product);

  useEffect(() => {
    setDraft(product ? { ...product } : null);
    setTab('overview');
  }, [product?.id]);

  const skuMovements = useMemo(() => {
    if (!product) return [];
    return movements.filter((m) => m.productId === product.id || m.sku === product.sku);
  }, [movements, product]);

  const barcodeSvg = useMemo(() => {
    if (!product) return '';
    return generateEan13Svg(product.sku, 220, 68);
  }, [product?.sku]);

  if (!product || !draft) return null;

  const wholesaleMargin =
    product.wholesaleKrw > 0
      ? Math.round(((product.wholesaleKrw - product.costKrw) / product.wholesaleKrw) * 100)
      : 0;
  const retailMargin =
    product.retailKrw > 0
      ? Math.round(((product.retailKrw - product.costKrw) / product.retailKrw) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
              {product.photoUrl ? (
                <img src={product.photoUrl} alt={product.title} className="w-full h-full object-cover" />
              ) : (
                <Package className="w-6 h-6 text-slate-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  {product.brand}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-200 font-mono text-[10px] font-bold">
                  {product.shelfLocation}
                </span>
                {product.country && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                    <Globe2 className="w-3 h-3" /> {product.country}
                  </span>
                )}
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug mt-0.5">
                {product.title}
              </h3>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5">EAN-13: {product.sku}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 border-b border-slate-200 flex items-center gap-5 bg-white text-xs font-semibold">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`py-3 border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'overview' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Паспорт и Этикетка</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`py-3 border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              tab === 'movements' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Движение ({skuMovements.length})</span>
          </button>
          {perms.canManageStockAndReception && (
            <button
              type="button"
              onClick={() => setTab('edit')}
              className={`py-3 border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                tab === 'edit' ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Редактировать</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === 'overview' && (
            <>
              {/* Stock & Location KPIs */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Остаток</div>
                  <div
                    className={`text-lg font-extrabold font-mono tabular-nums mt-0.5 ${
                      product.stock <= product.minStock ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {product.stock} {product.unit}
                  </div>
                  <div className="text-[10px] text-slate-500">Мин. порог: {product.minStock}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Размещение</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5 inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" />
                    {product.shelfLocation}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">{product.warehouse}</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">Партия / EXP</div>
                  <div className="text-sm font-bold font-mono text-slate-900 mt-0.5 inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {product.expDate}
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">LOT: {product.batchCode}</div>
                </div>
              </div>

              {/* Last Reception Metadata */}
              {product.lastReceivedDate && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex items-center gap-2 text-emerald-900">
                  <Truck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Последний приход: <strong>{product.lastReceivedDate}</strong>
                    {product.lastSupplier ? ` · Поставщик: ${product.lastSupplier}` : ''}
                  </span>
                </div>
              )}

              {/* Price Tiers Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Ценовая матрица и маржинальность (KRW ₩)
                </div>
                <div className="divide-y divide-slate-100">
                  {perms.canSeeCostAndProfit && (
                    <div className="px-3.5 py-2.5 flex justify-between items-center">
                      <span className="text-slate-600">Средневзвешенная себестоимость</span>
                      <span className="font-mono font-bold text-slate-900">{fmtKrw(product.costKrw)}</span>
                    </div>
                  )}
                  <div className="px-3.5 py-2.5 flex justify-between items-center">
                    <span className="text-slate-600">Крупный опт (от 2M ₩)</span>
                    <span className="font-mono font-bold text-emerald-700">
                      {fmtKrw(product.wholesaleKrw)}
                      {perms.canSeeCostAndProfit && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          маржа {wholesaleMargin}%
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between items-center">
                    <span className="text-slate-600">Мелкий опт (от 500k ₩)</span>
                    <span className="font-mono font-bold text-slate-800">{fmtKrw(product.smallWholesaleKrw)}</span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between items-center">
                    <span className="text-slate-600">Розничная цена (витрина)</span>
                    <span className="font-mono font-bold text-slate-900">
                      {fmtKrw(product.retailKrw)}
                      {perms.canSeeCostAndProfit && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          маржа {retailMargin}%
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 flex justify-between items-center">
                    <span className="text-slate-600">Вес брутто для расчёта карго</span>
                    <span className="font-mono font-semibold text-slate-700">{product.weightGrams} г</span>
                  </div>
                </div>
              </div>

              {/* Real Scannable EAN-13 Barcode Preview + Thermal Label Print */}
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-4 flex flex-col items-center gap-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Штрихкод и термоэтикетка 58×40 мм
                </div>
                <div
                  className="p-2 border border-slate-200 rounded-lg bg-white"
                  dangerouslySetInnerHTML={{ __html: barcodeSvg }}
                />
                <button
                  type="button"
                  onClick={() => onPrintLabels([product])}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-amber-300" />
                  <span>Печать термоэтикетки (ценник + EAN-13)</span>
                </button>
              </div>
            </>
          )}

          {tab === 'movements' && (
            <div className="space-y-2">
              {skuMovements.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  По этому товару пока нет зафиксированных движений после последнего импорта.
                </div>
              ) : (
                skuMovements.map((mv) => {
                  const st = MV_LABELS[mv.type];
                  return (
                    <div key={mv.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            mv.deltaQty >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {mv.deltaQty >= 0 ? <ArrowDownLeft className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                            <span className="font-mono font-bold text-slate-900">{mv.docNumber}</span>
                            <span className="text-[11px] text-slate-400 font-mono">{mv.timestamp}</span>
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                            {mv.counterparty} · Оператор: {mv.operator}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono font-extrabold text-sm ${
                            mv.deltaQty >= 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {mv.deltaQty > 0 ? `+${mv.deltaQty}` : mv.deltaQty} шт
                        </div>
                        <div className="text-[10px] font-mono text-slate-500">Ост: {mv.balanceAfter}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'edit' && (
            <form
              id="passport-edit-form"
              onSubmit={(e) => {
                e.preventDefault();
                onSave(draft);
                setTab('overview');
              }}
              className="grid grid-cols-2 gap-3"
            >
              <div className="col-span-2">
                <label className="text-[10px] font-bold uppercase text-slate-500">Наименование</label>
                <input
                  type="text"
                  required
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-semibold outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Штрихкод EAN-13 / SKU</label>
                <input
                  type="text"
                  required
                  value={draft.sku}
                  onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Бренд</label>
                <input
                  type="text"
                  value={draft.brand}
                  onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Склад</label>
                <select
                  value={draft.warehouse}
                  onChange={(e) => setDraft({ ...draft, warehouse: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 bg-white"
                >
                  {warehouses.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Ячейка стеллажа</label>
                <input
                  type="text"
                  value={draft.shelfLocation}
                  onChange={(e) => setDraft({ ...draft, shelfLocation: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Вес ед. (г)</label>
                <input
                  type="number"
                  value={draft.weightGrams}
                  onChange={(e) => setDraft({ ...draft, weightGrams: Number(e.target.value) || 200 })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Мин. остаток (порог)</label>
                <input
                  type="number"
                  value={draft.minStock}
                  onChange={(e) => setDraft({ ...draft, minStock: Number(e.target.value) || 0 })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              {perms.canSeeCostAndProfit && (
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-500">Себестоимость (₩)</label>
                  <input
                    type="number"
                    value={draft.costKrw}
                    onChange={(e) => setDraft({ ...draft, costKrw: Number(e.target.value) || 0 })}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono font-bold"
                  />
                </div>
              )}
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Крупный опт (₩)</label>
                <input
                  type="number"
                  value={draft.wholesaleKrw}
                  onChange={(e) => setDraft({ ...draft, wholesaleKrw: Number(e.target.value) || 0 })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Розница (₩)</label>
                <input
                  type="number"
                  value={draft.retailKrw}
                  onChange={(e) => setDraft({ ...draft, retailKrw: Number(e.target.value) || 0 })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Срок годности EXP</label>
                <input
                  type="date"
                  value={draft.expDate}
                  onChange={(e) => setDraft({ ...draft, expDate: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Партия (LOT)</label>
                <input
                  type="text"
                  value={draft.batchCode}
                  onChange={(e) => setDraft({ ...draft, batchCode: e.target.value })}
                  className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div className="col-span-2 pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Сохранить изменения</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Sticky Footer Quick Actions */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center gap-2">
          {perms.canManageStockAndReception && (
            <button
              type="button"
              onClick={() => {
                onQuickAddReception(product);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              + В приёмку
            </button>
          )}
          {perms.canCreateSales && (
            <button
              type="button"
              onClick={() => {
                onQuickAddSale(product);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              + В продажу
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
