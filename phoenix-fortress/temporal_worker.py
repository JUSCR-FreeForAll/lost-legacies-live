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
    client = await Client.connect(address, namespace=namespace,
                                  tls=not local, api_key=key)
    if mode == "check":
        result = await client.execute_workflow(
            PhoenixFortressHealth.run, id=f"phoenix-health-{uuid.uuid4()}",
            task_queue=QUEUE,
        )
        print(result)
    else:
        with ThreadPoolExecutor(max_workers=4) as executor:
            await Worker(client, task_queue=QUEUE,
                         workflows=[PhoenixFortressHealth],
                         activities=[fortress_health],
                         activity_executor=executor).run()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["worker", "check"])
    asyncio.run(main(parser.parse_args().mode))
