import { fileURLToPath } from "node:url";
import type { FeatureExtractionPipeline } from "@huggingface/transformers";

/** Must match the vector column in the database. Changing the model means re-indexing every document. */
export const EMBEDDING_DIMENSIONS = 384;

export interface Embedder {
  embedPassages(texts: string[]): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
}

const MODEL = "Xenova/multilingual-e5-small";
// Pinned, so a change to the published model can't make new vectors disagree with stored ones.
const REVISION = "761b726dd34fb83930e26aab4e9ac3899aa1fa78";
const CACHE_DIR = fileURLToPath(new URL("../../../../.models/", import.meta.url));

/** Runs on this machine, free and offline after a one-time download of about 120 MB. */
export function createLocalEmbedder(cacheDir = CACHE_DIR): Embedder {
  let loading: Promise<FeatureExtractionPipeline> | undefined;

  function load() {
    loading ??= import("@huggingface/transformers")
      .then(({ env, pipeline }) => {
        env.cacheDir = cacheDir;
        return pipeline("feature-extraction", MODEL, { dtype: "q8", revision: REVISION });
      })
      .catch((error: unknown) => {
        // Lets the next call retry, for example after a failed download.
        loading = undefined;
        throw error;
      });
    return loading;
  }

  async function embed(texts: string[]): Promise<number[][]> {
    const extract = await load();
    const output = await extract(texts, { pooling: "mean", normalize: true });
    return output.tolist() as number[][];
  }

  return {
    // This model family is trained with these prefixes and searches poorly without them.
    embedPassages: (texts) => embed(texts.map((text) => `passage: ${text}`)),
    async embedQuery(text) {
      const [vector] = await embed([`query: ${text}`]);
      if (!vector) throw new Error("The embedding model returned nothing.");
      return vector;
    },
  };
}
