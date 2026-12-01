import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSecrets, describeSecrets } from '../../js/secret-detector.js';

// Made-up values in the shape of real ones
const AWS_KEY = 'AKIAIOSFODNN7EXAMPLE';
const GITHUB_TOKEN = `ghp_${'a1B2c3D4e5'.repeat(4)}`;
const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

test('finds each kind of secret', () => {
  assert.deepEqual(findSecrets(`{"key": "${AWS_KEY}"}`), ['an AWS access key']);
  assert.deepEqual(findSecrets(`{"token": "${GITHUB_TOKEN}"}`), ['a GitHub token']);
  assert.deepEqual(findSecrets('{"pem": "-----BEGIN RSA PRIVATE KEY-----\\nMIIE..."}'), ['a private key']);
  assert.deepEqual(findSecrets('{"pem": "-----BEGIN PRIVATE KEY-----"}'), ['a private key']);
  assert.deepEqual(findSecrets(`{"auth": "Bearer ${JWT}"}`), ['a JWT']);
});

test('ordinary JSON has no secrets', () => {
  assert.deepEqual(findSecrets('{"id": "ORD-20419", "sku": "KB-7720", "email": "mara@example.com"}'), []);
  assert.deepEqual(findSecrets('{"note": "AKIA is how AWS keys start"}'), []);
  assert.deepEqual(findSecrets('{"public": "-----BEGIN PUBLIC KEY-----"}'), []);
});

test('the note names what it found, as a sentence', () => {
  assert.equal(describeSecrets([]), '');
  assert.equal(describeSecrets(['a JWT']), 'Contains a JWT. It stays on this device.');
  assert.equal(describeSecrets(findSecrets(`${AWS_KEY} ${GITHUB_TOKEN} ${JWT}`)),
    'Contains an AWS access key, a GitHub token and a JWT. It stays on this device.');
});
