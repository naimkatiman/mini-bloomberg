import { BellRing } from 'lucide-react';
import { useStore } from '../store';
import { palette } from '../lib/color';
export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismiss);
  const setSymbol = useStore((s) => s.setSymbol);
  const cb = useStore((s) => s.colorblind);
  const pal = palette(cb);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast" style={{ borderColor: t.tone === 'pos' ? pal.up : t.tone === 'neg' ? pal.down : '#ffb547' }} onClick={() => { if (t.sym) setSymbol(t.sym); dismiss(t.id); }}>
          <BellRing size={15} />
          <div><b>{t.title}</b>{t.body && <small>{t.body}</small>}</div>
        </div>
      ))}
    </div>
  );
}
