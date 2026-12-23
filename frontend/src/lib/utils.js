export function formatDate(iso) {
  if (!iso) return 'Never';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatDuration(ms) {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${Number(ms).toFixed(1)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function formatCell(val) {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

const NODE_PALETTE = [
  '#76c7db',
  '#f5a451',
  '#1d6996',
  '#ffd18b',
  '#4eaac4',
  '#10b981',
  '#ff9d5c',
  '#e2e8f0',
];

export function colorForLabel(label) {
  let hash = 0;
  const s = String(label || 'Node');
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) | 0;
  }
  return NODE_PALETTE[Math.abs(hash) % NODE_PALETTE.length];
}

export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
