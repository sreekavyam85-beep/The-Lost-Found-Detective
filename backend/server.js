import { getEnv } from './src/config/env.js';
import { initDatabase } from './src/config/db.js';
import { seedDefaultHubs } from './src/db/migrate.js';
import { createApp } from './src/app.js';

const env = getEnv();
const db = initDatabase();
seedDefaultHubs(db);

const app = createApp();
app.listen(env.port, () => {
  console.log(`Lost & Found Detective API listening on http://localhost:${env.port}`);
});
