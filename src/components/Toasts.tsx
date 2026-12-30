import { X } from 'lucide-react';
import { useStore } from '../store';
import { palette } from '../lib/color';
import { showQuote } from '../lib/showQuote';
export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismiss);
  const setSymbol = useStore((s) => s.setSymbol);
  const cb = useStore((s) => s.colorblind);
  const pal = palette(cb);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <span className="tone" style={{ color: t.tone === 'pos' ? pal.up : t.tone === 'neg' ? pal.down : '#a0a6b0' }} aria-hidden>{t.tone === 'pos' ? '▲' : t.tone === 'neg' ? '▼' : '–'}</span>
          <button className="toast-main" onClick={() => { if (t.sym) { setSymbol(t.sym); showQuote(); } dismiss(t.id); }}><b>{t.title}</b>{t.body && <small>{t.body}</small>}</button>
          <button className="icon-btn" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X size={14} strokeWidth={1.75} /></button>
        </div>
      ))}
    </div>
  );
}
