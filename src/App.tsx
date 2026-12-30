import { TopBar } from './components/TopBar';
import { Watchlist } from './components/Watchlist';
import { Pulse } from './components/Pulse';
import { Calendar } from './components/Calendar';
import { Chart } from './components/Chart';
import { SymbolCard } from './components/SymbolCard';
import { News } from './components/News';
import { CommandBar } from './components/CommandBar';
import { StagePanel } from './components/StagePanel';
import { HoverCard } from './components/HoverCard';
import { Toasts } from './components/Toasts';
import { StatusBar } from './components/StatusBar';
import { Help } from './components/Help';
import { useDataEngine } from './lib/engine';
import { useStore } from './store';
import { Brief } from './components/Brief';
import { PhoneSetup } from './components/PhoneSetup';
import { RealStrip } from './components/RealStrip';
import { DEMO_ONLY } from './lib/api';

export default function App() {
  useDataEngine();
  const cb = useStore((s) => s.colorblind);
  // On a phone, someone with their own holdings or alerts sees their list first, and the map after it.
  const mine = useStore((s) => Object.keys(s.holdings).length > 0 || s.alerts.some((a) => !a.fired));
  return (
    <div className="app" data-palette={cb ? 'cb' : 'classic'} data-mine={mine || undefined}>
      <div className="head"><TopBar />{DEMO_ONLY && <RealStrip />}</div>
      <Brief />
      <div className="deck">
        <aside className="col left"><Watchlist /><Pulse /></aside>
        <main className="col center">
          <StagePanel />
          <div className="under"><Chart /><Calendar /></div>
        </main>
        <aside className="col right"><SymbolCard /><News /></aside>
      </div>
      <StatusBar />
      <CommandBar />
      <Help />
      <PhoneSetup />
      <HoverCard />
      <Toasts />
    </div>
  );
}
