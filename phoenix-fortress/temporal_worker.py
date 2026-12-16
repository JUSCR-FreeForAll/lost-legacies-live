"""Run a dedicated health-only worker or submit a single health workflow."""
import argparse
import asyncio
import os
import uuid
from concurrent.futures import ThreadPoolExecutor
from temporalio.client import Client
from temporalio.worker import Worker

from temporal_health import fortress_health
from temporal_workflow import PhoenixFortressHealth
from temporal_recovery import verify_local_recovery_evidence
from temporal_recovery_workflow import PhoenixRecoveryEvidence

QUEUE = "phoenix-fortress-health-v1"


async def main(mode: str):
    address = os.environ.get("TEMPORAL_ADDRESS", "localhost:7233")
    namespace = os.environ.get("TEMPORAL_NAMESPACE", "default")
    key = os.environ.get("TEMPORAL_API_KEY")
    local = address in ("localhost:7233", "127.0.0.1:7233", "[::1]:7233")
    if not local and (not key or namespace == "default"):
        raise RuntimeError("Remote Temporal requires an API key and explicit namespace")
    if key and local:
        raise RuntimeError("Do not send Cloud credentials to a local endpoint")
    if mode == "verify-recovery" and (not local or not os.environ.get("FORTRESS_RECOVERY_ARCHIVE")):
        raise RuntimeError("Recovery verification requires local Temporal and explicit archive config")
    client = await Client.connect(address, namespace=namespace,
                                  tls=not local, api_key=key)
    if mode in ("check", "verify-recovery"):
        wf = PhoenixFortressHealth.run if mode == "check" else PhoenixRecoveryEvidence.run
        result = await client.execute_workflow(wf, id=f"phoenix-{mode}-{uuid.uuid4()}", task_queue=QUEUE)
        print(result)
    else:
        # Recovery verification is deliberately NOT registered on remote workers.
        allow_recovery = local and bool(os.environ.get("FORTRESS_RECOVERY_ARCHIVE"))
        workflows = [PhoenixFortressHealth]
        activities = [fortress_health]
        if allow_recovery:
            workflows.append(PhoenixRecoveryEvidence)
            activities.append(verify_local_recovery_evidence)
        with ThreadPoolExecutor(max_workers=4) as executor:
            await Worker(client, task_queue=QUEUE, workflows=workflows,
                         activities=activities, activity_executor=executor).run()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["worker", "check", "verify-recovery"])
    asyncio.run(main(parser.parse_args().mode))
