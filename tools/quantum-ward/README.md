# Phoenix Quantum Ward — offline readiness harness

**Synthetic-only protocol candidate. Not approved for user recovery material.**
No HTTP endpoint imports this code. `productionRecovery()` always throws.
Original archive readers and authorization infrastructure are absent; their
absence is a release blocker, not an invitation to simulate successful recovery.

## Independent offline use

Use a locally installed Node runtime with native ML-KEM-768, ML-DSA-65 and
SLH-DSA-SHA2-128f support (assessed: Node 24.22.3 / OpenSSL 3.5.9):

```sh
node --test tools/quantum-ward/test/*.test.mjs
```

No npm install, network, Replit, GitHub, Vercel, wallet or Solana is needed to
execute these tests once the source and compatible runtime are available.
Unsupported native primitives fail rather than selecting a classical fallback.
The cross-process test restores a synthetic archive with fetch/net/TLS/HTTP
entry points disabled. This is not an OS-level network sandbox.

The harness intentionally provides no command accepting a user's archive or
private key. Synthetic keys exist only in test-process memory or a child
process's stdin. They are neither printed nor persisted. Runtime KeyObjects
are provider-managed; JavaScript cannot promise deterministic key erasure.

## Candidate envelope v1

Canonical UTF-8 JSON, exact field allowlists, no duplicate keys, integer-only
numbers, bounded depth and size. Unknown versions/suites are rejected.
`syntheticOnly:true` is a mandatory label, not a claim that code can determine
whether arbitrary human-supplied text is truly synthetic.

- KEM: NIST FIPS 203 **ML-KEM-768**.
- KDF: **HKDF-SHA256**, new random 256-bit salt; info is a purpose/version
  domain separator plus SHA-256 of the entire canonical header.
- AEAD: **AES-256-GCM**, fresh 96-bit CSPRNG nonce and independently derived
  256-bit key per encapsulation. Complete header is AAD; 128-bit tag.
- Package/checkpoint/consent/receipt signatures: FIPS 204 **ML-DSA-65**.
  Signed messages have distinct purpose/version/domain prefixes. Suite,
  archive ID, recipient and signer IDs, historical commitment, salt, KEM
  ciphertext and nonce are authenticated.
- FIPS 205 **SLH-DSA-SHA2-128f** is evaluated separately, NOT silently enabled
  as an alternative signature or downgrade path. Observed signature: 17,088
  bytes versus ML-DSA-65's 3,309; evaluate mobile performance/storage before
  selecting it for long-lived or diversity-oriented checkpoints.
- Algorithms being standardized does **not** make this application, runtime
  or protocol FIPS validated, audited, side-channel immune or universally
  quantum resistant.

The approved-suite allowlist has one entry. Crypto agility means explicit
versioned readers/writers and reviewed policies—not algorithm negotiation
controlled by an untrusted package. A future suite requires code and tests;
there is no best-effort or fallback decryption.

## Trust and authorization policy

The harness caller must provide an independently authenticated, locally pinned
trust snapshot. A package never supplies its own trust roots or accepted keys.
This prototype does NOT implement production provisioning or signed snapshot
distribution. A client-uploaded policy must never authorize a server operation.

Policy binds an ID/version, expiry, minimum checkpoint height, explicit
fingerprint-key bindings, roles, activation/expiry, retirement and revocation.
Key IDs are SHA-256 fingerprints of DER SPKI. Create requires active keys;
trusted, unrevoked retired keys can read old packages within their validity.
Revoked/expired/missing keys fail closed, even for historical signatures.
Keep retired decryption keys securely offline until retention/restore testing
permits destruction; deleting them prematurely makes archives unreadable.

Backup extraction and master recovery require **different ML-DSA authority
keys**. Neither may double as a package/checkpoint signing key. Each operation
needs explicit confirmation and a verified, purpose/archive/policy-bound,
short-lived token with a nonce. Tests enforce expiry, revocation, wrong role,
wrong key, wrong resource, purpose substitution and within-process replay.

The replay Set is intentionally only an in-memory harness. A production
executor requires a durable transactional replay/idempotency journal,
authenticated trust distribution, subject/tenant binding and secure key
custody before it can be enabled. Clearing memory must not bypass production
authorization; there is no production executor here.

Offline revocation can only reflect the pinned snapshot. Expired snapshots
fail closed; do not claim fresh global revocation without connectivity.
Pre-provisioned valid local policy, independent credentials and the compatible
runtime permit the synthetic restore with no provider call.

## Historical compatibility and migration

SHA-256 remains unchanged. Checkpoint signatures wrap an externally pinned
chain ID, height and original 64-hex SHA-256 commitment; they do not rehash,
rewrite or validate an unseen ledger.

Migration is an explicitly confirmed copy operation requiring BOTH backup and
recovery authorizations. It reads this candidate's synthetic v1 format, emits
a newly encrypted v1 package for the active recipient, preserves the historical
commitment and produces a domain-separated signed receipt binding exact
source/target archive hashes. It never writes/deletes the original.

**No authentic legacy format or archive fixture was supplied.** Unknown legacy
bytes are rejected untouched; no fake reader, implicit rewrite or assertion
of compatibility is provided. Existing browser SHA-256 verification remains
unchanged. Original-format interoperability and real offline restores remain
blocked pending the engine, format specification, synthetic legacy fixtures
and independent review.

## Evidence scope

Tests exercise the protocol candidate and native provider, not a complete
protection system. PKCS8/SPKI cross-process interoperability uses the same
OpenSSL backend; it is NOT independent-implementation/ACVP interoperability.
OpenSSL CLI 3.0.13 available in this environment cannot provide a second
native PQ implementation. NIST vectors and a second vetted backend remain
release gates.

See `docs/quantum-ward/` for the inventory, provider limitations and recorded
results. Nothing here rotates real keys, migrates private data, sends messages,
uses location, changes live programs or initiates a financial transaction.
