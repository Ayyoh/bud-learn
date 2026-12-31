import { createFileRoute, redirect } from "@tanstack/react-router";

/** The settings are a window now. This keeps older links working. */
export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ location: { hash } }) => {
    throw redirect({ to: "/", search: { window: "settings" }, hash, replace: true });
  },
});
