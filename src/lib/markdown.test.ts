import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown, type Block, type Inline } from './markdown';

/** Short notation, so a whole structure can be compared at a glance. */
const inline = (list: Inline[]): string =>
  list.map((n) => {
    if (n.type === 'break') return '/';
    if (n.type === 'text') return n.text;
    if (n.type === 'code') return `<code ${n.text}>`;
    if (n.type === 'link') return `<link ${n.href} ${inline(n.children)}>`;
    return `<${n.type} ${inline(n.children)}>`;
  }).join('');
const show = (b: Block): unknown => {
  switch (b.type) {
    case 'heading': return `h${b.level} ${inline(b.children)}`;
    case 'paragraph': return inline(b.children);
    case 'list': return { [b.ordered ? `ol${b.start}` : 'ul']: b.items.map((i) => [...(i.checked === undefined ? [] : [i.checked]), ...i.blocks.map(show)]) };
    case 'table': return { head: b.head.map(inline), rows: b.rows.map((r) => r.map(inline)) };
    case 'quote': return { quote: b.blocks.map(show) };
    case 'code': return { code: b.text };
    case 'rule': return '---';
  }
};
const read = (text: string) => parseMarkdown(text).map(show);

describe('blocks', () => {
  it('reads headings, paragraphs, rules and quotes', () => {
    expect(read('# Terms\nFirst line\nsecond line\n\nNew paragraph\n\n---\n> Quoted\n> text\n## Next')).toEqual([
      'h1 Terms', 'First line/second line', 'New paragraph', '---', { quote: ['Quoted/text'] }, 'h2 Next',
    ]);
  });

  it('reads lists inside lists, gaps between items, and boxes', () => {
    expect(read('Intro:\n- one\n  - inner\n  - inner 2\n- two\n\n- three\n\nAfter\n\n3. c\n4. d\n- [x] done\n- [ ] open')).toEqual([
      'Intro:',
      { ul: [['one', { ul: [['inner'], ['inner 2']] }], ['two'], ['three']] },
      'After',
      { ol3: [['c'], ['d']] },
      { ul: [[true, 'done'], [false, 'open']] },
    ]);
  });

  it('keeps indented text with its item', () => {
    expect(read('1. First\n\n   More about it\n2. Second')).toEqual([{ ol1: [['First', 'More about it'], ['Second']] }]);
  });

  it('reads tables, also with missing cells', () => {
    expect(read('| Add-on | Price |\n| --- | ---: |\n| **Page** | R500 |\n| Form |\n\nEnd')).toEqual([
      { head: ['Add-on', 'Price'], rows: [['<bold Page>', 'R500'], ['Form', '']] }, 'End',
    ]);
  });

  it('leaves code alone, also when it is not closed', () => {
    expect(read('```js\n# not a heading\n```\n```\nopen **end**')).toEqual([{ code: '# not a heading' }, { code: 'open **end**' }]);
  });
});

describe('text', () => {
  it('reads bold, italic, code and links', () => {
    expect(inline(parseInline('**Bold _and_ more.** *it* `a_b` [site](https://a.example) https://b.example/x.'))).toBe(
      '<bold Bold <italic and> more.> <italic it> <code a_b> <link https://a.example site> <link https://b.example/x https://b.example/x>.'
    );
  });

  it('leaves ordinary symbols alone', () => {
    for (const text of ['snake_case_name', '2 * 3 * 4', 'R150 – R400', 'a < b & c', '<b>not html</b>']) expect(inline(parseInline(text))).toBe(text);
    expect(inline(parseInline('\\*plain\\*'))).toBe('*plain*');
  });

  it('never makes a link that runs code', () => {
    expect(inline(parseInline('[x](javascript:alert)'))).toBe('[x](javascript:alert)');
  });
});

it('finishes quickly on awkward input', () => {
  const started = Date.now();
  parseMarkdown('**a'.repeat(5000) + '\n' + '_'.repeat(5000) + 'x\n' + '- '.repeat(5000) + '\n' + '|-'.repeat(5000));
  expect(Date.now() - started).toBeLessThan(2000);
});
