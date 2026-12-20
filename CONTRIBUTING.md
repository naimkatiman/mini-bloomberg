# Contributing

Thanks for helping. The bar is simple: it should still start with one command, need no keys, and tell the truth about where every number comes from.

## Run it

```bash
npm install
npm run dev          # app and API on http://127.0.0.1:5173
npm run gates        # the 8 checks CI runs (types, tests, builds, no keys, licence)
npm run live-check   # calls every free data source and says which ones work from your network
```

## Add a market (like the Bursa Malaysia map)

1. Look up the symbols on Yahoo first. The **Symbol lookup** workflow (Actions tab, Run workflow) prints name, exchange, currency and market cap for a comma-separated list, so you know every code is real.
2. Add sectors and stocks to `src/data/universe.ts`, following `MY_SECTORS` and `myRaw`. Caps are rough sizes for the demo layout; live data replaces them.
3. If the exchange uses numeric codes, add short board names to `BURSA_LABEL` (or a sibling map) so tiles read `MAYBANK`, not `1155.KL`.
4. Register it in `UNIVERSES` (and its `UniverseId`). The market switch, map, 3D city, pulse, filters and share picture pick it up from there.
5. Add its codes to `scripts/live-check.mjs` so the daily check covers it.

## Add a data source

- Sources live in `server/sources.mjs`. Each route returns `{ src, data }` or throws; the server turns that into `{ ok, src, data }` and the app falls back to labelled demo data when `ok` is false. Never let a route crash the server.
- Use the `cached()` and `limiter()` helpers, and respect the source's terms. Write what they are in the README's data table.
- No source that needs a key may be required. Optional ones read their key from `.env` and stay off without it.

## Pull requests

- Keep changes small and say what a user would see before and after.
- Run `npm run gates` before you push. CI runs the same checks.
- Don't commit `.env`, `~/.mini-bloomberg`, or screenshots of anyone's holdings.
