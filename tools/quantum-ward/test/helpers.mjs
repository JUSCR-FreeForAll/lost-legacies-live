import { randomBytes } from 'node:crypto';
import { generateKeys, keyId, issueConsent, sealSynthetic, sha256 } from '../crypto.mjs';

export function fixture() {
  const now = 1796439600;
  const recipient = generateKeys('ml-kem-768');
  const signer = generateKeys('ml-dsa-65');
  const backup = generateKeys('ml-dsa-65');
  const recovery = generateKeys('ml-dsa-65');
  const pem = key => key.export({type: 'spki', format: 'pem'});
  const entry = (key, role) => ({id: keyId(key), role, publicKey: pem(key),
    state: 'active', notBefore: now - 3600, notAfter: now + 86400});
  const policy = {id: 'synthetic-policy', version: 1, syntheticOnly: true,
    minHeight: 4, expiresAt: now + 3600, revoked: [],
    authorities: {'backup-extraction': pem(backup.publicKey), 'master-recovery': pem(recovery.publicKey)},
    keys: [entry(recipient.publicKey, 'recipient'), entry(signer.publicKey, 'signer')]};
  const used = new Set();
  const archiveId = 'synthetic-archive';
  function token(action, changes = {}, authority = action === 'backup-extraction' ? backup : recovery) {
    return issueConsent({version: 1, policyId: policy.id, action, archiveId,
      notBefore: now - 1, expiresAt: now + 300, nonce: randomBytes(32).toString('hex'), ...changes}, authority.privateKey);
  }
  const sealArgs = () => ({payload: {synthetic: true, text: 'Synthetic offline archive — not user data.'},
    archiveId, recipientId: keyId(recipient.publicKey), signerPrivateKey: signer.privateKey,
    historicalSha256: sha256('unchanged synthetic historic chain tip'), policy,
    token: token('backup-extraction'), confirmed: true, used, now});
  const raw = sealSynthetic(sealArgs());
  const openArgs = () => ({raw, recipientPrivateKey: recipient.privateKey, policy,
    token: token('master-recovery'), confirmed: true, used, now});
  return {now, recipient, signer, backup, recovery, policy, used, archiveId,
    token, sealArgs, openArgs, raw, entry};
}
