import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGoogleAuthUrl, createSignedState, verifySignedState } from './_googleAuthCore.ts';

test('createSignedState generates a valid HMAC-signed state accepted by verifySignedState', () => {
  const state = createSignedState();
  assert.equal(verifySignedState(state), true);
});

test('verifySignedState rejects tampered or malformed states', () => {
  const state = createSignedState();
  const [nonce, ts, sig] = state.split('.');
  const flippedSig = `${sig[0] === 'a' ? 'b' : 'a'}${sig.slice(1)}`;
  assert.equal(verifySignedState(`${nonce}.${ts}.${flippedSig}`), false);
  assert.equal(verifySignedState('invalid-state'), false);
  assert.equal(verifySignedState(''), false);
});

test('buildGoogleAuthUrl returns configured: false when env credentials are missing and true when present', () => {
  const prevId = process.env.GOOGLE_CLIENT_ID;
  const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
  const prevUrl = process.env.APP_URL;

  try {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    process.env.APP_URL = 'https://example.run.app';

    const missing = buildGoogleAuthUrl('http://localhost:3000');
    assert.equal(missing.configured, false);
    assert.equal(missing.callbackUrl, 'https://example.run.app/auth/callback');

    process.env.GOOGLE_CLIENT_ID = 'test-client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
    const ready = buildGoogleAuthUrl('http://localhost:3000');
    assert.equal(ready.configured, true);
    assert.ok(ready.url?.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
    assert.ok(ready.url?.includes('client_id=test-client-id'));
    assert.ok(ready.url?.includes(encodeURIComponent('https://example.run.app/auth/callback')));
  } finally {
    if (prevId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevId;
    if (prevSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET;
    else process.env.GOOGLE_CLIENT_SECRET = prevSecret;
    if (prevUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = prevUrl;
  }
});
