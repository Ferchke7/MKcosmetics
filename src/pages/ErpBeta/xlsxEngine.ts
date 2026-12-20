/**
 * Zero-dependency OpenXML (.xlsx) Multi-Sheet Workbook Engine
 * Generates genuine styled Microsoft Excel / Google Sheets .xlsx files
 * with live formulas (=SUM, =IF, =ROUND), frozen headers, custom column widths,
 * and currency formats — 100% client-side with zero npm packages.
 */

export type XlsxStyleId =
  | 0 // Default
  | 1 // Title (14pt Bold Espresso)
  | 2 // Table Header (Dark Espresso bg, White Bold text)
  | 3 // Body Text (Bordered)
  | 4 // KRW Number (#,##0 "₩", Bordered)
  | 5 // USD Number ($#,##0.00, Bordered)
  | 6 // Editable Input Highlight (Warm Gold tint, Bold)
  | 7 // Total / Summary Row (Stone bg, Bold, #,##0)
  | 8; // Alert / Warning Cell (Soft Berry bg, Bold Red)

export interface XlsxCell {
  v?: string | number;
  f?: string; // Excel formula without leading '=', e.g. "SUM(E5:E20)"
  s?: XlsxStyleId;
}

export interface XlsxSheetSpec {
  name: string;
  colWidths: number[];
  freezeRows?: number;
  rows: Array<Array<XlsxCell | string | number | null | undefined>>;
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function colIndexToLetter(idx0: number): string {
  let n = idx0 + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function sanitizeSheetName(name: string, index: number): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
  return cleaned || `Sheet${index + 1}`;
}

function buildWorksheetXml(sheet: XlsxSheetSpec): string {
  const colsXml =
    sheet.colWidths.length > 0
      ? `<cols>${sheet.colWidths
          .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
          .join('')}</cols>`
      : '';

  const freezeXml =
    sheet.freezeRows && sheet.freezeRows > 0
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sheet.freezeRows}" topLeftCell="A${
          sheet.freezeRows + 1
        }" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>';

  const rowsXml: string[] = [];

  sheet.rows.forEach((row, rIdx) => {
    const rowNum = rIdx + 1;
    const cellsXml: string[] = [];

    row.forEach((raw, cIdx) => {
      if (raw === null || raw === undefined) return;
      const cell: XlsxCell =
        typeof raw === 'object' ? (raw as XlsxCell) : { v: raw, s: 3 };

      const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
      const styleAttr = cell.s !== undefined ? ` s="${cell.s}"` : '';

      if (cell.f) {
        const cached = typeof cell.v === 'number' ? cell.v : 0;
        cellsXml.push(`<c r="${ref}"${styleAttr}><f>${xmlEscape(cell.f)}</f><v>${cached}</v></c>`);
      } else if (typeof cell.v === 'number' && Number.isFinite(cell.v)) {
        cellsXml.push(`<c r="${ref}"${styleAttr}><v>${cell.v}</v></c>`);
      } else if (cell.v !== undefined && cell.v !== '') {
        cellsXml.push(
          `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xmlEscape(
            String(cell.v)
          )}</t></is></c>`
        );
      } else if (cell.s !== undefined) {
        cellsXml.push(`<c r="${ref}"${styleAttr}/>`);
      }
    });

    const ht = rIdx === 0 ? ' ht="26" customHeight="1"' : ' ht="20" customHeight="1"';
    rowsXml.push(`<row r="${rowNum}"${ht}>${cellsXml.join('')}</row>`);
  });

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    freezeXml +
    colsXml +
    `<sheetData>${rowsXml.join('')}</sheetData>` +
    `</worksheet>`
  );
}

