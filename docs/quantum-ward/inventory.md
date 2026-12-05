# Phoenix Quantum Ward: initial evidence inventory

Assessment started 2026-12-05. This is an implementation-readiness assessment,
not a claim of universal quantum resistance or a FIPS-validated product.

## Source boundaries

The local React/Express checkout began at
`0fc79144e5bdac125e0d6eb32cdfde3d4f55d01c`. Its only existing cryptographic
application operation was browser Web Crypto SHA-256 file hashing. No backup
archive reader/writer, historical chain engine, identity provider, passkey
implementation, key store, checkpoint signer, or runtime adapter was present.
The API explicitly denies backup and recovery. Browser persistence contains
only display preferences and public PWA assets.

Authorized GitHub inspection separately found the portfolio repository
`JUSCR-FreeForAll/lost-legacies-live`, integration branch
`integration/phoenix-fortress`, at
`4d822181003ca07de821c06af4c99216d807cc25`. It has a different history/layout.
Its `phoenix-fortress/interop.py` validates READY, minimum height, 64-hex tip,
service identity and ledger synchronization. It is a read-only adapter, NOT
the missing engine. Identity contracts are explicitly proposals. The branch's
Fortress workflow refers to requirements, tests and a Dockerfile absent from
the inspected tree. Successful main-branch runs do not certify that branch.

## Cryptographic inventory

| Area | Existing evidence | Boundary / missing evidence |
| --- | --- | --- |
| Historical digest | Web Crypto SHA-256; optional user-provided comparison | No authenticity proof; no chain implementation to migrate |
| Checkpoints | None locally; remote adapter accepts a 64-hex tip | No trusted signed checkpoint or key lifecycle |
| Backups | No existing archive format or reader found | Cannot assert legacy compatibility without fixtures/specification |
| Recovery | Server denies every valid request with 403 | No master credential, authenticated runtime or verified restore |
| Identity/signatures | No implemented local identity/signature system | Remote identity document is a proposal |
| Keys | No application encryption/signing keys found | No rotation, revocation, escrow, HSM or provisioning integration |
| Browser storage | Non-sensitive preferences; public shell cache | No key material is to be added |
| Transport | Browser-to-origin HTTPS, same-origin `/api` | Browser cannot inspect the negotiated TLS group; edge-to-origin unobserved |
| Solana | No wallet or Token-2022 implementation found locally | Assess signature risk separately; no chain operation authorized |

## Maintained implementation choice

The installed Node 24.22.3 / OpenSSL 3.5.9 supports native `ml-kem-768`,
`ml-dsa-65`, and `slh-dsa-sha2-128f`. Native key generation and ML-KEM/ML-DSA
round trips were observed before implementation. Use Node/OpenSSL rather than
implementing primitives ourselves. These APIs/runtime must be capability
checked offline; no fallback to classical algorithms is permitted.

The researched `@noble/post-quantum` 0.7.1 explicitly states it has NOT been
independently audited and does not claim constant-time JavaScript execution.
It is not installed or silently presented as an audited backend. Native
OpenSSL algorithm availability is also NOT proof of FIPS module validation.

## Transport observations, not guarantees

Certificate-validated TLS 1.3 probes used Node/OpenSSL above at approximately
2026-12-05T03:04:06Z. Default and hybrid-only profiles were tested:

| Host | Default negotiated group | Hybrid-only outcome |
| --- | --- | --- |
| lostlegacieslive.com | X25519MLKEM768 | Negotiated X25519MLKEM768 |
| phoenix-fortress.replit.app | X25519MLKEM768 | Negotiated X25519MLKEM768 |
| vercel.com | X25519MLKEM768 | Negotiated X25519MLKEM768 |
| github.com | X25519 | TLS handshake rejected |

These observations apply only to these connections, client capabilities,
hosts, times and network path. Vercel's marketing site is NOT a project
preview deployment. No Replit/Vercel internal, upstream, database, webhook,
or GitHub API TLS path was observed. Classical certificate authentication
can coexist with hybrid key establishment. TLS success never grants recovery.

Replit documentation search returned no relevant hybrid-TLS specification.
A public statement was discoverable through search but not fetched/verified
as a technical specification. Vercel's published claim is independently
classified as reported; it is not substituted for per-host observations.

## Sources

- https://csrc.nist.gov/pubs/fips/203/final
- https://csrc.nist.gov/pubs/fips/204/final
- https://csrc.nist.gov/pubs/fips/205/final
- https://nodejs.org/api/crypto.html
- https://raw.githubusercontent.com/paulmillr/noble-post-quantum/main/README.md
- https://vercel.com/changelog/post-quantum-crypto
- https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations
- https://solana.com/docs/core/transactions
