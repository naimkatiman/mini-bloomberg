import { X } from 'lucide-react';
import { useStore } from '../store';

const CODES: [string, string][] = [
  ['NVDA', 'Open a symbol (chart, card, news)'], ['HMAP', 'Market map'], ['3d', 'The map in 3D; type flat to go back'], ['malaysia', 'Bursa Malaysia map; type us stocks to go back'], ['YC', 'Treasury yield curve surface'], ['WEI', 'World markets, open sessions'],
  ['show me banks', 'Highlight a sector'], ['top losers', 'Highlight the biggest moves'], ['compare aapl msft', 'Overlay % change'], ['tour', 'Cinematic fly-over in 3D'], ['brief', 'What changed since you last looked'], ['hold 10 nvda at 120', 'Track your position and profit'], ['phone', 'Morning brief and alerts on your phone'], ['test phone', 'Send a test brief to your phone'], ['share', 'Today\u2019s map as a picture to post'],
  ['alert btc above 100k', 'Price alert with notification'], ['alerts', 'Your alerts, nearest to firing first'], ['add shop', 'Add to watchlist'], ['1y', 'Chart range'], ['cb', 'Colour-blind palette'],
];
const KEYS: [string, string][] = [['/  or  Ctrl K', 'Command bar'], ['Any letter', 'Start typing a command'], ['↑ ↓', 'Move through watchlist'], ['Esc', 'Reset view and filters'], ['?', 'This sheet'], ['Drag · Scroll', 'Orbit · Zoom the 3D view']];

export function Help() {
  const open = useStore((s) => s.helpOpen);
  const set = useStore((s) => s.set);
  if (!open) return null;
  return (
    <div className="cmd-wrap" onMouseDown={() => set({ helpOpen: false })}>
      <div className="help" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Shortcuts">
        <button className="icon-btn close" onClick={() => set({ helpOpen: false })} aria-label="Close"><X size={16} strokeWidth={1.75} /></button>
        <h3>Type anything</h3>
        <dl className="codes">{CODES.map(([k, v]) => <div key={k}><dt><code>{k}</code></dt><dd>{v}</dd></div>)}</dl>
        <h3>Keys</h3>
        <dl className="codes">{KEYS.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
      </div>
    </div>
  );
}
