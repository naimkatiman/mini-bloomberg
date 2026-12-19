<p align="center"><img src="public/logo.svg" width="64" alt="" /></p>
<h1 align="center">Mini Bloomberg</h1>
<p align="center"><b>A 3D-first market terminal you can run in one command. Free, open source, no API keys.</b></p>

<p align="center"><img src="docs/screenshots/map.png" alt="The 3D market map: every S&P sector as a district, every stock as a tower" width="100%" /></p>
<p align="center"><sub>Screenshots show the built-in demo data (it's what you see offline). Run it locally for live prices.</sub></p>

## Run it

```bash
git clone https://github.com/OWNER/mini-bloomberg && cd mini-bloomberg
npm install
npm run dev        # → http://127.0.0.1:5173
```

That's it. Node 20+ only. No accounts, no keys, no database. If a data source is down or blocked, the terminal keeps working on clearly labelled demo data.

`npm start` serves an optimised build · `docker build -t mb . && docker run -p 5173:5173 mb` · `npm run build:demo` makes a static demo for GitHub Pages.

## What you get

| | |
|---|---|
| <img src="docs/screenshots/map.png" alt="Market map" /> | **Market map `HMAP`**<br>Every S&P sector is a district, every stock a tower. Footprint is market cap, height is today's move, and losers sink below the glass. Hover for numbers, click to fly in and chart it. |
| <img src="docs/screenshots/curve.png" alt="Yield curve surface" /> | **Yield curve `YC`**<br>90 days of the US Treasury curve as a surface. Today in amber, a month ago in white. 2s10s and 3m10y spreads update live. |
| <img src="docs/screenshots/globe.png" alt="World markets globe" /> | **World `WEI`**<br>20 exchanges on a dotted globe with a real day/night line. Open sessions pulse, towers show today's move, arcs follow the trading day around the world. |
| <img src="docs/screenshots/command.png" alt="Command bar" /> | **Just type**<br>Bloomberg-style codes or plain English, no AI key needed: `NVDA`, `show me banks`, `top losers`, `compare aapl msft`, `alert btc above 100k`, `who's open now`. |

Plus a live watchlist with sparklines, candlestick charts with volume and comparison overlays, a news wire (Fed, ECB, CNBC, MarketWatch, Yahoo per ticker, optional SEC filings), a macro calendar with countdowns (BLS, BEA, FOMC), price alerts with desktop notifications, a colour-blind palette, a market pulse (breadth and top movers), and a phone layout with a flat treemap.

<p align="center"><img src="docs/screenshots/mobile.png" alt="Phone layout" width="280" /></p>

### Keys

`/` or `⌘K` command bar · any letter starts typing · `↑ ↓` walk the watchlist · `Esc` reset view · `?` all shortcuts · drag to orbit, scroll to zoom.

## Where the data comes from

Everything runs through one small local proxy (`server/`) that caches and rate-limits politely. Nothing needs a key.

| Data | Source | Terms you should know |
|---|---|---|
| Stocks, ETFs, indices, FX, futures | Yahoo Finance via [`yahoo-finance2`](https://github.com/gadicc/yahoo-finance2) | Unofficial endpoints, personal use, delayed. Cached, ≤ 2 requests per second. |
| Crypto | [Binance public market data](https://developers.binance.com/docs/binance-spot-api-docs/faqs/market_data_only) | Public market data, no account. |
| Yield curve | [US Treasury daily par yield curve](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | Public domain. |
| Macro calendar | [BLS](https://www.bls.gov/schedule/news_release/bls.ics) and [BEA](https://www.bea.gov/news/schedule/ics) release calendars, FOMC dates from the [Federal Reserve](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm) | Public. FOMC dates are built in and tentative until the Fed confirms them. |
| News | Fed, ECB, CNBC, MarketWatch RSS and Yahoo per-ticker RSS | Headline, source and link only. |
| Filings (optional) | [SEC EDGAR](https://www.sec.gov/os/accessing-edgar-data) | SEC asks you to identify yourself: set `SEC_USER_AGENT="Your Name you@example.com"`. Off until you do. |
| Anything else (optional) | [OpenBB Open Data Platform](https://github.com/OpenBB-finance/OpenBB) (Apache-2.0) | Run `openbb-api` and set `OPENBB_API_URL=http://127.0.0.1:6900` to use it as a quote backend. |

Copy `.env.example` to `.env` for the optional settings.

## Honest scope

This is not a Bloomberg replacement, and it doesn't pretend to be.

- **No licensed real-time exchange data.** Free sources are delayed and unofficial; don't trade off them.
- **No messaging network, no execution, no compliance audit trail.**
- **No consensus forecasts** on the calendar; there is no free keyless source for them.
- What it does well: the *interface* layer. A fast, beautiful, keyboard-first view of markets that anyone can run, fork and extend.

Not investment advice.

## How it's built

```
browser ── React + three.js (react-three-fiber) ── lightweight-charts
   │  /api/*
server/index.mjs ── one Node process: serves the app + proxies free sources
   └─ sources.mjs ── cache · rate limiter · Yahoo · Binance · Treasury · BLS/BEA ICS · RSS · SEC · OpenBB
```

- `src/three/` the three 3D views. One instanced mesh draws all 101 towers in a single draw call.
- **Adaptive quality.** `Max` (pixel ratio up to 2, 4× MSAA, bloom), `Balanced` (pixel ratio 1.25, bloom, no MSAA) and `Lite` (pixel ratio 0.75, no post effects). It starts at Max and steps down automatically when the frame rate drops; the status bar shows the current tier. Phones get a flat SVG treemap instead of the 3D map. `prefers-reduced-motion` is respected.
- **Weight.** The app shell is 149 KB gzipped and paints first; the 3D bundle (387 KB gzipped) loads after it, so panels are usable before WebGL starts. Measured from `npm run build`.
- `src/lib/command.ts` the command bar grammar. Add a code in one place.
- `src/data/demo.ts` deterministic demo data, always labelled in the UI.
- `cook/` the design loop: rubric, score log and screenshots for every round. `GATES.md` the acceptance checks, run with `npm run gates`.

## Contributing

Ideas that would make it better: more markets on the globe, options and futures curves, a portfolio view, saved layouts, more data adapters. Run `npm run gates` before a pull request.

## Credits

[three.js](https://threejs.org) · [react-three-fiber and drei](https://github.com/pmndrs) · Charts by [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache-2.0; attribution shown on the chart) · Country shapes from [Natural Earth](https://www.naturalearthdata.com) (public domain) via [world-atlas](https://github.com/topojson/world-atlas) · Icons by [Lucide](https://lucide.dev) · Inter and JetBrains Mono (OFL) via [Fontsource](https://fontsource.org).

Mini Bloomberg is an independent project and is not affiliated with Bloomberg L.P. "Bloomberg" is a trademark of its owner.

MIT licensed.
