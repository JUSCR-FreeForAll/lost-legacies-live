/**
 * Offline protocol candidate. Synthetic-only until independent review and
 * original-archive compatibility evidence exist. Never used by HTTP routes.
 * No external dependencies, network, filesystem access, telemetry or logging.
 */
import {
  createHash, createPublicKey, createCipheriv, createDecipheriv,
  encapsulate, decapsulate, generateKeyPairSync, hkdfSync,
  randomBytes, sign, verify,
} from 'node:crypto';

export const SUITE = 'ML-KEM-768+HKDF-SHA256+AES-256-GCM+ML-DSA-65';
export const FORMAT = 'phoenix-quantum-ward';
export const MAX_BYTES = 512 * 1024;
const te = (s) => Buffer.from(s, 'utf8');
const fail = (code) => { throw new Error(`WARD_${code}`); };
const HEX = /^[a-f0-9]{64}$/;
const ID = /^[a-zA-Z0-9_-]{1,80}$/;
const validId = value => typeof value === 'string' && ID.test(value);
const domain = (purpose) => te(`Phoenix Quantum Ward\0${purpose}\0v1\0`);

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function canonical(value, depth = 0) {
  if (depth > 16) fail('MALFORMED');
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' && Number.isSafeInteger(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(v => canonical(v, depth + 1)).join(',')}]`;
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    const keys = Object.keys(value).sort();
    if (keys.some(k => ['__proto__', 'constructor', 'prototype'].includes(k))) fail('MALFORMED');
    return `{${keys.map(k => `${JSON.stringify(k)}:${canonical(value[k], depth + 1)}`).join(',')}}`;
  }
  fail('MALFORMED');
}

function exact(value, keys) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
      Object.keys(value).sort().join('|') !== [...keys].sort().join('|')) fail('MALFORMED');
}

function binary(value, expected, maximum = 2 * MAX_BYTES) {
  if (typeof value !== 'string' || value.length > maximum * 2 ||
      !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) fail('MALFORMED');
  const b = Buffer.from(value, 'base64');
  if (b.toString('base64') !== value || (expected !== null && b.length !== expected) ||
      b.length > maximum) fail('MALFORMED');
  return b;
}

const b64 = b => Buffer.from(b).toString('base64');
function publicObject(key) {
  return key?.type === 'public' ? key : createPublicKey(key);
}
export function keyId(key) {
  return sha256(publicObject(key).export({type: 'spki', format: 'der'}));
}

export function generateKeys(kind) {
  if (!['ml-kem-768', 'ml-dsa-65', 'slh-dsa-sha2-128f'].includes(kind)) fail('UNSUPPORTED_ALGORITHM');
  try { return generateKeyPairSync(kind); }
  catch { fail('UNSUPPORTED_RUNTIME'); }
}

function signedBytes(purpose, value) {
  return Buffer.concat([domain(purpose), te(canonical(value))]);
}
function packageKeyInfo(header) {
  // Bind the complete canonical header without exceeding Node HKDF's 1024-byte
  // info limit (the ML-KEM ciphertext alone is 1088 bytes before base64).
  return Buffer.concat([domain('package-key'), Buffer.from(sha256(canonical(header)), 'hex')]);
}
function signValue(purpose, value, privateKey) {
  if (privateKey?.asymmetricKeyType !== 'ml-dsa-65' || privateKey.type !== 'private') fail('WRONG_KEY_TYPE');
  return b64(sign(null, signedBytes(purpose, value), privateKey));
}
function verifyValue(purpose, value, signature, publicKey) {
  try {
    const key = publicObject(publicKey);
    if (key.asymmetricKeyType !== 'ml-dsa-65' ||
        !verify(null, signedBytes(purpose, value), key, binary(signature, 3309, 5000))) fail('SIGNATURE');
  } catch { fail('SIGNATURE'); }
}

function policyCheck(policy, now) {
  if (!Number.isSafeInteger(now) || !policy || policy.syntheticOnly !== true ||
      policy.version !== 1 || !validId(policy.id) || !Number.isSafeInteger(policy.expiresAt) ||
      policy.expiresAt <= now || !Number.isSafeInteger(policy.minHeight) || policy.minHeight < 0 ||
      !Array.isArray(policy.revoked) || policy.revoked.some(x => typeof x !== 'string' || !HEX.test(x)) ||
      !Array.isArray(policy.keys) || !policy.authorities) fail('TRUST_POLICY');
  const a = policy.authorities['backup-extraction'];
  const b = policy.authorities['master-recovery'];
  if (!a || !b || keyId(a) === keyId(b) ||
      publicObject(a).asymmetricKeyType !== 'ml-dsa-65' ||
      publicObject(b).asymmetricKeyType !== 'ml-dsa-65' ||
      policy.revoked.includes(keyId(a)) || policy.revoked.includes(keyId(b))) fail('SEPARATE_AUTHORIZATION');
  const ids = policy.keys.map(k => k.id);
  if (new Set(ids).size !== ids.length) fail('TRUST_POLICY');
}

