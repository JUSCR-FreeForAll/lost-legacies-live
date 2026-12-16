# Phoenix Fortress × Temporal — read-only recovery evidence

**Local development only.** This verifies a recovery ZIP and its SHA-256 manifest. It never extracts, restores, deploys, signs, transfers assets, or authorizes recovery. It does not replace Phoenix Fortress's independent ledger verification.

Source: Google Takeout technical recovery ZIP with RECOVERY_MANIFEST.json records (path, source, sha256, bytes).
Reference: https://docs.google.com/document/d/1RXss2bWiMod8NFpU852g4d703cOSCr99wLtI7NJrzhI/edit

## Offline validation

From phoenix-fortress:
- python -m unittest -v test_recovery_evidence
- Set FORTRESS_TEST_RECOVERY_ARCHIVE to a local evidence ZIP to run the additional real-archive regression test.
- Tests use only the Python standard library.

The result indicates internal archive consistency, not source authenticity or recovery authorization. README.txt is informational and not counted as a verified artifact.

## Local Temporal smoke (requires SDK and CLI)

1. Install requirements-temporal.txt into an isolated Python environment.
2. Start a local Temporal dev server (temporal server start-dev).
3. Set FORTRESS_RECOVERY_ARCHIVE to an explicit local recovery ZIP path and start temporal_worker.py worker.
4. With the same loopback server and archive setting, invoke temporal_worker.py verify-recovery.

No filesystem paths are accepted as Workflow arguments. Recovery Workflow/Activity registration occurs only for a loopback Temporal endpoint and an explicitly configured local archive. No registration occurs on remote Cloud workers. No secrets, wallets, or keys should be passed into workflow history.

## Open gates

- Temporal SDK/CLI end-to-end worker tests were not run in the reconstruction environment.
- The actual Fortress ledger, freshness and signed checkpoints are not verified.
- Steward Transfer Hook still requires Rust/Anchor build and local-validator tests; a placeholder program ID blocks deployment.
- No production deployment, transaction, backup extraction, or authorized recovery has been performed.
