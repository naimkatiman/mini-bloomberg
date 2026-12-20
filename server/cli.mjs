#!/usr/bin/env node
// `npx github:naimkatiman/mini-bloomberg` lands here: start the terminal and open it in your browser.
// Flags: --no-open (don't open a browser), --port 5174
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log('mini-bloomberg [--port 5173] [--no-open]\nSettings go in .env (see .env.example) or ~/.mini-bloomberg/.env');
  process.exit(0);
}
const i = args.indexOf('--port');
if (i >= 0 && args[i + 1]) process.env.PORT = args[i + 1];
if (!args.includes('--no-open')) process.env.MB_OPEN = '1';
await import('./index.mjs');
