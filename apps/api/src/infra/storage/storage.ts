import { AwsClient } from "aws4fetch";

export interface FileStorage {
  put(key: string, content: Uint8Array<ArrayBuffer>, contentType: string): Promise<void>;
  /** Null when the file doesn't exist. */
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  delete(key: string): Promise<void>;
}

interface S3Settings {
  S3_ENDPOINT: string;
  S3_BUCKET: string;
  S3_REGION: string;
  S3_ACCESS_KEY: string;
  S3_SECRET_KEY: string;
}

/** Works with any S3-compatible service. The bucket is created on first use if it's missing. */
export function createS3Storage(settings: S3Settings): FileStorage {
  const client = new AwsClient({
    accessKeyId: settings.S3_ACCESS_KEY,
    secretAccessKey: settings.S3_SECRET_KEY,
    region: settings.S3_REGION,
    service: "s3",
    retries: 2,
  });
  const bucketUrl = `${settings.S3_ENDPOINT.replace(/\/+$/, "")}/${settings.S3_BUCKET}`;
  const urlFor = (key: string) => `${bucketUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;

  async function request(method: string, url: string, accepted: number[], init: RequestInit = {}) {
    const response = await client.fetch(url, { ...init, method, signal: AbortSignal.timeout(60_000) });
    if (!accepted.includes(response.status)) {
      throw new Error(`File storage answered ${response.status} to ${method}: ${(await response.text()).slice(0, 300)}`);
    }
    return response;
  }

  let bucketReady: Promise<void> | undefined;
  async function createBucketIfMissing() {
    const existing = await request("HEAD", bucketUrl, [200, 403, 404]);
    // 403: it is there, but this key may only be used for the files in it. 409: someone else created it in the meantime.
    if (existing.status === 404) await request("PUT", bucketUrl, [200, 409]);
  }

  return {
    async put(key, content, contentType) {
      bucketReady ??= createBucketIfMissing();
      try {
        await bucketReady;
      } catch (error) {
        bucketReady = undefined;
        throw error;
      }
      await request("PUT", urlFor(key), [200], { body: content, headers: { "Content-Type": contentType } });
    },
    async get(key) {
      const response = await request("GET", urlFor(key), [200, 404]);
      return response.status === 404 ? null : new Uint8Array(await response.arrayBuffer());
    },
    async delete(key) {
      await request("DELETE", urlFor(key), [200, 204, 404]);
    },
  };
}
