import test from 'node:test';
import assert from 'node:assert/strict';
import { createSign, generateKeyPairSync } from 'node:crypto';
import {
  isJwtLikeToken,
  verifyFirebaseIdTokenWithCerts,
} from './firebaseTokenVerify.ts';

function toBase64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function signTestJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKeyPem: string,
): string {
  const headerPart = toBase64Url(JSON.stringify(header));
  const payloadPart = toBase64Url(JSON.stringify(payload));
  const signer = createSign('RSA-SHA256');
  signer.update(`${headerPart}.${payloadPart}`);
  signer.end();
  const sig = signer.sign(privateKeyPem);
  return `${headerPart}.${payloadPart}.${toBase64Url(sig)}`;
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const PROJECT_ID = 'gen-lang-client-0712819090';
const NOW = 1_760_000_000;

test('isJwtLikeToken distinguishes JWT strings from OAuth access tokens', () => {
  assert.equal(isJwtLikeToken('eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjMifQ.abc_123-XYZ'), true);
  assert.equal(isJwtLikeToken('ya29.a0AfH6SMC_access_token'), false);
  assert.equal(isJwtLikeToken('not.a.valid token'), false);
  assert.equal(isJwtLikeToken('onlytwo.parts'), false);
});

test('verifyFirebaseIdTokenWithCerts accepts valid RS256 Firebase ID tokens', () => {
  const token = signTestJwt(
    { alg: 'RS256', kid: 'kid-1', typ: 'JWT' },
    {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user-uid-42',
      email: 'abhigyansingh7676@gmail.com',
      name: 'Abhigyan Singh',
      iat: NOW - 10,
      auth_time: NOW - 10,
      exp: NOW + 3600,
    },
    privateKey,
  );

  const verified = verifyFirebaseIdTokenWithCerts(
    token,
    PROJECT_ID,
    { 'kid-1': publicKey },
    NOW,
  );
  assert.ok(verified);
  assert.equal(verified.uid, 'user-uid-42');
  assert.equal(verified.email, 'abhigyansingh7676@gmail.com');
  assert.equal(verified.name, 'Abhigyan Singh');
});

test('verifyFirebaseIdTokenWithCerts rejects expired, wrong-project, alg=none, and tampered tokens', () => {
  const certs = { 'kid-1': publicKey };

  // Expired token
  const expired = signTestJwt(
    { alg: 'RS256', kid: 'kid-1' },
    {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user-1',
      iat: NOW - 7200,
      exp: NOW - 10,
    },
    privateKey,
  );
  assert.equal(verifyFirebaseIdTokenWithCerts(expired, PROJECT_ID, certs, NOW), null);

  // Wrong audience / project
  const wrongProject = signTestJwt(
    { alg: 'RS256', kid: 'kid-1' },
    {
      aud: 'other-project',
      iss: 'https://securetoken.google.com/other-project',
      sub: 'user-1',
      iat: NOW - 10,
      exp: NOW + 300,
    },
    privateKey,
  );
  assert.equal(verifyFirebaseIdTokenWithCerts(wrongProject, PROJECT_ID, certs, NOW), null);

  // alg=none downgrade attempt
  const noneHeader = toBase64Url(JSON.stringify({ alg: 'none', kid: 'kid-1' }));
  const validPayload = toBase64Url(
    JSON.stringify({
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user-1',
      iat: NOW - 10,
      exp: NOW + 300,
    }),
  );
  assert.equal(
    verifyFirebaseIdTokenWithCerts(`${noneHeader}.${validPayload}.sig`, PROJECT_ID, certs, NOW),
    null,
  );

  // Tampered payload
  const good = signTestJwt(
    { alg: 'RS256', kid: 'kid-1' },
    {
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'user-1',
      iat: NOW - 10,
      exp: NOW + 300,
    },
    privateKey,
  );
  const parts = good.split('.');
  const tamperedPayload = toBase64Url(
    JSON.stringify({
      aud: PROJECT_ID,
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      sub: 'admin-override',
      iat: NOW - 10,
      exp: NOW + 300,
    }),
  );
  assert.equal(
    verifyFirebaseIdTokenWithCerts(`${parts[0]}.${tamperedPayload}.${parts[2]}`, PROJECT_ID, certs, NOW),
    null,
  );
});
