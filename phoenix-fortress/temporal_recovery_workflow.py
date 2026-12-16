"""Deterministic read-only recovery-evidence workflow."""
from datetime import timedelta
from temporalio import workflow
from temporalio.common import RetryPolicy

with workflow.unsafe.imports_passed_through():
    from temporal_recovery import verify_local_recovery_evidence

@workflow.defn
class PhoenixRecoveryEvidence:
    @workflow.run
    async def run(self) -> dict:
        return await workflow.execute_activity(
            verify_local_recovery_evidence,
            start_to_close_timeout=timedelta(minutes=2),
            schedule_to_close_timeout=timedelta(minutes=3),
            retry_policy=RetryPolicy(maximum_attempts=1),
        )
