import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import { initDatabase, closeDb } from '../config/db.js';
import { seedDefaultHubs } from './migrate.js';

async function runSeed() {
  const db = initDatabase();
  seedDefaultHubs(db);

  const passwordHash = await bcrypt.hash('Detective@123', 10);

  const users = [
    { id: 'user-mod-1', full_name: 'Maya Lin (Custodian)', email: 'moderator@detective.local', role: 'moderator' },
    { id: 'user-alice-1', full_name: 'Alice Carter', email: 'alice@detective.local', role: 'user' },
    { id: 'user-bob-1', full_name: 'Bob Rivera', email: 'bob@detective.local', role: 'user' }
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (id, full_name, email, password_hash, role)
    VALUES (?, ?, ?, ?, ?)
  `);

  for (const u of users) {
    insertUser.run(u.id, u.full_name, u.email, passwordHash, u.role);
  }

  console.log('Seeded default safe_hubs and demo accounts (password: Detective@123).');
  console.log('Demo emails: moderator@detective.local, alice@detective.local, bob@detective.local');
  console.log('Run ID:', crypto.randomUUID().slice(0, 8));
  closeDb();
}

runSeed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
