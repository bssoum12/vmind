/**
 * Lead Export Utilities — Native Excel (.xlsx) & Excel-ready CSV (.csv)
 *
 * Fixes all classic CSV readability issues:
 * - Zero `encodeURI("data:...")` truncation (uses Blob + ObjectURL with genuine UTF-8 BOM)
 * - Semicolon (`;`) CSV delimiter + CRLF (`\r\n`) so French/European Excel splits columns cleanly
 * - Formula/scientific-notation protection so phone numbers like `+33 6...` or `+33 7 84 ** ** **`
 *   never render as `#NAME?`, `#VALUE!`, or `3,36E+10`
 * - Zero-dependency standards-compliant OOXML `.xlsx` workbook with styled header row,
 *   frozen top row, auto-filter, alternating row shading, and auto-fitted column widths.
 */

import { extractLeadMobile, extractCompanyPhone } from './phoneExtractor';

export type ExportFormat = 'xlsx' | 'csv';

export interface ExportColumn {
  header: string;
  key: string;
  type?: 'string' | 'number';
  align?: 'left' | 'center';
  minWidth?: number;
  maxWidth?: number;
}

export interface ExportableLead {
  nom?: string | null;
  prenom?: string | null;
  email?: string | null;
  poste?: string | null;
  headline?: string | null;
  entreprise?: string | null;
  secteur?: string | null;
  industry?: string | null;
  pays?: string | null;
  country_code?: string | null;
  city?: string | null;
  domain?: string | null;
  linkedin_url?: string | null;
  employee_count?: number | string | null;
  taille_ent?: number | string | null;
  mobile?: unknown;
  phone_hq?: unknown;
  person_raw?: unknown;
  company_raw?: unknown;
  verification_status?: string | null;
  decision_maker?: boolean | null;
  source?: string | null;
  sourcing_provider?: string | null;
  statut?: string | null;
  score?: number | null;
  potentiel?: string | null;
  emails_count?: number | null;
  agent_emails_count?: number | null;
  date_collecte?: string | null;
}

/**
 * Strips XML 1.0 illegal control chars and collapses newlines/tabs into clean spaces.
 */
function sanitizeText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatDateFr(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatVerificationStatus(status?: string | null): string {
  const s = sanitizeText(status).toLowerCase();
  if (!s) return '';
  if (s === 'verified' || s === 'valid') return 'Vérifié';
  if (s === 'catch_all' || s === 'catch-all' || s === 'accept_all') return 'Incertain';
  if (s === 'unverified' || s === 'unknown') return 'Non vérifié';
  if (s === 'invalid' || s === 'bounced') return 'Invalide';
  return sanitizeText(status);
}

function formatWebsite(domain?: string | null): string {
  const clean = sanitizeText(domain).replace(/\/+$/, '');
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://${clean}`;
}

function isDecisionMaker(lead: ExportableLead): boolean {
  return (
    lead.decision_maker === true ||
    /ceo|cto|cfo|coo|cmo|founder|fondateur|director|directeur|vp|president|président|head/i.test(
      lead.poste || ''
    )
  );
}

function toOptionalNumber(value: unknown): number | string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const str = sanitizeText(value);
  if (/^\d+$/.test(str)) return Number(str);
  return str;
}

/**
 * Neutralizes Excel formula triggers (`=`, `+`, `-`, `@`) in CSV cells
 * so phones like `+33 6 12 34 56 78` or `+33 7 84 ** ** **` never turn into
 * `#NAME?`, `#VALUE!`, or scientific notation `3,36E+10`.
 */
