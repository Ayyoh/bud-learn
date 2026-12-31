import { signInSchema, signUpSchema } from "@budlearn/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Bud } from "@/features/look";
import { fieldErrors } from "@/lib/forms";
import { startOver } from "./accounts";
import { authClient } from "./auth-client";
import { currentUserQuery } from "./current-user";

const copy = {
  "sign-in": {
    title: "Welcome back",
    description: "Sign in to pick up where you left off.",
    submit: "Sign in",
    pending: "Signing in…",
    switchText: "New to BudLearn?",
    switchLink: "Create an account",
    switchTo: "/sign-up",
  },
  "sign-up": {
    title: "Create your account",
    description: "Your buddy for smarter learning.",
    submit: "Create account",
    pending: "Creating account…",
    switchText: "Already have an account?",
    switchLink: "Sign in",
    switchTo: "/sign-in",
  },
} as const;

interface AuthFormProps {
  mode: keyof typeof copy;
  redirectTo?: string | undefined;
  /** Another account may already be signed in, and stays so. */
  adding?: boolean | undefined;
}

export function AuthForm({ mode, redirectTo, adding }: AuthFormProps) {
  const text = copy[mode];
  const router = useRouter();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function authenticate(values: unknown) {
    if (mode === "sign-up") {
      const parsed = signUpSchema.safeParse(values);
      if (!parsed.success) return { errors: fieldErrors(parsed.error) };
      return authClient.signUp.email(parsed.data);
    }
    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) return { errors: fieldErrors(parsed.error) };
    return authClient.signIn.email(parsed.data);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    setErrors({});
    setFormError(undefined);
    setPending(true);
    try {
      const result = await authenticate(Object.fromEntries(new FormData(form)));
      if ("errors" in result) {
        setErrors(result.errors);
        const firstInvalid = Object.keys(result.errors)[0];
        if (firstInvalid) form.querySelector<HTMLInputElement>(`[name="${firstInvalid}"]`)?.focus();
        return;
      }
      if (result.error) {
        setFormError(
          result.error.status === 429
            ? "Too many attempts. Wait a moment, then try again."
            : result.error.status >= 500
              ? "BudLearn isn't responding right now. Try again shortly."
              : (result.error.message ?? "We couldn't sign you in. Try again."),
        );
        return;
      }
      if (adding) return startOver(redirectTo ?? "/");
      await queryClient.fetchQuery({ ...currentUserQuery, staleTime: 0 });
      router.history.push(redirectTo ?? "/");
    } catch {
      setFormError("We couldn't reach BudLearn. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="w-full max-w-sm">
      <Bud level={1} mood="happy" className="mb-3 h-20" />
      <h1 className="text-2xl font-semibold tracking-tight">{adding ? "Add an account" : text.title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{adding ? "Your current account stays signed in, so you can switch between them." : text.description}</p>

      <form noValidate onSubmit={handleSubmit} className="mt-8 space-y-5">
        {mode === "sign-up" && (
          <FormField label="Name" name="name" autoComplete="name" hint="Other students can see this." error={errors.name} />
        )}
        <FormField label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
        <FormField
          label="Password"
          name="password"
          type="password"
          autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
          hint={mode === "sign-up" ? "At least 8 characters." : undefined}
          error={errors.password}
        />
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? text.pending : text.submit}
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted-foreground">
        {text.switchText}{" "}
        <Link
          to={text.switchTo}
          search={{ redirect: redirectTo, add: adding || undefined }}
          className="font-medium text-foreground underline underline-offset-4"
        >
          {text.switchLink}
        </Link>
      </p>
      {adding && (
        <Button asChild variant="ghost" size="sm" className="mt-4 -ml-3 text-muted-foreground">
          <Link to="/">Cancel</Link>
        </Button>
      )}
    </div>
  );
}
