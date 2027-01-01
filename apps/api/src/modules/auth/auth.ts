import { MAX_ACCOUNTS, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@budlearn/contracts";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { multiSession } from "better-auth/plugins";
import type { Database } from "../../infra/db/client.ts";
import * as schema from "../../infra/db/schema.ts";

interface AuthOptions {
  db: Database;
  secret: string;
  /** The browser-facing origin; the web server forwards /api to this service. */
  webOrigin: string;
  /** Prepares what every new account comes with. */
  onSignUp: (userId: string) => Promise<unknown>;
}

/**
 * Several accounts can stay signed in because each session also gets a cookie of its own, given when it starts. A session
 * from before this existed has none and would be lost when another account is added, so it gets one here, when the page
 * asks which accounts there are.
 */
const keepOlderSession = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/multi-session/list-device-sessions") return;
  const current = await getSessionFromCtx(ctx);
  if (!current) return;
  const { name, attributes } = ctx.context.authCookies.sessionToken;
  const cookie = `${name}_multi-${current.session.token.toLowerCase()}`;
  if (!ctx.getCookie(cookie)) await ctx.setSignedCookie(cookie, current.session.token, ctx.context.secret, attributes);
});

export function createAuth({ db, secret, webOrigin, onSignUp }: AuthOptions) {
  return betterAuth({
    appName: "BudLearn",
    baseURL: webOrigin,
    basePath: "/api/auth",
    secret,
    trustedOrigins: [webOrigin],
    database: drizzleAdapter(db, { provider: "pg", schema }),
    // Better Auth silently disables this check under a test runner unless it is set.
    advanced: { disableOriginCheck: false },
    plugins: [multiSession({ maximumSessions: MAX_ACCOUNTS })],
    hooks: { after: keepOlderSession },
    databaseHooks: {
      user: {
        create: {
          after: async ({ id }) => {
            // The account exists by now, so signing up goes on without it.
            await onSignUp(id).catch((error: unknown) => console.error("Couldn't prepare a new account:", error));
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
