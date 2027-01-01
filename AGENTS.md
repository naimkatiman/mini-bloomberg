# AGENTS.md

## For AI agents using this repo

One command answers from public data and exits, with no browser and no server. Nothing is made up: if a source doesn't answer, it exits 2 and says why.

```bash
npx -y github:naimkatiman/mini-bloomberg ask calendar --country MY --days 7 --json   # economic data due in Malaysia (DOSM, Bank Negara) or the US (BLS, BEA)
npx -y github:naimkatiman/mini-bloomberg ask curve --json                            # US Treasury curve: 2s10s and 3m10y in bp, inverted or not, change over a month
```

- **Inputs:** `--country US|MY|all` (default all), `--days 1-60` (default 7), `--json` for machines.
- **Answer:** `summary` (one sentence), the data, `source`, `as_of`, `stale`, `synthetic: false`, and `warnings` for anything missing.
- **Exit codes:** 0 answered, 1 bad input (the message names the closest valid command or flag), 2 the source didn't answer.
- **Not for:** live share prices, trade ideas or placing orders. The first run builds the app once, so it takes about 30 seconds.

## For agents working on this repo

- `npm test` and `npm run gates` must pass; `npm run typecheck` for the app.
- `scripts/live-check.mjs` calls every real source; GitHub runs it daily.
- The browser demo (`npm run build:demo`) shows demo prices and must label them; `ask` must never return demo data.