function trusted(policy, id, role, now, writing = false) {
  const k = policy.keys.find(k => k.id === id && k.role === role);
  if (!k || policy.revoked.includes(id) || keyId(k.publicKey) !== id ||
      !['active', 'retired'].includes(k.state) || (writing && k.state !== 'active') ||
      !Number.isSafeInteger(k.notBefore) || !Number.isSafeInteger(k.notAfter) ||
      k.notBefore > now || k.notAfter <= now) fail('UNTRUSTED_KEY');
  if (role === 'recipient' && publicObject(k.publicKey).asymmetricKeyType !== 'ml-kem-768') fail('WRONG_KEY_TYPE');
  if (role === 'signer' && publicObject(k.publicKey).asymmetricKeyType !== 'ml-dsa-65') fail('WRONG_KEY_TYPE');
  if (['backup-extraction', 'master-recovery'].some(a => keyId(policy.authorities[a]) === id)) fail('KEY_ROLE_SEPARATION');
  return k;
}

// The caller supplies an independently authenticated, locally pinned policy.
// No policy or public keys are accepted from an archive.
export function issueConsent(claims, authorityPrivateKey) {
  return {claims, signature: signValue('consent', claims, authorityPrivateKey)};
}

function consent(policy, token, action, archiveId, confirmed, used, now) {
  policyCheck(policy, now);
  if (confirmed !== true || !(used instanceof Set)) fail('CONSENT_REQUIRED');
  exact(token, ['claims', 'signature']);
  const c = token.claims;
  exact(c, ['version', 'policyId', 'action', 'archiveId', 'notBefore', 'expiresAt', 'nonce']);
  if (c.version !== 1 || c.policyId !== policy.id || c.action !== action || c.archiveId !== archiveId ||
      !validId(archiveId) || !Number.isSafeInteger(c.notBefore) || !Number.isSafeInteger(c.expiresAt) ||
      c.notBefore > now || c.expiresAt <= now || c.expiresAt - c.notBefore > 3600 ||
      !HEX.test(c.nonce) || used.has(c.nonce)) fail('AUTHORIZATION');
  verifyValue('consent', c, token.signature, policy.authorities[action]);
  return c.nonce;
}

function validateEnvelope(e) {
  exact(e, ['header', 'ciphertext', 'tag', 'signature']);
  const h = e.header;
  exact(h, ['format', 'version', 'suite', 'syntheticOnly', 'policyId', 'archiveId', 'recipientKeyId',
    'signerKeyId', 'historicalSha256', 'createdAt', 'kemCiphertext', 'salt', 'nonce']);
  if (h.format !== FORMAT || h.version !== 1 || h.suite !== SUITE || h.syntheticOnly !== true)
    fail('UNSUPPORTED_FORMAT_OR_DOWNGRADE');
  if (!validId(h.policyId) || !validId(h.archiveId) || !HEX.test(h.recipientKeyId) || !HEX.test(h.signerKeyId) ||
      (h.historicalSha256 !== null && !HEX.test(h.historicalSha256)) ||
      !Number.isSafeInteger(h.createdAt) || h.createdAt < 0) fail('MALFORMED');
  binary(h.kemCiphertext, 1088); binary(h.salt, 32); binary(h.nonce, 12);
  binary(e.tag, 16); binary(e.ciphertext, null, MAX_BYTES); binary(e.signature, 3309, 5000);
  return h;
}

export function parseEnvelope(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > 2 * MAX_BYTES) fail('MALFORMED');
  let parsed;
  try { parsed = JSON.parse(raw); } catch { fail('MALFORMED'); }
  // Canonical wire encoding rejects duplicate keys, alternate encodings and
  // ambiguous parsers before any cryptographic processing.
  if (canonical(parsed) !== raw) fail('NON_CANONICAL');
  validateEnvelope(parsed);
  return parsed;
}

