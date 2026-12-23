import { createGroq, type GroqLanguageModelChatOptions } from "@ai-sdk/groq";
import type { LanguageModel } from "ai";

export interface ConfiguredModel {
  model: LanguageModel;
  providerOptions?: { groq: GroqLanguageModelChatOptions };
}

export interface Models {
  tutor: ConfiguredModel;
  /** Writes quizzes and flashcards, where a wrong answer key does real harm. */
  author: ConfiguredModel;
  /** Smaller model for background work and grading, so they don't use up the tutor's quota. */
  summary: ConfiguredModel;
  /** Reads uploaded images. */
  vision: ConfiguredModel;
}

interface ModelSettings {
  GROQ_API_KEY: string;
  TUTOR_MODEL: string;
  AUTHOR_MODEL: string;
  SUMMARY_MODEL: string;
  VISION_MODEL: string;
}

/** The only place that knows which AI provider is in use. */
export function createModels(settings: ModelSettings): Models {
  const groq = createGroq({ apiKey: settings.GROQ_API_KEY });
  /** Hidden reasoning counts toward the token limit, so it is kept down. Each model family has its own setting. */
  const reasoningEffort = (id: string) =>
    id.startsWith("openai/gpt-oss") ? "low" : id.startsWith("qwen/qwen3") ? "none" : undefined;
  const configure = (id: string): ConfiguredModel => {
    const effort = reasoningEffort(id);
    return { model: groq(id), ...(effort && { providerOptions: { groq: { reasoningEffort: effort } } }) };
  };
  return {
    tutor: configure(settings.TUTOR_MODEL),
    author: configure(settings.AUTHOR_MODEL),
    summary: configure(settings.SUMMARY_MODEL),
    vision: configure(settings.VISION_MODEL),
  };
}
