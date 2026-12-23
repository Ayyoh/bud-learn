import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "./client.ts";

export async function runMigrations(connectionString: string) {
  const database = createDatabase(connectionString);
  try {
    await migrate(database.db, {
      migrationsFolder: fileURLToPath(new URL("../../../drizzle", import.meta.url)),
    });
  } finally {
    await database.close();
  }
}
