import { Fragment, useMemo } from 'react';
import { parseMarkdown, type Block, type Inline } from '@/lib/markdown';

export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return <div className="max-w-[72ch] space-y-3.5 text-sm leading-6 text-ink-secondary [overflow-wrap:anywhere]"><Blocks blocks={blocks} /></div>;
}

const Blocks = ({ blocks }: { blocks: Block[] }) => blocks.map((block, i) => <BlockView key={i} block={block} />);

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'heading': {
      // The document's name is the page's h1.
      if (block.level <= 2) return <h2 className="display-font break-after-avoid pt-3 text-lg leading-7 text-ink-primary first:pt-0"><Text of={block.children} /></h2>;
      if (block.level === 3) return <h3 className="break-after-avoid pt-1.5 font-semibold text-ink-primary first:pt-0"><Text of={block.children} /></h3>;
      return <h4 className="break-after-avoid font-medium text-ink-primary"><Text of={block.children} /></h4>;
    }
    case 'paragraph':
      return <p><Text of={block.children} /></p>;
    case 'list': {
      const items = block.items.map((item, i) => (
        <li key={i} className={`space-y-1.5 pl-1 ${item.checked === undefined ? '' : 'list-none'}`}>
          {item.checked === undefined ? (
            <Tight blocks={item.blocks} />
          ) : (
            <div className="-ml-5 flex gap-2.5">
              <input type="checkbox" checked={item.checked} disabled aria-label={item.checked ? 'Done' : 'Not done'} className="mt-1 h-4 w-4 shrink-0 accent-accent" />
              <div className="min-w-0 space-y-1.5"><Tight blocks={item.blocks} /></div>
            </div>
          )}
        </li>
      ));
      return block.ordered ? (
        <ol start={block.start} className="list-decimal space-y-1.5 pl-5 marker:text-ink-tertiary">{items}</ol>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5 marker:text-ink-tertiary">{items}</ul>
      );
    }
    case 'table':
      return (
        <div className="overflow-x-auto rounded-control border border-line">
          <table className="w-full text-left text-ui [overflow-wrap:normal]">
            <thead className="bg-bg-inset/60 text-ink-primary">
              <tr>{block.head.map((cell, i) => <th key={i} scope="col" className="px-3 py-2 font-semibold"><Text of={cell} /></th>)}</tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {block.rows.map((row, i) => (
                <tr key={i} className="break-inside-avoid">{row.map((cell, j) => <td key={j} className="px-3 py-2 align-top"><Text of={cell} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'quote':
      return <blockquote className="space-y-2 border-l-2 border-accent/50 pl-4 text-ink-primary"><Blocks blocks={block.blocks} /></blockquote>;
    case 'code':
      return <pre className="overflow-x-auto rounded-control bg-bg-inset/60 p-3 text-xs leading-5 text-ink-primary"><code>{block.text}</code></pre>;
    case 'rule':
      return <hr className="border-line" />;
  }
}

/** A one-line list item needs no paragraph around it. */
const Tight = ({ blocks: [first, ...rest] }: { blocks: Block[] }) => (
  <>
    {first && (first.type === 'paragraph' ? <div><Text of={first.children} /></div> : <BlockView block={first} />)}
    <Blocks blocks={rest} />
  </>
);

function Text({ of }: { of: Inline[] }) {
  return of.map((node, i) => {
    switch (node.type) {
      case 'text': return <Fragment key={i}>{node.text}</Fragment>;
      case 'code': return <code key={i} className="rounded bg-bg-inset px-1 py-0.5 text-[0.9em] text-ink-primary">{node.text}</code>;
      case 'bold': return <strong key={i} className="font-semibold text-ink-primary"><Text of={node.children} /></strong>;
      case 'italic': return <em key={i}><Text of={node.children} /></em>;
      case 'link': return <a key={i} href={node.href} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2"><Text of={node.children} /></a>;
      case 'break': return <br key={i} />;
    }
  });
}
