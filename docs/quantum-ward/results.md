# Recorded Quantum Ward verification

Recorded 2026-12-05 in the Replit workspace. Synthetic inputs only.
These results are local observations, not a production security certification.
The native provider reported `crypto.getFips() === 0`; this was NOT a FIPS-mode
or FIPS-module-validation test.

## Executed checks

| Command / scope | Actual outcome |
| --- | --- |
| `node --test --test-reporter=spec tools/quantum-ward/test/*.test.mjs` | 40 passed; 0 failed/skipped/cancelled; final duration 952.819669 ms |
| Mobile + API targeted `pnpm ... run typecheck` | Both passed |
| `PORT=18886 BASE_PATH=/ pnpm --filter @workspace/phoenix-fortress run build` | Passed; Vite 7.3.7; 1,827 modules transformed |
| `node scripts/src/test-quantum-ward.mjs` | Four viewport groups passed: 320, 390, 430, 1280 × 844 |
| `node scripts/src/test-fortress.mjs` | All 14 emitted PASS checks; six-route navigation, consent/refusal/cancel, hashing, status failure/retry/offline, install help, preferences and zero automated Axe findings |
| `node scripts/src/test-fortress-pwa.mjs` | Five PASS checks, including production worker, public-only caching, original offline flows and Quantum Ward cold offline deep link/filter |
| `pnpm run typecheck` (whole workspace) | FAILED in existing, unchanged film artifact: missing DOM globals/HTMLAudioElement members and related implicit-any errors |
| Certificate-validated TLS probes | Replit/custom app and vercel.com: X25519MLKEM768; github.com: classical default, hybrid-only rejected |

The mobile build emitted an existing tooltip sourcemap-location warning but
exited successfully. The unrelated film typecheck failure was not hidden or
fixed by changing film code.

The new dashboard test exercises all 11 evidence cards, five status filters,
44px controls, Overview/Settings entry links, no horizontal overflow, no
browser errors or POST requests, offline status, and automated WCAG-tagged
Axe scans at all four widths. Screenshot inspection also covered 390 × 844.
These are Chromium checks, not physical-device install, WebKit, manual keyboard
audit or VoiceOver/TalkBack certification.

## Cryptographic test coverage

40 individually named Node tests cover:

- Native ML-KEM / HKDF-SHA256 / AES-256-GCM / ML-DSA round trip.
- Fresh ciphertext/encapsulation/salt/nonces on repeated creation.
- Ciphertext, tag, signature and authenticated-header modification.
- AEAD tag failure even after an authorized signer re-signs a corrupted tag.
- Unsupported versions/suites and non-synthetic envelope rejection.
- Duplicate/noncanonical JSON, malformed fields, invalid base64, excessive
  size, unknown fields and dangerous object keys.
- Explicit confirmation; separate backup/master-recovery keys and token
  purposes; wrong issuer/resource/policy; expiry/future/long-lived tokens;
  successful-token replay and retry after a non-consuming failure.
- Revoked/expired trust, signer/recipient revocation, key retirement, wrong
  private key, unknown signer, key activation and cross-policy rejection.
- SHA-256 `abc` compatibility; pinned chain/height/commitment checkpoints;
  checkpoint/consent domain separation.
- Copy-only rotation migration, preserved historical commitment, signed
  source/target receipts and required dual authorization.
- PKCS8/SPKI serialization and fresh-process restore with network entry
  points blocked. This is same-provider encoding interoperability, NOT an
  independent cryptographic implementation.
- Native FIPS 205 SLH-DSA signing/verification/tamper rejection and expected
  17,088-byte signature; no classical fallback.

Initial execution caught Node's 1,024-byte HKDF-info limit: 8 tests passed
and 29 failed because a full KEM-bearing header exceeded that limit. The KDF
now uses a purpose-separated SHA-256 header digest while AEAD still
authenticates the full header. Subsequent 38-test and final expanded 40-test
runs passed. Initial failure output and final output are retained separately
under ignored generated test artifacts.

## Source binding for the final 40-test run

SHA-256:

```text
6e82cb01f11556a4478402d50c1a47eceb3e4ec48304b7a7116729973d404a95  tools/quantum-ward/crypto.mjs
ba3c909520d57bddb8624660d198360d21b29fea04d83428f26ecac85a7b0b34  tools/quantum-ward/test/crypto.test.mjs
513a90f0f5355a78e6c9795eb56e12effb59cabdda3ac22fd73e0004e283a498  tools/quantum-ward/test/helpers.mjs
```

## Not verified / intentionally disabled

Original legacy-archive readability; real backup or restore; actual chain
verification; production identity/key custody; durable replay across process
restarts; authenticated trust-snapshot distribution; independent backend/ACVP
vectors; FIPS module validation; all TLS hops; a Phoenix Vercel preview;
physical phones; live wallet/program security; deployed version of this new
dashboard. No production deployment, real key rotation, real data migration,
wallet interaction or financial transaction occurred.

CI definitions and repository access are not CI execution evidence. GitHub
run/PR links and final outcomes must be reported separately when actually
created/observed. No app-specific artifact attestation was verified locally.
