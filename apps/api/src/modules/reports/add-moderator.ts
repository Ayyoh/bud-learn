import { loadEnv } from "../../config/env.ts";
import { createDatabase } from "../../infra/db/client.ts";
import { createReportRepository } from "./repository.ts";

// Run with `pnpm moderator <email>`. There is no other way to become one.

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Say whose account it is: pnpm moderator someone@example.com");
  process.exit(1);
}
const database = createDatabase(loadEnv().DATABASE_URL);
const appointed = await createReportRepository(database.db).appoint(email);
await database.close();
if (!appointed) {
  console.error("No account has this email.");
  process.exit(1);
}
console.log("Done. This account now sees Reports in the sidebar.");