export function sealSynthetic({payload, archiveId, recipientId, signerPrivateKey,
  historicalSha256 = null, policy, token, confirmed, used, now}) {
  const nonceId = consent(policy, token, 'backup-extraction', archiveId, confirmed, used, now);
  exact(payload, ['synthetic', 'text']);
  if (payload.synthetic !== true || typeof payload.text !== 'string') fail('SYNTHETIC_ONLY');
  const plaintext = te(canonical(payload));
  if (plaintext.length > MAX_BYTES) fail('SIZE_LIMIT');
  if (historicalSha256 !== null && !HEX.test(historicalSha256)) fail('MALFORMED');
  const signerId = keyId(signerPrivateKey);
  trusted(policy, signerId, 'signer', now, true);
  const recipient = trusted(policy, recipientId, 'recipient', now, true);
  const {sharedKey, ciphertext: kemCiphertext} = encapsulate(publicObject(recipient.publicKey));
  let aes;
  try {
    const header = {format: FORMAT, version: 1, suite: SUITE, syntheticOnly: true, policyId: policy.id,
      archiveId, recipientKeyId: recipientId, signerKeyId: signerId, historicalSha256,
      createdAt: now, kemCiphertext: b64(kemCiphertext),
      salt: b64(randomBytes(32)), nonce: b64(randomBytes(12))};
    aes = Buffer.from(hkdfSync('sha256', sharedKey, binary(header.salt, 32),
      packageKeyInfo(header), 32));
    const cipher = createCipheriv('aes-256-gcm', aes, binary(header.nonce, 12), {authTagLength: 16});
    cipher.setAAD(te(canonical(header)));
    const body = {header, ciphertext: b64(Buffer.concat([cipher.update(plaintext), cipher.final()])),
      tag: b64(cipher.getAuthTag())};
    const result = {...body, signature: signValue('envelope', body, signerPrivateKey)};
    used.add(nonceId);
    return canonical(result);
  } finally { sharedKey.fill(0); aes?.fill(0); plaintext.fill(0); }
}

export function openSynthetic({raw, recipientPrivateKey, policy, token, confirmed, used, now}) {
  const e = parseEnvelope(raw);
  const h = e.header;
  const nonceId = consent(policy, token, 'master-recovery', h.archiveId, confirmed, used, now);
  if (h.policyId !== policy.id) fail('TRUST_POLICY');
  const signingKey = trusted(policy, h.signerKeyId, 'signer', now);
  const receivingKey = trusted(policy, h.recipientKeyId, 'recipient', now);
  if (h.createdAt < signingKey.notBefore || h.createdAt < receivingKey.notBefore) fail('KEY_LIFETIME');
  if (recipientPrivateKey?.type !== 'private' || recipientPrivateKey.asymmetricKeyType !== 'ml-kem-768' ||
      keyId(recipientPrivateKey) !== h.recipientKeyId) fail('WRONG_RECIPIENT');
  if (h.createdAt > now) fail('FUTURE_PACKAGE');
  const body = {header: h, ciphertext: e.ciphertext, tag: e.tag};
  const signer = trusted(policy, h.signerKeyId, 'signer', now);
  verifyValue('envelope', body, e.signature, signer.publicKey);
  let sharedKey, aes, plaintext;
  try {
    sharedKey = decapsulate(recipientPrivateKey, binary(h.kemCiphertext, 1088));
    aes = Buffer.from(hkdfSync('sha256', sharedKey, binary(h.salt, 32), packageKeyInfo(h), 32));
    const decipher = createDecipheriv('aes-256-gcm', aes, binary(h.nonce, 12), {authTagLength: 16});
    decipher.setAAD(te(canonical(h)));
    decipher.setAuthTag(binary(e.tag, 16));
    plaintext = Buffer.concat([decipher.update(binary(e.ciphertext, null, MAX_BYTES)), decipher.final()]);
    const payload = JSON.parse(plaintext.toString('utf8'));
    exact(payload, ['synthetic', 'text']);
    if (payload.synthetic !== true || typeof payload.text !== 'string') fail('SYNTHETIC_ONLY');
    used.add(nonceId);
    return payload;
  } catch { fail('DECRYPTION'); }
  finally { sharedKey?.fill(0); aes?.fill(0); plaintext?.fill(0); }
}

export function signCheckpoint(checkpoint, privateKey, policy, now) {
  policyCheck(policy, now);
  validateCheckpoint(checkpoint, policy);
  const signerKeyId = keyId(privateKey);
  trusted(policy, signerKeyId, 'signer', now, true);
  const body = {version: 1, algorithm: 'ML-DSA-65', policyId: policy.id, signerKeyId, checkpoint};
  return {...body, signature: signValue('checkpoint', body, privateKey)};
}

