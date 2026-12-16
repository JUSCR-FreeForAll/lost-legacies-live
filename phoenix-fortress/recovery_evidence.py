"""Fail-closed read-only consistency verification for recovery ZIP files.

Never extracts or runs code; manifest digests do not establish provenance.
"""
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile

MAX_ENTRY = 32 * 1024 * 1024
MAX_TOTAL = 256 * 1024 * 1024
MAX_MEMBERS = 1024
HEX = re.compile(r"[0-9a-fA-F]{64}\Z")

class RecoveryEvidenceError(ValueError):
    pass

def _unique(pairs):
    d = {}
    for k, v in pairs:
        if k in d:
            raise RecoveryEvidenceError("duplicate JSON key")
        d[k] = v
    return d

def _valid_path(name):
    if (not isinstance(name, str) or not name or "\\" in name or "\x00" in name
            or name.startswith("/") or name.endswith("/") or
            any(p in ("", ".", "..") for p in name.split("/")) or
            PurePosixPath(name).as_posix() != name):
        raise RecoveryEvidenceError("unsafe ZIP member path")
    return name

def verify_recovery_archive(path):
    archive_path = Path(path)
    if not archive_path.is_file() or archive_path.is_symlink():
        raise RecoveryEvidenceError("missing archive or symlink")
    if archive_path.stat().st_size > MAX_TOTAL:
        raise RecoveryEvidenceError("oversized archive")
    digest = hashlib.sha256()
    with archive_path.open("rb") as f:
        for block in iter(lambda: f.read(65536), b""):
            digest.update(block)
    try:
        with zipfile.ZipFile(archive_path) as z:
            members = {}
            total = 0
            infos = z.infolist()
            if not infos or len(infos) > MAX_MEMBERS:
                raise RecoveryEvidenceError("invalid ZIP member count")
            for info in infos:
                name = _valid_path(info.filename)
                if name in members or info.is_dir() or stat.S_IFMT(info.external_attr >> 16) == stat.S_IFLNK:
                    raise RecoveryEvidenceError("duplicate, directory, or symlink member")
                if info.flag_bits & 1 or info.file_size > MAX_ENTRY:
                    raise RecoveryEvidenceError("encrypted or oversized ZIP member")
                total += info.file_size
                if total > MAX_TOTAL:
                    raise RecoveryEvidenceError("oversized ZIP contents")
                members[name] = info
            meta = members.get("RECOVERY_MANIFEST.json")
            if meta is None or meta.file_size > 2 * 1024 * 1024:
                raise RecoveryEvidenceError("missing or oversized manifest")
            raw = z.read(meta)
            try:
                entries = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique,
                    parse_constant=lambda v: (_ for _ in ()).throw(RecoveryEvidenceError("invalid JSON constant")))
            except (ValueError, UnicodeError) as exc:
                raise RecoveryEvidenceError("invalid manifest") from exc
            if not isinstance(entries, list) or not entries or len(entries) > MAX_MEMBERS:
                raise RecoveryEvidenceError("invalid manifest record count")
            seen = set()
            count_bytes = 0
            for entry in entries:
                if not isinstance(entry, dict) or set(entry) != {"path", "source", "sha256", "bytes"}:
                    raise RecoveryEvidenceError("invalid manifest record")
                name = _valid_path(entry["path"])
                if name in seen or name in ("RECOVERY_MANIFEST.json", "README.txt") or name not in members:
                    raise RecoveryEvidenceError("duplicate, reserved or missing file")
                if not isinstance(entry["source"], str) or not entry["source"] or len(entry["source"]) > 4096:
                    raise RecoveryEvidenceError("invalid provenance field")
                expected, size = entry["sha256"], entry["bytes"]
                if not isinstance(expected, str) or not HEX.fullmatch(expected):
                    raise RecoveryEvidenceError("invalid digest field")
                if type(size) is not int or size < 0 or size != members[name].file_size:
                    raise RecoveryEvidenceError("size mismatch")
                hasher = hashlib.sha256()
                read = 0
                with z.open(members[name]) as f:
                    for block in iter(lambda: f.read(65536), b""):
                        read += len(block)
                        if read > MAX_ENTRY:
                            raise RecoveryEvidenceError("entry exceeds limit")
                        hasher.update(block)
                if read != size or hasher.hexdigest() != expected.lower():
                    raise RecoveryEvidenceError("digest mismatch")
                seen.add(name)
                count_bytes += read
            if set(members) - seen - {"RECOVERY_MANIFEST.json", "README.txt"}:
                raise RecoveryEvidenceError("unverified extra file")
            return {"status": "CONSISTENCY_VERIFIED", "artifact_count": len(seen),
                "verified_bytes": count_bytes, "archive_sha256": digest.hexdigest(),
                "manifest_sha256": hashlib.sha256(raw).hexdigest(),
                "source_authenticity_verified": False, "authorization_granted": False}
    except (zipfile.BadZipFile, EOFError, OSError, RuntimeError) as exc:
        raise RecoveryEvidenceError("invalid ZIP") from exc
