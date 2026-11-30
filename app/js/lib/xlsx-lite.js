/* xlsx-lite — dependency-free ZIP + XLSX reader/writer for StudentOS (runs fully offline).
   Reader: any .xlsx (shared strings, inline strings, numbers, booleans; first or named sheet).
   Writer: stored (uncompressed) ZIP with styles, frozen header, column widths and list validations. */
'use strict';
const Zip = {
  async unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This file is not a valid .xlsx (ZIP) file.');
    const n = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true); const out = {}; const td = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('The file’s ZIP directory is damaged.');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), loff = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
      if (name.endsWith('/')) continue;
      const lstart = loff + 30 + dv.getUint16(loff + 26, true) + dv.getUint16(loff + 28, true); const data = u8.subarray(lstart, lstart + csize);
      out[name] = { method, data };
    }
    return { names: Object.keys(out), async read(name, asText = true) {
      const e = out[name]; if (!e) return null; let bytes = e.data;
      if (e.method === 8) { if (typeof DecompressionStream === 'undefined') throw new Error('This browser can’t read compressed files. Try a newer browser.'); bytes = new Uint8Array(await new Response(new Blob([e.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); }
      else if (e.method !== 0) throw new Error('Unsupported compression in ' + name + '.');
      return asText ? td.decode(bytes) : bytes;
    } };
  },
  crcTable: null,
  crc32(u8) { let t = Zip.crcTable; if (!t) { t = Zip.crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } } let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = t[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; },
  zip(files) { // files: {name: string|Uint8Array}
    const te = new TextEncoder(), parts = [], cen = []; let off = 0;
    for (const [name, v] of Object.entries(files)) {
      const data = typeof v === 'string' ? te.encode(v) : v, nb = te.encode(name), crc = Zip.crc32(data);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, data);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + data.length;
    }
    const csize = cen.reduce((a, b) => a + b.length, 0); const e = new DataView(new ArrayBuffer(22)); const cnt = Object.keys(files).length;
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, cnt, true); e.setUint16(10, cnt, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }
};
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const xmlEsc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const colName = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
const XLSX = {
  async read(buf) {
    const z = await Zip.unzip(buf); const P = new DOMParser(); const dom = t => P.parseFromString(t, 'application/xml');
    const wbx = await z.read('xl/workbook.xml'); if (!wbx) throw new Error('This file is not an Excel workbook (.xlsx). If it’s an older .xls or a Numbers/ODS file, save it as .xlsx first.');
    const rels = dom(await z.read('xl/_rels/workbook.xml.rels') || '<Relationships/>'); const relMap = {}; Array.from(rels.getElementsByTagName('Relationship')).forEach(r => relMap[r.getAttribute('Id')] = r.getAttribute('Target'));
    const sst = []; const ssx = await z.read('xl/sharedStrings.xml'); if (ssx) Array.from(dom(ssx).getElementsByTagName('si')).forEach(si => sst.push(Array.from(si.getElementsByTagName('t')).map(t => t.textContent).join('')));
    const sheets = [];
    for (const s of Array.from(dom(wbx).getElementsByTagName('sheet'))) {
      const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); let target = relMap[rid] || ''; target = target.replace(/^\//, ''); if (!target.startsWith('xl/')) target = 'xl/' + target;
      const x = await z.read(target); if (!x) continue; const rows = [];
      Array.from(dom(x).getElementsByTagName('row')).forEach(r => { const ri = (+r.getAttribute('r') || rows.length + 1) - 1; const row = []; Array.from(r.getElementsByTagName('c')).forEach((c, k) => { const t = c.getAttribute('t'), ci = c.getAttribute('r') ? colIdx(c.getAttribute('r')) : k; const v = c.getElementsByTagName('v')[0]; let val = null; if (t === 's') val = v ? sst[+v.textContent] ?? '' : ''; else if (t === 'inlineStr') val = Array.from(c.getElementsByTagName('t')).map(x => x.textContent).join(''); else if (t === 'str') val = v ? v.textContent : ''; else if (t === 'b') val = v ? v.textContent === '1' : null; else if (v) val = +v.textContent; row[ci] = val; }); rows[ri] = row; });
      sheets.push({ name: s.getAttribute('name'), rows: Array.from(rows, r => r || []) });
    }
    return sheets;
  },
  write(sheets) { // [{name, rows:[[...]], widths:[], validations:[{sqref, list:[...]} | {sqref, whole:[min,max]}], headerStyle:true}]
    const files = {};
    files['[Content_Types].xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((s, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>';
    files['_rels/.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
    files['xl/workbook.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => '<sheet name="' + xmlEsc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>';
    files['xl/_rels/workbook.xml.rels'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    files['xl/styles.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="@"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFF5B14"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    sheets.forEach((s, si) => {
      const cols = s.widths ? '<cols>' + s.widths.map((w, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"' + (s.textCols && s.textCols.includes(i) ? ' style="2"' : '') + '/>').join('') + '</cols>' : '';
      const rows = s.rows.map((r, ri) => '<row r="' + (ri + 1) + '">' + r.map((v, ci) => { if (v === null || v === undefined || v === '') return ''; const ref = colName(ci) + (ri + 1); const st = ri === 0 && s.headerStyle ? ' s="1"' : s.textCols && s.textCols.includes(ci) ? ' s="2"' : ''; return typeof v === 'number' ? '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>' : '<c r="' + ref + '" t="inlineStr"' + st + '><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>'; }).join('') + '</row>').join('');
      const dv = s.validations && s.validations.length ? '<dataValidations count="' + s.validations.length + '">' + s.validations.map(v => v.list ? '<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Not allowed" error="' + xmlEsc(v.error || 'Pick a value from the list.') + '" sqref="' + v.sqref + '"><formula1>"' + xmlEsc(v.list.join(',')) + '"</formula1></dataValidation>' : '<dataValidation type="whole" allowBlank="1" showErrorMessage="1" errorTitle="Not allowed" error="' + xmlEsc(v.error || 'Enter a whole number.') + '" sqref="' + v.sqref + '"><formula1>' + v.whole[0] + '</formula1><formula2>' + v.whole[1] + '</formula2></dataValidation>').join('') + '</dataValidations>' : '';
      const pane = s.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
      files['xl/worksheets/sheet' + (si + 1) + '.xml'] = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + pane + cols + '<sheetData>' + rows + '</sheetData>' + dv + '</worksheet>';
    });
    return new Blob([Zip.zip(files)], { type: XLSX_MIME });
  }
};
