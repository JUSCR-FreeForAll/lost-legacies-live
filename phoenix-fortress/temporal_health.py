"""Read-only Fortress health activity. Never performs recovery or writes."""
import os
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.error import HTTPError, URLError

from temporalio import activity
from temporalio.exceptions import ApplicationError
from interop import parse, validate_health


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@activity.defn
def fortress_health() -> dict:
    try:
        url = os.environ["FORTRESS_HEALTH_URL"]
        endpoint = urlsplit(url)
        if (not endpoint.hostname or endpoint.username or endpoint.password
                or endpoint.query or endpoint.fragment
                or not (endpoint.scheme == "https" or
                        (endpoint.scheme == "http" and endpoint.hostname in
                         ("localhost", "127.0.0.1", "::1")))):
            raise ValueError("unsafe endpoint")
        minimum = int(os.environ.get("FORTRESS_MIN_CHAIN_HEIGHT", "0"))
        expected = os.environ.get("FORTRESS_EXPECTED_TIP_HASH", "")
        if minimum < 0:
            raise ValueError("invalid minimum")
        headers = {"Accept": "application/json"}
        token = os.environ.get("FORTRESS_HEALTH_TOKEN")
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(url, headers=headers, method="GET")
        with build_opener(NoRedirect()).open(req, timeout=10) as response:
            if response.status != 200:
                raise ValueError("unexpected response status")
            raw = response.read(65537)
        if len(raw) > 65536:
            raise ValueError("response too large")
        data = validate_health(parse(raw.decode("utf-8")), minimum, expected)
        return {"status": "REPORTED_READY", "chain_height": data["chain_height"],
                "tip_hash": data["tip_hash"], "checkpoint_configured": bool(expected),
                "authorization_granted": False}
    except HTTPError as exc:
        raise ApplicationError("Fortress HTTP request failed",
                               type="FortressUnavailable",
                               non_retryable=exc.code < 500 and exc.code != 429) from None
    except (URLError, TimeoutError, OSError):
        raise ApplicationError("Fortress endpoint unavailable",
                               type="FortressUnavailable") from None
    except (KeyError, ValueError, TypeError):
        raise ApplicationError("Fortress health contract rejected",
                               type="FortressContractRejected", non_retryable=True) from None
