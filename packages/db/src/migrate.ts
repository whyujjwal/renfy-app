import { createDb, migrateDb } from "./index.ts";

const handle = createDb();
await migrateDb(handle);
console.log(`Migrated (${handle.kind}).`);
await handle.close();
