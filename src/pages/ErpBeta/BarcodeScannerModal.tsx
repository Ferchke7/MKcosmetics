import React, { useEffect, useRef, useState } from 'react';
import { X, Camera, Flashlight, Volume2, CheckCircle2, Barcode, Keyboard } from 'lucide-react';
import { ErpProduct } from './erpSeedData';

interface BarcodeScannerModalProps {
  isOpen: boolean;
  modeLabel: string; // e.g. "Приёмка (+1 шт)", "Продажа (+1 в заказ)", "Поиск на складе", "Ревизия (+1 факт)"
  products: ErpProduct[];
  continuous?: boolean;
  onScanCode: (code: string) => { matched?: ErpProduct; message: string };
  onClose: () => void;
}

function playScanBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime); // C6 crisp scanner beep
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // ignore audio restrictions
  }
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  isOpen,
  modeLabel,
  products,
  continuous: defaultContinuous = true,
  onScanCode,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectorSupported, setDetectorSupported] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [continuousMode, setContinuousMode] = useState(defaultContinuous);
  const [manualInput, setManualInput] = useState('');
  const [lastFeedback, setLastFeedback] = useState<{ code: string; msg: string; ok: boolean } | null>(null);

  const handleDetected = (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    const now = Date.now();
    if (lastScanRef.current.code === clean && now - lastScanRef.current.at < 1300) {
      return;
    }
    lastScanRef.current = { code: clean, at: now };

    playScanBeep();
    if (navigator.vibrate) {
      navigator.vibrate(55);
    }

    const res = onScanCode(clean);
    setLastFeedback({
      code: clean,
      msg: res.message,
      ok: Boolean(res.matched),
    });

    if (!continuousMode && res.matched) {
      setTimeout(() => onClose(), 450);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    let rafId = 0;

    async function startCamera() {
      setCameraError(null);
      const hasBarcodeApi = 'BarcodeDetector' in window;
      setDetectorSupported(hasBarcodeApi);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Браузер не передал доступ к камере (используйте HTTPS или введите штрихкод ниже).');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraActive(true);

        const track = stream.getVideoTracks()[0];
        if (track && typeof track.getCapabilities === 'function') {
          const caps: any = track.getCapabilities();
          if (caps && caps.torch) {
            setTorchSupported(true);
          }
        }

        if (hasBarcodeApi) {
          const DetectorClass = (window as any).BarcodeDetector;
          const detector = new DetectorClass({
            formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'qr_code'],
          });

          const loop = async () => {
            if (cancelled) return;
            if (videoRef.current && videoRef.current.readyState >= 2) {
              try {
                const barcodes = await detector.detect(videoRef.current);
                if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                  handleDetected(String(barcodes[0].rawValue));
                }
              } catch {
                // ignore frame decode error
              }
            }
            rafId = window.requestAnimationFrame(loop);
          };
          rafId = window.requestAnimationFrame(loop);
        }
      } catch {
        setCameraError('Разрешите доступ к камере смартфона или используйте ручной/Bluetooth-сканер ниже.');
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraActive(false);
      setTorchOn(false);
    };
  }, [isOpen, continuousMode]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await (track as any).applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-[#161210] text-[#FAF7F2] w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl border border-[#A6784D]/40 overflow-hidden shadow-2xl flex flex-col max-h-[94dvh]">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#A6784D]/25 border border-[#A6784D]/50 flex items-center justify-center shrink-0">
              <Camera className="w-4 h-4 text-[#E6C39C]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">ТСД Сканер штрихкодов (EAN-13 / 880)</div>
              <div className="text-[11px] text-[#E6C39C] truncate">Режим: {modeLabel}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2 rounded-xl border text-xs cursor-pointer ${
                  torchOn ? 'bg-amber-400 text-black border-amber-300' : 'bg-white/10 text-white border-white/15'
                }`}
                title="Фонарик камеры"
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative bg-black aspect-[16/10] w-full overflow-hidden flex items-center justify-center">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />

          {/* Laser Guide Overlay */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-6">
            <div className="w-full max-w-xs h-32 rounded-2xl border-2 border-[#E6C39C]/80 relative shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]">
              <div className="absolute left-2 right-2 top-1/2 -translate-y-1/2 h-0.5 bg-red-500 shadow-[0_0_10px_#ef4444] animate-pulse" />
            </div>
          </div>

          {!cameraActive && (
            <div className="absolute inset-0 bg-[#161210]/95 flex flex-col items-center justify-center p-5 text-center">
              <Barcode className="w-9 h-9 text-[#A6784D] mb-2" />
              <p className="text-xs text-white/80 max-w-xs">
                {cameraError || 'Подключение камеры смартфона...'}
              </p>
            </div>
          )}

          {cameraActive && !detectorSupported && (
            <div className="absolute bottom-2 left-2 right-2 bg-amber-950/90 border border-amber-400/40 rounded-xl px-3 py-1.5 text-[11px] text-amber-200 text-center">
              Для авто-распознавания в iOS Safari используйте Bluetooth-сканер или быстрый ввод штрихкода ниже (в Chrome Android камера сканирует автоматически).
            </div>
          )}
        </div>

        {/* Controls & Manual / Hardware Wedge Input */}
        <div className="p-4 space-y-3 overflow-y-auto">
          {/* Continuous Toggle */}
          <div className="flex items-center justify-between text-xs bg-white/5 px-3 py-2 rounded-xl border border-white/10">
            <span className="flex items-center gap-1.5 text-white/85">
              <Volume2 className="w-3.5 h-3.5 text-[#E6C39C]" />
              Поточный режим (не закрывать после пика)
            </span>
            <button
              type="button"
              onClick={() => setContinuousMode(!continuousMode)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                continuousMode ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40' : 'bg-white/10 text-white/60'
              }`}
            >
              {continuousMode ? 'ВКЛ' : '1 СКАН'}
            </button>
          </div>

          {/* Last Scan Toast */}
          {lastFeedback && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                lastFeedback.ok
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="font-mono text-[11px] opacity-80">{lastFeedback.code}</div>
                <div className="font-bold truncate">{lastFeedback.msg}</div>
              </div>
            </div>
          )}

          {/* USB / Bluetooth HID Scanner or Manual Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!manualInput.trim()) return;
              handleDetected(manualInput);
              setManualInput('');
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Keyboard className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Штрихкод 880... или пик Bluetooth-сканером"
                autoFocus
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder:text-white/40 outline-none focus:border-[#E6C39C] font-mono"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-[#A6784D] hover:bg-[#91663E] text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              Пик +1
            </button>
          </form>

          {/* Instant Demo Tap Chips for Testing Without Physical Box */}
          <div className="space-y-1.5 pt-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-white/45">
              Быстрый тест сканера (нажмите как будто навели камеру на коробку):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {products.slice(0, 5).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleDetected(p.sku)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] text-left cursor-pointer transition-colors"
                >
                  <span className="font-mono text-[#E6C39C] mr-1.5">{p.sku.slice(-6)}</span>
                  <span className="text-white/90">{p.brand}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
