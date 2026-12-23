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

export default function App() {
  useDataEngine();
  const cb = useStore((s) => s.colorblind);
  return (
    <div className="app" data-palette={cb ? 'cb' : 'classic'}>
      <div className="head"><TopBar /></div>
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
