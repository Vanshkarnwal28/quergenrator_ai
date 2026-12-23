import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export function highlightCypher(code) {
  if (!code) return '';
  const escaped = code
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped
    .replace(/('[^']*')/g, '<span class="text-emerald-700 font-medium">$1</span>')
    .replace(/\b(MATCH|OPTIONAL MATCH|WHERE|RETURN|WITH|UNWIND|ORDER BY|GROUP BY|LIMIT|SKIP|DISTINCT|AS|AND|OR|NOT|IS NULL|IS NOT NULL|CONTAINS|STARTS WITH|ENDS WITH|CREATE|MERGE|SET|DELETE|DETACH|DROP|CALL|YIELD|SHOW|CASE|WHEN|THEN|ELSE|END)\b/g, '<span class="text-[#1d6996] font-semibold">$1</span>')
    .replace(/\b(count|sum|avg|min|max|collect|toLower|toUpper|keys|labels|type|properties)\b/gi, '<span class="text-cyan-700">$1</span>')
    .replace(/(:[A-Za-z_][A-Za-z0-9_]*)/g, '<span class="text-amber-700 font-medium">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="text-violet-700">$1</span>');
}

export function CypherCodeBlock({ code, title = 'Cypher', className = '' }) {
  const [copied, setCopied] = useState(false);

  const onCopy = () => {
    navigator.clipboard.writeText(code || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className={`rounded-xl border border-slate-200 bg-slate-50 overflow-hidden ${className}`}>
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
        <span className="font-mono font-medium uppercase tracking-wider">{title}</span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre
        className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-slate-800"
        dangerouslySetInnerHTML={{ __html: highlightCypher(code) }}
      />
    </div>
  );
}
