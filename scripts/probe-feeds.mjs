// Checks RSS feeds before adding them: status, item count, newest title. Usage: node scripts/probe-feeds.mjs URL [URL...]
for (const u of process.argv.slice(2).flatMap((s) => s.split(/[\s,]+/)).filter(Boolean)) {
  try {
    const r = await fetch(u, { headers: { 'user-agent': 'Mini-Bloomberg/0.2 (open source market terminal)' }, signal: AbortSignal.timeout(12000) });
    const t = await r.text();
    const items = (t.match(/<item[\s>]/g) || t.match(/<entry[\s>]/g) || []).length;
    const title = (t.match(/<item[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/) || [])[1];
    console.log(`${r.status} ${items} items  ${u}  ${title ? `| ${title.trim().slice(0, 80)}` : `| ${t.replace(/\s+/g, ' ').slice(0, 220)}`}`);
  } catch (e) { console.log(`ERR ${u} ${e.message}`); }
}
