import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@budlearn/contracts";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { Database } from "../../infra/db/client.ts";
import * as schema from "../../infra/db/schema.ts";

interface AuthOptions {
  db: Database;
  secret: string;
  /** The browser-facing origin; the web server forwards /api to this service. */
  webOrigin: string;
}

export function createAuth({ db, secret, webOrigin }: AuthOptions) {
  return betterAuth({
    appName: "BudLearn",
    baseURL: webOrigin,
    basePath: "/api/auth",
    secret,
    trustedOrigins: [webOrigin],
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Better Auth silently disables this check under a test runner unless it is set.
    advanced: { disableOriginCheck: false },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthUser = Auth["$Infer"]["Session"]["user"];
