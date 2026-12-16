import hashlib
import json
import os
from pathlib import Path
import stat
import tempfile
import unittest
import warnings
from zipfile import ZipFile, ZipInfo
from recovery_evidence import RecoveryEvidenceError, verify_recovery_archive

class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "sample.zip"

    def make(self, *, data=b"sample", entries=None, manifest=None, extra=()):
        if entries is None:
            entries = [("src/example.txt", data)]
        if manifest is None:
            manifest = [{"path":"src/example.txt", "source":"fixture", "sha256":hashlib.sha256(b"sample").hexdigest(), "bytes":6}]
        with warnings.catch_warnings(), ZipFile(self.path, "w") as z:
            warnings.simplefilter("ignore", UserWarning)
            for name, content in [*entries, *extra]:
                z.writestr(name, content)
            z.writestr("RECOVERY_MANIFEST.json", json.dumps(manifest))
        return self.path

    def test_valid(self):
        r = verify_recovery_archive(self.make())
        self.assertEqual((r["status"], r["artifact_count"], r["verified_bytes"]), ("CONSISTENCY_VERIFIED",1,6))
        self.assertFalse(r["authorization_granted"])
        self.assertFalse(r["source_authenticity_verified"])

    def test_tamper(self):
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(data=b"wrong"))

    def test_traversal(self):
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(entries=[("../example.txt", b"sample")]))

    def test_extra_member(self):
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(extra=[("secret.txt", b"oops")]))

    def test_missing_member(self):
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(entries=[]))

    def test_duplicate_entry(self):
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(entries=[("src/example.txt", b"sample")]*2))

    def test_duplicate_manifest_entry(self):
        m = [{"path":"src/example.txt", "source":"fixture", "sha256":hashlib.sha256(b"sample").hexdigest(), "bytes":6}]
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(manifest=m*2))

    def test_reject_boolean_size(self):
        m = [{"path":"src/example.txt", "source":"fixture", "sha256":hashlib.sha256(b"sample").hexdigest(), "bytes":True}]
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(manifest=m))

    def test_symlink_member(self):
        item = ZipInfo("src/example.txt"); item.create_system=3; item.external_attr=(stat.S_IFLNK | 0o777)<<16
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(self.make(entries=[(item,b"sample")]))

    def test_readme_allowed_but_not_counted(self):
        r=verify_recovery_archive(self.make(extra=[("README.txt", b"informational")]))
        self.assertEqual(r["artifact_count"],1)

    def test_symlink_archive(self):
        target=self.make(); link=Path(self.temp.name)/"link.zip";link.symlink_to(target)
        with self.assertRaises(RecoveryEvidenceError): verify_recovery_archive(link)

    def test_actual_recovery_zip_when_provided(self):
        src=os.getenv("FORTRESS_TEST_RECOVERY_ARCHIVE")
        if not src: self.skipTest("actual ZIP fixture not provided")
        r=verify_recovery_archive(src)
        self.assertGreater(r["artifact_count"],0)

if __name__ == "__main__": unittest.main()
