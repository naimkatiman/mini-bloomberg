import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, Boxes, CornerDownLeft, Filter, Globe2, LineChart, Search, Star, Waves } from 'lucide-react';
import { useStore } from '../store';
import { parse, type Action } from '../lib/command';
import { px } from '../lib/format';
import { Move } from './Pill';

const EXAMPLES = ['nvda', 'show me banks', 'yield curve', "who's open now", 'alert btc above 100k', 'compare aapl msft', 'top losers', 'add shop'];

function Icon({ a }: { a: Action }) {
  if (a.kind === 'symbol') return <LineChart size={16} strokeWidth={1.75} />;
  if (a.kind === 'alert') return <Bell size={16} strokeWidth={1.75} />;
  if (a.kind === 'watch') return <Star size={16} strokeWidth={1.75} />;
  if (a.kind === 'filter') return <Filter size={16} strokeWidth={1.75} />;
  if (a.id === 'view-curve') return <Waves size={16} strokeWidth={1.75} />;
  if (a.id === 'view-globe') return <Globe2 size={16} strokeWidth={1.75} />;
  if (a.id === 'view-map') return <Boxes size={16} strokeWidth={1.75} />;
  return <ArrowRight size={16} strokeWidth={1.75} />;
}

export function CommandBar() {
  const open = useStore((s) => s.cmdOpen);
  const set = useStore((s) => s.set);
  const quotes = useStore((s) => s.quotes);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const actions = useMemo(() => { const a = open ? parse(q) : []; return [...a.filter((x) => x.kind !== 'symbol'), ...a.filter((x) => x.kind === 'symbol')]; }, [q, open]);
  const [ph, setPh] = useState(0);

  useEffect(() => { setI(0); }, [q]);
  useEffect(() => { if (open) { input.current?.focus(); requestAnimationFrame(() => input.current?.focus()); } else setQ(''); }, [open]);
  useEffect(() => { const t = setInterval(() => setPh((x) => (x + 1) % EXAMPLES.length), 2200); return () => clearInterval(t); }, []);

  // Global keys: "/" or Ctrl/Cmd+K opens, any letter starts typing (Bloomberg-style), "?" help, Esc clears.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const st = useStore.getState();
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (!typing && e.key === '/')) { e.preventDefault(); set({ cmdOpen: true }); return; }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ' && /^(BUTTON|A|SUMMARY)$/.test(tag)) return; // space presses the focused control
      if (e.key === '?') { set({ helpOpen: !st.helpOpen }); return; }
      if (e.key === 'Escape') { set({ highlight: { kind: 'none' }, helpOpen: false, briefOpen: false, phoneOpen: false, compare: [] }); window.dispatchEvent(new Event('mb:reset-camera')); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const wl = st.watchlist, k = wl.indexOf(st.symbol);
        const n = wl[(k + (e.key === 'ArrowDown' ? 1 : -1) + wl.length) % wl.length];
        if (n) { e.preventDefault(); st.setSymbol(n); }
        return;
      }
      if (/^[a-zA-Z0-9^ ]$/.test(e.key)) {
        // Bloomberg-style: just start typing. Keys typed before the input has focus are kept.
        e.preventDefault();
        setQ((prev) => (st.cmdOpen ? prev + e.key : e.key.trim()));
        set({ cmdOpen: true });
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [set]);

  if (!open) return null;
  const run = (a?: Action) => { if (!a) return; a.run(); set({ cmdOpen: false }); };
  return (
    <div className="cmd-wrap" onMouseDown={() => set({ cmdOpen: false })}>
      <div className="cmd" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Command bar">
        <div className="cmd-input">
          <Search size={18} strokeWidth={1.75} />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Try "${EXAMPLES[ph]}"`} spellCheck={false} autoComplete="off"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(actions.length - 1, x + 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              if (e.key === 'Enter') run(actions[i]);
              if (e.key === 'Escape') set({ cmdOpen: false });
            }} />
          <kbd>esc</kbd>
        </div>
        <ul className="cmd-list">
          {actions.map((a, k) => {
            const qq = a.sym ? quotes[a.sym] : undefined;
            const head = k === 0 || (a.kind === 'symbol') !== (actions[k - 1].kind === 'symbol') ? (a.kind === 'symbol' ? 'Securities' : 'Actions') : null;
            return (
              <Fragment key={a.id}>
              {head && <li className="cmd-group" aria-hidden>{head}</li>}
              <li className={k === i ? 'on' : ''} onMouseEnter={() => setI(k)} onClick={() => run(a)}>
                <span className="cmd-ico"><Icon a={a} /></span>
                <span className="cmd-label">{a.label}</span>
                {qq && <span className="cmd-q"><span className="num">{px(qq.price)}</span><Move sym={a.sym ?? ''} q={qq} /></span>}
                {a.hint && <code>{a.kind === 'symbol' ? 'Chart' : a.hint}</code>}
                {k === i && <CornerDownLeft size={14} strokeWidth={1.75} className="cmd-enter" />}
              </li>
              </Fragment>
            );
          })}
          {!actions.length && <li className="cmd-empty">No match. Try a ticker, a sector, "yield curve" or "help".</li>}
        </ul>
        <div className="cmd-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> run</span><span><kbd>esc</kbd> close</span><span className="grow" /><span><kbd>?</kbd> all commands</span></div>
      </div>
    </div>
  );
}
