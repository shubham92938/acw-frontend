// Generates docs/API_DOCUMENTATION.md route tables from the Express routers.
// Run: node scripts/gen-api-docs.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const parse = (file, prefix, initial = 'General') => {
  const out = []; let section = initial;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const c = line.match(/^\/\/\s*(.+)/);
    if (c && !line.includes('logout works')) { section = c[1].replace(/\(.*?\)/g, '').replace(/-{2,}/g, '').trim(); continue; }
    const m = line.match(/^r\.(get|post|put|patch|delete)\('([^']+)',\s*(.*)\);?$/);
    if (!m) continue;
    const perms = [...m[3].matchAll(/can\(([^)]*)\)/g)].flatMap((x) => x[1].split(',').map((s) => s.trim().replace(/'/g, '')));
    const auth = prefix === '/api/v1/auth' ? (/authenticate/.test(m[3]) && !m[3].includes('async') ? 'session' : 'public') : (m[2].startsWith('/public') || m[2].startsWith('/webhooks') ? 'public' : 'session');
    const handler = (m[3].match(/(\w+)\.(\w+)\s*$/) || [])[2] || '';
    out.push({ section, method: m[1].toUpperCase(), path: prefix + m[2], perms: perms.length ? perms.join(' or ') : (m[3].includes('requireOwner') ? 'owner' : auth), handler });
  }
  return out;
};

const routes = [{ section: 'Authentication', method: 'POST', path: '/api/v1/auth/logout', perms: 'session (optional)', handler: 'logout' }, ...parse('backend/src/routes/auth.routes.js', '/api/v1/auth', 'Authentication'), ...parse('backend/src/routes/index.js', '/api/v1')];
const sections = [...new Set(routes.map((r) => r.section))];
let md = `# API Documentation\n\n> Route tables are generated from the Express routers by \`node scripts/gen-api-docs.mjs\`. ${routes.length} endpoints.\n\n`;
md += readFileSync('docs/_api-intro.md', 'utf8') + '\n';
for (const s of sections) {
  md += `\n## ${s}\n\n| Method | Path | Access | Handler |\n|---|---|---|---|\n`;
  for (const r of routes.filter((x) => x.section === s)) md += `| ${r.method} | \`${r.path}\` | ${r.perms} | ${r.handler} |\n`;
}
writeFileSync('docs/API_DOCUMENTATION.md', md);
console.log(`wrote ${routes.length} routes`);
