import mongoose from 'mongoose';
import { env } from './config/env.js';
import app from './app.js';

async function start() {
  await mongoose.connect(env.mongodbUri);
  console.log('Connected to MongoDB');
  app.listen(env.port, () => {
    console.log(`Keystone Vault server listening on port ${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