function buildStylesXml(): string {
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="2">` +
    `<numFmt numFmtId="164" formatCode="#,##0 &quot;₩&quot;"/>` +
    `<numFmt numFmtId="165" formatCode="$#,##0.00"/>` +
    `</numFmts>` +
    `<fonts count="5">` +
    `<font><sz val="11"/><color rgb="FF161210"/><name val="Calibri"/></font>` + // 0 regular
    `<font><b/><sz val="14"/><color rgb="FF161210"/><name val="Calibri"/></font>` + // 1 title
    `<font><b/><sz val="11"/><color rgb="FFFAF7F2"/><name val="Calibri"/></font>` + // 2 white bold
    `<font><b/><sz val="11"/><color rgb="FF161210"/><name val="Calibri"/></font>` + // 3 dark bold
    `<font><b/><sz val="11"/><color rgb="FFB83846"/><name val="Calibri"/></font>` + // 4 berry alert
    `</fonts>` +
    `<fills count="6">` +
    `<fill><patternFill patternType="none"/></fill>` + // 0
    `<fill><patternFill patternType="gray125"/></fill>` + // 1
    `<fill><patternFill patternType="solid"><fgColor rgb="FF161210"/></patternFill></fill>` + // 2 espresso header
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFFFBEB"/></patternFill></fill>` + // 3 input yellow
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF3ECE4"/></patternFill></fill>` + // 4 stone total
    `<fill><patternFill patternType="solid"><fgColor rgb="FFFDE8E8"/></patternFill></fill>` + // 5 alert red
    `</fills>` +
    `<borders count="3">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` + // 0 none
    `<border>` + // 1 thin subtle
    `<left style="thin"><color rgb="FFE2D9CE"/></left>` +
    `<right style="thin"><color rgb="FFE2D9CE"/></right>` +
    `<top style="thin"><color rgb="FFE2D9CE"/></top>` +
    `<bottom style="thin"><color rgb="FFE2D9CE"/></bottom>` +
    `<diagonal/></border>` +
    `<border>` + // 2 gold input / summary border
    `<left style="thin"><color rgb="FFA6784D"/></left>` +
    `<right style="thin"><color rgb="FFA6784D"/></right>` +
    `<top style="medium"><color rgb="FFA6784D"/></top>` +
    `<bottom style="medium"><color rgb="FFA6784D"/></bottom>` +
    `<diagonal/></border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="9">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` + // 0 Default
    `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` + // 1 Title
    `<xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` + // 2 Header
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` + // 3 Body
    `<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>` + // 4 KRW
    `<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>` + // 5 USD
    `<xf numFmtId="3" fontId="3" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` + // 6 Editable Input
    `<xf numFmtId="164" fontId="3" fillId="4" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>` + // 7 Summary Total
    `<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` + // 8 Alert
    `</cellXfs>` +
    `</styleSheet>`
  );
}

// IEEE 802.3 CRC-32 Lookup Table for ZIP Archive Creation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createStoredZip(files: Array<{ path: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.path);
    const data = file.data;
    const crc = crc32(data);

    // Local File Header (30 bytes + nameBytes)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5994, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, data);

    // Central Directory Header (46 bytes + nameBytes)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5994, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) {
    result.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    result.set(p, pos);
    pos += p.length;
  }
  result.set(eocd, pos);
  return result;
}

export function generateMultiSheetXlsxBytes(sheets: XlsxSheetSpec[]): Uint8Array {
  const enc = new TextEncoder();
  const safeSheets = sheets.map((s, idx) => ({
    ...s,
    safeName: sanitizeSheetName(s.name, idx),
  }));

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    safeSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    `</Types>`;

  const rootRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>` +
    safeSheets
      .map((s, i) => `<sheet name="${xmlEscape(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    `</sheets>` +
    `</workbook>`;

  const wbRels =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    safeSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const entries: Array<{ path: string; data: Uint8Array }> = [
    { path: '[Content_Types].xml', data: enc.encode(contentTypes) },
    { path: '_rels/.rels', data: enc.encode(rootRels) },
    { path: 'xl/workbook.xml', data: enc.encode(workbookXml) },
    { path: 'xl/_rels/workbook.xml.rels', data: enc.encode(wbRels) },
    { path: 'xl/styles.xml', data: enc.encode(buildStylesXml()) },
    ...safeSheets.map((s, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(buildWorksheetXml(s)),
    })),
  ];

  return createStoredZip(entries);
}

export function downloadMultiSheetXlsx(filename: string, sheets: XlsxSheetSpec[]): void {
  const zipBytes = generateMultiSheetXlsxBytes(sheets);
  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
