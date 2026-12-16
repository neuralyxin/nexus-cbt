import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
  LLM_PROVIDER: z.enum(["groq", "anthropic", "mock"]).default("mock"),
  /** Override for proxies and tests. Defaults to the provider's public endpoint. */
  LLM_BASE_URL: z.string().url().optional(),
  LLM_API_KEY: z.string().default(""),
  LLM_MODEL: z.string().default("mock"),
  LLM_VERIFY_MODEL: z.string().default("mock"),
  /** Reads handwriting in photos. Must accept image input; on Groq that is qwen/qwen3.8-27b. */
  LLM_VISION_MODEL: z.string().default("mock"),
  // USD per million tokens. The generation and verification models are priced separately.
  LLM_PRICE_IN_PER_MTOK: z.coerce.number().nonnegative().default(0.15),
  LLM_PRICE_OUT_PER_MTOK: z.coerce.number().nonnegative().default(0.6),
  LLM_VERIFY_PRICE_IN_PER_MTOK: z.coerce.number().nonnegative().optional(),
  LLM_VERIFY_PRICE_OUT_PER_MTOK: z.coerce.number().nonnegative().optional(),
  LLM_VISION_PRICE_IN_PER_MTOK: z.coerce.number().nonnegative().optional(),
  LLM_VISION_PRICE_OUT_PER_MTOK: z.coerce.number().nonnegative().optional(),
  ADMIN_TOKEN: z.string().min(20).optional(),
  DAILY_COST_CAP_USD_PER_USER: z.coerce.number().positive().default(0.5),
  DAILY_COST_CAP_USD_GLOBAL: z.coerce.number().positive().default(5),
  GENERATE_RATE_PER_HOUR: z.coerce.number().int().positive().default(12),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | null = null;

/** Parsed lazily so `next build` doesn't need runtime secrets. Server-only: never import from client code. */
export function env(): Env {
  if (!cached) {
    const parsed = EnvSchema.safeParse(process.env);
    if (!parsed.success) throw new Error(`Invalid server environment: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    if (parsed.data.LLM_PROVIDER !== "mock" && !parsed.data.LLM_API_KEY) throw new Error(`LLM_API_KEY is required when LLM_PROVIDER=${parsed.data.LLM_PROVIDER}`);
    cached = parsed.data;
  }
  return cached;
}
