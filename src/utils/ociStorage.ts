import crypto from "crypto";
import fs from "fs";
import path from "path";

// ---------------------------------------------------------------------------
// OCI Object Storage REST utilities
// ---------------------------------------------------------------------------
// Uses OCI Signature v1 (RSA-SHA256) to sign HTTP requests.
// The PEM private key is read once from storage.pem at the project root.
// ---------------------------------------------------------------------------

const PEM_PATH = path.resolve(process.cwd(), "storage.pem");

let _privateKey: string | null = null;

function getPrivateKey(): string {
    if (!_privateKey) {
        // First, check if the private key was provided as an environment variable
        // (handling cases where newlines might be escaped)
        let rawKey = process.env.OCI_PRIVATE_KEY;
        if (rawKey) {
            rawKey = rawKey.replace(/\\n/g, '\n');
            const match = rawKey.match(
                /-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA )?PRIVATE KEY-----/,
            );
            if (match) {
                _privateKey = match[0];
                return _privateKey;
            }
        }

        // Fallback: try reading from storage.pem
        try {
            const raw = fs.readFileSync(PEM_PATH, "utf-8");
            const match = raw.match(
                /-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]+?-----END (?:RSA )?PRIVATE KEY-----/,
            );
            if (!match) {
                throw new Error("Invalid PEM format");
            }
            _privateKey = match[0];
        } catch (err: any) {
            throw new Error(`Failed to load OCI Private Key from env var OCI_PRIVATE_KEY or storage.pem: ${err.message}`);
        }
    }
    return _privateKey;
}

// ---------------------------------------------------------------------------
// OCI configuration helpers
// ---------------------------------------------------------------------------

export interface OciConfig {
    tenancyId: string;
    userId: string;
    fingerprint: string;
    region: string;
    namespace: string;
    bucketName: string;
}

export function ociConfigFromEnv(env: Record<string, string>): OciConfig {
    return {
        tenancyId: env.OCI_TENANCY_ID,
        userId: env.OCI_USER_ID,
        fingerprint: env.OCI_FINGERPRINT,
        region: env.OCI_REGION,
        namespace: env.OCI_NAMESPACE,
        bucketName: env.OCI_BUCKET_NAME,
    };
}

/** Object Storage hostname for a given region */
function objectStorageHost(region: string): string {
    return `objectstorage.${region}.oraclecloud.com`;
}

// ---------------------------------------------------------------------------
// OCI Request Signing (Signature Version 1)
// ---------------------------------------------------------------------------

function buildSigningString(
    method: string,
    requestTarget: string,
    host: string,
    dateStr: string,
    headers: Record<string, string>,
): { signingString: string; headerNames: string } {
    const parts: string[] = [
        `(request-target): ${method.toLowerCase()} ${requestTarget}`,
        `date: ${dateStr}`,
        `host: ${host}`,
    ];

    const headerNamesList = ["(request-target)", "date", "host"];

    // For POST / PUT, include content headers
    if (headers["content-type"]) {
        parts.push(`content-type: ${headers["content-type"]}`);
        headerNamesList.push("content-type");
    }
    if (headers["content-length"] !== undefined) {
        parts.push(`content-length: ${headers["content-length"]}`);
        headerNamesList.push("content-length");
    }
    if (headers["x-content-sha256"]) {
        parts.push(`x-content-sha256: ${headers["x-content-sha256"]}`);
        headerNamesList.push("x-content-sha256");
    }

    return {
        signingString: parts.join("\n"),
        headerNames: headerNamesList.join(" "),
    };
}

function signRequest(
    config: OciConfig,
    method: string,
    requestTarget: string,
    host: string,
    dateStr: string,
    extraHeaders: Record<string, string>,
): string {
    const { signingString, headerNames } = buildSigningString(
        method,
        requestTarget,
        host,
        dateStr,
        extraHeaders,
    );

    const signer = crypto.createSign("RSA-SHA256");
    signer.update(signingString);
    const signature = signer.sign(getPrivateKey(), "base64");

    const keyId = `${config.tenancyId}/${config.userId}/${config.fingerprint}`;

    return (
        `Signature version="1",` +
        `keyId="${keyId}",` +
        `algorithm="rsa-sha256",` +
        `headers="${headerNames}",` +
        `signature="${signature}"`
    );
}

