"""Local-only, opt-in, read-only recovery archive verification activity."""
import os
from temporalio import activity
from temporalio.exceptions import ApplicationError
from recovery_evidence import RecoveryEvidenceError, verify_recovery_archive

@activity.defn
def verify_local_recovery_evidence() -> dict:
    # No path can arrive through Workflow input; only local worker configuration.
    path = os.environ.get("FORTRESS_RECOVERY_ARCHIVE")
    if not path:
        raise ApplicationError("local recovery archive is not configured", type="RecoveryNotConfigured", non_retryable=True)
    try:
        return verify_recovery_archive(path)
    except (RecoveryEvidenceError, OSError, ValueError):
        raise ApplicationError("recovery archive rejected", type="RecoveryEvidenceRejected", non_retryable=True) from None
