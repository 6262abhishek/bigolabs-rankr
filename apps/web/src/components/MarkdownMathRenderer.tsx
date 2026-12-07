'use client';

import React from 'react';

export interface MediaAsset {
  id: string;
  signedUrl?: string | null;
  alt_text?: string;
  caption?: string | null;
  align?: string;
  width_px?: number | null;
}

export interface VisualizerConfig {
  type: 'none' | 'linked_list' | 'binary_tree' | 'graph' | 'stack' | 'queue' | 'array';
  data?: string;
}

function formatInline(text: string): React.ReactNode[] {
  // Handle inline code `...`, bold **...**, italic *...*, and inline LaTeX $...$
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\$[^$]+\$)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code
          key={i}
          className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[0.85em] text-blue-700 dark:bg-slate-800 dark:text-blue-300"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return <strong key={i}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('*') && tok.endsWith('*')) {
      return <em key={i}>{tok.slice(1, -1)}</em>;
    }
    if (tok.startsWith('$') && tok.endsWith('$')) {
      const expr = tok
        .slice(1, -1)
        .replace(/\\leq/g, '≤')
        .replace(/\\geq/g, '≥')
        .replace(/\\times/g, '×')
        .replace(/\\cdot/g, '·')
        .replace(/\\log/g, 'log')
        .replace(/\^2/g, '²')
        .replace(/\^3/g, '³')
        .replace(/\^n/g, 'ⁿ');
      return (
        <span key={i} className="font-serif italic text-indigo-700 dark:text-indigo-300">
          {expr}
        </span>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export function DataStructureVisualizer({ config }: { config?: VisualizerConfig | null }) {
  if (!config || config.type === 'none' || !config.data?.trim()) return null;

  const items = config.data
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (items.length === 0) return null;

  if (config.type === 'linked_list') {
    return (
      <div className="rounded-xl border border-blue-200/70 bg-blue-50/40 p-3 dark:border-blue-900/50 dark:bg-blue-950/20">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-300">
          Linked List Visualization
        </div>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
          {items.map((val, idx) => (
            <React.Fragment key={idx}>
              <div className="flex items-center rounded-lg border border-blue-400 bg-white px-2.5 py-1 font-bold text-slate-900 shadow-xs dark:border-blue-700 dark:bg-slate-900 dark:text-slate-100">
                {val}
              </div>
              <span className="text-blue-500">→</span>
            </React.Fragment>
          ))}
          <span className="rounded bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            NULL
          </span>
        </div>
      </div>
    );
  }

  if (config.type === 'array' || config.type === 'queue' || config.type === 'stack') {
    return (
      <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
          {config.type.toUpperCase()} Visualization
        </div>
        <div className={`flex flex-wrap gap-1.5 font-mono text-xs ${config.type === 'stack' ? 'flex-col-reverse max-w-28' : ''}`}>
          {items.map((val, idx) => (
            <div key={idx} className="flex flex-col items-center rounded-lg border border-indigo-300 bg-white px-3 py-1.5 dark:border-indigo-700 dark:bg-slate-900">
              <span className="font-bold">{val}</span>
              {config.type === 'array' && <span className="text-[10px] text-slate-400">[{idx}]</span>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (config.type === 'binary_tree') {
    return (
      <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
          Binary Tree Level-Order Visualization
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          {items.map((val, idx) => (
            <div key={idx} className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500 bg-white font-bold dark:bg-slate-900">
              {val}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-800 dark:bg-slate-950">
      <div className="mb-1 text-[11px] font-semibold uppercase text-slate-500">Graph Edges</div>
      <div className="flex flex-wrap gap-2">
        {items.map((edge, idx) => (
          <span key={idx} className="rounded-lg border border-slate-300 px-2 py-0.5 dark:border-slate-700">
            {edge}
          </span>
        ))}
      </div>
    </div>
  );
}

export function MarkdownMathRenderer({
  content,
  media = [],
}: {
  content: string;
  media?: MediaAsset[];
}) {
  const mediaMap = new Map(media.map((m) => [m.id, m]));
  const lines = (content ?? '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code / mermaid block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      if (lang === 'mermaid') {
        blocks.push(
          <div key={`m-${i}`} className="my-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-900 dark:bg-indigo-950/20">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-300">
              Mermaid Diagram
            </div>
            <pre className="overflow-x-auto font-mono text-xs">{codeLines.join('\n')}</pre>
          </div>,
        );
      } else {
        blocks.push(
          <pre key={`c-${i}`} className="my-2 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 dark:border-slate-800">
            {codeLines.join('\n')}
          </pre>,
        );
      }
      continue;
    }

    // Image syntax ![alt](url_or_media_id)
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const [, alt, srcRaw] = imgMatch;
      const mediaId = srcRaw.startsWith('media://') ? srcRaw.slice(8) : null;
      const asset = mediaId ? mediaMap.get(mediaId) : undefined;
      const src = asset?.signedUrl || (!mediaId ? srcRaw : '');
      if (src) {
        blocks.push(
          <figure
            key={`img-${i}`}
            className={`my-3 flex flex-col ${
              asset?.align === 'left'
                ? 'items-start'
                : asset?.align === 'right'
                  ? 'items-end'
                  : 'items-center'
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={asset?.alt_text || alt || 'Question diagram'}
              style={asset?.width_px ? { width: `${asset.width_px}px`, maxWidth: '100%' } : { maxWidth: '100%' }}
              className="rounded-xl border border-slate-200 shadow-xs dark:border-slate-800"
            />
            {(asset?.caption || alt) && (
              <figcaption className="mt-1 text-xs text-slate-500">{asset?.caption || alt}</figcaption>
            )}
          </figure>,
        );
      }
      i++;
      continue;
    }

    // Headings
    if (line.startsWith('### ')) {
      blocks.push(<h4 key={i} className="mt-3 text-sm font-bold">{formatInline(line.slice(4))}</h4>);
      i++;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(<h3 key={i} className="mt-4 text-base font-bold">{formatInline(line.slice(3))}</h3>);
      i++;
      continue;
    }
    if (line.startsWith('# ')) {
      blocks.push(<h2 key={i} className="mt-4 text-lg font-bold">{formatInline(line.slice(2))}</h2>);
      i++;
      continue;
    }

    // Bullet list
    if (line.trim().startsWith('- ') || line.trim().startsWith('* ')) {
      const listItems: string[] = [];
      while (i < lines.length && (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* '))) {
        listItems.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 list-disc space-y-1 pl-5 text-sm">
          {listItems.map((li, idx) => (
            <li key={idx}>{formatInline(li)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (!line.trim()) {
      blocks.push(<div key={`sp-${i}`} className="h-2" />);
      i++;
      continue;
    }

    blocks.push(<p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>);
    i++;
  }

  return <div className="space-y-1">{blocks}</div>;
}
