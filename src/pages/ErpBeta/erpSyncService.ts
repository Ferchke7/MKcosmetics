import { catalogApi } from '../../api/catalogApi';
import { ErpProduct, ErpSandboxState, upgradeErpState } from './erpSeedData';

const DEFAULT_ERP_KEY = 'mk2026';
const ERP_KEY_STORAGE = 'mk_erp_cloud_key_v1';

export function getSavedErpKey(): string {
  try {
    return localStorage.getItem(ERP_KEY_STORAGE) || DEFAULT_ERP_KEY;
  } catch {
    return DEFAULT_ERP_KEY;
  }
}

export function setSavedErpKey(key: string): void {
  try {
    localStorage.setItem(ERP_KEY_STORAGE, key.trim() || DEFAULT_ERP_KEY);
  } catch {
    // ignore
  }
}

function buildHeaders(erpKey: string, adminJwt?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-ERP-Key': erpKey || DEFAULT_ERP_KEY,
  };
  if (adminJwt) {
    headers['Authorization'] = `Bearer ${adminJwt}`;
  }
  return headers;
}

export interface RemoteWorkspaceSnapshot {
  exists: boolean;
  version: number;
  state?: ErpSandboxState;
  updatedBy: string;
  updatedAt: string;
}

export async function fetchCloudErpWorkspace(
  erpKey: string,
  adminJwt?: string | null
): Promise<RemoteWorkspaceSnapshot | null> {
  try {
    const res = await fetch('/api/erp/workspace?ws=gwangju-main', {
      method: 'GET',
      headers: buildHeaders(erpKey, adminJwt),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.success) return null;
    return {
      exists: Boolean(data.exists),
      version: Number(data.version) || 0,
      state: data.exists && data.state ? upgradeErpState(data.state) : undefined,
      updatedBy: data.updatedBy || '',
      updatedAt: data.updatedAt || '',
    };
  } catch {
    return null;
  }
}

export async function pushCloudErpWorkspace(
  state: ErpSandboxState,
  updatedBy: string,
  erpKey: string,
  adminJwt?: string | null
): Promise<{ ok: boolean; version?: number; updatedAt?: string }> {
  try {
    const res = await fetch('/api/erp/workspace?ws=gwangju-main', {
      method: 'PUT',
      headers: buildHeaders(erpKey, adminJwt),
      body: JSON.stringify({ state, updatedBy }),
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return {
      ok: Boolean(data?.success),
      version: Number(data?.version) || undefined,
      updatedAt: data?.updatedAt,
    };
  } catch {
    return { ok: false };
  }
}

export async function changeCloudErpKey(
  currentKey: string,
  newKey: string,
  adminJwt?: string | null
): Promise<boolean> {
  try {
    const res = await fetch('/api/erp/update-key?ws=gwangju-main', {
      method: 'POST',
      headers: buildHeaders(currentKey, adminJwt),
      body: JSON.stringify({ newKey }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data?.success) {
      setSavedErpKey(newKey);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Extracts real weight in grams from Korean cosmetic product titles such as:
 * "Numbuzin No.5 Mask 27ml*5ea (200g)", "(720 г)", "145ml", "3pcs Set"
 */
export function estimateWeightGramsFromTitle(title: string, category: string): number {
  const parenGram = title.match(/\((\d{2,4})\s*(?:g|г|гр)\)/i);
  if (parenGram) {
    const g = Number(parenGram[1]);
    if (g >= 20 && g <= 5000) return g;
  }
  const directGram = title.match(/\b(\d{2,4})\s*(?:g|г|гр)\b/i);
  if (directGram) {
    const g = Number(directGram[1]);
    if (g >= 30 && g <= 5000) return g;
  }
  const mlMatch = title.match(/\b(\d{2,4})\s*(?:ml|мл)\b/i);
  if (mlMatch) {
    const ml = Number(mlMatch[1]);
    // Jar/bottle tare weight multiplier (~1.65x net volume)
    if (ml >= 10 && ml <= 2000) return Math.round(ml * 1.65);
  }
  if (/set|набор/i.test(title) || /набор/i.test(category)) {
    return 1150;
  }
  return 230;
}

/**
 * Imports ALL pages of live storefront / b-catalog products into ERP
 * while preserving already customized stock, purchase cost, EXP, or shelf bins!
 */
export async function syncFullStorefrontCatalogIntoErp(
  currentProducts: ErpProduct[],
  onProgress?: (loaded: number, total: number) => void
): Promise<{ merged: ErpProduct[]; addedCount: number; updatedCount: number }> {
  const bySku = new Map<string, ErpProduct>();
  const byTitle = new Map<string, ErpProduct>();

  for (const p of currentProducts) {
    bySku.set(p.sku.trim().toLowerCase(), p);
    byTitle.set(p.title.trim().toLowerCase(), p);
  }

  let page = 1;
  const pageSize = 100;
  let total = 0;
  const allRemote: any[] = [];

  while (page <= 25) {
    const res = await catalogApi.getProducts({ page, pageSize });
    const items = res.items || res.products || [];
    total = res.total || items.length;
    if (items.length === 0) break;
    allRemote.push(...items);
    if (onProgress) onProgress(allRemote.length, Math.max(total, allRemote.length));
    if (allRemote.length >= total || items.length < pageSize) break;
    page += 1;
  }

  let addedCount = 0;
  let updatedCount = 0;
  const nextList = [...currentProducts];

  allRemote.forEach((rp, idx) => {
    const rawCode = String(rp.code || `88099${String(rp.id || idx).padStart(8, '0')}`).trim();
    const title = String(rp.title || rp.name || 'Товар').trim();
    const retail = Math.max(1000, Number(rp.priceKrw) || 25000);
    const wholesale = Math.round((retail * 0.85) / 500) * 500;
    const smallWholesale = Math.round((retail * 0.91) / 500) * 500;
    const estCost = Math.round((retail * 0.64) / 500) * 500;
    const category = String(rp.categoryTitle || 'Каталог');
    const brand = String(rp.brand || 'K-Beauty');
    const photoUrl = rp.photos?.[0]?.w300 || rp.photos?.[0]?.w600 || rp.photos?.[0]?.full || undefined;

    const existing = bySku.get(rawCode.toLowerCase()) || byTitle.get(title.toLowerCase());
    if (existing) {
      existing.retailKrw = retail;
      if (photoUrl && !existing.photoUrl) existing.photoUrl = photoUrl;
      if (rp.stock > 0 && existing.stock === 0) existing.stock = Number(rp.stock);
      updatedCount += 1;
    } else {
      const rackLetter = ['A', 'B', 'C', 'D', 'E'][idx % 5];
      const rackNum = String(((idx >> 2) % 12) + 1).padStart(2, '0');
      const created: ErpProduct = {
        id: `cat_${rp.id || Date.now() + idx}`,
        sku: rawCode,
        title,
        brand,
        category,
        warehouse: 'Кванджу · Основной',
        shelfLocation: `${rackLetter}-${rackNum}`,
        unit: /набор|set/i.test(title) ? 'набор' : 'шт',
        weightGrams: estimateWeightGramsFromTitle(title, category),
        costKrw: estCost,
        smallWholesaleKrw: smallWholesale,
        wholesaleKrw: wholesale,
        retailKrw: retail,
        stock: Number(rp.stock) > 0 ? Number(rp.stock) : rp.inStock ? 12 : 0,
        minStock: 5,
        expDate: '2028-09-30',
        batchCode: `BC-${new Date().getFullYear()}`,
        country: rawCode.startsWith('880') ? 'Южная Корея' : undefined,
        photoUrl,
        isSample: /пробник|саше|sample|mini/i.test(title),
      };
      nextList.push(created);
      bySku.set(rawCode.toLowerCase(), created);
      byTitle.set(title.toLowerCase(), created);
      addedCount += 1;
    }
  });

  return { merged: nextList, addedCount, updatedCount };
}

/**
 * Parses TSV/CSV pasted directly from Бизнес.Ру / Excel / Google Sheets!
 * Expected flexible columns:
 * SKU/Штрихкод | Наименование | Бренд | Остаток | Закупка ₩ | Опт ₩ | Розница ₩ | Срок EXP | Вес (г) | Ячейка
 */
export function importProductsFromSpreadsheetText(
  rawText: string,
  currentProducts: ErpProduct[]
): { merged: ErpProduct[]; importedCount: number; updatedCount: number } {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return { merged: currentProducts, importedCount: 0, updatedCount: 0 };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const nextList = [...currentProducts];
  const bySku = new Map(nextList.map((p) => [p.sku.toLowerCase(), p]));

  let importedCount = 0;
  let updatedCount = 0;

  lines.forEach((line, idx) => {
    const cols = line.split(delimiter).map((c) => c.replace(/^["']|["']$/g, '').trim());
    if (cols.length < 2) return;

    // Skip header row automatically
    if (
      idx === 0 &&
      (/sku|код|артикул|штрих/i.test(cols[0]) || /наимен|товар|title|name/i.test(cols[1]))
    ) {
      return;
    }

    const cleanNum = (s?: string) => {
      if (!s) return 0;
      const n = Number(s.replace(/[^\d.-]/g, ''));
      return Number.isFinite(n) ? n : 0;
    };

    const sku = cols[0] || `88077${String(Date.now() + idx).slice(-8)}`;
    const title = cols[1] || `Товар ${sku}`;
    const brand = cols[2] || 'K-Beauty';
    const stock = cleanNum(cols[3]);
    const costKrw = cleanNum(cols[4]);
    const wholesaleKrw = cleanNum(cols[5]) || Math.round(costKrw * 1.32);
    const retailKrw = cleanNum(cols[6]) || Math.round(wholesaleKrw * 1.18);
    const expDate = /^\d{4}-\d{2}/.test(cols[7] || '') ? cols[7].slice(0, 10) : '2028-10-30';
    const weightGrams = cleanNum(cols[8]) || estimateWeightGramsFromTitle(title, '');
    const shelfLocation = cols[9] || 'A-01';

    const existing = bySku.get(sku.toLowerCase());
    if (existing) {
      existing.title = title || existing.title;
      existing.brand = brand || existing.brand;
      if (cols[3] !== undefined && cols[3] !== '') existing.stock = stock;
      if (costKrw > 0) existing.costKrw = costKrw;
      if (wholesaleKrw > 0) {
        existing.wholesaleKrw = wholesaleKrw;
        existing.smallWholesaleKrw = Math.round((wholesaleKrw + retailKrw) / 2 / 500) * 500;
      }
      if (retailKrw > 0) existing.retailKrw = retailKrw;
      if (cols[7]) existing.expDate = expDate;
      if (weightGrams > 0) existing.weightGrams = weightGrams;
      if (cols[9]) existing.shelfLocation = shelfLocation;
      updatedCount += 1;
    } else {
      const created: ErpProduct = {
        id: `imp_${Date.now()}_${idx}`,
        sku,
        title,
        brand,
        category: 'Импорт Excel',
        warehouse: 'Кванджу · Основной',
        shelfLocation,
        unit: /set|набор/i.test(title) ? 'набор' : 'шт',
        weightGrams: weightGrams || 240,
        costKrw: costKrw || Math.round(retailKrw * 0.65),
        smallWholesaleKrw: Math.round(((wholesaleKrw || retailKrw) + retailKrw) / 2 / 500) * 500,
        wholesaleKrw: wholesaleKrw || retailKrw,
        retailKrw: retailKrw || 30000,
        stock,
        minStock: 5,
        expDate,
        batchCode: 'XLS-IMP',
        country: sku.startsWith('880') ? 'Южная Корея' : undefined,
      };
      nextList.push(created);
      bySku.set(sku.toLowerCase(), created);
      importedCount += 1;
    }
  });

  return { merged: nextList, importedCount, updatedCount };
}
