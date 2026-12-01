/**
 * Notices secrets in the field, so the status row can say, calmly, that they stay on this device.
 * Nothing is sent anywhere: this only looks for well-known shapes of keys and tokens in the text.
 */

// Each kind of secret, by how it is written. Names read as part of "Contains an AWS access key".
const SECRET_KINDS = [
  { name: 'an AWS access key', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'a GitHub token', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { name: 'a private key', pattern: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/ },
  // Header and payload are base64url JSON, so both start with "eyJ" ({"); the signature may be empty
  { name: 'a JWT', pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/ },
];

/** The kinds of secret in the text, in a fixed order, for example ['an AWS access key', 'a JWT']. */
export function findSecrets(text) {
  return SECRET_KINDS.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name);
}

/** "Contains a JWT. It stays on this device." with the kinds joined as a sentence; '' for none. */
export function describeSecrets(kinds) {
  if (kinds.length === 0) return '';
  const list = kinds.length === 1
    ? kinds[0]
    : `${kinds.slice(0, -1).join(', ')} and ${kinds.at(-1)}`;
  return `Contains ${list}. It stays on this device.`;
}
