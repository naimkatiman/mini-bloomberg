// Loads settings from .env (in the folder you run from, then the app folder). Real environment variables win.
// Imported first by the server so every module sees the settings.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export function parseEnv(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}

const root = fileURLToPath(new URL('..', import.meta.url));
export const HOME = process.env.MB_HOME || join(homedir(), '.mini-bloomberg');
for (const dir of [...new Set([process.cwd(), root, HOME])]) {
  try {
    for (const [k, v] of Object.entries(parseEnv(readFileSync(join(dir, '.env'), 'utf8')))) if (process.env[k] === undefined) process.env[k] = v;
  } catch { /* no .env here */ }
}
