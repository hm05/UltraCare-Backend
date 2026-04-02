// ---------------------------------------------------------------------------
// OCI Object Storage REST utilities (Cloudflare Workers compatible)
// ---------------------------------------------------------------------------
// Uses OCI Signature v1 (RSA-SHA256) to sign HTTP requests.
// The PEM private key is read from environment variable.
// Full Web Crypto API implementation for production use.
// ---------------------------------------------------------------------------
import { captureServiceError } from "./sentry";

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
        tenancyId: env.OCI_TENANCY_ID || '',
        userId: env.OCI_USER_ID || '',
        fingerprint: env.OCI_FINGERPRINT || '',
        region: env.OCI_REGION || '',
        namespace: env.OCI_NAMESPACE || '',
        bucketName: env.OCI_BUCKET_NAME || '',
    };
}

/** Object Storage hostname for a given region */
function objectStorageHost(region: string): string {
    return `objectstorage.${region}.oraclecloud.com`;
}

// ---------------------------------------------------------------------------
// Web Crypto API Helper Functions
// ---------------------------------------------------------------------------

/** Convert PEM private key to ArrayBuffer for Web Crypto API */
function pemToArrayBuffer(pem: string): ArrayBuffer {
    // Remove headers and footers
    const base64 = pem
        .replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----/, '')
        .replace(/-----END (?:RSA )?PRIVATE KEY-----/, '')
        .replace(/\s/g, '');
    
    // Convert base64 to binary
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    
    return bytes.buffer;
}

/** Convert ArrayBuffer to Base64 string */
function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

// ---------------------------------------------------------------------------
// OCI Request Signing (Signature Version 1) - Full Implementation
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

/** Generate SHA256 hash using Web Crypto API */
async function sha256Hash(data: Uint8Array): Promise<string> {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return arrayBufferToBase64(hashBuffer);
}

/** RSA-SHA256 signing using Web Crypto API */
async function signRequest(
    config: OciConfig,
    method: string,
    requestTarget: string,
    host: string,
    dateStr: string,
    extraHeaders: Record<string, string>,
    env: Record<string, string>,
): Promise<string> {
    const { signingString, headerNames } = buildSigningString(
        method,
        requestTarget,
        host,
        dateStr,
        extraHeaders,
    );

    // Get private key from environment
    const privateKeyPem = env.OCI_PRIVATE_KEY;
    if (!privateKeyPem) {
        throw new Error('OCI_PRIVATE_KEY environment variable is not set');
    }

    try {
        // Convert PEM to ArrayBuffer
        const privateKeyDer = pemToArrayBuffer(privateKeyPem);
        
        // Import the private key for RSA-PKCS1-v1_5 signing
        const privateKey = await crypto.subtle.importKey(
            'pkcs8',
            privateKeyDer,
            {
                name: 'RSA-PKCS1-v1_5',
                hash: 'SHA-256',
            },
            false,
            ['sign']
        );
        
        // Sign the string
        const signature = await crypto.subtle.sign(
            'RSA-PKCS1-v1_5',
            privateKey,
            new TextEncoder().encode(signingString)
        );
        
        // Convert signature to base64
        return arrayBufferToBase64(signature);
    } catch (error: any) {
        captureServiceError(error, "signRequest", { step: "rsaSigning" });
        throw new Error(`Failed to sign OCI request: ${error.message}`);
    }
}

async function ociRequest(
    config: OciConfig,
    method: string,
    pathAndQuery: string,
    env: Record<string, string>,
    body?: Uint8Array | null,
    contentType?: string,
): Promise<Response> {
    const host = objectStorageHost(config.region);
    const dateStr = new Date().toUTCString();

    const extraHeaders: Record<string, string> = {};
    if (body && contentType) {
        extraHeaders["content-type"] = contentType;
        extraHeaders["content-length"] = String(body.length);
        // Generate proper SHA256 hash
        const sha256 = await sha256Hash(body);
        extraHeaders["x-content-sha256"] = sha256;
    }

    const signature = await signRequest(config, method, pathAndQuery, host, dateStr, extraHeaders, env);

    // Construct the keyId: tenancyId/userId/fingerprint
    const keyId = `${config.tenancyId}/${config.userId}/${config.fingerprint}`;

    const headers: Record<string, string> = {
        host,
        date: dateStr,
        authorization: `Signature version="1",keyId="${keyId}",algorithm="RSA-SHA256",headers="${buildSigningString(method, pathAndQuery, host, dateStr, extraHeaders).headerNames}",signature="${signature}"`,
        ...extraHeaders,
    };

    const url = `https://${host}${pathAndQuery}`;

    return fetch(url, {
        method,
        headers,
        body,
    });
}