function validateCheckpoint(c, policy) {
  exact(c, ['chainId', 'height', 'historicalSha256']);
  if (!validId(c.chainId) || !Number.isSafeInteger(c.height) || c.height < policy.minHeight ||
      !HEX.test(c.historicalSha256)) fail('CHECKPOINT');
}

export function verifyCheckpoint(record, policy, now, expected) {
  policyCheck(policy, now);
  exact(record, ['version', 'algorithm', 'policyId', 'signerKeyId', 'checkpoint', 'signature']);
  if (record.version !== 1 || record.algorithm !== 'ML-DSA-65' || record.policyId !== policy.id)
    fail('UNSUPPORTED_FORMAT_OR_DOWNGRADE');
  validateCheckpoint(record.checkpoint, policy);
  // Pin chain identity AND an independently obtained exact commitment; a signed
  // checkpoint alone does not prove ledger consistency or current chain head.
  if (!expected || canonical(record.checkpoint) !== canonical(expected)) fail('CHECKPOINT_PIN');
  const k = trusted(policy, record.signerKeyId, 'signer', now);
  const {signature, ...body} = record;
  verifyValue('checkpoint', body, signature, k.publicKey);
  return true;
}

export function productionRecovery() {
  fail('PRODUCTION_RECOVERY_DISABLED');
}

// Explicit copy-and-verify migration of OUR synthetic v1 format only. Unknown
// historical formats are rejected by openSynthetic; no guessed legacy decoder.
export function migrateSynthetic({sourceRaw, recipientPrivateKey, targetRecipientId,
  signerPrivateKey, policy, recoveryToken, backupToken, confirmed, used, now}) {
  const source = parseEnvelope(sourceRaw);
  // Validate both purpose-bound authorizations before consuming either.
  consent(policy, recoveryToken, 'master-recovery', source.header.archiveId, confirmed, used, now);
  consent(policy, backupToken, 'backup-extraction', source.header.archiveId, confirmed, used, now);
  if (recoveryToken.claims.nonce === backupToken.claims.nonce) fail('AUTHORIZATION');
  trusted(policy, targetRecipientId, 'recipient', now, true);
  trusted(policy, keyId(signerPrivateKey), 'signer', now, true);
  // Work against a temporary replay set; commit nonce consumption only when
  // the new envelope AND migration receipt have been successfully produced.
  const pending = new Set(used);
  const payload = openSynthetic({raw: sourceRaw, recipientPrivateKey, policy,
    token: recoveryToken, confirmed, used: pending, now});
  const targetRaw = sealSynthetic({payload, archiveId: source.header.archiveId,
    recipientId: targetRecipientId, signerPrivateKey,
    historicalSha256: source.header.historicalSha256, policy,
    token: backupToken, confirmed, used: pending, now});
  const body = {version: 1, algorithm: 'ML-DSA-65', policyId: policy.id, sourceSha256: sha256(sourceRaw),
    targetSha256: sha256(targetRaw), historicalSha256: source.header.historicalSha256,
    archiveId: source.header.archiveId, signerKeyId: keyId(signerPrivateKey)};
  const receipt = {...body, signature: signValue('migration', body, signerPrivateKey)};
  used.add(recoveryToken.claims.nonce); used.add(backupToken.claims.nonce);
  return {targetRaw, receipt};
}

export function verifyMigration(sourceRaw, targetRaw, receipt, policy, now) {
  policyCheck(policy, now);
  exact(receipt, ['version', 'algorithm', 'policyId', 'sourceSha256', 'targetSha256',
    'historicalSha256', 'archiveId', 'signerKeyId', 'signature']);
  if (receipt.version !== 1 || receipt.algorithm !== 'ML-DSA-65') fail('UNSUPPORTED_FORMAT_OR_DOWNGRADE');
  if (receipt.policyId !== policy.id) fail('TRUST_POLICY');
  const a = parseEnvelope(sourceRaw).header;
  const b = parseEnvelope(targetRaw).header;
  if (receipt.sourceSha256 !== sha256(sourceRaw) || receipt.targetSha256 !== sha256(targetRaw) ||
      receipt.archiveId !== a.archiveId || b.archiveId !== a.archiveId ||
      receipt.historicalSha256 !== a.historicalSha256 ||
      b.historicalSha256 !== a.historicalSha256) fail('MIGRATION');
  const k = trusted(policy, receipt.signerKeyId, 'signer', now);
  const {signature, ...body} = receipt;
  verifyValue('migration', body, signature, k.publicKey);
  return true;
}
