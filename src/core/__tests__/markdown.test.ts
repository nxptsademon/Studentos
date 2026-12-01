import { describe, expect, it } from 'vitest';
import { excerpt, renderMarkdown, toggleCheck } from '../markdown';

describe('markdown', () => {
  it('escapes HTML before formatting', () => {
    const html = renderMarkdown('<img src=x onerror=alert(1)> **bold**');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
    expect(html).toContain('<strong>bold</strong>');
  });
  it('renders headings, lists, tables, code and quotes', () => {
    const html = renderMarkdown('# Title\n\n- a\n- b\n\n| x | y |\n|---|---|\n| 1 | 2 |\n\n```js\nconst a = 1;\n```\n\n> quote');
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<ul><li>a</li><li>b</li></ul>');
    expect(html).toContain('<td>1</td>');
    expect(html).toContain('<pre><code data-lang="js">const a = 1;</code></pre>');
    expect(html).toContain('<blockquote>quote</blockquote>');
  });
  it('allows only https links and data/https images', () => {
    expect(renderMarkdown('[ok](https://a.com)')).toContain('href="https://a.com"');
    expect(renderMarkdown('[bad](javascript:alert(1))')).not.toContain('href');
    expect(renderMarkdown('![x](http://a.com/i.png)')).not.toContain('<img');
  });
  it('renders LaTeX with KaTeX', () => {
    expect(renderMarkdown('Area $\\pi r^2$')).toContain('class="katex"');
    expect(renderMarkdown('$$\n\\int_0^1 x\\,dx\n$$')).toContain('katex-display');
  });
  it('renders and toggles checklists', () => {
    const src = 'Todo\n\n- [ ] one\n- [x] two';
    expect(renderMarkdown(src, { interactive: true })).toContain('data-line="2"');
    expect(toggleCheck(src, 2)).toBe('Todo\n\n- [x] one\n- [x] two');
    expect(toggleCheck(src, 3)).toBe('Todo\n\n- [ ] one\n- [ ] two');
  });
  it('makes plain excerpts', () => {
    expect(excerpt('# Hi\n**there** $x$')).toBe('Hi there x');
  });
});
