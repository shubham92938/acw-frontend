// Generates docs/DATABASE_SCHEMA.md from the Mongoose models. Run:
//   npm run docs:schema -w @acw/backend
import { readFileSync, writeFileSync } from 'node:fs';
import * as Models from '../models/index.js';

const intro = readFileSync(new URL('../../../docs/_schema-intro.md', import.meta.url), 'utf8');
let md = `# Database Schema\n\n> Generated from the Mongoose models by \`npm run docs:schema -w @acw/backend\`.\n\n${intro}\n`;
const models = Object.entries(Models).filter(([, m]) => m?.schema && m.collection).sort(([a], [b]) => a.localeCompare(b));
md += `\n## Collections (${models.length})\n\n${models.map(([n, m]) => `- [${n}](#${n.toLowerCase()}) — \`${m.collection.name}\``).join('\n')}\n`;
for (const [name, m] of models) {
  md += `\n## ${name}\n\nCollection \`${m.collection.name}\`\n\n| Field | Type | Notes |\n|---|---|---|\n`;
  m.schema.eachPath((p, t) => {
    if (['__v'].includes(p)) return;
    const o = t.options || {};
    const notes = [o.required && 'required', o.unique && 'unique', o.index && 'indexed', o.ref && `→ ${o.ref}`, t.caster?.options?.ref && `→ ${t.caster.options.ref}[]`, o.enum?.length && `enum: ${(Array.isArray(o.enum) ? o.enum : o.enum.values || []).join(', ')}`, o.default !== undefined && typeof o.default !== 'function' && `default: ${JSON.stringify(o.default)}`, o.select === false && 'hidden by default'].filter(Boolean).join('; ');
    md += `| \`${p}\` | ${t.instance}${t.schema ? ' (subdocs)' : ''} | ${notes.replace(/\|/g, '\\|')} |\n`;
  });
  const idx = m.schema.indexes();
  if (idx.length) md += `\nIndexes: ${idx.map(([f, o]) => `\`${JSON.stringify(f)}\`${o?.unique ? ' unique' : ''}${o?.partialFilterExpression ? ' partial' : ''}`).join(', ')}\n`;
}
writeFileSync(new URL('../../../docs/DATABASE_SCHEMA.md', import.meta.url), md);
console.log(`wrote ${models.length} models`);
