import { ErpSandboxState, ErpSaleDoc } from './erpSeedData';
import { downloadMultiSheetXlsx, XlsxSheetSpec } from './xlsxEngine';

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export function buildWholesaleOrderSheet(state: ErpSandboxState): XlsxSheetSpec {
  const { products, rates, settings } = state;
  const startRow = 6;
  const endRow = Math.max(startRow, startRow + products.length - 1);

  const rows: XlsxSheetSpec['rows'] = [
    [{ v: `${settings.companyName} — ОПТОВЫЙ ПРАЙС-ЛИСТ И АВТО-БЛАНК ЗАКАЗА (СКЛАД КВАНДЖУ)`, s: 1 }],
    [
      {
        v: `Дата: ${todayStr()} · TG: ${settings.telegram} · WA: ${settings.phone} · Курс: 1$ = ${rates.usdKrw} ₩ · Карго: $${rates.cargoUsdPerKg}/кг`,
        s: 0,
      },
    ],
    [
      {
        v: 'ВПИШИТЕ КОЛИЧЕСТВО В ЖЁЛТУЮ КОЛОНКУ H («ВАШ ЗАКАЗ, ШТ») — СУММА В ₩, $ USD, ВЕС БРУТТО И СТОИМОСТЬ КАРГО ПОСЧИТАЮТСЯ САМИ!',
        s: 8,
      },
    ],
    [],
    [
      { v: 'Штрихкод / SKU', s: 2 },
      { v: 'Бренд', s: 2 },
      { v: 'Наименование товара', s: 2 },
      { v: 'Срок EXP', s: 2 },
      { v: 'Мелкий опт (₩)', s: 2 },
      { v: 'Крупный опт (₩)', s: 2 },
      { v: 'Крупный опт ($)', s: 2 },
      { v: 'ВАШ ЗАКАЗ (ШТ)', s: 2 },
      { v: 'Сумма (₩ KRW)', s: 2 },
      { v: 'Сумма ($ USD)', s: 2 },
      { v: 'Вес строки (кг)', s: 2 },
      { v: 'В наличии (шт)', s: 2 },
    ],
  ];

  products.forEach((p, idx) => {
    const r = startRow + idx;
    const usdUnit = Math.round((p.wholesaleKrw / rates.usdKrw) * 100) / 100;
    rows.push([
      { v: p.sku, s: 3 },
      { v: p.brand, s: 3 },
      { v: p.title, s: 3 },
      { v: p.expDate, s: 3 },
      { v: p.smallWholesaleKrw, s: 4 },
      { v: p.wholesaleKrw, s: 4 },
      { f: `ROUND(F${r}/${rates.usdKrw},2)`, v: usdUnit, s: 5 },
      { v: 0, s: 6 },
      { f: `IF(H${r}>0,H${r}*F${r},0)`, v: 0, s: 4 },
      { f: `IF(H${r}>0,ROUND(I${r}/${rates.usdKrw},2),0)`, v: 0, s: 5 },
      { f: `IF(H${r}>0,ROUND((H${r}*${p.weightGrams}*1.08)/1000,2),0)`, v: 0, s: 3 },
      { v: p.stock, s: 3 },
    ]);
  });

  if (products.length > 0) {
    const totalRow = endRow + 1;
    rows.push([
      { v: 'ИТОГО ПО ЗАКАЗУ (БЕЗ КАРГО):', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(H${startRow}:H${endRow})`, v: 0, s: 6 },
      { f: `SUM(I${startRow}:I${endRow})`, v: 0, s: 7 },
      { f: `ROUND(I${totalRow}/${rates.usdKrw},2)`, v: 0, s: 7 },
      { f: `SUM(K${startRow}:K${endRow})`, v: 0, s: 7 },
      { v: '', s: 7 },
    ]);
    rows.push([
      { v: `ОРИЕНТИРОВОЧНОЕ АВИАКАРГО ($${rates.cargoUsdPerKg}/кг брутто):`, s: 3 },
      { v: '', s: 3 },
      { v: '', s: 3 },
      { v: '', s: 3 },
      { v: '', s: 3 },
      { v: '', s: 3 },
      { v: '', s: 3 },
      { v: '', s: 3 },
      { f: `ROUND(K${totalRow}*${rates.cargoUsdPerKg}*${rates.usdKrw},0)`, v: 0, s: 4 },
      { f: `ROUND(K${totalRow}*${rates.cargoUsdPerKg},2)`, v: 0, s: 5 },
      { v: 'кг брутто (+8% тара)', s: 3 },
      { v: '', s: 3 },
    ]);
  }

  return {
    name: '1_Оптовый_Прайс_Заказ',
    colWidths: [16, 18, 42, 13, 15, 15, 14, 17, 18, 16, 16, 14],
    freezeRows: 5,
    rows,
  };
}

export function buildStockValuationSheet(state: ErpSandboxState, hideCosts = false): XlsxSheetSpec {
  const { products } = state;
  const startRow = 4;
  const endRow = Math.max(startRow, startRow + products.length - 1);
  const nowMs = Date.now();

  const rows: XlsxSheetSpec['rows'] = [
    [{ v: `СКЛАДСКАЯ ВЕДОМОСТЬ, ЯЧЕЙКИ ХРАНЕНИЯ И ПАРТИИ EXP (КВАНДЖУ) — ${todayStr()}`, s: 1 }],
    [],
    [
      { v: 'Ячейка', s: 2 },
      { v: 'Штрихкод / SKU', s: 2 },
      { v: 'Бренд', s: 2 },
      { v: 'Наименование', s: 2 },
      { v: 'Партия', s: 2 },
      { v: 'Срок EXP', s: 2 },
      { v: 'Вес (г)', s: 2 },
      { v: 'Остаток (шт)', s: 2 },
      { v: hideCosts ? 'Мелкий опт (₩)' : 'Закупка (₩)', s: 2 },
      { v: 'Крупный опт (₩)', s: 2 },
      { v: 'Розница (₩)', s: 2 },
      { v: hideCosts ? 'Оценка в опте (₩)' : 'Сумма в закупке (₩)', s: 2 },
      { v: 'Сумма в рознице (₩)', s: 2 },
    ],
  ];

  products.forEach((p, idx) => {
    const r = startRow + idx;
    const daysLeft = Math.floor((new Date(p.expDate).getTime() - nowMs) / (1000 * 60 * 60 * 24));
    const expStyle = daysLeft < 120 ? 8 : 3;
    const stockStyle = p.stock <= p.minStock ? 8 : 3;
    const baseCol = hideCosts ? p.smallWholesaleKrw : p.costKrw;
    rows.push([
      { v: p.shelfLocation, s: 3 },
      { v: p.sku, s: 3 },
      { v: p.brand, s: 3 },
      { v: p.title, s: 3 },
      { v: p.batchCode, s: 3 },
      { v: p.expDate, s: expStyle },
      { v: p.weightGrams, s: 3 },
      { v: p.stock, s: stockStyle },
      { v: baseCol, s: 4 },
      { v: p.wholesaleKrw, s: 4 },
      { v: p.retailKrw, s: 4 },
      { f: `H${r}*I${r}`, v: p.stock * baseCol, s: 4 },
      { f: `H${r}*K${r}`, v: p.stock * p.retailKrw, s: 4 },
    ]);
  });

  if (products.length > 0) {
    rows.push([
      { v: 'ИТОГО СКЛАД:', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(H${startRow}:H${endRow})`, v: products.reduce((a, p) => a + p.stock, 0), s: 6 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(L${startRow}:L${endRow})`, v: 0, s: 7 },
      { f: `SUM(M${startRow}:M${endRow})`, v: 0, s: 7 },
    ]);
  }

  return {
    name: '2_Склад_Ячейки_EXP',
    colWidths: [10, 16, 18, 42, 12, 13, 10, 13, 15, 15, 15, 20, 20],
    freezeRows: 3,
    rows,
  };
}

export function buildCargoPackingSheet(state: ErpSandboxState, targetSale?: ErpSaleDoc): XlsxSheetSpec {
  const sale = targetSale || state.sales[0];
  const { rates } = state;

  if (!sale) {
    return {
      name: '3_Packing_List_Карго',
      colWidths: [20, 40],
      rows: [[{ v: 'Нет проведённых отгрузок для формирования Packing List', s: 1 }]],
    };
  }

  const rows: XlsxSheetSpec['rows'] = [
    [{ v: `PACKING LIST & COMMERCIAL INVOICE — ${sale.docNumber} (${sale.cargoCarrier})`, s: 1 }],
    [
      {
        v: `Получатель: ${sale.clientName} (${sale.clientCity}, ${sale.clientPhone}) · Трек: ${
          sale.trackingCode || 'Назначается'
        } · Мест (коробок): ${sale.boxesCount}`,
        s: 0,
      },
    ],
    [],
    [
      { v: 'Коробка №', s: 2 },
      { v: 'ТН ВЭД (HS Code)', s: 2 },
      { v: 'Штрихкод EAN-13', s: 2 },
      { v: 'Наименование (Cosmetics)', s: 2 },
      { v: 'Кол-во (шт)', s: 2 },
      { v: 'Вес ед. (г)', s: 2 },
      { v: 'Вес нетто (кг)', s: 2 },
      { v: 'Цена (₩)', s: 2 },
      { v: 'Сумма (₩)', s: 2 },
      { v: 'Инвойс ($ USD)', s: 2 },
    ],
  ];

  const startRow = 5;
  const endRow = startRow + sale.lines.length - 1;

  sale.lines.forEach((line, idx) => {
    const r = startRow + idx;
    const boxNum = `Box #${(idx % Math.max(1, sale.boxesCount)) + 1}`;
    const lineKrw = line.qty * line.unitPriceKrw;
    rows.push([
      { v: boxNum, s: 3 },
      { v: '3304.99.0000', s: 3 },
      { v: line.sku, s: 3 },
      { v: line.title, s: 3 },
      { v: line.qty, s: 3 },
      { v: line.weightGrams, s: 3 },
      { f: `ROUND((E${r}*F${r})/1000,2)`, v: (line.qty * line.weightGrams) / 1000, s: 3 },
      { v: line.unitPriceKrw, s: 4 },
      { f: `E${r}*H${r}`, v: lineKrw, s: 4 },
      { f: `ROUND(I${r}/${rates.usdKrw},2)`, v: Math.round((lineKrw / rates.usdKrw) * 100) / 100, s: 5 },
    ]);
  });

  if (sale.lines.length > 0) {
    rows.push([
      { v: `ИТОГО (${sale.boxesCount} кор. брутто ${sale.grossWeightKg} кг):`, s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(E${startRow}:E${endRow})`, v: 0, s: 6 },
      { v: '', s: 7 },
      { f: `SUM(G${startRow}:G${endRow})`, v: 0, s: 7 },
      { v: '', s: 7 },
      { f: `SUM(I${startRow}:I${endRow})-${sale.discountKrw}`, v: sale.totalKrw, s: 7 },
      { f: `SUM(J${startRow}:J${endRow})`, v: 0, s: 7 },
    ]);
  }

  return {
    name: '3_Packing_List_Карго',
    colWidths: [13, 16, 16, 42, 13, 12, 15, 14, 16, 16],
    freezeRows: 4,
    rows,
  };
}

export function buildPnLAndMovementSheet(state: ErpSandboxState): XlsxSheetSpec {
  const rows: XlsxSheetSpec['rows'] = [
    [{ v: `УПРАВЛЕНЧЕСКИЙ ОТЧЁТ P&L, КАССА И ДВИЖЕНИЕ ТОВАРОВ — ${todayStr()}`, s: 1 }],
    [],
    [
      { v: 'Тип операции', s: 2 },
      { v: 'Документ', s: 2 },
      { v: 'Дата', s: 2 },
      { v: 'Контрагент / Канал / Счёт', s: 2 },
      { v: 'Выручка / Приход (₩)', s: 2 },
      { v: 'Себестоимость / Расход (₩)', s: 2 },
      { v: 'Чистая прибыль (₩)', s: 2 },
      { v: 'Оплачено / Статус', s: 2 },
    ],
  ];

  const startRow = 4;
  let curRow = startRow;

  state.sales
    .filter((s) => s.status !== 'cancelled')
    .forEach((s) => {
      const r = curRow++;
      rows.push([
        { v: 'Продажа (Реализация)', s: 3 },
        { v: s.docNumber, s: 3 },
        { v: s.date, s: 3 },
        { v: `${s.clientName} (${s.channel} · ${s.paymentAccount})`, s: 3 },
        { v: s.totalKrw, s: 4 },
        { v: s.costTotalKrw, s: 4 },
        { f: `E${r}-F${r}`, v: s.totalKrw - s.costTotalKrw, s: 4 },
        {
          v:
            s.paidKrw >= s.totalKrw
              ? 'Оплачено 100%'
              : `Долг: ${(s.totalKrw - s.paidKrw).toLocaleString('ru-RU')} ₩`,
          s: s.paidKrw >= s.totalKrw ? 3 : 8,
        },
      ]);
    });

  state.writeOffs.forEach((w) => {
    const r = curRow++;
    const loss = Math.abs(w.deltaQty) * w.costPerUnitKrw;
    rows.push([
      { v: w.deltaQty < 0 ? `Списание (${w.reason})` : 'Излишек ревизии', s: 3 },
      { v: w.docNumber, s: 3 },
      { v: w.date, s: 3 },
      { v: `${w.title} (${w.responsible})`, s: 3 },
      { v: w.deltaQty > 0 ? loss : 0, s: 4 },
      { v: w.deltaQty < 0 ? loss : 0, s: 4 },
      { f: `E${r}-F${r}`, v: w.deltaQty < 0 ? -loss : loss, s: 8 },
      { v: `План ${w.planStock} → Факт ${w.factStock}`, s: 3 },
    ]);
  });

  if (curRow > startRow) {
    const endRow = curRow - 1;
    rows.push([
      { v: 'ИТОГО P&L:', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(E${startRow}:E${endRow})`, v: 0, s: 7 },
      { f: `SUM(F${startRow}:F${endRow})`, v: 0, s: 7 },
      { f: `SUM(G${startRow}:G${endRow})`, v: 0, s: 7 },
      { v: '', s: 7 },
    ]);
  }

  return {
    name: '4_PnL_и_Прибыль',
    colWidths: [24, 16, 13, 40, 20, 22, 20, 24],
    freezeRows: 3,
    rows,
  };
}

export function buildCrmReconciliationSheet(state: ErpSandboxState): XlsxSheetSpec {
  const { counterparties, rates } = state;
  const rows: XlsxSheetSpec['rows'] = [
    [{ v: `АКТ СВЕРКИ ВЗАИМОРАСЧЁТОВ И ДЕБИТОРСКОЙ ЗАДОЛЖЕННОСТИ (CRM) — ${todayStr()}`, s: 1 }],
    [],
    [
      { v: 'Клиент / Партнёр', s: 2 },
      { v: 'Сегмент', s: 2 },
      { v: 'Город / Страна', s: 2 },
      { v: 'Телефон / Мессенджер', s: 2 },
      { v: 'Оборот заказов (₩)', s: 2 },
      { v: 'Кредитный лимит (₩)', s: 2 },
      { v: 'Текущий долг (₩)', s: 2 },
      { v: 'Текущий долг ($ USD)', s: 2 },
      { v: 'Комментарий', s: 2 },
    ],
  ];

  const startRow = 4;
  const endRow = Math.max(startRow, startRow + counterparties.length - 1);

  counterparties.forEach((c, idx) => {
    const r = startRow + idx;
    rows.push([
      { v: c.name, s: 3 },
      { v: c.type, s: 3 },
      { v: `${c.city}, ${c.country}`, s: 3 },
      { v: `${c.phone} (${c.handle})`, s: 3 },
      { v: c.totalOrdersKrw, s: 4 },
      { v: c.creditLimitKrw, s: 4 },
      { v: c.debtKrw, s: c.debtKrw > 0 ? 8 : 4 },
      { f: `ROUND(G${r}/${rates.usdKrw},2)`, v: Math.round((c.debtKrw / rates.usdKrw) * 100) / 100, s: 5 },
      { v: c.notes, s: 3 },
    ]);
  });

  if (counterparties.length > 0) {
    rows.push([
      { v: 'ИТОГО ПО КОНТРАГЕНТАМ:', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(E${startRow}:E${endRow})`, v: 0, s: 7 },
      { v: '', s: 7 },
      { f: `SUM(G${startRow}:G${endRow})`, v: 0, s: 7 },
      { f: `SUM(H${startRow}:H${endRow})`, v: 0, s: 7 },
      { v: '', s: 7 },
    ]);
  }

  return {
    name: '5_Акт_Сверки_CRM',
    colWidths: [26, 14, 22, 28, 18, 18, 18, 16, 34],
    freezeRows: 3,
    rows,
  };
}

export function buildPayrollSheet(state: ErpSandboxState): XlsxSheetSpec {
  const { employees, sales } = state;
  const activeStaff = employees.filter((e) => e.role !== 'owner' || e.baseSalaryKrw > 0);
  const rows: XlsxSheetSpec['rows'] = [
    [{ v: `РАСЧЁТНАЯ ВЕДОМОСТЬ ЗП, СМЕН И KPI КОМАНДЫ (HRM) — ${todayStr()}`, s: 1 }],
    [],
    [
      { v: 'Сотрудник', s: 2 },
      { v: 'Должность / Роль', s: 2 },
      { v: 'Реквизиты выплаты', s: 2 },
      { v: 'Смены', s: 2 },
      { v: 'Оклад / Смены (₩)', s: 2 },
      { v: 'KPI продаж (%)', s: 2 },
      { v: 'KPI сборки карго (₩)', s: 2 },
      { v: 'Премия (₩)', s: 2 },
      { v: 'Аванс / Удержано (₩)', s: 2 },
      { v: 'ИТОГО НА РУКИ (₩)', s: 2 },
      { v: 'Статус', s: 2 },
    ],
  ];

  const startRow = 4;
  const endRow = Math.max(startRow, startRow + activeStaff.length - 1);

  activeStaff.forEach((emp, idx) => {
    const r = startRow + idx;
    const paidSalesForEmp = sales
      .filter((s) => s.status !== 'cancelled' && s.managerId === emp.id)
      .reduce((acc, s) => acc + s.paidKrw, 0);
    const packedBoxesFromDocs = sales
      .filter((s) => s.status !== 'cancelled' && s.packerId === emp.id && s.fulfillmentStatus !== 'new')
      .reduce((acc, s) => acc + s.boxesCount, 0);

    const baseOrShift = emp.shiftRateKrw > 0 ? emp.shiftsWorked * emp.shiftRateKrw : emp.baseSalaryKrw;
    const salesKpi = Math.round((paidSalesForEmp * emp.commissionPct) / 100);
    const totalBoxes = emp.manualBoxes + packedBoxesFromDocs;
    const boxKpi = totalBoxes * emp.ratePerBoxKrw;
    const net = baseOrShift + salesKpi + boxKpi + emp.bonusKrw - emp.advanceKrw;

    rows.push([
      { v: emp.name, s: 3 },
      { v: emp.jobTitle, s: 3 },
      { v: emp.bankInfo, s: 3 },
      { v: emp.shiftsWorked, s: 3 },
      { v: baseOrShift, s: 4 },
      { v: salesKpi, s: 4 },
      { v: boxKpi, s: 4 },
      { v: emp.bonusKrw, s: 4 },
      { v: emp.advanceKrw, s: 4 },
      { f: `E${r}+F${r}+G${r}+H${r}-I${r}`, v: net, s: 7 },
      { v: emp.paidStatus, s: 3 },
    ]);
  });

  if (activeStaff.length > 0) {
    rows.push([
      { v: 'ИТОГО ФОТ К ВЫПЛАТЕ:', s: 7 },
      { v: '', s: 7 },
      { v: '', s: 7 },
      { f: `SUM(D${startRow}:D${endRow})`, v: 0, s: 6 },
      { f: `SUM(E${startRow}:E${endRow})`, v: 0, s: 7 },
      { f: `SUM(F${startRow}:F${endRow})`, v: 0, s: 7 },
      { f: `SUM(G${startRow}:G${endRow})`, v: 0, s: 7 },
      { f: `SUM(H${startRow}:H${endRow})`, v: 0, s: 7 },
      { f: `SUM(I${startRow}:I${endRow})`, v: 0, s: 7 },
      { f: `SUM(J${startRow}:J${endRow})`, v: 0, s: 7 },
      { v: '', s: 7 },
    ]);
  }

  return {
    name: '6_Зарплата_и_KPI',
    colWidths: [20, 34, 24, 10, 18, 16, 18, 14, 18, 20, 14],
    freezeRows: 3,
    rows,
  };
}

export function exportErpExcel(
  mode: 'wholesale' | 'stock' | 'cargo' | 'pnl' | 'crm' | 'payroll' | 'full',
  state: ErpSandboxState,
  sale?: ErpSaleDoc,
  hideCosts = false
): void {
  const stamp = todayStr();
  if (mode === 'wholesale') {
    downloadMultiSheetXlsx(`MK_Opt_Price_Order_${stamp}.xlsx`, [buildWholesaleOrderSheet(state)]);
  } else if (mode === 'stock') {
    downloadMultiSheetXlsx(`MK_Warehouse_Stock_EXP_${stamp}.xlsx`, [buildStockValuationSheet(state, hideCosts)]);
  } else if (mode === 'cargo') {
    downloadMultiSheetXlsx(`MK_Cargo_Packing_List_${stamp}.xlsx`, [buildCargoPackingSheet(state, sale)]);
  } else if (mode === 'crm') {
    downloadMultiSheetXlsx(`MK_CRM_Debts_Reconciliation_${stamp}.xlsx`, [buildCrmReconciliationSheet(state)]);
  } else if (mode === 'pnl') {
    downloadMultiSheetXlsx(`MK_PnL_Movement_${stamp}.xlsx`, [
      buildPnLAndMovementSheet(state),
      buildStockValuationSheet(state, false),
    ]);
  } else if (mode === 'payroll') {
    downloadMultiSheetXlsx(`MK_Payroll_HRM_${stamp}.xlsx`, [buildPayrollSheet(state)]);
  } else {
    downloadMultiSheetXlsx(`MK_ERP_Full_Workbook_6_Sheets_${stamp}.xlsx`, [
      buildWholesaleOrderSheet(state),
      buildStockValuationSheet(state, false),
      buildCargoPackingSheet(state, sale),
      buildPnLAndMovementSheet(state),
      buildCrmReconciliationSheet(state),
      buildPayrollSheet(state),
    ]);
  }
}