function csvEscapeCell(value: unknown): string {
  let text = sanitizeText(value);
  if (text && /^[=+\-@]/.test(text)) {
    text = ` ${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

function buildCsvBlob(columns: ExportColumn[], rows: Record<string, unknown>[]): Blob {
  const sep = ';';
  const headerLine = columns.map((c) => csvEscapeCell(c.header)).join(sep);
  const dataLines = rows.map((row) =>
    columns.map((col) => csvEscapeCell(row[col.key])).join(sep)
  );
  const csvString = [headerLine, ...dataLines].join('\r\n');
  return new Blob(['\uFEFF', csvString], { type: 'text/csv;charset=utf-8;' });
}

// ---------------------------------------------------------------------------
// Zero-dependency standards-compliant OOXML (.xlsx) builder
// ---------------------------------------------------------------------------

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipStore(entries: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const checksum = crc32(dataBytes);

    // Local File Header (30 bytes + name)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // method: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central Directory Header (46 bytes + name)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalLength);
  let pos = 0;
  for (const part of localParts) {
    output.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    output.set(part, pos);
    pos += part.length;
  }
  output.set(eocd, pos);
  return output;
}

function buildXlsxBlob(
  sheetName: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[]
): Blob {
  const safeSheetName = sanitizeText(sheetName).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Leads';

  // Compute comfortable auto-fitted column widths
  const colWidths = columns.map((col) => {
    const minW = col.minWidth ?? 12;
    const maxW = col.maxWidth ?? 38;
    let longest = col.header.length + 3;
    for (const row of rows) {
      const len = sanitizeText(row[col.key]).length;
      if (len > longest) longest = len;
    }
    return Math.max(minW, Math.min(maxW, longest + 3));
  });

  const colsXml = colWidths
    .map(
      (width, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${width.toFixed(1)}" customWidth="1"/>`
    )
    .join('');

  const lastColLetter = colIndexToLetter(columns.length - 1);
  const lastRowNum = rows.length + 1;

  // Header row (Row 1, style 1)
  const headerCells = columns
    .map((col, cIdx) => {
      const ref = `${colIndexToLetter(cIdx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t>${xmlEscape(col.header)}</t></is></c>`;
    })
    .join('');

  const rowXmlParts: string[] = [`<row r="1" ht="28" customHeight="1">${headerCells}</row>`];

  // Data rows (Row 2..N+1)
  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const excelRow = rIdx + 2;
    const isZebra = rIdx % 2 === 1;

    const cellsXml = columns
      .map((col, cIdx) => {
        const ref = `${colIndexToLetter(cIdx)}${excelRow}`;
        const rawVal = row[col.key];
        const isCenter = col.align === 'center';
        const styleId = isCenter ? (isZebra ? 5 : 4) : (isZebra ? 3 : 2);

        if (col.type === 'number' && typeof rawVal === 'number' && Number.isFinite(rawVal)) {
          return `<c r="${ref}" s="${styleId}"><v>${rawVal}</v></c>`;
        }

        const text = sanitizeText(rawVal);
        if (!text) {
          return `<c r="${ref}" s="${styleId}"/>`;
        }
        return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t xml:space="preserve">${xmlEscape(text)}</t></is></c>`;
      })
      .join('');

    rowXmlParts.push(`<row r="${excelRow}" ht="21" customHeight="1">${cellsXml}</row>`);
  }

  const sheetXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<dimension ref="A1:${lastColLetter}${lastRowNum}"/>` +
    `<sheetViews>` +
    `<sheetView tabSelected="1" workbookViewId="0">` +
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>` +
    `</sheetView>` +
    `</sheetViews>` +
    `<sheetFormatPr defaultRowHeight="21"/>` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowXmlParts.join('')}</sheetData>` +
    `<autoFilter ref="A1:${lastColLetter}${lastRowNum}"/>` +
    `</worksheet>`;

  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2">` +
    `<font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="4">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF0B1E36"/><bgColor indexed="64"/></patternFill></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF4F8FB"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="3">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border>` +
    `<left style="thin"><color rgb="FFE2E8F0"/></left>` +
    `<right style="thin"><color rgb="FFE2E8F0"/></right>` +
    `<top style="thin"><color rgb="FFE2E8F0"/></top>` +
    `<bottom style="thin"><color rgb="FFE2E8F0"/></bottom>` +
    `<diagonal/>` +
    `</border>` +
    `<border>` +
    `<left style="thin"><color rgb="FF1E3A5F"/></left>` +
    `<right style="thin"><color rgb="FF1E3A5F"/></right>` +
    `<top style="thin"><color rgb="FF1E3A5F"/></top>` +
    `<bottom style="medium"><color rgb="FF00C4AD"/></bottom>` +
    `<diagonal/>` +
    `</border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="6">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>` +
    `</cellXfs>` +
    `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
    `</styleSheet>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ` +
    `xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="${xmlEscape(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`;

  const workbookRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    `</Types>`;

  const zipBytes = createZipStore([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);

  return new Blob([zipBytes as BlobPart], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Public Export APIs for Sourcing & Prospect Workspaces
// ---------------------------------------------------------------------------

const SOURCING_COLUMNS: ExportColumn[] = [
  { header: 'Prénom', key: 'prenom', minWidth: 14, maxWidth: 24 },
  { header: 'Nom', key: 'nom', minWidth: 14, maxWidth: 24 },
  { header: 'Email', key: 'email', minWidth: 26, maxWidth: 38 },
  { header: 'Email vérifié', key: 'verification', align: 'center', minWidth: 15, maxWidth: 18 },
  { header: 'Mobile direct', key: 'mobile', minWidth: 18, maxWidth: 24 },
  { header: 'Poste', key: 'poste', minWidth: 22, maxWidth: 40 },
  { header: 'Décideur', key: 'decideur', align: 'center', minWidth: 11, maxWidth: 13 },
  { header: 'Entreprise', key: 'entreprise', minWidth: 20, maxWidth: 34 },
  { header: 'Secteur', key: 'secteur', minWidth: 18, maxWidth: 32 },
  { header: 'Effectif', key: 'effectif', type: 'number', align: 'center', minWidth: 11, maxWidth: 14 },
  { header: 'Standard entreprise', key: 'standard', minWidth: 18, maxWidth: 24 },
  { header: 'Ville', key: 'ville', minWidth: 14, maxWidth: 24 },
  { header: 'Pays', key: 'pays', minWidth: 12, maxWidth: 20 },
  { header: 'Site web', key: 'site', minWidth: 22, maxWidth: 36 },
  { header: 'Profil LinkedIn', key: 'linkedin', minWidth: 26, maxWidth: 44 },
  { header: 'Date de collecte', key: 'date', align: 'center', minWidth: 16, maxWidth: 18 },
];

const PROSPECT_COLUMNS: ExportColumn[] = [
  { header: 'Prénom', key: 'prenom', minWidth: 14, maxWidth: 24 },
  { header: 'Nom', key: 'nom', minWidth: 14, maxWidth: 24 },
  { header: 'Email', key: 'email', minWidth: 26, maxWidth: 38 },
  { header: 'Mobile direct', key: 'mobile', minWidth: 18, maxWidth: 24 },
  { header: 'Poste', key: 'poste', minWidth: 22, maxWidth: 40 },
  { header: 'Entreprise', key: 'entreprise', minWidth: 20, maxWidth: 34 },
  { header: 'Secteur', key: 'secteur', minWidth: 18, maxWidth: 32 },
  { header: 'Effectif', key: 'effectif', type: 'number', align: 'center', minWidth: 11, maxWidth: 14 },
  { header: 'Standard entreprise', key: 'standard', minWidth: 18, maxWidth: 24 },
  { header: 'Ville', key: 'ville', minWidth: 14, maxWidth: 24 },
  { header: 'Pays', key: 'pays', minWidth: 12, maxWidth: 20 },
  { header: 'Site web', key: 'site', minWidth: 22, maxWidth: 36 },
  { header: 'Profil LinkedIn', key: 'linkedin', minWidth: 26, maxWidth: 44 },
  { header: 'Statut', key: 'statut', align: 'center', minWidth: 14, maxWidth: 20 },
  { header: 'Score', key: 'score', type: 'number', align: 'center', minWidth: 10, maxWidth: 12 },
  { header: 'Potentiel', key: 'potentiel', align: 'center', minWidth: 12, maxWidth: 16 },
  { header: 'Emails envoyés', key: 'emailsEnvoyes', type: 'number', align: 'center', minWidth: 15, maxWidth: 17 },
  { header: 'Source', key: 'source', align: 'center', minWidth: 14, maxWidth: 20 },
  { header: 'Date de collecte', key: 'date', align: 'center', minWidth: 16, maxWidth: 18 },
];

export function exportSourcingLeads(leads: ExportableLead[], format: ExportFormat): number {
  if (!leads.length) return 0;

  const rows = leads.map((l) => {
    const directMobile = extractLeadMobile(l.mobile, l.person_raw) || '';
    const companyPhone = extractCompanyPhone(l.phone_hq, l.company_raw) || '';
    return {
      prenom: sanitizeText(l.prenom),
      nom: sanitizeText(l.nom),
      email: sanitizeText(l.email),
      verification: formatVerificationStatus(l.verification_status),
      mobile: sanitizeText(directMobile),
      poste: sanitizeText(l.poste),
      decideur: isDecisionMaker(l) ? 'Oui' : 'Non',
      entreprise: sanitizeText(l.entreprise),
      secteur: sanitizeText(l.industry || l.secteur),
      effectif: toOptionalNumber(l.employee_count),
      standard: sanitizeText(companyPhone),
      ville: sanitizeText(l.city),
      pays: sanitizeText(l.pays || l.country_code),
      site: formatWebsite(l.domain),
      linkedin: sanitizeText(l.linkedin_url),
      date: formatDateFr(l.date_collecte),
    };
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  if (format === 'xlsx') {
    const blob = buildXlsxBlob('Candidats Sourcing', SOURCING_COLUMNS, rows);
    triggerBlobDownload(blob, `sourcing_leads_${dateStamp}.xlsx`);
  } else {
    const blob = buildCsvBlob(SOURCING_COLUMNS, rows);
    triggerBlobDownload(blob, `sourcing_leads_${dateStamp}.csv`);
  }
  return rows.length;
}

export function exportProspectLeads(leads: ExportableLead[], format: ExportFormat): number {
  if (!leads.length) return 0;

  const rows = leads.map((l) => {
    const directMobile = extractLeadMobile(l.mobile, l.person_raw) || '';
    const companyPhone = extractCompanyPhone(l.phone_hq, l.company_raw) || '';
    const emailsSent = l.agent_emails_count ?? l.emails_count ?? 0;
    return {
      prenom: sanitizeText(l.prenom),
      nom: sanitizeText(l.nom),
      email: sanitizeText(l.email),
      mobile: sanitizeText(directMobile),
      poste: sanitizeText(l.poste),
      entreprise: sanitizeText(l.entreprise),
      secteur: sanitizeText(l.industry || l.secteur),
      effectif: toOptionalNumber(l.employee_count || l.taille_ent),
      standard: sanitizeText(companyPhone),
      ville: sanitizeText(l.city),
      pays: sanitizeText(l.pays || l.country_code),
      site: formatWebsite(l.domain),
      linkedin: sanitizeText(l.linkedin_url),
      statut: sanitizeText(l.statut),
      score: typeof l.score === 'number' && Number.isFinite(l.score) ? l.score : '',
      potentiel: sanitizeText(l.potentiel),
      emailsEnvoyes: typeof emailsSent === 'number' && Number.isFinite(emailsSent) ? emailsSent : 0,
      source: l.sourcing_provider ? 'Sourcing IA' : sanitizeText(l.source),
      date: formatDateFr(l.date_collecte),
    };
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  if (format === 'xlsx') {
    const blob = buildXlsxBlob('Prospects', PROSPECT_COLUMNS, rows);
    triggerBlobDownload(blob, `prospects_${dateStamp}.xlsx`);
  } else {
    const blob = buildCsvBlob(PROSPECT_COLUMNS, rows);
    triggerBlobDownload(blob, `prospects_${dateStamp}.csv`);
  }
  return rows.length;
}
