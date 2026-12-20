import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  X,
  Camera,
  Image as ImageIcon,
  Keyboard,
  Loader2,
  Package,
  Plus,
  ExternalLink,
  CheckCircle2,
  Globe2,
  MapPin,
  Calendar,
  Truck,
  Barcode,
  Volume2,
} from 'lucide-react';
import { ErpProduct } from './erpSeedData';
import {
  BarcodeResolution,
  SOURCE_BADGE_MAP,
  lookupBarcodeIntelligence,
} from './erpBarcodeService';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  mode: 'lookup' | 'reception' | 'sales' | 'audit';
  products: ErpProduct[];
  onQuickAction: (product: ErpProduct, action: 'reception' | 'sales' | 'audit' | 'passport') => void;
  onCreateFromBarcode: (resolution: BarcodeResolution, autoAddMode?: 'reception' | 'sales' | 'none') => void;
  onClose: () => void;
}

function fmtKrw(n: number): string {
  return `${Math.round(n).toLocaleString('ru-RU')} ₩`;
}

function playBeep(ok = true) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(ok ? 1046.5 : 440, ctx.currentTime);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (ok ? 0.11 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
  } catch {
    // ignore audio restrictions
  }
}

const MODE_LABELS = {
  lookup: 'Умный поиск товара и паспорта',
  reception: 'Приёмка на склад (+1 к накладной)',
  sales: 'Продажа / Касса (+1 в заказ)',
  audit: 'Ревизия полок (+1 фактический остаток)',
};

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  mode,
  products,
  onQuickAction,
  onCreateFromBarcode,
  onClose,
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const containerId = 'mk-erp-html5-qrcode-reader';

  const [cameraState, setCameraState] = useState<'starting' | 'running' | 'error'>('starting');
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [continuousMode, setContinuousMode] = useState(mode !== 'lookup');
  const [resolution, setResolution] = useState<BarcodeResolution | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const productsRef = useRef(products);
  productsRef.current = products;

  const processScannedCode = async (rawCode: string, fromCamera = false) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const now = Date.now();
    if (fromCamera && lastScanRef.current.code === clean && now - lastScanRef.current.at < 2200) {
      return;
    }
    lastScanRef.current = { code: clean, at: now };

    setIsLookingUp(true);
    setActionToast(null);
    const res = await lookupBarcodeIntelligence(clean, productsRef.current);
    setIsLookingUp(false);
    setResolution(res);

    if (res.existingProduct) {
      playBeep(true);
      if (navigator.vibrate) navigator.vibrate(55);
      if (mode !== 'lookup' && continuousMode) {
        onQuickAction(res.existingProduct, mode);
        setActionToast(`+1 выполнено: ${res.existingProduct.title}`);
      }
    } else if (res.found) {
      playBeep(true);
      if (navigator.vibrate) navigator.vibrate([40, 40, 40]);
    } else {
      playBeep(false);
      if (navigator.vibrate) navigator.vibrate(120);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setResolution(null);
    setActionToast(null);
    setCameraState('starting');
    setCameraError('');
    setContinuousMode(mode !== 'lookup');

    const startScanner = async () => {
      try {
        await new Promise((r) => setTimeout(r, 80));
        if (cancelled) return;
        const el = document.getElementById(containerId);
        if (!el) return;

        const qr = new Html5Qrcode(containerId, {
          verbose: false,
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.DATA_MATRIX,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true,
          },
        });
        scannerRef.current = qr;

        await qr.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: (vw, vh) => {
              const w = Math.min(310, Math.max(200, Math.floor(vw * 0.82)));
              const h = Math.min(150, Math.max(100, Math.floor(vh * 0.48)));
              return { width: w, height: h };
            },
            aspectRatio: 1.6,
          },
          (decodedText) => {
            if (!cancelled) processScannedCode(decodedText, true);
          },
          () => {
            // frame miss — expected
          }
        );
        if (!cancelled) setCameraState('running');
      } catch (err: any) {
        if (!cancelled) {
          setCameraState('error');
          setCameraError(
            err?.message?.includes('Permission') || err?.name === 'NotAllowedError'
              ? 'Разрешите браузеру доступ к камере или используйте кнопку «Фото штрихкода» / ввод ниже.'
              : 'Камера недоступна на этом устройстве — используйте кнопку «Фото штрихкода» или Bluetooth-сканер.'
          );
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      const qr = scannerRef.current;
      scannerRef.current = null;
      if (qr) {
        try {
          if (qr.isScanning) {
            qr.stop()
              .then(() => qr.clear())
              .catch(() => {});
          } else {
            qr.clear();
          }
        } catch {
          // ignore
        }
      }
    };
  }, [isOpen, mode]);

  const handlePhotoScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsLookingUp(true);
    try {
      let qr = scannerRef.current;
      if (!qr) {
        qr = new Html5Qrcode(containerId, { verbose: false });
      }
      const decoded = await qr.scanFile(file, false);
      await processScannedCode(decoded, false);
    } catch {
      setIsLookingUp(false);
      setActionToast('Не удалось распознать штрихкод на фото — попробуйте ближе и без блика.');
    }
  };

  if (!isOpen) return null;

  const badge = resolution ? SOURCE_BADGE_MAP[resolution.source] : null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white text-slate-900 w-full sm:max-w-xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[95dvh]">
        {/* Header */}
        <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Barcode className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">Умный сканер штрихкодов (EAN-13 / GS1)</div>
              <div className="text-[11px] text-slate-300 truncate">{MODE_LABELS[mode]}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="relative bg-slate-950 min-h-[210px] sm:min-h-[250px] w-full overflow-hidden flex items-center justify-center">
          <div id={containerId} className="w-full" />

          {cameraState !== 'running' && (
            <div className="absolute inset-0 bg-slate-950/92 flex flex-col items-center justify-center p-5 text-center text-white">
              {cameraState === 'starting' ? (
                <>
                  <Loader2 className="w-7 h-7 animate-spin text-amber-400 mb-2" />
                  <p className="text-xs text-slate-300">Запуск камеры (iOS Safari / Android Chrome / Webcam)...</p>
                </>
              ) : (
                <>
                  <Camera className="w-8 h-8 text-slate-400 mb-2" />
                  <p className="text-xs text-slate-300 max-w-sm leading-relaxed">{cameraError}</p>
                </>
              )}
            </div>
          )}

          {isLookingUp && (
            <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center gap-2 text-white text-xs font-semibold">
              <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
              <span>Поиск в базе склада, каталоге и Open Beauty Facts...</span>
            </div>
          )}
        </div>

        {/* Body Controls & Rich Recognition Result */}
        <div className="p-4 space-y-3 overflow-y-auto">
          {/* Manual Input + Photo Fallback */}
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualInput.trim()) return;
                processScannedCode(manualInput, false);
                setManualInput('');
              }}
              className="flex gap-2 flex-1 min-w-[220px]"
            >
              <div className="relative flex-1">
                <Keyboard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="EAN-13, GS1-128 или пик сканером..."
                  autoFocus
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 text-xs font-mono outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Найти
              </button>
            </form>

            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-semibold cursor-pointer shrink-0">
              <ImageIcon className="w-3.5 h-3.5 text-slate-700" />
              <span>Фото</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoScan}
                className="hidden"
              />
            </label>
          </div>

          {/* Continuous toggle */}
          {mode !== 'lookup' && (
            <div className="flex items-center justify-between text-[11px] bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
              <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                <Volume2 className="w-3.5 h-3.5 text-slate-500" />
                Поточное сканирование (сразу +1 при распознавании)
              </span>
              <button
                type="button"
                onClick={() => setContinuousMode(!continuousMode)}
                className={`px-2 py-0.5 rounded font-semibold cursor-pointer ${
                  continuousMode ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {continuousMode ? 'ВКЛ' : 'ВЫКЛ'}
              </button>
            </div>
          )}

          {actionToast && (
            <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">{actionToast}</span>
            </div>
          )}

          {/* RICH RECOGNITION CARD (Like Бизнес.Ру / МойСклад) */}
          {resolution && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge?.cls}`}>
                    {badge?.label}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{resolution.gtin}</span>
                </div>
                {resolution.country && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-600 font-medium">
                    <Globe2 className="w-3 h-3 text-slate-400" />
                    {resolution.country}
                  </span>
                )}
              </div>

              {resolution.existingProduct ? (
                /* 1. FOUND IN OUR WAREHOUSE */
                <div className="space-y-3">
                  <div className="flex gap-3">
                    <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                      {resolution.existingProduct.photoUrl ? (
                        <img
                          src={resolution.existingProduct.photoUrl}
                          alt={resolution.existingProduct.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-6 h-6 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[11px] font-bold uppercase text-amber-700">
                        {resolution.existingProduct.brand} · {resolution.existingProduct.category}
                      </div>
                      <div className="text-sm font-bold text-slate-900 leading-snug">
                        {resolution.existingProduct.title}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600 pt-0.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          Ячейка {resolution.existingProduct.shelfLocation}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          EXP {resolution.existingProduct.expDate}
                        </span>
                        <span className="font-mono font-bold text-emerald-700">
                          Остаток: {resolution.existingProduct.stock} {resolution.existingProduct.unit}
                        </span>
                      </div>
                    </div>
                  </div>

                  {resolution.existingProduct.lastReceivedDate && (
                    <div className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        Последний приход: <strong>{resolution.existingProduct.lastReceivedDate}</strong>
                        {resolution.existingProduct.lastSupplier ? ` от ${resolution.existingProduct.lastSupplier}` : ''}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-2">
                    <span>
                      Опт: <strong className="font-mono">{fmtKrw(resolution.existingProduct.wholesaleKrw)}</strong>
                    </span>
                    <span>
                      Розница: <strong className="font-mono">{fmtKrw(resolution.existingProduct.retailKrw)}</strong>
                    </span>
                    <span>
                      Вес: <strong className="font-mono">{resolution.existingProduct.weightGrams} г</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onQuickAction(resolution.existingProduct!, 'reception');
                        setActionToast(`+1 добавлен в Приёмку: ${resolution.existingProduct!.title}`);
                      }}
                      className="flex-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      +1 в Приёмку
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onQuickAction(resolution.existingProduct!, 'sales');
                        setActionToast(`+1 добавлен в Продажу: ${resolution.existingProduct!.title}`);
                      }}
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      +1 в Продажу
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onQuickAction(resolution.existingProduct!, 'passport');
                        onClose();
                      }}
                      className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Паспорт</span>
                    </button>
                  </div>
                </div>
              ) : resolution.suggested ? (
                /* 2. AUTO-DETECTED FROM STORE CATALOG / OPEN BEAUTY FACTS / UPC */
                <div className="space-y-3">
                  <div className="flex gap-3">
                    <div className="w-16 h-16 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                      {resolution.suggested.photoUrl ? (
                        <img
                          src={resolution.suggested.photoUrl}
                          alt={resolution.suggested.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-6 h-6 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-bold uppercase text-violet-700">
                        {resolution.suggested.brand} · {resolution.suggested.category}
                      </div>
                      <div className="text-sm font-bold text-slate-900 leading-snug">
                        {resolution.suggested.title}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">
                        Определено автоматически! Вес ~{resolution.suggested.weightGrams} г
                        {resolution.suggested.retailKrw ? ` · Цена сайта ${fmtKrw(resolution.suggested.retailKrw)}` : ''}
                        {resolution.expDate ? ` · EXP ${resolution.expDate}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onCreateFromBarcode(resolution, mode === 'reception' ? 'reception' : mode === 'sales' ? 'sales' : 'none');
                        onClose();
                      }}
                      className="flex-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {mode === 'reception'
                          ? 'Создать карточку и +1 в приёмку'
                          : mode === 'sales'
                          ? 'Создать карточку и +1 в заказ'
                          : 'Завести карточку на склад'}
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                /* 3. UNKNOWN EVERYWHERE — SHOW GS1 COUNTRY/EXP + 1-TAP CREATE */
                <div className="space-y-2.5 text-xs">
                  <div className="text-slate-700">
                    Товар с кодом <span className="font-mono font-bold">{resolution.gtin}</span> ещё не заведён на складе и не найден в открытых базах Open Beauty Facts.
                    {resolution.country && (
                      <span className="block mt-0.5 text-slate-600">
                        Определена страна производителя по префиксу GS1: <strong>{resolution.country}</strong>
                        {resolution.expDate ? ` · EXP ${resolution.expDate}` : ''}
                        {resolution.batchCode ? ` · Партия ${resolution.batchCode}` : ''}.
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateFromBarcode(resolution, mode === 'reception' ? 'reception' : 'none');
                      onClose();
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Создать новый товар с этим штрихкодом</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Quick Demo Barcodes (Both local + real external Korean EAN-13!) */}
          <div className="pt-1 space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Быстрый тест определения (без камеры):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {products.slice(0, 3).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => processScannedCode(p.sku, false)}
                  className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                >
                  <span className="font-mono text-slate-500 mr-1">{p.sku.slice(-6)}</span>
                  {p.brand}
                </button>
              ))}
              <button
                type="button"
                onClick={() => processScannedCode('8809416470009', false)}
                className="px-2 py-1 rounded-md bg-violet-50 hover:bg-violet-100 border border-violet-200 text-[11px] text-violet-800 font-semibold cursor-pointer"
                title="Реальный тест внешнего поиска COSRX / K-Beauty в Open Beauty Facts"
              >
                🌍 Тест Open Beauty Facts (COSRX)
              </button>
              <button
                type="button"
                onClick={() => processScannedCode('(01)08801051942019(17)281130(10)LG2611A', false)}
                className="px-2 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] text-amber-800 font-semibold cursor-pointer"
              >
                📦 Тест GS1-128 (EXP+Партия)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
