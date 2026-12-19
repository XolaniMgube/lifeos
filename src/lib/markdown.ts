// Reads the everyday part of Markdown: headings, lists, tables, quotes, code,
// bold, italic and links. Produces plain data; HTML in the text stays text.

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'bold'; children: Inline[] }
  | { type: 'italic'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] }
  | { type: 'break' };

export type ListItem = { checked?: boolean; blocks: Block[] };
export type Block =
  | { type: 'heading'; level: number; children: Inline[] }
  | { type: 'paragraph'; children: Inline[] }
  | { type: 'list'; ordered: boolean; start: number; items: ListItem[] }
  | { type: 'table'; head: Inline[][]; rows: Inline[][][] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'code'; text: string }
  | { type: 'rule' };

const HEADING = /^(#{1,6})\s+(.+?)\s*#*$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*•]|\d{1,3}[.)])\s+(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const FENCE = /^\s*```/;

const startsTable = (lines: string[], i: number) => lines[i].includes('|') && TABLE_RULE.test(lines[i + 1] ?? '') && (lines[i + 1] ?? '').includes('-');

const startsBlock = (lines: string[], i: number) =>
  HEADING.test(lines[i]) || RULE.test(lines[i]) || ITEM.test(lines[i]) || FENCE.test(lines[i]) || /^\s*>/.test(lines[i]) || startsTable(lines, i);

const tableCells = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((cell) => parseInline(cell.trim().replace(/\\\|/g, '|')));

export const parseMarkdown = (text: string): Block[] => parseBlocks(text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'));

function parseBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (FENCE.test(line)) {
      const end = lines.findIndex((l, at) => at > i && FENCE.test(l));
      const stop = end === -1 ? lines.length : end;
      blocks.push({ type: 'code', text: lines.slice(i + 1, stop).join('\n') });
      i = stop + 1;
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, children: parseInline(heading[2]) });
      i++;
      continue;
    }
    if (RULE.test(line)) {
      blocks.push({ type: 'rule' });
      i++;
      continue;
    }
    if (startsTable(lines, i)) {
      const head = tableCells(line);
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) {
        const cells = tableCells(lines[i]);
        rows.push(head.map((_, column) => cells[column] ?? []));
      }
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quoted: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quoted.push(lines[i].replace(/^\s*> ?/, ''));
      blocks.push({ type: 'quote', blocks: parseBlocks(quoted) });
      continue;
    }
    if (ITEM.test(line)) {
      const { list, next } = parseList(lines, i);
      blocks.push(list);
      i = next;
      continue;
    }
    const paragraph = [line];
    for (i++; i < lines.length && lines[i].trim() && !startsBlock(lines, i); i++) paragraph.push(lines[i]);
    blocks.push({ type: 'paragraph', children: parseInline(paragraph.map((l) => l.trim()).join('\n')) });
  }
  return blocks;
}

function parseList(lines: string[], from: number): { list: Block; next: number } {
  const [, margin, marker] = lines[from].match(ITEM)!;
  const ordered = /\d/.test(marker);
  const items: string[][] = [];
  let i = from;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const item = line.match(ITEM);
    const indent = line.length - line.trimStart().length;
    if (item && indent <= margin.length + 1) {
      if (/\d/.test(item[2]) !== ordered || RULE.test(line)) break;
      items.push([item[3]]);
    } else if (!line.trim()) {
      // A gap ends the list, unless more of it follows.
      const after = lines.slice(i + 1).find((l) => l.trim());
      const more = after?.match(ITEM);
      if (!after || !(after.startsWith(`${margin}  `) || (more && more[1].length === margin.length && /\d/.test(more[2]) === ordered))) break;
      items[items.length - 1].push('');
    } else if (indent > margin.length || !startsBlock(lines, i)) {
      items[items.length - 1].push(line.slice(Math.min(indent, margin.length + 2)));
    } else break;
  }
  return {
    next: i,
    list: {
      type: 'list',
      ordered,
      start: ordered ? parseInt(marker) : 1,
      items: items.map(([first, ...rest]) => {
        const box = first.match(/^\[([ xX])\]\s+(.*)$/);
        return { ...(box && { checked: box[1] !== ' ' }), blocks: parseBlocks([box ? box[2] : first, ...rest]) };
      }),
    },
  };
}

// In order: escaped character, code, link, bare address, bold, italic, line break.
const INLINE =
  /\\([\\`*_{}[\]()#+.!|~>-])|`([^`]+)`|\[([^\]]+)\]\(([^\s)]+)\)|(https?:\/\/[^\s<>]*[^\s<>.,;:!?)'"])|\*\*(?=\S)([\s\S]+?)\*\*|(?<![\w*])([*_])(?=\S)([\s\S]*?[^\s*_])\7(?![\w*])|(\n)/g;

/** Only addresses that are safe to open; anything else is shown as text. */
const safeHref = (href: string) => /^(https?:\/\/|mailto:|tel:)/i.test(href);

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const push = (value: string) => {
    const last = out[out.length - 1];
    if (last?.type === 'text') last.text += value;
    else if (value) out.push({ type: 'text', text: value });
  };
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    push(text.slice(at, m.index));
    at = m.index + m[0].length;
    const [whole, escaped, code, label, href, url, bold, , italic, newline] = m;
    if (escaped) push(escaped);
    else if (code) out.push({ type: 'code', text: code });
    else if (label) {
      if (safeHref(href)) out.push({ type: 'link', href, children: parseInline(label) });
      else push(whole);
    } else if (url) out.push({ type: 'link', href: url, children: [{ type: 'text', text: url }] });
    else if (bold) out.push({ type: 'bold', children: parseInline(bold) });
    else if (italic) out.push({ type: 'italic', children: parseInline(italic) });
    else if (newline) out.push({ type: 'break' });
  }
  push(text.slice(at));
  return out;
}