export async function uploadToOCI(
    config: OciConfig,
    objectName: string,
    buffer: Uint8Array,
    contentType: string,
    env: Record<string, string>,
): Promise<string> {
    const pathAndQuery = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o/${encodeURIComponent(objectName)}`;

    const resp = await ociRequest(config, "PUT", pathAndQuery, env, buffer, contentType);

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI upload failed: ${resp.status} ${text}`);
    }

    // Return the object URL
    return `https://objectstorage.${config.region}.oraclecloud.com/n/${config.namespace}/b/${config.bucketName}/o/${encodeURIComponent(objectName)}`;
}

export async function deleteFromOCI(
    config: OciConfig,
    objectName: string,
    env: Record<string, string>,
): Promise<void> {
    const pathAndQuery = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o/${encodeURIComponent(objectName)}`;

    const resp = await ociRequest(config, "DELETE", pathAndQuery, env);

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI delete failed: ${resp.status} ${text}`);
    }
}

export async function generatePresignedUrl(
    config: OciConfig,
    objectName: string,
    expiresInMinutes: number = 60,
    env: Record<string, string>,
): Promise<string> {
    // Create a Pre-Authenticated Request (PAR)
    const parPath = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/p/`;
    
    const parBody = {
        name: objectName,
        accessType: "ObjectRead",
        timeExpires: new Date(Date.now() + expiresInMinutes * 60 * 1000).toISOString(),
    };

    const bodyBuffer = new TextEncoder().encode(JSON.stringify(parBody));

    const resp = await ociRequest(
        config,
        "POST",
        parPath,
        env,
        bodyBuffer,
        "application/json",
    );

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI PAR creation failed: ${resp.status} ${text}`);
    }

    const data: any = await resp.json();
    return data.accessUri || `https://objectstorage.${config.region}.oraclecloud.com${data.fullPath}`;
}

export async function listOCIObjects(
    config: OciConfig,
    env: Record<string, string>,
    prefix?: string,
): Promise<{ name: string; size: number }[]> {
    const pathAndQuery = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/o${prefix ? `?prefix=${encodeURIComponent(prefix)}` : ''}`;

    const resp = await ociRequest(config, "GET", pathAndQuery, env);

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI list failed: ${resp.status} ${text}`);
    }

    const data: any = await resp.json();
    
    // Parse OCI response format
    if (data.objects && Array.isArray(data.objects)) {
        return data.objects.map((obj: any) => ({
            name: obj.name,
            size: obj.size || 0,
        }));
    }
    
    return [];
}

export async function generatePresignedUrlForUpload(
    config: OciConfig,
    objectName: string,
    contentType: string,
    expiresInMinutes: number = 60,
    env: Record<string, string>,
): Promise<{ url: string; fields: Record<string, string> }> {
    // Create a Pre-Authenticated Request for upload
    const parPath = `/n/${encodeURIComponent(config.namespace)}/b/${encodeURIComponent(config.bucketName)}/p/`;
    
    const parBody = {
        name: objectName,
        accessType: "ObjectWrite",
        timeExpires: new Date(Date.now() + expiresInMinutes * 60 * 1000).toISOString(),
    };

    const bodyBuffer = new TextEncoder().encode(JSON.stringify(parBody));

    const resp = await ociRequest(
        config,
        "POST",
        parPath,
        env,
        bodyBuffer,
        "application/json",
    );

    if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OCI PAR creation failed: ${resp.status} ${text}`);
    }

    const data: any = await resp.json();
    
    return {
        url: data.accessUri || `https://objectstorage.${config.region}.oraclecloud.com${data.fullPath}`,
        fields: {
            'Content-Type': contentType,
        },
    };
}
