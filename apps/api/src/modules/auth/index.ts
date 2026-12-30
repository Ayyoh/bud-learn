import type { Auth } from "./auth.ts";
import { createAccountRoutes, createSignInRoutes } from "./routes.ts";

export { type Auth, createAuth } from "./auth.ts";
export { requireUser } from "./require-user.ts";

export const createAuthFeature = (auth: Auth) => ({
  publicRoutes: createSignInRoutes(auth),
  routes: createAccountRoutes(),
});