// ---------------------------------------------------------------------------
// Low-level HTTP helper
// ---------------------------------------------------------------------------

async function ociRequest(
    config: OciConfig,
    method: string,
    pathAndQuery: string,
    body?: Buffer | null,
    contentType?: string,
): Promise<Response> {
    const host = objectStorageHost(config.region);
    const dateStr = new Date().toUTCString();

    const extraHeaders: Record<string, string> = {};

    if (body && contentType) {
        extraHeaders["content-type"] = contentType;
        extraHeaders["content-length"] = String(body.length);
        const sha256 = crypto.createHash("sha256").update(body).digest("base64");
        extraHeaders["x-content-sha256"] = sha256;
    }

    const authorization = signRequest(
        config,
        method,
        pathAndQuery,
        host,
        dateStr,
        extraHeaders,
    );

    const headers: Record<string, string> = {
        date: dateStr,
        host,
        authorization,
        ...extraHeaders,
    };

    const url = `https://${host}${pathAndQuery}`;

    const resp = await fetch(url, {
        method,
        headers,
        body: body ?? undefined,
    });

    return resp;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Upload a file to OCI Object Storage.
 * Returns the public URL of the uploaded object.
 */
export async function uploadToOCI(
    config: OciConfig,
    objectName: string,
    buffer: Buffer,
    contentType: string,
): Promise<string> {
    const pathAndQuery = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o/${encodeURIComponent(objectName)}`;

    const resp = await ociRequest(config, "PUT", pathAndQuery, buffer, contentType);

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI upload failed (${resp.status}): ${text}`);
    }

    // Build the canonical public URL
    const host = objectStorageHost(config.region);
    return `https://${host}/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o/${encodeURIComponent(objectName)}`;
}

/**
 * Delete an object from OCI Object Storage.
 */
export async function deleteFromOCI(
    config: OciConfig,
    objectName: string,
): Promise<void> {
    const pathAndQuery = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o/${encodeURIComponent(objectName)}`;

    const resp = await ociRequest(config, "DELETE", pathAndQuery);

    if (!resp.ok && resp.status !== 404) {
        const text = await resp.text();
        throw new Error(`OCI delete failed (${resp.status}): ${text}`);
    }
}

/**
 * Generate a Pre-Authenticated Request (PAR) URL for time-limited access.
 * This creates a PAR on the OCI side and returns the full access URL.
 */
export async function generatePresignedUrl(
    config: OciConfig,
    objectName: string,
    expiresInSeconds: number = 3600,
): Promise<string> {
    const expiryDate = new Date(Date.now() + expiresInSeconds * 1000);
    const expiryStr = expiryDate.toISOString();

    const parPath = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/p/`;

    const parBody = JSON.stringify({
        name: `par-${objectName}-${Date.now()}`,
        objectName,
        accessType: "ObjectRead",
        timeExpires: expiryStr,
    });

    const bodyBuffer = Buffer.from(parBody, "utf-8");

    const resp = await ociRequest(
        config,
        "POST",
        parPath,
        bodyBuffer,
        "application/json",
    );

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI PAR creation failed (${resp.status}): ${text}`);
    }

    const data = (await resp.json()) as { accessUri: string; fullPath?: string };

    const host = objectStorageHost(config.region);
    return `https://${host}${data.accessUri}`;
}

/**
 * List objects in OCI Object Storage under a given prefix.
 */
export async function listOCIObjects(
    config: OciConfig,
    prefix?: string,
    limit: number = 100,
): Promise<
    Array<{
        name: string;
        size: number;
        timeCreated: string;
        timeModified: string;
        md5: string;
    }>
> {
    let pathAndQuery = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o?limit=${limit}&fields=size,timeCreated,timeModified,md5`;

    if (prefix) {
        pathAndQuery += `&prefix=${encodeURIComponent(prefix)}`;
    }

    const resp = await ociRequest(config, "GET", pathAndQuery);

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI list failed (${resp.status}): ${text}`);
    }

    const data = (await resp.json()) as {
        objects: Array<{
            name: string;
            size: number;
            timeCreated: string;
            timeModified: string;
            md5: string;
        }>;
    };

    return data.objects ?? [];
}
