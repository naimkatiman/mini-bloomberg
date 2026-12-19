# Cook brief

Method: the "cook loop" (build, shoot the reference views, blind-critic score, fix the weakest dimension, log the round) plus
"unlazy" acceptance gates (GATES.md) and "be ambitious" (aim past the obvious, never grade your own work).

## Goal beyond the goal
A solo trader opens one link, understands the market in five seconds without reading, and keeps it open all day.

## Reference bar (each view is held against the best public example of its kind)
| Shot | Reference | What to match or beat |
|---|---|---|
| Market map | Finviz map, TradingView stock heatmap | Size by cap, colour by move, zoom by sector, hover explains, instant read of the day |
| Yield curve | Bloomberg GC/ curve function, classic 3D yield-curve surfaces | Shape and inversion obvious at a glance, today vs a month ago |
| World | GitHub globe, Stripe globe | Instanced dots, arcs, smooth 60 fps, adaptive quality, real geography |
| Command bar | Bloomberg `<GO>`, Godel Terminal, Koyfin, Linear ⌘K | Codes and plain English, fuzzy, keyboard-only, < 100 ms |
| Layout | Bloomberg Terminal density, Hyperliquid/Robinhood Legend panels | Dense but calm, linked panels, works on a phone |

## Rubric (0–10 each; 9.9 overall is the target)
1. **Visual polish**: typography, colour, spacing, hierarchy, no clutter or overlaps.
2. **3D interaction**: the 3D earns its place, readable, hover/click/fly, smooth.
3. **Clarity without text**: meaning visible from shape and colour; few words needed.
4. **Usefulness**: answers what a trader asks first (what moved, why, what's next).
5. **Ease of setup**: one command, no keys, honest fallbacks.
6. **Performance**: fast first paint, adaptive quality, light main bundle.
7. **Docs and honesty**: README, scope, attributions, licence.

Scores come from zero-context critics who see only the screenshots, this rubric and the README. The builder does not score.
