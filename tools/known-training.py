#!/usr/bin/env python3
"""Writes tools/known-training.json: a fingerprint of every training file ever
published, so an update can tell an untouched older file from one its owner
changed. Run it before a plugin release.
Usage: tools/known-training.py <auto-agency checkout> [git ref]"""
import hashlib, io, json, pathlib, subprocess, sys, tarfile

repo, ref = sys.argv[1], (sys.argv[2:] or ["origin/main"])[0]
def git(*args): return subprocess.run(["git", "-C", repo, *args], capture_output=True, check=True).stdout
sha = lambda data: hashlib.sha256(data).hexdigest()
blobs = set()
for line in git("log", ref, "--raw", "--no-abbrev", "--format=", "--no-renames", "--diff-filter=AM").decode().splitlines():
    meta, path = line.split("\t", 1)
    if path.endswith(".tar.gz") and path.startswith("premium-skills/host/public/"): blobs.add(meta.split()[3])
known = set()
for blob in blobs:
    with tarfile.open(fileobj=io.BytesIO(git("cat-file", "blob", blob))) as archive:
        for entry in archive:
            if entry.isfile():
                path = entry.name.removeprefix("./")
                known.add(sha(f"{path}\n{sha(archive.extractfile(entry).read())}".encode())[:16])
(pathlib.Path(__file__).parent / "known-training.json").write_text(json.dumps(sorted(known), indent=0) + "\n")
print(len(blobs), "published archives,", len(known), "files")
