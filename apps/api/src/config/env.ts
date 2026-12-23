import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters; run `pnpm env:init`"),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
  GROQ_API_KEY: z.string().min(1, "is missing; create one at https://console.groq.com"),
  TUTOR_MODEL: z.string().min(1).default("openai/gpt-oss-120b"),
  SUMMARY_MODEL: z.string().min(1).default("openai/gpt-oss-20b"),
  TUTOR_DAILY_LIMIT: z.coerce.number().int().min(1).default(80),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment settings:\n${problems.join("\n")}`);
}
