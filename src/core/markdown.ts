/**
 * Small, safe Markdown renderer for notes: escapes everything first, then formats.
 * Supports headings, bold/italic/strike/highlight, inline code, code blocks, quotes, lists,
 * checklists (interactive), tables, rules, links (https only), images (data:/https:) and LaTeX via KaTeX.
 */
import katex from 'katex';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function tex(src: string, display: boolean): string {
  return katex.renderToString(unesc(src), { displayMode: display, throwOnError: false, output: 'html', strict: 'ignore', trust: false });
}

function inline(s: string): string {
  const slots: string[] = [];
  const keep = (html: string) => { slots.push(html); return `\u0000${slots.length - 1}\u0000`; };
  s = s.replace(/`([^`]+)`/g, (_, c: string) => keep(`<code>${c}</code>`));
  s = s.replace(/\$([^$\n]+?)\$/g, (_, m: string) => keep(tex(m, false)));
  s = s.replace(/!\[([^\]]*)\]\(((?:data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+)|https:\/\/[^)\s]+)\)/g, (_, alt: string, src: string) => keep(`<img alt="${alt}" src="${src}">`))
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, (_, t: string, u: string) => keep(`<a href="${u}" target="_blank" rel="noreferrer">${t}</a>`))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(/==([^=]+)==/g, '<mark>$1</mark>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => slots[Number(i)] ?? '');
}

export function renderMarkdown(src: string, opts: { interactive?: boolean } = {}): string {
  const lines = esc(src).split('\n');
  let out = '', i = 0;
  const isTable = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const blockStart = /^(#{1,3}\s|```|&gt;|\s*([-*]|\d+\.)\s|\$\$)/;
  while (i < lines.length) {
    const l = lines[i]!;
    if (/^```/.test(l)) {
      const lang = l.slice(3).trim(), buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i]!)) buf.push(lines[i++]!);
      i++;
      out += `<pre><code data-lang="${lang}">${buf.join('\n')}</code></pre>`;
      continue;
    }
    if (/^\$\$/.test(l.trim())) {
      const first = l.trim().slice(2);
      if (first.endsWith('$$') && first.length > 2) { out += `<div class="math">${tex(first.slice(0, -2), true)}</div>`; i++; continue; }
      const buf = [first];
      i++;
      while (i < lines.length && !/\$\$\s*$/.test(lines[i]!)) buf.push(lines[i++]!);
      buf.push((lines[i] ?? '').replace(/\$\$\s*$/, ''));
      i++;
      out += `<div class="math">${tex(buf.join('\n'), true)}</div>`;
      continue;
    }
    if (/^#{1,3}\s/.test(l)) { const n = /^#+/.exec(l)![0].length; out += `<h${n}>${inline(l.slice(n + 1))}</h${n}>`; i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (/^&gt;\s?/.test(l)) {
      const buf: string[] = [];
      while (i < lines.length && /^&gt;\s?/.test(lines[i]!)) buf.push(lines[i++]!.replace(/^&gt;\s?/, ''));
      out += `<blockquote>${inline(buf.join('<br>'))}</blockquote>`;
      continue;
    }
    if (isTable(l) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]!)) {
      const cells = (r: string) => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      const h = cells(l);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTable(lines[i]!)) rows.push(cells(lines[i++]!));
      out += `<table><thead><tr>${h.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      let items = '';
      while (i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i]!)) {
        const raw = lines[i]!.replace(/^\s*([-*]|\d+\.)\s/, '');
        const t = /^\[( |x|X)\]\s(.*)/.exec(raw);
        if (t) {
          const on = t[1] !== ' ';
          const box = opts.interactive
            ? `<button type="button" class="md-chk${on ? ' on' : ''}" data-line="${i}" aria-label="${on ? 'Uncheck' : 'Check'} item"></button>`
            : `<span class="md-chk${on ? ' on' : ''}"></span>`;
          items += `<li class="task${on ? ' done' : ''}">${box}<span>${inline(t[2]!)}</span></li>`;
        } else items += `<li>${inline(raw)}</li>`;
        i++;
      }
      out += ordered ? `<ol>${items}</ol>` : `<ul>${items}</ul>`;
      continue;
    }
    if (!l.trim()) { i++; continue; }
    const buf: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !blockStart.test(lines[i]!) && !isTable(lines[i]!)) buf.push(lines[i++]!);
    if (!buf.length) buf.push(lines[i++]!);
    out += `<p>${inline(buf.join('<br>'))}</p>`;
  }
  return out;
}

/** Toggle the checklist item on source line `line`. */
export function toggleCheck(src: string, line: number): string {
  const lines = src.split('\n');
  if (lines[line] !== undefined) lines[line] = lines[line].replace(/\[( |x|X)\]/, m => (m === '[ ]' ? '[x]' : '[ ]'));
  return lines.join('\n');
}

export function excerpt(body: string): string {
  return body.replace(/```[\s\S]*?```/g, ' ').replace(/\$\$[\s\S]*?\$\$/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/[#>*`|\-[\]$\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
}
