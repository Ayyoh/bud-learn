import { createGroq, type GroqLanguageModelChatOptions } from "@ai-sdk/groq";
import type { LanguageModel } from "ai";

export interface ConfiguredModel {
  model: LanguageModel;
  providerOptions?: { groq: GroqLanguageModelChatOptions };
}

export interface Models {
  tutor: ConfiguredModel;
  /** Smaller model for background work, so it doesn't use up the tutor's quota. */
  summary: ConfiguredModel;
}

interface ModelSettings {
  GROQ_API_KEY: string;
  TUTOR_MODEL: string;
  SUMMARY_MODEL: string;
}

/** The only place that knows which AI provider is in use. */
export function createModels(settings: ModelSettings): Models {
  const groq = createGroq({ apiKey: settings.GROQ_API_KEY });
  const configure = (id: string): ConfiguredModel => ({
    model: groq(id),
    // Hidden reasoning counts toward the token limit; only the gpt-oss models accept "low".
    ...(id.startsWith("openai/gpt-oss") && { providerOptions: { groq: { reasoningEffort: "low" as const } } }),
  });
  return { tutor: configure(settings.TUTOR_MODEL), summary: configure(settings.SUMMARY_MODEL) };
}
