# Secret Scanning

**Status:** Mandatory CI gate  
**Applies to:** All Lost Legacies Live repositories  
**Related policy:** [Secret Management Policy](../../../../artifacts/docs/security/secret-management-policy.md) (project artifacts) and repository root principles

## What is in place

1. **CI secret scan (Gitleaks)**  
   Workflow: `.github/workflows/secret-scan.yml`  
   Runs on every push to `main` / `integration/**` and on every pull request targeting `main`.  
   Uses full git history (`fetch-depth: 0`). Failures block the job.

2. **Custom rules** (`.gitleaks.toml`)  
   Extends default Gitleaks rules with patterns for:
   - Solana / base58 private-key material
   - BIP39 seed / recovery phrases
   - Mint, upgrade, and freeze authority assignments

3. **Optional local pre-commit**  
   `.pre-commit-config.yaml` — install with `pre-commit install` so secrets are caught before they are committed.

## GitHub native features (enable in UI)

Public repositories already receive GitHub secret scanning. Complete the gate by enabling **Push protection**:

1. Open the repository → **Settings** → **Code security and analysis** (or **Code security**).
2. Enable **Secret scanning** if not already on.
3. Enable **Push protection** so commits containing known secret patterns are rejected at push time.
4. Optionally enable **Validity checks** where available.

Push protection is the strongest prevention layer; the Gitleaks workflow is the continuous verification layer.

## Response when a secret is found

1. Treat the credential as compromised.
2. Rotate or revoke it immediately (never reuse).
3. Remove it from git history if it was committed (e.g. `git filter-repo` or BFG) and force-push only after coordination.
4. Resolve the corresponding GitHub secret scanning alert with resolution `revoked` (or `false_positive` / `used_in_tests` when appropriate).
5. Never paste the live secret into AI chats, issues, or documentation.

## Non-goals

- This workflow does not store or transmit live secrets.
- It does not replace hardware-wallet or secrets-manager controls for production authorities.
- It does not authorize financial or on-chain actions.
