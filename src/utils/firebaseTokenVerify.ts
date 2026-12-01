import { createVerify } from 'node:crypto';

export const FIREBASE_PUBLIC_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseToken {
  uid: string;
  email: string | null;
  name: string | null;
  exp: number;
}

interface CertCacheEntry {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCacheEntry | null = null;

export function isJwtLikeToken(token: string): boolean {
  if (typeof token !== 'string') return false;
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  return parts.length === 3 && parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part));
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(padded, 'base64').toString('utf8');
    const parsed = JSON.parse(json);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function verifyFirebaseIdTokenWithCerts(
  token: string,
  expectedProjectId: string,
  certs: Record<string, string>,
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifiedFirebaseToken | null {
  if (!expectedProjectId || !isJwtLikeToken(token)) return null;

  const [headerSeg, payloadSeg, signatureSeg] = token.trim().split('.');
  const header = decodeBase64UrlJson(headerSeg);
  const payload = decodeBase64UrlJson(payloadSeg);
  if (!header || !payload) return null;

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const certPem = certs[header.kid];
  if (typeof certPem !== 'string' || !certPem.includes('BEGIN')) {
    return null;
  }

  try {
    const signaturePadded = signatureSeg.replace(/-/g, '+').replace(/_/g, '/');
    const signatureBuf = Buffer.from(signaturePadded, 'base64');
    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${headerSeg}.${payloadSeg}`);
    verifier.end();
    if (!verifier.verify(certPem, signatureBuf)) {
      return null;
    }
  } catch {
    return null;
  }

  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;
  const aud = payload.aud;
  const iss = payload.iss;
  const sub = payload.sub;
  const exp = typeof payload.exp === 'number' ? payload.exp : Number.NaN;
  const iat = typeof payload.iat === 'number' ? payload.iat : Number.NaN;
  const authTime =
    typeof payload.auth_time === 'number' ? payload.auth_time : Number.NaN;

  if (aud !== expectedProjectId || iss !== expectedIssuer) {
    return null;
  }
  if (typeof sub !== 'string' || !sub.trim() || sub.length > 128) {
    return null;
  }
  if (!Number.isFinite(exp) || exp <= nowSeconds) {
    return null;
  }
  if (!Number.isFinite(iat) || iat > nowSeconds + 300) {
    return null;
  }
  if (Number.isFinite(authTime) && authTime > nowSeconds + 300) {
    return null;
  }

  const email =
    typeof payload.email === 'string' && payload.email.trim()
      ? payload.email.trim()
      : null;
  const name =
    typeof payload.name === 'string' && payload.name.trim()
      ? payload.name.trim()
      : null;

  return {
    uid: sub.trim(),
    email,
    name,
    exp,
  };
}

function parseMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return 5 * 60 * 1000;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match) return 5 * 60 * 1000;
  const seconds = Number(match[1]);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds * 1000, 6 * 60 * 60 * 1000)
    : 5 * 60 * 1000;
}

async function fetchFirebasePublicCerts(
  forceRefresh = false,
): Promise<Record<string, string>> {
  if (!forceRefresh && certCache && certCache.expiresAtMs > Date.now()) {
    return certCache.certs;
  }

  const res = await fetch(FIREBASE_PUBLIC_CERTS_URL, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(7000),
  });

  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public certs (HTTP ${res.status})`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const ttlMs = parseMaxAgeMs(res.headers.get('cache-control'));
  certCache = {
    certs,
    expiresAtMs: Date.now() + ttlMs,
  };
  return certs;
}

export async function verifyFirebaseIdToken(
  token: string,
  expectedProjectId: string,
): Promise<VerifiedFirebaseToken | null> {
  if (!expectedProjectId || !isJwtLikeToken(token)) return null;

  try {
    const certs = await fetchFirebasePublicCerts(false);
    const verified = verifyFirebaseIdTokenWithCerts(token, expectedProjectId, certs);
    if (verified) return verified;

    // Key rotation fallback: refresh certificates once if kid was missing or rotated
    const headerSeg = token.trim().split('.')[0];
    const header = decodeBase64UrlJson(headerSeg);
    const kid = typeof header?.kid === 'string' ? header.kid : null;
    if (kid && !certs[kid]) {
      const freshCerts = await fetchFirebasePublicCerts(true);
      return verifyFirebaseIdTokenWithCerts(token, expectedProjectId, freshCerts);
    }
    return null;
  } catch {
    return null;
  }
}
