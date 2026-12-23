import { createFileRoute } from "@tanstack/react-router";
import { AuthForm } from "@/features/auth/auth-form";

export const Route = createFileRoute("/_guest/sign-up")({ component: SignUp });

function SignUp() {
  const { redirect, add } = Route.useSearch();
  return <AuthForm key="sign-up" mode="sign-up" redirectTo={redirect} adding={add} />;
}
