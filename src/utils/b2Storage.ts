// ---------------------------------------------------------------------------
// Backblaze B2 Object Storage via S3-compatible API (Cloudflare Workers)
// Uses aws4fetch for reliable SigV4 signing + body handling in Workers
// ---------------------------------------------------------------------------
import { AwsClient } from "aws4fetch";
import { captureServiceError } from "./sentry";

export interface B2Config {
  keyId: string;      // B2_KEY_ID
  appKey: string;     // B2_APP_KEY
  bucketName: string; // B2_BUCKET_NAME
  endpoint: string;   // e.g. "s3.us-west-004.backblazeb2.com"
  region: string;     // e.g. "us-west-004"
}

export function b2ConfigFromEnv(env: Record<string, string>): B2Config {
  const keyId = env.B2_KEY_ID || env.B2_KEYID || "";
  const appKey = env.B2_APP_KEY || "";
  const bucketName = env.B2_BUCKET_NAME || "";
  const endpoint = env.B2_ENDPOINT || "";

  if (!endpoint) {
    captureServiceError(new Error("B2_ENDPOINT is missing from environment"), "b2ConfigFromEnv");
  }

  const region = endpoint.split(".")[1] || "us-west-004";

  return { keyId, appKey, bucketName, endpoint, region };
}

function getClient(config: B2Config): AwsClient {
  return new AwsClient({
    accessKeyId: config.keyId,
    secretAccessKey: config.appKey,
    region: config.region,
    service: "s3",
  });
}

function objectUrl(config: B2Config, objectName: string): string {
  const encoded = encodeURIComponent(objectName).replace(/%2F/g, "/");
  return `https://${config.endpoint}/${config.bucketName}/${encoded}`;
}

export async function uploadToB2(
  config: B2Config,
  objectName: string,
  buffer: Uint8Array,
  contentType: string,
  env: Record<string, string>
): Promise<string> {
  if (!config.endpoint || !config.keyId || !config.appKey) {
    throw new Error("B2 storage configuration is incomplete (check B2_ENDPOINT, B2_KEY_ID, B2_APP_KEY)");
  }

  const client = getClient(config);
  const url = objectUrl(config, objectName);

  const response = await client.fetch(url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: buffer,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`B2 upload failed: ${response.status} ${errorText}`);
  }

  return url;
}

export async function deleteFromB2(
  config: B2Config,
  objectName: string,
  env: Record<string, string>
): Promise<void> {
  const client = getClient(config);
  const url = objectUrl(config, objectName);

  const response = await client.fetch(url, { method: "DELETE" });

  if (!response.ok && response.status !== 404) {
    const errorText = await response.text();
    throw new Error(`B2 delete failed: ${response.status} ${errorText}`);
  }
}

export async function generateB2PresignedUrl(
  config: B2Config,
  objectName: string,
  expiresInSeconds: number = 3600,
  env: Record<string, string>
): Promise<string> {
  const client = getClient(config);
  const expires = Math.min(expiresInSeconds, 604800);
  const url = objectUrl(config, objectName);

  const signed = await client.sign(`${url}?X-Amz-Expires=${expires}`, {
    method: "GET",
    aws: { signQuery: true },
  });

  return signed.url;
}

export async function listB2Objects(
  config: B2Config,
  env: Record<string, string>,
  prefix?: string
): Promise<{ name: string; size: number }[]> {
  const client = getClient(config);
  const params = new URLSearchParams({ "list-type": "2" });
  if (prefix) params.set("prefix", prefix);

  const url = `https://${config.endpoint}/${config.bucketName}?${params.toString()}`;
  const response = await client.fetch(url, { method: "GET" });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`B2 list failed: ${response.status} ${errorText}`);
  }

  const xml = await response.text();
  const keys = Array.from(xml.matchAll(/<Key>(.*?)<\/Key>/g)).map(m => m[1]);
  const sizes = Array.from(xml.matchAll(/<Size>(\d+)<\/Size>/g)).map(m => parseInt(m[1], 10));

  return keys.map((name, i) => ({ name, size: sizes[i] }));
}
