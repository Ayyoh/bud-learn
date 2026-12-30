import type { CurrentUser } from "@budlearn/contracts";
import { createRouter } from "../../http/router.ts";
import type { Auth } from "./auth.ts";

/** Better Auth's own addresses: signing up, in and out, and switching accounts. */
export const createSignInRoutes = (auth: Auth) =>
  createRouter().on(["GET", "POST"], "/auth/*", (c) => auth.handler(c.req.raw));

export const createAccountRoutes = () =>
  createRouter().get("/me", (c) => {
    const { id, name, email, createdAt } = c.get("user");
    return c.json({ id, name, email, createdAt: createdAt.toISOString() } satisfies CurrentUser);
  });
