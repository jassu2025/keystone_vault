import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { env } from './config/env.js';
import { User } from './models/User.js';

const DEMO_USERS = [
  { name: 'Alice Owner', email: 'alice@keystonevault.local', password: 'DemoPassword123!' },
  { name: 'Bob Viewer', email: 'bob@keystonevault.local', password: 'DemoPassword123!' },
  { name: 'Carol Downloader', email: 'carol@keystonevault.local', password: 'DemoPassword123!' },
];

async function upsertUser({ name, email, password, role }) {
  const normalized = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalized });
  if (existing) {
    console.log(`User already exists: ${normalized} (${existing.role})`);
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await User.create({ name, email: normalized, passwordHash, role });
  console.log(`Created ${role} user: ${normalized}`);
}

async function seed() {
  if (!env.adminEmail || !env.adminPassword) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set to run seed');
  }

  await mongoose.connect(env.mongodbUri);

  await upsertUser({
    name: 'Admin',
    email: env.adminEmail,
    password: env.adminPassword,
    role: 'admin',
  });

  for (const demo of DEMO_USERS) {
    await upsertUser({ ...demo, role: 'user' });
  }

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
