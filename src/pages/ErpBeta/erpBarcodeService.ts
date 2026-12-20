import { ErpProduct } from './erpSeedData';

export type BarcodeLookupSource =
  | 'warehouse'
  | 'catalog'
  | 'openbeautyfacts'
  | 'openfoodfacts'
  | 'upcitemdb'
  | 'unknown';

export interface BarcodeResolution {
  found: boolean;
  source: BarcodeLookupSource;
  rawCode: string;
  gtin: string;
  country: string;
  expDate?: string;
  batchCode?: string;
  existingProduct?: ErpProduct;
  suggested?: {
    title: string;
    brand: string;
    category: string;
    quantity?: string;
    weightGrams: number;
    description?: string;
    photoUrl?: string;
    retailKrw?: number;
    stock?: number;
  };
}

export const SOURCE_BADGE_MAP: Record<BarcodeLookupSource, { label: string; cls: string }> = {
  warehouse: { label: 'На складе MK ERP', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  catalog: { label: 'Каталог сайта', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  openbeautyfacts: { label: 'Open Beauty Facts', cls: 'bg-violet-100 text-violet-800 border-violet-200' },
  openfoodfacts: { label: 'Open Food Facts', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  upcitemdb: { label: 'UPC Global DB', cls: 'bg-sky-100 text-sky-800 border-sky-200' },
  unknown: { label: 'Новый штрихкод', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

function formatGS1Date(yymmdd: string): string {
  if (!/^\d{6}$/.test(yymmdd)) return '';
  const yy = Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  let dd = Number(yymmdd.slice(4, 6));
  if (mm < 1 || mm > 12 || dd > 31) return '';
  if (dd === 0) dd = 28;
  return `20${String(yy).padStart(2, '0')}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
}

export function parseGS1Client(raw: string): { gtin: string; expDate?: string; batchCode?: string } {
  const s = raw.trim();
  const parensGtin = s.match(/\(01\)(\d{13,14})/);
  if (parensGtin) {
    const rawGtin = parensGtin[1];
    const gtin = rawGtin.length === 14 && rawGtin.startsWith('0') ? rawGtin.slice(1) : rawGtin;
    const expM = s.match(/\(17\)(\d{6})/);
    const lotM = s.match(/\(10\)([^\(\x1d]+)/);
    return {
      gtin,
      expDate: expM ? formatGS1Date(expM[1]) : undefined,
      batchCode: lotM ? lotM[1].trim() : undefined,
    };
  }
  const rawM = s.match(/^01(\d{14})/);
  if (rawM && s.length > 16) {
    const expM = s.match(/(?:^|\x1d|01\d{14})17(\d{6})/);
    const lotM = s.match(/(?:\x1d|17\d{6})10([^\x1d]{1,20})/);
    return {
      gtin: rawM[1].startsWith('0') ? rawM[1].slice(1) : rawM[1],
      expDate: expM ? formatGS1Date(expM[1]) : undefined,
      batchCode: lotM ? lotM[1].trim() : undefined,
    };
  }
  const digits = s.replace(/\D/g, '');
  if (digits.length === 14 && digits.startsWith('0')) {
    return { gtin: digits.slice(1) };
  }
  return { gtin: digits || s };
}

export function lookupGS1CountryClient(gtin: string): string {
  if (gtin.length < 3) return '';
  const p = Number(gtin.slice(0, 3));
  if (p === 880) return 'Южная Корея';
  if ((p >= 450 && p <= 459) || (p >= 490 && p <= 499)) return 'Япония';
  if (p >= 690 && p <= 699) return 'Китай';
  if (p >= 460 && p <= 469) return 'Россия';
  if (p === 487) return 'Казахстан';
  if (p === 478) return 'Узбекистан';
  if (p === 470) return 'Кыргызстан';
  if (p === 481) return 'Беларусь';
  if (p === 482) return 'Украина';
  if (p >= 300 && p <= 379) return 'Франция';
  if (p >= 400 && p <= 440) return 'Германия';
  if (p >= 800 && p <= 839) return 'Италия';
  if (p >= 840 && p <= 849) return 'Испания';
  if (p >= 500 && p <= 509) return 'Великобритания';
  if (p >= 0 && p <= 139) return 'США / Канада';
  if (p >= 868 && p <= 869) return 'Турция';
  if (p === 590) return 'Польша';
  if (p === 471) return 'Тайвань';
  if (p === 885) return 'Таиланд';
  return '';
}

/**
 * Full Бизнес.Ру / МойСклад style barcode lookup:
 * 1. Local ERP warehouse DB (instant 0ms)
 * 2. Go Backend Proxy `/api/erp/barcode/{code}` (SQLite catalog + Open Beauty Facts + Open Food Facts + UPCitemdb)
 * 3. Direct Open Beauty Facts CORS fallback (in case local dev runs without Go proxy)
 */
export async function lookupBarcodeIntelligence(
  rawCode: string,
  warehouseProducts: ErpProduct[]
): Promise<BarcodeResolution> {
  const parsed = parseGS1Client(rawCode);
  const gtin = parsed.gtin;
  const country = lookupGS1CountryClient(gtin);

  // 1. Exact or suffix match inside our own warehouse
  const cleanLower = gtin.toLowerCase();
  const existing = warehouseProducts.find(
    (p) =>
      p.sku.toLowerCase() === cleanLower ||
      (cleanLower.length >= 6 && p.sku.toLowerCase().endsWith(cleanLower)) ||
      p.sku.toLowerCase() === rawCode.trim().toLowerCase()
  );

  if (existing) {
    return {
      found: true,
      source: 'warehouse',
      rawCode,
      gtin,
      country: existing.country || country,
      expDate: parsed.expDate || existing.expDate,
      batchCode: parsed.batchCode || existing.batchCode,
      existingProduct: existing,
    };
  }

  // 2. Ask Go backend multi-source barcode intelligence proxy
  try {
    const resp = await fetch(`/api/erp/barcode/${encodeURIComponent(rawCode.trim())}`);
    if (resp.ok) {
      const data = await resp.json();
      if (data && data.success) {
        if (data.found && data.product) {
          return {
            found: true,
            source: (data.source || 'catalog') as BarcodeLookupSource,
            rawCode,
            gtin: data.gtin || gtin,
            country: data.country || country,
            expDate: data.expDate || parsed.expDate,
            batchCode: data.batchCode || parsed.batchCode,
            suggested: {
              title: data.product.title,
              brand: data.product.brand || 'K-Beauty',
              category: data.product.category || 'Косметика',
              quantity: data.product.quantity,
              weightGrams: Number(data.product.weightGrams) || 230,
              description: data.product.description,
              photoUrl: data.product.photoUrl,
              retailKrw: Number(data.product.priceKrw) || undefined,
              stock: Number(data.product.stock) || undefined,
            },
          };
        }
        return {
          found: false,
          source: 'unknown',
          rawCode,
          gtin: data.gtin || gtin,
          country: data.country || country,
          expDate: data.expDate || parsed.expDate,
          batchCode: data.batchCode || parsed.batchCode,
        };
      }
    }
  } catch {
    // Fall through to direct browser Open Beauty Facts lookup
  }

  // 3. Direct Open Beauty Facts CORS fallback
  try {
    const obf = await fetch(
      `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(gtin)}.json?fields=product_name,product_name_ru,product_name_en,brands,quantity,categories,image_front_url,image_url`
    );
    if (obf.ok) {
      const j = await obf.json();
      if (j && j.status === 1 && j.product) {
        const title = j.product.product_name_ru || j.product.product_name || j.product.product_name_en;
        if (title) {
          return {
            found: true,
            source: 'openbeautyfacts',
            rawCode,
            gtin,
            country,
            expDate: parsed.expDate,
            batchCode: parsed.batchCode,
            suggested: {
              title: j.product.quantity ? `${title} ${j.product.quantity}` : title,
              brand: (j.product.brands || 'K-Beauty').split(',')[0].trim(),
              category: (j.product.categories || 'Косметика').split(',')[0].trim(),
              quantity: j.product.quantity,
              weightGrams: 230,
              photoUrl: j.product.image_front_url || j.product.image_url,
            },
          };
        }
      }
    }
  } catch {
    // ignore offline error
  }

  return {
    found: false,
    source: 'unknown',
    rawCode,
    gtin,
    country,
    expDate: parsed.expDate,
    batchCode: parsed.batchCode,
  };
}

/* ============================================================================
   PURE TYPESCRIPT EAN-13 SVG BARCODE GENERATOR (Scannable Retail Labels!)
   ============================================================================ */
const L_CODES = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const G_CODES = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const R_CODES = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];
const PARITY_MAP = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

export function computeEan13CheckDigit(first12: string): string {
  const digits = first12.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

export function normalizeToEan13(code: string): string {
  const digits = code.replace(/\D/g, '');
  if (digits.length === 13) return digits;
  const first12 = digits.padStart(12, '8').slice(0, 12);
  return first12 + computeEan13CheckDigit(first12);
}

export function generateEan13Svg(code: string, width = 200, height = 64): string {
  const ean = normalizeToEan13(code);
  const first = Number(ean[0]);
  const parity = PARITY_MAP[first];

  let bits = '101'; // Left guard
  for (let i = 1; i <= 6; i++) {
    const d = Number(ean[i]);
    bits += parity[i - 1] === 'L' ? L_CODES[d] : G_CODES[d];
  }
  bits += '01010'; // Center guard
  for (let i = 7; i <= 12; i++) {
    bits += R_CODES[Number(ean[i])];
  }
  bits += '101'; // Right guard

  const quietZone = 8;
  const totalModules = bits.length + quietZone * 2;
  const moduleW = width / totalModules;
  const barH = height - 15;

  const rects: string[] = [];
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      const isGuard = i < 3 || (i >= 45 && i < 50) || i >= 92;
      const h = isGuard ? barH + 5 : barH;
      rects.push(
        `<rect x="${((i + quietZone) * moduleW).toFixed(2)}" y="2" width="${(moduleW + 0.05).toFixed(2)}" height="${h}" fill="#111827"/>`
      );
    }
  }

  const label = `${ean[0]} ${ean.slice(1, 7)} ${ean.slice(7, 13)}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#fff;display:block">` +
    rects.join('') +
    `<text x="${width / 2}" y="${height - 2}" text-anchor="middle" font-family="monospace" font-size="10.5" font-weight="700" letter-spacing="1.2" fill="#111827">${label}</text>` +
    `</svg>`
  );
}
