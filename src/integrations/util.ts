import { unzip } from '@/lib/zip';

export const pad2 = (n: number) => String(n).padStart(2, '0');
export const isoDate = (v: unknown) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v ?? '')); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
export const hmOf = (v: unknown) => { const m = /T(\d{2}):(\d{2})/.exec(String(v ?? '')); return m ? `${m[1]}:${m[2]}` : ''; };
export const guessCode = (name: string) => { const m = /\b([A-Z]{2,5})[\s-]?(\d{2,4}[A-Z]?)\b/.exec(name); return m ? `${m[1]} ${m[2]}` : null; };
export const normCode = (c: string | null | undefined) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** CSV with a header row → objects keyed by header. */
export function parseCSV(input: string): Record<string, string>[] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() ?? []).map(h => h.trim());
  return rows.filter(r => r.some(x => x.trim() !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}

/** `{ lowercase basename: text }`, expanding .zip archives. */
export async function filesToTextMap(files: File[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const z = unzip(await f.arrayBuffer());
      for (const n of z.names) out[n.split('/').pop()!.toLowerCase()] = (await z.readText(n)) ?? '';
    } else out[f.name.toLowerCase()] = await f.text();
  }
  return out;
}
