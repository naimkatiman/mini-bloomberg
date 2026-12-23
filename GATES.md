# Acceptance gates

Written before the build was called done (the "unlazy" method): each gate is a command and the text its output must contain.
Run them all with `npm run gates`. A gate passes only if the command exits 0 and its output contains `EXPECT`.

## G1 Types are clean
CHECK: npx tsc --noEmit && echo TYPES_OK
EXPECT: TYPES_OK

## G2 Unit tests pass
CHECK: npm test 2>&1
EXPECT: fail 0

## G3 Production build succeeds
CHECK: npx vite build 2>&1
EXPECT: built in

## G4 Static demo build uses relative paths (works on GitHub Pages or a file share)
CHECK: npx vite build --mode demo --outDir .gate-demo 2>&1 >/dev/null && grep -o 'src="./assets' .gate-demo/index.html | head -1 && rm -rf .gate-demo
EXPECT: src="./assets

## G5 One command serves the app and the API
CHECK: PORT=5199 node server/index.mjs > .gate-server.log 2>&1 & curl -s --retry 20 --retry-delay 1 --retry-connrefused localhost:5199/api/health; echo; curl -s -o /dev/null -w "HTTP_%{http_code}" localhost:5199/; kill %1
EXPECT: HTTP_200

## G6 API never crashes when a data source is unreachable (answers JSON either way)
CHECK: PORT=5198 node server/index.mjs > /dev/null 2>&1 & curl -s --retry 20 --retry-delay 1 --retry-connrefused -m 40 "localhost:5198/api/quotes?symbols=ZZZZ-NOT-REAL"; kill %1
EXPECT: "ok":

## G7 No API key is required to start
CHECK: env -u FRED_API_KEY -u FINNHUB_API_KEY -u OPENBB_API_URL -u SEC_USER_AGENT PORT=5197 node server/index.mjs 2>&1 & curl -s --retry 20 --retry-delay 1 --retry-connrefused localhost:5197/api/health; kill %1
EXPECT: "ok":true

## G8 Licence and attribution are present
CHECK: grep -q "MIT License" LICENSE && grep -q "TradingView" README.md && grep -q "Natural Earth" README.md && echo LEGAL_OK
EXPECT: LEGAL_OK
