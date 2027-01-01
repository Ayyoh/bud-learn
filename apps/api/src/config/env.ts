import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Straight to the database, for what a connection pooler can't do: hearing changes and updating tables. */
  DATABASE_URL_UNPOOLED: z.url({ protocol: /^postgres(ql)?$/ }).optional(),
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters; run `pnpm env:init`"),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url).origin),
  GROQ_API_KEY: z.string().min(1, "is missing; create one at https://console.groq.com"),
  TUTOR_MODEL: z.string().min(1).default("openai/gpt-oss-120b"),
  SUMMARY_MODEL: z.string().min(1).default("openai/gpt-oss-20b"),
  AUTHOR_MODEL: z.string().min(1).default("openai/gpt-oss-120b"),
  VISION_MODEL: z.string().min(1).default("qwen/qwen3.8-27b"),
  TUTOR_DAILY_LIMIT: z.coerce.number().int().min(1).default(80),
  S3_ENDPOINT: z.url({ protocol: /^https?$/, error: "is missing; run `pnpm env:init`" }),
  S3_BUCKET: z.string().min(1).default("budlearn"),
  S3_REGION: z.string().min(1).default("us-east-1"),
  S3_ACCESS_KEY: z.string({ error: "is missing" }).min(1),
  S3_SECRET_KEY: z.string({ error: "is missing" }).min(1),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
});

export type Env = z.infer<typeof envSchema>;

/** The website's own address on Vercel, which it tells every deployment. A preview has another one than the real site. */
function vercelOrigin(source: NodeJS.ProcessEnv): string | undefined {
  const host = source.VERCEL_ENV === "production" ? source.VERCEL_PROJECT_PRODUCTION_URL : (source.VERCEL_BRANCH_URL ?? source.VERCEL_URL);
  return host && `https://${host}`;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse({ ...source, WEB_ORIGIN: source.WEB_ORIGIN || vercelOrigin(source) });
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
  throw new Error(`Invalid environment settings:\n${problems.join("\n")}`);
}
