import { captureServiceError } from "./sentry";

// Web Crypto API implementation for authentication
// No Node.js crypto, no external libraries

/**
 * Convert Uint8Array to base64 string
 */
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Convert base64 string to Uint8Array
 */
function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Hash a password using PBKDF2 with SHA-256
 * Returns "base64(salt):base64(hash)" format
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  
  const encoder = new TextEncoder();
  const passwordBytes = new Uint8Array(encoder.encode(password));
  
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    passwordBytes,
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  ) as CryptoKey;
  
  const key = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt,
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "HMAC", hash: "SHA-256" },
    true,
    ["sign"]
  ) as CryptoKey;
  
  const hashBuffer = await crypto.subtle.exportKey("raw", key) as ArrayBuffer;
  const hashBytes = new Uint8Array(hashBuffer);
  
  const saltBase64 = uint8ArrayToBase64(salt);
  const hashBase64 = uint8ArrayToBase64(hashBytes);
  
  return `${saltBase64}:${hashBase64}`;
}

/**
 * Verify a password against a stored hash
 * Uses constant-time comparison to prevent timing attacks
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [saltBase64, hashBase64] = stored.split(":");
    if (!saltBase64 || !hashBase64) {
      return false;
    }
    
    const saltDecoded = base64ToUint8Array(saltBase64);
    const hashDecoded = base64ToUint8Array(hashBase64);
    
    const encoder = new TextEncoder();
    const passwordBytes = new Uint8Array(encoder.encode(password));
    
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      passwordBytes,
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    ) as CryptoKey;
    
    const key = await crypto.subtle.deriveKey(
      {
        name: "PBKDF2",
        salt: saltDecoded,
        iterations: 100000,
        hash: "SHA-256"
      },
      keyMaterial,
      { name: "HMAC", hash: "SHA-256" },
      true,
      ["sign"]
    ) as CryptoKey;
    
    const hashBuffer = await crypto.subtle.exportKey("raw", key) as ArrayBuffer;
    const computedHashBytes = new Uint8Array(hashBuffer);
    
    if (computedHashBytes.length !== hashDecoded.length) {
      return false;
    }
    
    let result = 0;
    for (let i = 0; i < computedHashBytes.length; i++) {
      result |= computedHashBytes[i] ^ hashDecoded[i];
    }
    
    return result === 0;
  } catch (error) {
    captureServiceError(error, "verifyPassword");
    return false;
  }
}

/**
 * Base64URL encode
 */
function base64urlEncode(bytes: Uint8Array): string {
  return uint8ArrayToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Base64URL decode
 */
function base64urlDecode(str: string): Uint8Array {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return base64ToUint8Array(padded);
}

/**
 * Generate a JWT access token (HS256)
 */
export async function generateAccessToken(
  payload: { sub: string; role: string; orgId: string | null },
  secret: string
): Promise<string> {
  const header = { alg: "HS256", typ: "JWT" };
  
  const exp = Math.floor(Date.now() / 1000) + 15 * 60;
  const payloadWithExp = {
    ...payload,
    exp,
    iat: Math.floor(Date.now() / 1000)
  };
  
  const encoder = new TextEncoder();
  const headerJson = JSON.stringify(header);
  const payloadJson = JSON.stringify(payloadWithExp);
  
  const headerBytes = encoder.encode(headerJson);
  const payloadBytes = encoder.encode(payloadJson);
  
  const headerBase64 = base64urlEncode(headerBytes);
  const payloadBase64 = base64urlEncode(payloadBytes);
  
  const signatureInput = `${headerBase64}.${payloadBase64}`;
  const signatureBytes = encoder.encode(signatureInput);
  
  const keyBytes = new Uint8Array(encoder.encode(secret));
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  ) as CryptoKey;
  
  const signatureBuffer = await crypto.subtle.sign(
    { name: "HMAC" },
    key,
    signatureBytes
  );
  const signatureBytesArray = new Uint8Array(signatureBuffer);
  const signatureBase64 = base64urlEncode(signatureBytesArray);
  
  return `${headerBase64}.${payloadBase64}.${signatureBase64}`;
}

/**
 * Verify a JWT access token (HS256)
 * Returns payload or null on failure
 */
export async function verifyAccessToken(
  token: string,
  secret: string
): Promise<{ sub: string; role: string; orgId: string | null } | null> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return null;
    }
    
    const [headerBase64, payloadBase64, signatureBase64] = parts;
    
    const decoder = new TextDecoder();
    const headerJson = decoder.decode(base64urlDecode(headerBase64));
    const payloadJson = decoder.decode(base64urlDecode(payloadBase64));
    
    const header = JSON.parse(headerJson);
    const payload = JSON.parse(payloadJson);
    
    if (header.alg !== "HS256") {
      return null;
    }
    
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    
    const encoder = new TextEncoder();
    const signatureInput = `${headerBase64}.${payloadBase64}`;
    const signatureBytes = encoder.encode(signatureInput);
    
    const keyBytes = new Uint8Array(encoder.encode(secret));
    const key = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    ) as CryptoKey;
    
    const signatureDecoded = base64urlDecode(signatureBase64);
    
    const isValid = await crypto.subtle.verify(
      { name: "HMAC" },
      key,
      signatureDecoded,
      signatureBytes
    );
    
    if (!isValid) {
      return null;
    }
    
    const { exp, iat, ...payloadWithoutMeta } = payload;
    return payloadWithoutMeta as { sub: string; role: string; orgId: string | null };
  } catch (error) {
    captureServiceError(error, "verifyAccessToken");
    return null;
  }
}

/**
 * Generate a refresh token
 * Returns { token: string, hash: string } where token is sent to client and hash is stored in DB
 */
export async function generateRefreshToken(): Promise<{ token: string; hash: string }> {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  
  const token = base64urlEncode(randomBytes);
  
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  const hashBytes = new Uint8Array(hashBuffer);
  const hash = uint8ArrayToBase64(hashBytes);
  
  return { token, hash };
}

/**
 * Hash a token (for lookup)
 * SHA-256 hash of the token string, base64 encoded
 */
export async function hashToken(token: string): Promise<string> {
  const encoder = new TextEncoder();
  const hashBuffer = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  const hashBytes = new Uint8Array(hashBuffer);
  return uint8ArrayToBase64(hashBytes);
}