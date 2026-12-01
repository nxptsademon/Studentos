/** Minimal XLSX reader/writer: enough for templates, validation lists and round trips. */
import { unzip, zip, ZipError } from './zip';

export type Cell = string | number | boolean | null;
export interface Sheet { name: string; rows: Cell[][] }
export interface SheetSpec {
  name: string;
  rows: Cell[][];
  widths?: number[];
  /** Zero-based column indexes stored as text (e.g. times, so Excel doesn't convert them). */
  textCols?: number[];
  headerStyle?: boolean;
  freeze?: boolean;
  validations?: ({ sqref: string; list: string[]; error?: string } | { sqref: string; whole: [number, number]; error?: string })[];
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
export function colIndex(ref: string): number {
  const m = /^([A-Z]+)/.exec(ref);
  if (!m) return -1;
  let n = 0;
  for (const ch of m[1]!) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
}
export function colName(i: number): string {
  let s = '', n = i + 1;
  while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

export async function readXlsx(buf: ArrayBuffer | Uint8Array): Promise<Sheet[]> {
  const z = unzip(buf);
  const parser = new DOMParser();
  const dom = (t: string) => parser.parseFromString(t, 'application/xml');
  const wbx = await z.readText('xl/workbook.xml');
  if (!wbx) throw new ZipError('This file is not an Excel workbook (.xlsx). If it’s an older .xls or a Numbers/ODS file, save it as .xlsx first.');
  const rels = dom((await z.readText('xl/_rels/workbook.xml.rels')) ?? '<Relationships/>');
  const relMap = new Map<string, string>();
  for (const r of Array.from(rels.getElementsByTagName('Relationship'))) relMap.set(r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '');
  const shared: string[] = [];
  const ssx = await z.readText('xl/sharedStrings.xml');
  if (ssx) for (const si of Array.from(dom(ssx).getElementsByTagName('si'))) shared.push(Array.from(si.getElementsByTagName('t')).map(t => t.textContent ?? '').join(''));

  const sheets: Sheet[] = [];
  for (const s of Array.from(dom(wbx).getElementsByTagName('sheet'))) {
    const rid = s.getAttribute('r:id') ?? s.getAttributeNS(REL_NS, 'id') ?? '';
    let target = (relMap.get(rid) ?? '').replace(/^\//, '');
    if (!target.startsWith('xl/')) target = `xl/${target}`;
    const x = await z.readText(target);
    if (!x) continue;
    const rows: Cell[][] = [];
    for (const r of Array.from(dom(x).getElementsByTagName('row'))) {
      const ri = (Number(r.getAttribute('r')) || rows.length + 1) - 1;
      const row: Cell[] = [];
      Array.from(r.getElementsByTagName('c')).forEach((c, k) => {
        const t = c.getAttribute('t'), ref = c.getAttribute('r');
        const ci = ref ? colIndex(ref) : k;
        const v = c.getElementsByTagName('v')[0];
        let val: Cell = null;
        if (t === 's') val = v ? shared[Number(v.textContent)] ?? '' : '';
        else if (t === 'inlineStr') val = Array.from(c.getElementsByTagName('t')).map(n => n.textContent ?? '').join('');
        else if (t === 'str') val = v?.textContent ?? '';
        else if (t === 'b') val = v ? v.textContent === '1' : null;
        else if (v) val = Number(v.textContent);
        row[ci] = val;
      });
      rows[ri] = Array.from(row, c => c ?? null);
    }
    sheets.push({ name: s.getAttribute('name') ?? '', rows: Array.from(rows, r => r ?? []) });
  }
  return sheets;
}

export function writeXlsx(sheets: SheetSpec[]): Uint8Array {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files: Record<string, string> = {};
  files['[Content_Types].xml'] = `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`;
  files['_rels/.rels'] = `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  files['xl/workbook.xml'] = `${xml}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL_NS}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`;
  files['xl/_rels/workbook.xml.rels'] = `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/></Relationships>`;
  files['xl/styles.xml'] = `${xml}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="@"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF5B14"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  sheets.forEach((s, si) => {
    const text = new Set(s.textCols ?? []);
    const cols = s.widths ? `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"${text.has(i) ? ' style="2"' : ''}/>`).join('')}</cols>` : '';
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      if (v === null || v === '') return '';
      const ref = colName(ci) + (ri + 1);
      const st = ri === 0 && s.headerStyle ? ' s="1"' : text.has(ci) ? ' s="2"' : '';
      if (typeof v === 'number') return `<c r="${ref}"${st}><v>${v}</v></c>`;
      if (typeof v === 'boolean') return `<c r="${ref}" t="b"${st}><v>${v ? 1 : 0}</v></c>`;
      return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const dv = s.validations?.length ? `<dataValidations count="${s.validations.length}">${s.validations.map(v => 'list' in v
      ? `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Not allowed" error="${esc(v.error ?? 'Pick a value from the list.')}" sqref="${v.sqref}"><formula1>"${esc(v.list.join(','))}"</formula1></dataValidation>`
      : `<dataValidation type="whole" allowBlank="1" showErrorMessage="1" errorTitle="Not allowed" error="${esc(v.error ?? 'Enter a whole number.')}" sqref="${v.sqref}"><formula1>${v.whole[0]}</formula1><formula2>${v.whole[1]}</formula2></dataValidation>`).join('')}</dataValidations>` : '';
    const pane = s.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
    files[`xl/worksheets/sheet${si + 1}.xml`] = `${xml}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols}<sheetData>${rows}</sheetData>${dv}</worksheet>`;
  });
  return zip(files);
}

/** Parse CSV/TSV/semicolon text into rows (quoted fields supported). */
export function csvRows(input: string): Cell[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: Cell[][] = [];
  let row: Cell[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === ';' || c === '\t') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
