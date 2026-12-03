/**
 * Seed script.
 *
 *   npm run seed            # system roles, default settings, message templates,
 *                           # public service content, owner (from OWNER_* env)
 *   npm run seed -- --demo  # + development-only sample staff accounts and a
 *                           #   sample material catalogue (refused in production)
 *
 * The base seed contains no invented business facts. Demo data is clearly marked
 * "Sample" and is meant only for local development and QA of permissions.
 */
import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { ensureBaseData } from '../services/bootstrap.js';
import { hashPassword } from '../services/auth.js';
import { generateNumber } from '../services/core.js';
import { Material, Role, User } from '../models/index.js';

const demo = process.argv.includes('--demo');

await connectDatabase();
await ensureBaseData();
console.log('✓ Base data ensured (roles, settings, templates, public services, owner).');

if (demo) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to load demo data with NODE_ENV=production.');
    await disconnectDatabase();
    process.exit(1);
  }
  const password = process.env.DEMO_PASSWORD || 'Demo@Passw0rd!';
  const staff = [
    ['admin', 'Sample Admin'], ['project_manager', 'Sample Project Manager'], ['site_supervisor', 'Sample Site Supervisor'],
    ['accountant', 'Sample Accountant'], ['designer', 'Sample Designer'], ['material_manager', 'Sample Material Manager'], ['employee', 'Sample Employee'],
  ];
  for (const [key, name] of staff) {
    const email = `${key.replace(/_/g, '.')}@demo.acw.local`;
    if (await User.exists({ email })) continue;
    const role = await Role.findOne({ key });
    if (!role) continue;
    await User.create({ name, email, passwordHash: await hashPassword(password), role: role._id, designation: role.name });
  }
  console.log(`✓ Demo staff: <role>@demo.acw.local (e.g. site.supervisor@demo.acw.local) / ${password}`);

  // Sample catalogue. Rates are placeholders in paise — update before real use.
  const items = [
    ['OPC 53 Grade Cement', 'cement', 'bag'], ['PPC Cement', 'cement', 'bag'], ['TMT Steel Bar Fe500D', 'steel', 'kg'],
    ['River Sand', 'sand', 'cft'], ['M-Sand', 'sand', 'cft'], ['20mm Aggregate', 'aggregate', 'cft'],
    ['Red Clay Brick', 'bricks', 'piece'], ['AAC Block 600×200×150', 'blocks', 'piece'], ['Vitrified Floor Tile 600×600', 'tiles', 'box'],
    ['Interior Emulsion Paint', 'paint', 'litre'], ['CPVC Pipe 1"', 'plumbing', 'meter'], ['FR Copper Wire 2.5 sq mm', 'electrical', 'coil'],
  ];
  let added = 0;
  for (const [name, category, unit] of items) {
    if (await Material.exists({ name })) continue;
    await Material.create({ code: await generateNumber('MAT-', { padding: 4 }), name, category, unit, currentRate: 0, notes: 'Sample item — set the current rate before use.' });
    added += 1;
  }
  console.log(`✓ Sample material catalogue: ${added} item(s) added with rate 0 (set real rates in Materials → Catalogue).`);
}

await disconnectDatabase();
