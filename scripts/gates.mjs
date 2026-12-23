// Runs every CHECK in GATES.md and verifies its EXPECT text. Exits 1 if any gate fails.
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const md = readFileSync(new URL('../GATES.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n'); // a Windows checkout may use CRLF
const gates = [...md.matchAll(/^## (.+)\nCHECK: (.+)\nEXPECT: (.+)$/gm)].map(([, name, check, expect]) => ({ name, check, expect }));
if (!gates.length) { console.error('No gates found in GATES.md'); process.exit(1); }
let failed = 0;
for (const g of gates) {
  let out = '', code = 0;
  try { out = execSync(g.check, { shell: process.platform === 'win32' ? 'bash' : '/bin/bash', encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 180_000 }); }
  catch (e) { out = `${e.stdout || ''}${e.stderr || ''}`; code = e.status ?? 1; }
  const pass = code === 0 && out.includes(g.expect);
  if (!pass) failed++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${g.name}${pass ? '' : `\n      exit ${code}; wanted "${g.expect}"\n      ${out.trim().split('\n').slice(-3).join('\n      ')}`}`);
}
console.log(`\n${gates.length - failed}/${gates.length} gates passed`);
process.exit(failed ? 1 : 0);
