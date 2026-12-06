import json
import os
import unittest
from unittest.mock import patch, MagicMock
from temporalio.exceptions import ApplicationError
from temporal_health import fortress_health

GOOD = dict(status="READY", service="phoenix-fortress",
            chain_height=2, tip_hash="a"*64, ledger_sync=True)

class HealthActivityTests(unittest.TestCase):
    def call(self, data, **settings):
        response = MagicMock()
        response.status = 200
        response.read.return_value = json.dumps(data).encode()
        opener = MagicMock()
        opener.open.return_value.__enter__.return_value = response
        with patch.dict(os.environ, {"FORTRESS_HEALTH_URL":
                        "http://127.0.0.1:8080/health", **settings}, clear=True):
            with patch("temporal_health.build_opener", return_value=opener):
                result = fortress_health()
                self.assertEqual(opener.open.call_args.args[0].get_method(), "GET")
                return result

    def test_ready_is_not_authorization(self):
        result = self.call(GOOD)
        self.assertEqual(result["status"], "REPORTED_READY")
        self.assertFalse(result["authorization_granted"])

    def test_bad_health_and_checkpoint_fail_closed(self):
        for data, settings in [(dict(GOOD, status="DEGRADED"), {}),
                               (dict(GOOD, ledger_sync=False), {}),
                               (GOOD, {"FORTRESS_EXPECTED_TIP_HASH": "b"*64})]:
            with self.subTest(data=data, settings=settings):
                with self.assertRaises(ApplicationError) as err:
                    self.call(data, **settings)
                self.assertTrue(err.exception.non_retryable)

    def test_remote_cleartext_rejected(self):
        with self.assertRaises(ApplicationError):
            self.call(GOOD, FORTRESS_HEALTH_URL="http://example.org/health")

if __name__ == "__main__":
    unittest.main()
