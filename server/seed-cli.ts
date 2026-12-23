import { getDb, seedDatabaseIfNeeded } from './db.js';

const db = getDb();
const res = seedDatabaseIfNeeded(db);
console.log(
  `Database ready at Twiggy SQLite: ${res.restaurantsCount} restaurants, ${res.dishesCount} dishes (freshly seeded: ${res.seeded})`,
);
