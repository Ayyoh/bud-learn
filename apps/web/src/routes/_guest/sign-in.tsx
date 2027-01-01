import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/features/auth";

export const Route = createFileRoute("/_guest/sign-in")({ component: SignIn });

function SignIn() {
  const { redirect, add } = Route.useSearch();
  return <AuthForm key="sign-in" mode="sign-in" redirectTo={redirect} adding={add} />;
}
