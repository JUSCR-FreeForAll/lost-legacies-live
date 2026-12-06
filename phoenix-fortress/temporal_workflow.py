"""Deterministic health-only workflow; I/O lives in the activity."""
from datetime import timedelta
from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    from temporal_health import fortress_health


@workflow.defn
class PhoenixFortressHealth:
    @workflow.run
    async def run(self) -> dict:
        return await workflow.execute_activity(
            fortress_health,
            start_to_close_timeout=timedelta(seconds=20),
            schedule_to_close_timeout=timedelta(minutes=2),
            retry_policy=RetryPolicy(maximum_attempts=3,
                                     initial_interval=timedelta(seconds=2)),
        )
