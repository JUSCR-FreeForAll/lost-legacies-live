# Phoenix Fortress × Temporal (staging integration)

This branch adds a Python worker and deterministic read-only health workflow to the existing interoperability adapter. No recovery, extraction, commit, pause/resume, or blockchain mutation is implemented. A reported READY response is not proof of integrity, freshness, or authorization; independent ledger verification remains a prerequisite.

## Local development

Use Python 3.11+ in an isolated environment. From phoenix-fortress:

    python -m pip install -r requirements-temporal.txt
    python -m unittest -v test_interop test_temporal_health
    temporal server start-dev

In a separate terminal set FORTRESS_HEALTH_URL to the actual running Fortress health endpoint (HTTPS or loopback HTTP), then:

    python temporal_worker.py worker

In another terminal:

    python temporal_worker.py check

The worker reads FORTRESS_HEALTH_TOKEN, FORTRESS_MIN_CHAIN_HEIGHT, and FORTRESS_EXPECTED_TIP_HASH optionally from its environment. Never pass secrets into workflow inputs or commit them. HTTP redirects are blocked. Health requests retry transient errors up to three attempts; invalid responses are non-retryable. No health check grants write authority.

## Existing Temporal Cloud namespace

Set TEMPORAL_ADDRESS (namespace endpoint with port), TEMPORAL_NAMESPACE, and TEMPORAL_API_KEY via the deployment secret store for both worker and submitting client. Remote connections require TLS and an API key; use a scoped key for a staging namespace. The worker must reach the Fortress endpoint from its network. Task queue: phoenix-fortress-health-v1. Do not expose a worker directly to the internet.

## Verification gates

- Unit tests and local Temporal server integration run.
- Confirm actual Fortress health endpoint, freshness, authentication, and signed checkpoint contract.
- Verify real engine and SQLite/JSONL consistency independently; test restart and replay.
- Any backup extraction or recovery requires separate authorization, idempotency, and independent audit. Universal Pause needs an authoritative guard at each mutation boundary before enabling writes.
- No automatic deploy or production change.

## Deploying the health worker

Build from the `phoenix-fortress` directory with
`docker build -f Dockerfile.worker -t phoenix-fortress-worker .`.
Run the image as a continuously running service with the Temporal and Fortress
environment variables above injected by the host. Configure automatic restart.
The container needs outbound access to Temporal and to Fortress health.
Use a separate worker deployment and queue or namespace for staging and production.

Before releasing the Vercel portal, run `check` as a one-off command using the
same worker image and the matching Temporal namespace. Confirm a worker completes
the workflow and reports `REPORTED_READY` with the expected checkpoint evidence.
Verify ledger integrity separately against the running Fortress service.

### Vercel Daemons

Deploy from the repository root to use the root `vercel.json`. It serves
`apps/phoenix-mobile` and starts one `fortress-health` daemon in `iad1` when
the deployment goes to production. Preview builds do not start a daemon.
Configure `TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_API_KEY`, and
`FORTRESS_HEALTH_URL` as production environment variables before activation.
Store the API key and optional `FORTRESS_HEALTH_TOKEN` as secrets.
Use the real Fortress HTTPS endpoint and configure its expected checkpoint.
