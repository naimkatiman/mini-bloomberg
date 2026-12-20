import { lazy, Suspense } from 'react';
import { TopBar } from './components/TopBar';
import { Watchlist } from './components/Watchlist';
import { Pulse } from './components/Pulse';
import { Calendar } from './components/Calendar';
import { Chart } from './components/Chart';
import { SymbolCard } from './components/SymbolCard';
import { News } from './components/News';
import { CommandBar } from './components/CommandBar';
import { ViewDock } from './components/ViewDock';
import { HoverCard } from './components/HoverCard';
import { Toasts } from './components/Toasts';
import { StatusBar } from './components/StatusBar';
import { Help } from './components/Help';
import { useDataEngine } from './lib/engine';
import { useMedia } from './lib/useMedia';
import { useStore } from './store';
import { FlatMap } from './components/FlatMap';
import { Brief } from './components/Brief';
import { PhoneSetup } from './components/PhoneSetup';

const Stage = lazy(() => import('./three/Stage').then((m) => ({ default: m.Stage })));

export default function App() {
  useDataEngine();
  const phone = useMedia('(max-width: 640px)');
  const view = useStore((s) => s.view);
  const map3d = useStore((s) => s.map3d);
  return (
    <div className="app">
      <TopBar />
      <aside className="col left"><Pulse /><Watchlist /><Calendar /></aside>
      <main className="col center">
        <div className="stage">
          {view === 'map' && (phone || !map3d) ? <FlatMap /> : <Suspense fallback={<div className="stage-loading"><span /></div>}><Stage /></Suspense>}
          <ViewDock />
          <Brief />
        </div>
        <Chart />
      </main>
      <aside className="col right"><SymbolCard /><News /></aside>
      <StatusBar />
      <CommandBar />
      <Help />
      <PhoneSetup />
      <HoverCard />
      <Toasts />
    </div>
  );
}
