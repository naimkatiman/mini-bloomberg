export const pct = (v: number, dp = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dp)}%`;
export function px(v: number, dp?: number) {
  if (!isFinite(v)) return '—';
  const a = Math.abs(v);
  const d = dp ?? (a >= 10000 ? 0 : a >= 1 ? 2 : 4);
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
export function cap(bn?: number, cur = 'USD') {
  if (!bn) return '—';
  const c = cur === 'MYR' ? 'RM' : '$';
  return bn >= 1000 ? `${c}${(bn / 1000).toFixed(2)}T` : `${c}${bn >= 10 ? bn.toFixed(0) : bn.toFixed(1)}B`;
}
export function ago(t: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}
export function countdown(t: number, now = Date.now()) {
  const s = Math.max(0, Math.round((t - now) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
