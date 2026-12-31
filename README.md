<p align="center"><img src="public/logo.svg" width="64" alt="" /></p>
<h1 align="center">Mini Bloomberg</h1>
<p align="center"><b>A 3D-first market terminal you can run in one command. Free, open source, no API keys.</b></p>
<p align="center"><a href="https://github.com/naimkatiman/mini-bloomberg/actions/workflows/live.yml"><img src="https://github.com/naimkatiman/mini-bloomberg/actions/workflows/live.yml/badge.svg" alt="Live data check" /></a> <a href="https://github.com/naimkatiman/mini-bloomberg/actions/workflows/ci.yml"><img src="https://github.com/naimkatiman/mini-bloomberg/actions/workflows/ci.yml/badge.svg" alt="CI" /></a></p>

<p align="center"><img src="docs/media/hero.webp" alt="Typing show me banks highlights the banks, then typing tour turns the market map into a 3D city and flies the camera over it" width="100%" /></p>
<p align="center"><b><a href="https://naimkatiman.github.io/trading/mini-bloomberg/demo/">Try the demo in your browser</a></b> (demo data, with real Treasury yields and daily exchange rates, and TradingView's strip of real prices on top) · or run it with live data in one command below · <a href="https://naimkatiman.github.io/trading/mini-bloomberg/">Mini Bloomberg in 30 seconds</a></p>
<p align="center"><sub>Type <code>show me banks</code>, then <code>tour</code>. Recorded on the built-in demo data; run it locally for live prices.</sub></p>

## Run it

```bash
npx github:naimkatiman/mini-bloomberg
```

That downloads it, builds it once and opens it in your browser. You need [Node.js](https://nodejs.org) 20 or newer, nothing else.

To work on the code instead:

```bash
git clone https://github.com/naimkatiman/mini-bloomberg && cd mini-bloomberg
npm install
npm run dev        # → http://127.0.0.1:5173
```

No accounts, no keys, no database. If a data source is down or blocked, the terminal keeps working on clearly labelled demo data.

`npm start` serves an optimised build · `docker build -t mb . && docker run -p 127.0.0.1:5173:5173 -e TRUST_NETWORK=1 mb` (without `TRUST_NETWORK`, a Docker copy serves market data but keeps watchlist sync and phone setup off, since it can't tell your browser from another device) · `npm run build:demo` makes a static demo for GitHub Pages.

## For AI agents

One command answers from public data and exits, with no browser and no server. Nothing is made up: if a source doesn't answer, it exits 2 and says why.

```bash
npx -y github:naimkatiman/mini-bloomberg ask calendar --country MY --days 7 --json   # economic data due in Malaysia (DOSM, Bank Negara) or the US (BLS, BEA)
npx -y github:naimkatiman/mini-bloomberg ask curve --json                            # US Treasury curve: 2s10s and 3m10y in bp, inverted or not, change over a month
```

- **Inputs:** `--country US|MY|all` (default all), `--days 1-60` (default 7), `--json` for machines.
- **Answer:** `summary` (one sentence), the data, `source`, `as_of`, `stale`, `synthetic: false`, and `warnings` for anything missing.
- **Exit codes:** 0 answered, 1 bad input (the message names the closest valid command or flag), 2 the source didn't answer.
- **Not for:** live share prices, trade ideas or placing orders. The first run builds the app once, so it takes about 30 seconds.

## What you get

<sub>Shown on the built-in demo data, not real prices. A [workflow](.github/workflows/shots.yml) retakes these screenshots on live data every Friday.</sub>

| | |
|---|---|
| <img src="docs/screenshots/live/map.png" alt="Market map" /> | **Market map `HMAP`**<br>101 large caps, sized by market cap and coloured by today's move, readable at a glance. Hover for the number and the latest headline, click to chart. Press **3D** (or type `3d`) to turn it into a city where towers rise with gains and sink below the floor with losses. |
| <img src="docs/screenshots/live/city.png" alt="The 3D market city" /> | **Market map in 3D**<br>The same map as a city: footprint is market cap, towers rise with gains and sink below the floor with losses. Orbit, hover, click a tower to fly to it. Share it with `#v=map&m=3d`, or type `tour` for a cinematic fly-over. |
| <img src="docs/screenshots/live/bursa.png" alt="Bursa Malaysia market map" /> | **Bursa Malaysia `MY`**<br>The 39 biggest Bursa names by board name, Maybank to Inari, sized by market cap in ringgit. Press **MY** on the map or type `malaysia`. |
| <img src="docs/screenshots/live/curve.png" alt="Yield curve surface" /> | **Yield curve `YC`**<br>90 days of the US Treasury curve as a surface, coloured by yield level, with inverted days tinted red. Today in amber, a month ago in white. 2s10s and 3m10y spreads update live. |
| <img src="docs/screenshots/live/globe.png" alt="World markets globe" /> | **World `WEI`**<br>20 exchanges on a dotted globe with a real day/night line. Open sessions carry a ring, towers show the last move, and a 48-hour strip shows who trades now and who opens next. |
| <img src="docs/screenshots/command.png" alt="Command bar" /> | **Just type**<br>Bloomberg-style codes or plain English, no AI key needed: `NVDA`, `show me banks`, `top losers`, `compare aapl msft`, `alert btc above 100k`, `who's open now`. |

## Built for every day

- **Since you last looked.** Open it in the morning and the first thing you see is what changed while you were away: your biggest watchlist moves, alerts that fired, how your holdings did, and when the US opens next. Type `brief` to see it again.
- **What happened on the big days.** Dots on the 1M, 6M and 1Y chart mark the biggest moves. Point at one for that day's headline naming the company, with its source, or a plain "no headline found". Headlines are filed by the day they came out, in that market's time, so a headline never explains the wrong day.
- **How far each alert is.** Type `alerts` for every waiting alert and the move it still needs, nearest first. The brief names the nearest one.
- **Your own numbers.** Type `hold 25 aapl at 190` and the watchlist shows today's and total profit and loss, with ringgit and dollars kept apart. Holdings stay on your computer, and reach your phone only if you turn on the Wi-Fi link below.
- **Bursa Malaysia built in.** Press **MY** on the map (or type `malaysia`) for the 39 biggest Bursa names by board name, Maybank to Inari, priced in RM. The top strip switches to KLCI, USD/MYR, SGD/MYR, palm oil, Brent and gold, the calendar to DOSM releases and Bank Negara rate decisions, and the news to Malaysian business outlets.
- **Install it like an app.** Your browser's Install button puts it in your dock or home screen. Offline, it opens on the last prices you saw, marked **SAVED**, instead of a blank page.
- **Your watchlist on your phone.** Type `phone`, press **Open on my phone** and scan the code. Any phone on the same Wi-Fi gets your watchlist, holdings and alerts with live prices from your computer. Off until you turn it on, the link carries a secret, and the phone can only look, never change anything. **New link** or **Turn off** locks out phones that scanned before. The link isn't encrypted, so it's for your home Wi-Fi, not public Wi-Fi.
- **Alerts on your phone, browser closed.** Type `phone`, pick a time, scan the code with the free ntfy app, and the app on your computer sends your price alerts and a short watchlist brief every morning, even with the tab closed. Prefer Telegram? Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `.env`. Off until you turn it on. Want it with your computer off? Add an `NTFY_TOPIC` secret to your copy of this repo and the [Morning brief workflow](.github/workflows/brief.yml) sends it from GitHub's servers at 08:00 Kuala Lumpur time on weekdays; set `WATCHLIST` and `ALERTS` as repository variables.
- **Data you can trust to be there.** A [daily check](.github/workflows/live.yml) calls every free source from GitHub's servers before the US open, so a source that changes shows up as a red badge here, not as a broken terminal. Run it yourself with `npm run live-check`.

Plus a live watchlist with sparklines, candlestick charts with volume and comparison overlays, a news wire (Fed, ECB, CNBC, MarketWatch, Yahoo per ticker, optional SEC filings), a macro calendar with countdowns (BLS, BEA, FOMC), price alerts with desktop notifications, a colour-blind palette, a market pulse (breadth and top movers), and a phone layout that opens on the flat map.

<p align="center"><img src="docs/screenshots/mobile.png" alt="Phone layout" width="280" /></p>

### Keys

`/` or `⌘K` command bar · `brief` what changed · `tour` cinematic fly-over · `malaysia` / `us` switch markets · `3d` / `flat` switch the map · any letter starts typing · `↑ ↓` walk the watchlist · `Esc` reset view · `?` all shortcuts · drag to orbit, scroll to zoom.

## Where the data comes from

Everything runs through one small local proxy (`server/`) that caches and rate-limits politely. Nothing needs a key.

| Data | Source | Terms you should know |
|---|---|---|
| Stocks, ETFs, indices, FX, futures | Yahoo Finance via [`yahoo-finance2`](https://github.com/gadicc/yahoo-finance2) | Unofficial endpoints, personal use, delayed. Cached, ≤ 2 requests per second. |
| Backup prices | CNBC's public quote service | Only for symbols Yahoo misses or has only an old price for. US stocks and ETFs, major indices, ringgit and SGD, gold, oil, the 10-year, 38 of 39 Bursa stocks. |
| Crypto | [Binance public market data](https://developers.binance.com/docs/binance-spot-api-docs/faqs/market_data_only) | Public market data, no account. |
| Yield curve | [US Treasury daily par yield curve](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed) | Public domain. |
| Macro calendar | [BLS](https://www.bls.gov/schedule/news_release/bls.ics) and [BEA](https://www.bea.gov/news/schedule/ics) release calendars, FOMC dates from the [Federal Reserve](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm) | Public. FOMC dates are built in and tentative until the Fed confirms them. |
| Malaysian calendar | [DOSM advance release calendar](https://open.dosm.gov.my/data-catalogue/arc_dosm) (CC BY 4.0) and Bank Negara rate decision dates | Public. Only BNM dates the bank has named are built in. |
| Malaysian news | FMT Business and Malay Mail Money RSS | Headline, source and link only. |
| Phone alerts (optional) | [ntfy](https://ntfy.sh) or a Telegram bot you create | Off until you turn it on. Your brief goes to a random topic name only you know. |
| News | Fed, ECB, CNBC, MarketWatch RSS and Yahoo per-ticker RSS; Google News search for one past day when a chart marks it | Headline, source and link only. |
| Filings (optional) | [SEC EDGAR](https://www.sec.gov/os/accessing-edgar-data) | SEC asks you to identify yourself: set `SEC_USER_AGENT="Your Name you@example.com"`. Off until you do. |
| Anything else (optional) | [OpenBB Open Data Platform](https://github.com/OpenBB-finance/OpenBB) (Apache-2.0) | Run `openbb-api` and set `OPENBB_API_URL=http://127.0.0.1:6900` to use it as a quote backend. |

**When a source goes down,** any price Yahoo misses is taken from CNBC instead, and the symbol card says so. Only when both fail do the last saved prices stay on screen and are marked as saved, never passed off as live. A failing source is tried again within a minute. Click **Prices** in the status bar to see every source and when it last answered. The daily check on GitHub cuts Yahoo off on purpose to prove the switch works. Coins switch to Binance when Yahoo is down or the two disagree by more than 2%. Price alerts never fire on a saved or demo price, and an alert counts as sent only once your phone service accepted it.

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
   └─ sources.mjs ── cache · rate limiter · Yahoo · CNBC backup (cnbc.mjs) · Binance · Treasury · BLS/BEA ICS · RSS · SEC · OpenBB
```

- `src/three/` the three 3D views. Two instanced meshes (gains above the floor, losses below it) draw all 101 towers in two draw calls.
- **Adaptive quality.** `Max` (pixel ratio up to 2, antialiased), `Balanced` (pixel ratio up to 1.25, antialiased) and `Lite` (pixel ratio 0.75). It starts at Max and steps down automatically when the frame rate drops; the status bar shows the current tier. Phones open on the flat SVG treemap; 3D is one tap away. `prefers-reduced-motion` is respected.
- **Weight.** The app shell is about 194 KB gzipped (182 KB script, 11 KB styles, fonts not counted) and paints first; the 3D bundle (about 376 KB gzipped) loads after it, so panels and the flat map work before WebGL starts. Measured from `npm run build`.
- **Not measured yet:** frame rates per tier on real GPUs and Lighthouse scores. The screenshots come from a headless browser with software WebGL, where the quality governor sometimes steps down to Balanced; that is the governor working, not a measurement. Numbers from real machines are welcome in a pull request.
- `src/lib/command.ts` the command bar grammar. Add a code in one place.
- `src/data/demo.ts` deterministic demo data, always labelled in the UI.
- `src/lib/demo-real.ts` the browser demo's few real numbers: the Treasury curve and daily exchange rates ([Frankfurter](https://frankfurter.dev)), saved by `scripts/demo-data.mjs` in a [daily workflow](.github/workflows/demo-data.yml) and shown with their date. No free stock or crypto source clearly allows a public page, so those stay demo data.
- `src/components/RealStrip.tsx` the browser demo's strip of real stock, gold and coin prices: TradingView's free ticker tape, drawn by TradingView. The app you run yourself never loads it.
- `cook/` the design loop: rubric, score log and screenshots for every round. `GATES.md` the acceptance checks, run with `npm run gates`.

## Contributing

Ideas that would make it better: more markets on the globe, options and futures curves, a portfolio view, saved layouts, more data adapters. Run `npm run gates` before a pull request.

## Credits

[three.js](https://threejs.org) · [react-three-fiber and drei](https://github.com/pmndrs) · Charts by [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/) (Apache-2.0; attribution shown on the chart) · Country shapes from [Natural Earth](https://www.naturalearthdata.com) (public domain) via [world-atlas](https://github.com/topojson/world-atlas) · Icons by [Lucide](https://lucide.dev) · Inter and JetBrains Mono (OFL) via [Fontsource](https://fontsource.org).

Mini Bloomberg is an independent project and is not affiliated with Bloomberg L.P. "Bloomberg" is a trademark of its owner.

[MIT licensed](LICENSE).


## More free trading tools

From the same author: each one starts with one command, with no API key or account.

- [TradeClaw](https://github.com/naimkatiman/tradeclaw): audit a Telegram signal channel before you pay for it
- [TradingRail](https://github.com/naimkatiman/tradingrail): check a signal feed after spread, slippage and delay; CLI, CI gate and MCP server
- [Holy Grail](https://github.com/naimkatiman/holygrail): replay published signals in your browser at the price you could act on
- [Mini Hedge Fund](https://github.com/naimkatiman/mini-hedge-fund): paper-trade simple strategies against buy-and-hold on live prices

All five on one page: [naimkatiman.github.io/trading](https://naimkatiman.github.io/trading/)
