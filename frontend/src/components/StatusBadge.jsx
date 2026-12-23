import React from 'react';
import { cn } from '../lib/utils';

const VARIANTS = {
  green: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-800',
  red: 'border-rose-200 bg-rose-50 text-rose-700',
  indigo: 'border-sky-200 bg-sky-50 text-[#14557c]',
  cyan: 'border-cyan-200 bg-cyan-50 text-cyan-800',
  slate: 'border-slate-200 bg-slate-100 text-slate-600',
};

export function StatusBadge({ children, variant = 'slate', dot = false, className }) {
  const dotColors = {
    green: 'bg-emerald-500',
    amber: 'bg-amber-500',
    red: 'bg-rose-500',
    indigo: 'bg-[#1d6996]',
    cyan: 'bg-cyan-600',
    slate: 'bg-slate-400',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        VARIANTS[variant] || VARIANTS.slate,
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dotColors[variant] || dotColors.slate)} />}
      {children}
    </span>
  );
}
