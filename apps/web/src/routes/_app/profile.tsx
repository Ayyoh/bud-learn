import { createFileRoute, redirect } from "@tanstack/react-router";

/** The profile is a window now. This keeps older links working. */
export const Route = createFileRoute("/_app/profile")({
  beforeLoad: ({ search: { as } }) => {
    throw redirect({ to: "/", search: { window: "profile", as }, replace: true });
  },
});
