# Provider, signature and release boundaries

## Replit and Vercel

Observed hybrid TLS concerns client-to-edge key establishment only. It does
not establish post-quantum certificate authentication, internal transport,
storage encryption, authorization, ledger truth or recovery readiness.
Record timestamp, host, SNI, certificate validation, client/provider version,
offered profile and negotiated group for each probe. A browser dashboard
cannot inspect its own TLS group through ordinary JavaScript.

Vercel says its network supports post-quantum TLS:
https://vercel.com/changelog/post-quantum-crypto .
The sampled `vercel.com` handshake does not verify a Phoenix preview. No
authorized Vercel project, protected preview URL or preview credentials have
been supplied. No preview or production deployment was created; no protection
was bypassed.

The existing Vite app can be static-hosted with its workspace dependencies,
build-time PORT/BASE_PATH, HTTPS, SPA fallback, public asset caching and service
worker delivery. The readiness route bundles static evidence and works offline.
The Node-only crypto harness is NOT bundled into browser JavaScript or served
as an unauthenticated serverless key/recovery API. Vercel runtime capability
and this app's actual preview routing still need testing; a runtime version
label alone does not prove native PQ availability. Real privileged filesystem
recovery belongs in the independently authorized local runtime, not implicitly
in a browser or edge function.

## GitHub provenance

Repository access, successful Actions status, TLS, commit signatures and build
attestations are different evidence. None substitutes for another.

The portfolio repository and this mobile checkout have different roots and
histories. Do not overwrite remote code, force-push or merge unrelated histories.
An additive draft PR can carry the independent tools/docs against the existing
integration boundary. The mobile page remains local until its source mapping
into the portfolio is separately approved. Existing unrelated work is preserved.

The candidate workflow pins action commits resolved from GitHub, uses no
application secrets, executes dependency-free synthetic tests, captures test
output and source hashes, and does not publish. Its attestation job is
manual-only and restricted to integration branches; it requests OIDC/attestation
permissions separately from normal tests. It attests a readiness manifest,
NOT an entire deployed app. No attestation is verified until the actual
workflow executes and the exact downloaded subject is checked against the
repository/workflow/commit identity. Hashes and npm integrity alone are not
provenance; action pinning does not verify all runtime/runner supply chains.

Reference:
https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations .
Offline validation must bundle the attestation verification material; ordinary
recovery must not require contacting GitHub or checking an online CI badge.

## Solana Ed25519 / Token-2022

Solana transaction signatures use Ed25519:
https://solana.com/docs/core/transactions .
Ed25519 is classical elliptic-curve cryptography, not post-quantum secure.
Publicly exposed signing keys/authorities have long-term signature-forgery
risk under a sufficiently capable quantum computer. Hybrid HTTPS does not
change the on-chain signature verification rules.

Token-2022 is a token program/extension system, not a replacement for the
network's transaction signatures. Account/mint/freeze/delegate authorities,
multisig policy, confidential-transfer proof systems and any authority-changing
extensions require separate inventory; do not assume extensions or classical
multisig provide post-quantum security. No wallet/program inventory or
confidential-transfer implementation is present locally, so specific live
account protection cannot be assessed.

No RPC calls, wallet connections, signatures, authority changes, token
issuance, financial transactions or program deployments are performed.
Offline dashboard use and the recovery candidate have no Solana dependency.

## Production release blockers

1. Retrieve the original runtime, archive formats, compatibility fixtures and
   canonical commitment specification.
2. Independent protocol/security review and vetted second-implementation
   vectors; review native runtime/provider support and side-channel posture.
3. Authenticated trust provisioning, offline key custody, durable replay
   state, subject/resource isolation and actual separate authorization.
4. Legacy archive readability and independently verified real restore tests.
5. Real preview/build provenance verification and all provider transport hops
   that can actually be observed.

Until those gates pass, leave real backup/recovery HTTP gates denied.
