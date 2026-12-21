import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  SUITE, MAX_BYTES, canonical, parseEnvelope, sealSynthetic, openSynthetic,
  generateKeys, keyId, sha256, issueConsent, signCheckpoint, verifyCheckpoint,
  migrateSynthetic, verifyMigration, productionRecovery,
} from '../crypto.mjs';
import { fixture } from './helpers.mjs';

test('offline synthetic AES-256-GCM / ML-KEM / ML-DSA round trip', () => {
  const f = fixture();
  assert.deepEqual(openSynthetic(f.openArgs()), f.sealArgs().payload);
  assert.equal(JSON.parse(f.raw).header.suite, SUITE);
});

test('fresh encapsulation, salt, AES nonce and ciphertext per package', () => {
  const f = fixture();
  const a = JSON.parse(f.raw), b = JSON.parse(sealSynthetic(f.sealArgs()));
  for (const name of ['kemCiphertext', 'salt', 'nonce']) assert.notEqual(a.header[name], b.header[name]);
  assert.notEqual(a.ciphertext, b.ciphertext);
});

for (const field of ['ciphertext', 'tag', 'signature']) {
  test(`reject tampered ${field}`, () => {
    const f = fixture(), e = JSON.parse(f.raw), b = Buffer.from(e[field], 'base64');
    b[0] ^= 1; e[field] = b.toString('base64');
    assert.throws(() => openSynthetic({...f.openArgs(), raw: canonical(e)}));
  });
}
for (const field of ['nonce', 'salt', 'kemCiphertext']) {
  test(`reject tampered authenticated header ${field}`, () => {
    const f = fixture(), e = JSON.parse(f.raw), b = Buffer.from(e.header[field], 'base64');
    b[0] ^= 1; e.header[field] = b.toString('base64');
    assert.throws(() => openSynthetic({...f.openArgs(), raw: canonical(e)}));
  });
}
for (const [field, value] of [['version', 0], ['version', 2], ['suite', 'AES-128-GCM'], ['syntheticOnly', false]]) {
  test(`reject downgrade or unknown suite ${field}=${value}`, () => {
    const f = fixture(), e = JSON.parse(f.raw); e.header[field] = value;
    assert.throws(() => openSynthetic({...f.openArgs(), raw: canonical(e)}), /DOWNGRADE/);
  });
}
for (const raw of ['{', 'null', '[]', '{"format":"legacy-aes-archive"}', '{"header":{},"header":{}}']) {
  test(`fail closed on malformed or unknown historical input ${raw}`, () => {
    assert.throws(() => parseEnvelope(raw));
  });
}
test('reject unknown fields, invalid base64, oversized and noncanonical JSON', () => {
  const f = fixture();
  assert.throws(() => parseEnvelope(' '.repeat(MAX_BYTES * 2 + 1)), /MALFORMED/);
  assert.throws(() => parseEnvelope(JSON.stringify(JSON.parse(f.raw), null, 2)), /NON_CANONICAL/);
  const a = JSON.parse(f.raw); a.extra = true;
  assert.throws(() => parseEnvelope(canonical(a)), /MALFORMED/);
  const b = JSON.parse(f.raw); b.tag = '!!!';
  assert.throws(() => parseEnvelope(canonical(b)), /MALFORMED/);
  assert.throws(() => canonical(JSON.parse('{"__proto__":true}')), /MALFORMED/);
});
test('bound synthetic plaintext and refuse unmarked real-data payload', () => {
  const f = fixture();
  assert.throws(() => sealSynthetic({...f.sealArgs(), payload:{synthetic:false,text:'blocked'}}), /SYNTHETIC/);
  assert.throws(() => sealSynthetic({...f.sealArgs(), payload:{synthetic:true,text:'x'.repeat(MAX_BYTES)}}), /SIZE_LIMIT/);
  assert.throws(() => productionRecovery(), /PRODUCTION_RECOVERY_DISABLED/);
});
test('explicit backup and recovery confirmation required', () => {
  const f = fixture();
  assert.throws(() => sealSynthetic({...f.sealArgs(), confirmed:false}), /CONSENT/);
  assert.throws(() => openSynthetic({...f.openArgs(), confirmed:false}), /CONSENT/);
});
test('backup token cannot authorize master recovery or the reverse', () => {
  const f = fixture();
  assert.throws(() => openSynthetic({...f.openArgs(),token:f.token('backup-extraction')}), /AUTHORIZATION/);
  assert.throws(() => sealSynthetic({...f.sealArgs(),token:f.token('master-recovery')}), /AUTHORIZATION/);
});
test('purpose claims signed by wrong authority are rejected', () => {
  const f = fixture();
  assert.throws(() => openSynthetic({...f.openArgs(),token:f.token('master-recovery',{},f.backup)}), /SIGNATURE/);
});
test('separate authorization credentials are mandatory', () => {
  const f = fixture();
  f.policy.authorities['master-recovery'] = f.policy.authorities['backup-extraction'];
  assert.throws(() => openSynthetic(f.openArgs()), /SEPARATE_AUTHORIZATION/);
});
test('reject expired, future, wrong-resource and long-lived consent', () => {
  const f = fixture();
  for (const changes of [{expiresAt:f.now},{notBefore:f.now+1},{archiveId:'different'},
    {expiresAt:f.now+7200},{policyId:'different'}]) {
    assert.throws(() => openSynthetic({...f.openArgs(),token:f.token('master-recovery',changes)}), /AUTHORIZATION/);
  }
});
test('successful consent cannot be replayed; failed attempt allows safe retry', () => {
  const f = fixture(), a = f.openArgs();
  assert.throws(() => openSynthetic({...a,confirmed:false}), /CONSENT/);
  assert.deepEqual(openSynthetic(a), f.sealArgs().payload);
  assert.throws(() => openSynthetic(a), /AUTHORIZATION/);
});
test('revoked signer and recipient block recovery', () => {
  for (const role of ['signer','recipient']) {
    const f = fixture(); f.policy.revoked.push(f.policy.keys.find(k=>k.role===role).id);
    assert.throws(() => openSynthetic(f.openArgs()), /UNTRUSTED_KEY/);
  }
});
test('revoked authorization authority and expired offline policy fail closed', () => {
  const f = fixture();
  f.policy.revoked.push(keyId(f.recovery.publicKey));
  assert.throws(() => openSynthetic(f.openArgs()), /SEPARATE_AUTHORIZATION/);
  f.policy.revoked = []; f.policy.expiresAt = f.now;
  assert.throws(() => openSynthetic(f.openArgs()), /TRUST_POLICY/);
});
test('rotation permits trusted retired reader keys but prohibits new writes', () => {
  const f = fixture();
  f.policy.keys.forEach(k=>k.state='retired');
  assert.deepEqual(openSynthetic(f.openArgs()), f.sealArgs().payload);
  assert.throws(() => sealSynthetic(f.sealArgs()), /UNTRUSTED_KEY/);
});
test('wrong private key and unpinned signer fail closed', () => {
  const f = fixture();
  assert.throws(() => openSynthetic({...f.openArgs(),recipientPrivateKey:generateKeys('ml-kem-768').privateKey}), /WRONG_RECIPIENT/);
  f.policy.keys = f.policy.keys.filter(k=>k.role!=='signer');
  assert.throws(() => openSynthetic(f.openArgs()), /UNTRUSTED_KEY/);
});
test('SHA-256 historical digest stays byte-compatible', () => {
  assert.equal(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('checkpoint signs original SHA-256 commitment with pinned chain and height', () => {
  const f = fixture(), expected={chainId:'synthetic-chain',height:4,historicalSha256:sha256('abc')};
  const c = signCheckpoint(expected,f.signer.privateKey,f.policy,f.now);
  assert.equal(verifyCheckpoint(c,f.policy,f.now,expected),true);
  assert.throws(()=>verifyCheckpoint(c,f.policy,f.now,{...expected,height:5}), /CHECKPOINT_PIN/);
  assert.throws(()=>signCheckpoint({...expected,height:3},f.signer.privateKey,f.policy,f.now), /CHECKPOINT/);
  c.algorithm='Ed25519';
  assert.throws(()=>verifyCheckpoint(c,f.policy,f.now,expected), /DOWNGRADE/);
});
test('checkpoint and consent domain separation prevents signature substitution', () => {
  const f = fixture(), expected={chainId:'synthetic-chain',height:4,historicalSha256:sha256('abc')};
  const c=signCheckpoint(expected,f.signer.privateKey,f.policy,f.now);
  const {signature,...body}=c;
  c.signature=issueConsent(body,f.signer.privateKey).signature;
  assert.notEqual(c.signature,signature);
  assert.throws(()=>verifyCheckpoint(c,f.policy,f.now,expected), /SIGNATURE/);
});
test('key rotation migration creates a copy and preserves historical commitments', () => {
  const f=fixture(), next=generateKeys('ml-kem-768'), source=f.raw;
  f.policy.keys.push(f.entry(next.publicKey,'recipient'));
  f.policy.keys.find(k=>k.id===keyId(f.recipient.publicKey)).state='retired';
  const out=migrateSynthetic({sourceRaw:source,recipientPrivateKey:f.recipient.privateKey,
    targetRecipientId:keyId(next.publicKey),signerPrivateKey:f.signer.privateKey,policy:f.policy,
    recoveryToken:f.token('master-recovery'),backupToken:f.token('backup-extraction'),
    confirmed:true,used:f.used,now:f.now});
  assert.equal(f.raw,source); assert.notEqual(out.targetRaw,source);
  assert.equal(verifyMigration(source,out.targetRaw,out.receipt,f.policy,f.now),true);
  assert.equal(JSON.parse(out.targetRaw).header.historicalSha256,JSON.parse(source).header.historicalSha256);
  assert.deepEqual(openSynthetic({...f.openArgs(),raw:out.targetRaw,recipientPrivateKey:next.privateKey}),f.sealArgs().payload);
  assert.throws(()=>verifyMigration(source,out.targetRaw,{...out.receipt,sourceSha256:sha256('wrong')},f.policy,f.now), /MIGRATION/);
});
test('migration rejects missing second authorization without consuming first', () => {
  const f=fixture(), r=f.token('master-recovery');
  assert.throws(()=>migrateSynthetic({sourceRaw:f.raw,recipientPrivateKey:f.recipient.privateKey,
    targetRecipientId:keyId(f.recipient.publicKey),signerPrivateKey:f.signer.privateKey,policy:f.policy,
    recoveryToken:r,backupToken:r,confirmed:true,used:f.used,now:f.now}));
  assert.equal(f.used.has(r.claims.nonce),false);
});
test('PKCS8/SPKI serialization interoperates across a clean offline Node process', () => {
  const f=fixture();
  const input={raw:f.raw,privatePem:f.recipient.privateKey.export({format:'pem',type:'pkcs8'}),
    policy:f.policy,token:f.token('master-recovery'),now:f.now};
  const moduleUrl=new URL('../crypto.mjs',import.meta.url).href;
  const code=`import {readFileSync} from 'node:fs';import {createPrivateKey} from 'node:crypto';
    import net from 'node:net';import tls from 'node:tls';import http from 'node:http';import https from 'node:https';
    const deny=()=>{throw Error('Network prohibited')};globalThis.fetch=deny;
    net.connect=deny;net.createConnection=deny;tls.connect=deny;http.request=deny;https.request=deny;
    const {openSynthetic}=await import(${JSON.stringify(moduleUrl)});
    const d=JSON.parse(readFileSync(0,'utf8'));
    const p=openSynthetic({raw:d.raw,recipientPrivateKey:createPrivateKey(d.privatePem),
      policy:d.policy,token:d.token,now:d.now,confirmed:true,used:new Set()});
    process.stdout.write(JSON.stringify({synthetic:p.synthetic,textMatches:p.text==='Synthetic offline archive — not user data.'}));`;
  const out=spawnSync(process.execPath,['--input-type=module','-e',code],{input:JSON.stringify(input),encoding:'utf8',timeout:15000});
  assert.equal(out.status,0,out.stderr);
  assert.deepEqual(JSON.parse(out.stdout),{synthetic:true,textMatches:true});
  const k=createPrivateKey(f.signer.privateKey.export({type:'pkcs8',format:'pem'}));
  const pub=createPublicKey(f.signer.publicKey.export({type:'spki',format:'pem'}));
  assert.equal(verify(null,Buffer.from('synthetic interop'),pub,sign(null,Buffer.from('synthetic interop'),k)),true);
});
test('evaluate FIPS 205 SLH-DSA native signing and tamper rejection', () => {
  const k=generateKeys('slh-dsa-sha2-128f'), msg=Buffer.from('Phoenix Quantum Ward\\0SLH evaluation\\0synthetic');
  const signature=sign(null,msg,k.privateKey);
  assert.equal(verify(null,msg,k.publicKey,signature),true);
  assert.equal(verify(null,Buffer.from('changed'),k.publicKey,signature),false);
  assert.equal(signature.length,17088);
});
test('unsupported algorithms do not fall back to classical crypto', () => {
  assert.throws(()=>generateKeys('ed25519'), /UNSUPPORTED_ALGORITHM/);
});
test('AEAD rejects a corrupted tag even if package signer re-signs it', () => {
  const f=fixture(), e=JSON.parse(f.raw);
  const bad=Buffer.from(e.tag,'base64');bad[0]^=1;e.tag=bad.toString('base64');
  const {signature,...body}=e;
  e.signature=sign(null,Buffer.concat([Buffer.from('Phoenix Quantum Ward\0envelope\0v1\0'),
    Buffer.from(canonical(body))]),f.signer.privateKey).toString('base64');
  assert.throws(()=>openSynthetic({...f.openArgs(),raw:canonical(e)}), /DECRYPTION/);
});
test('envelopes cannot cross a different trust-policy identity', () => {
  const f=fixture();
  f.policy.id='another-policy';
  assert.throws(()=>openSynthetic(f.openArgs()), /TRUST_POLICY/);
});
test('signed package creation time must respect trusted key activation', () => {
  const f=fixture();
  f.policy.keys.find(k=>k.role==='signer').notBefore=f.now+1;
  assert.throws(()=>openSynthetic(f.openArgs()), /UNTRUSTED_KEY/);
});
