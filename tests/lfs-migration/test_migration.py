"""No live GitHub requests. Mock Git blob API and LFS batch server using real git-lfs."""
import base64
from collections import Counter
import copy
import io
from contextlib import redirect_stdout, redirect_stderr
import gzip
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("observatory_lfs_migration", ROOT / ".github/workflows/lfs-migration.py")
uploader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(uploader)
TOKEN = "synthetic-test-token"
BASIC = "Basic " + base64.b64encode(("x-access-token:" + TOKEN).encode()).decode()


def object_record(path, data):
    return {"path": path, "oid": hashlib.sha256(data).hexdigest(), "size": len(data), "sha": uploader.git_blob_sha(data)}


def event(mode="proof"):
    owner = {"id": uploader.OWNER_ID, "login": uploader.OWNER}
    url = f"{uploader.API}/repos/{uploader.REPO}/issues/1"
    return {"action": "created", "repository": {"id": uploader.REPO_ID, "full_name": uploader.REPO,
            "default_branch": "main"}, "sender": owner.copy(),
            "issue": {"number": 1, "state": "open", "title": uploader.QUEUE_TITLE, "url": url,
                      "user": owner.copy(), "locked": False},
            "comment": {"id": 2, "user": owner.copy(), "author_association": "OWNER",
                        "issue_url": url, "body": uploader.PREFIX + mode}}


def context():
    return {"GITHUB_EVENT_NAME": "issue_comment", "GITHUB_REPOSITORY": uploader.REPO,
            "GITHUB_REPOSITORY_ID": str(uploader.REPO_ID), "GITHUB_ACTOR": uploader.OWNER,
            "GITHUB_ACTOR_ID": str(uploader.OWNER_ID), "GITHUB_TRIGGERING_ACTOR": uploader.OWNER,
            "GITHUB_REF": "refs/heads/main", "GITHUB_SHA": "a" * 40}


class RetirementTests(unittest.TestCase):
    def test_workflow_has_only_read_only_push_pr_verifier(self):
        workflow = (ROOT / ".github/workflows/lfs-migration.yml").read_text()
        events, jobs = workflow.split("\npermissions: {}\n\njobs:\n", 1)
        self.assertEqual(re.findall(r"^  ([a-z_]+):\s*$", events, re.M), ["push", "pull_request"])
        self.assertEqual(re.findall(r"^  ([a-z_]+):\s*$", jobs, re.M), ["verify"])
        self.assertEqual(re.findall(r"^    permissions:\n      ([^\n]+)", jobs, re.M), ["contents: read"])
        self.assertEqual(re.findall(r"^      - run: (.+)$", jobs, re.M), [
            "python3 -B -m unittest discover -s tests/lfs-migration -v",
            "python3 -B -m unittest discover -s tests/outages -v",
        ])
        self.assertIn("on:\n  push:\n    branches: [main]\n  pull_request:\n    branches: [main]\n", workflow)
        self.assertNotIn("issue_comment", workflow)
        self.assertNotIn("contents: write", workflow)
        self.assertNotIn("write-all", workflow)
        self.assertNotIn("OBSERVATORY_LFS_TOKEN", workflow)
        self.assertNotIn("github.token", workflow)
        self.assertNotIn("lfs-migration.py", workflow)
        self.assertIn("permissions: {}\n\njobs:\n  verify:\n", workflow)
        self.assertIn("    permissions:\n      contents: read\n", workflow)
        self.assertIn("          persist-credentials: false\n          lfs: false\n", workflow)
        self.assertIn("python3 -B -m unittest discover -s tests/lfs-migration -v", workflow)
        self.assertIn("python3 -B -m unittest discover -s tests/outages -v", workflow)

    def test_imported_transport_rejects_live_or_non_mock_endpoints_before_io(self):
        manifest = {"mode": "proof", "objects": [uploader.FIXTURE_OBJECT]}
        loopback = "http://127.0.0.1:12345"
        repo_path = "/futuroptimist/observatory.git"
        denied = [
            (uploader.API, uploader.REMOTE),
            ("https://127.0.0.1:12345", "https://127.0.0.1:12345" + repo_path),
            ("http://localhost:12345", "http://localhost:12345" + repo_path),
            ("http://127.0.0.1:65536", "http://127.0.0.1:65536" + repo_path),
            (loopback, "http://127.0.0.1:12346" + repo_path),
            (loopback + "?x=1", loopback + repo_path),
            (loopback, loopback + repo_path + "?x=1"),
            (loopback, "http://user@127.0.0.1:12345" + repo_path),
            (loopback, "https://github.com" + repo_path),
        ]
        for api, remote in denied:
            with self.subTest(api=api, remote=remote), tempfile.TemporaryDirectory() as temp, \
                    patch.object(uploader, "API", api), patch.object(uploader, "REMOTE", remote), \
                    patch.object(uploader, "new_repo") as new_repo, \
                    patch.object(uploader.urllib.request, "build_opener") as opener:
                with self.assertRaisesRegex(uploader.Rejected, "retired-live-transport"):
                    uploader.transfer(manifest, TOKEN, Path(temp))
                with self.assertRaisesRegex(uploader.Rejected, "retired-live-transport"):
                    uploader.fetch_blob(uploader.FIXTURE_OBJECT, TOKEN)
                new_repo.assert_not_called()
                opener.assert_not_called()
                self.assertEqual(list(Path(temp).iterdir()), [])
        with tempfile.TemporaryDirectory() as temp, patch.object(uploader, "API", loopback), \
                patch.object(uploader, "REMOTE", loopback + repo_path), \
                patch.object(uploader, "new_repo") as new_repo:
            for token in [None, "", "not-the-synthetic-fixture"]:
                with self.assertRaisesRegex(uploader.Rejected, "retired-live-credentials"):
                    uploader.transfer(manifest, token, Path(temp))
            new_repo.assert_not_called()


class PolicyTests(unittest.TestCase):
    def test_exact_actor_and_proof(self):
        self.assertEqual(uploader.event_manifest(event(), context()), {"mode": "proof", "objects": [uploader.FIXTURE_OBJECT]})

    def test_wrong_context_denied(self):
        for key in context():
            with self.subTest(key=key):
                changed = context()
                changed[key] = "wrong"
                with self.assertRaises(uploader.Rejected):
                    uploader.event_manifest(event(), changed)

    def test_fork_comment_and_queue_denied(self):
        mutations = [
            lambda e: e["repository"].update(id=99),
            lambda e: e["repository"].update(full_name="fork/world"),
            lambda e: e["repository"].update(default_branch="dev"),
            lambda e: e["sender"].update(id=99),
            lambda e: e["comment"]["user"].update(login="impostor"),
            lambda e: e["comment"].update(author_association="CONTRIBUTOR"),
            lambda e: e["comment"].update(issue_url="https://example.invalid"),
            lambda e: e["issue"]["user"].update(id=99),
            lambda e: e["issue"].update(pull_request={}),
            lambda e: e["issue"].update(state="closed"),
            lambda e: e["issue"].update(title="Other queue"),
            lambda e: e["issue"].update(locked=True),
            lambda e: e["issue"].update(url="https://example.invalid"),
            lambda e: e.update(action="edited"),
        ]
        for mutation in mutations:
            e = event()
            mutation(e)
            with self.assertRaises(uploader.Rejected):
                uploader.event_manifest(e, context())

    def test_exact_command_and_injection_denied(self):
        for body in ["comment " + uploader.PREFIX + "proof", uploader.PREFIX + "proof\n",
                     uploader.PREFIX + "assets;echo bad", uploader.PREFIX + "assets " + "a" * 16384,
                     uploader.PREFIX + '{"mode":"assets","path":"other"}', uploader.PREFIX + "../assets"]:
            e = event(); e["comment"]["body"] = body
            with self.assertRaises(uploader.Rejected):
                uploader.event_manifest(e, context())
        for raw in ['{"a":1,"a":2}', '{"a":NaN}']:
            with self.assertRaises(uploader.Rejected):
                uploader.parse_json(raw)

    def test_static_full_object_allowlist(self):
        m = uploader.event_manifest(event("assets"), context())
        self.assertEqual(len(m["objects"]), 8)
        self.assertEqual(sum(x["size"] for x in m["objects"]), 6801938)
        self.assertEqual([x["path"] for x in m["objects"]], sorted(x["path"] for x in m["objects"]))
        self.assertEqual(set(x["path"] for x in m["objects"]), {"assets/crab.blend", "assets/observatory.blend", "assets/promenade-board-tv.blend", *[f"assets/expansion/{x}.blend" for x in ("fabrication", "orchard", "promenade", "resource-loop", "science-gallery")]})
        self.assertEqual(object_record(uploader.FIXTURE_PATH, (ROOT / uploader.FIXTURE_PATH).read_bytes()), uploader.FIXTURE_OBJECT)
        for mutate in [lambda a: a[0].update(path="../other.blend"), lambda a: a[0].update(sha="0"*40), lambda a: a[0].update(oid="0"*64), lambda a: a[0].update(size=1), lambda a: a[0].update(url="https://evil.invalid"), lambda a: a.pop(), lambda a: a.reverse()]:
            bad = copy.deepcopy(m); mutate(bad["objects"])
            with self.assertRaises(uploader.Rejected):
                uploader.validate_manifest(bad)

    def test_credential_helper_scope(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            helper = root / "helper"
            with self.assertRaisesRegex(uploader.Rejected, "retired-live-transport"):
                uploader.credential_helper(helper)
            self.assertFalse(helper.exists())
            origin = "http://127.0.0.1:12345"
            with patch.object(uploader, "API", origin), patch.object(uploader, "REMOTE", origin + "/futuroptimist/observatory.git"):
                uploader.credential_helper(helper)
            env = uploader.clean_env(root)
            env["OBSERVATORY_LFS_TOKEN"] = TOKEN
            host = "127.0.0.1:12345"
            def get(host, path, protocol="http"):
                return subprocess.run([str(helper), "get"], input=(
                    f"protocol={protocol}\nhost={host}\npath={path}\n\n").encode(),
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, env=env).stdout
            self.assertIn(TOKEN.encode(), get(host, "futuroptimist/observatory.git/info/lfs"))
            for args in [
                ("evil.invalid", "futuroptimist/observatory.git/info/lfs"),
                ("github.com", "futuroptimist/observatory.git/info/lfs"),
                (host, "another/repository.git"),
                (host, "futuroptimist/observatory.git/info/lfs/../../other"),
                (host, "futuroptimist/observatory.git/info/lfs-not-allowed"),
                (host, "futuroptimist/observatory.git/info/lfs", "https"),
            ]:
                self.assertEqual(get(*args), b"")
            env["OBSERVATORY_LFS_TOKEN"] = "not-the-synthetic-fixture"
            self.assertEqual(get(host, "futuroptimist/observatory.git/info/lfs"), b"")

    def test_blender_header_actual_formats(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for index, raw in enumerate([b"BLENDER-v403REND", b"BLENDER17-01v0502REND"]):
                source = root / f"raw-{index}.blend"
                source.write_bytes(raw)
                uploader.validate_blender_header(source, root)
                compressed = root / f"gzip-{index}.blend"
                compressed.write_bytes(gzip.compress(raw))
                uploader.validate_blender_header(compressed, root)
                zstd = root / f"zstd-{index}.blend"
                subprocess.run(["zstd", "-q", "-f", str(source), "-o", str(zstd)], check=True)
                uploader.validate_blender_header(zstd, root)
            for raw in [b"not a blend file", b"BLENDER nonsense", gzip.compress(b"not Blender"),
                        b"\x28\xb5\x2f\xfdinvalid"]:
                source = root / "wrong"
                source.write_bytes(raw)
                with self.assertRaises(uploader.Rejected):
                    uploader.validate_blender_header(source, root)


class MockServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server_port}"
        self.blobs = {}
        self.lfs = {}
        self.puts = Counter()
        self.violations = []
        self.blob_override = None
        self.redirect = False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def reply(self, status, data=b"", content_type="application/json", headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def json_reply(self, status, value):
        self.reply(status, json.dumps(value).encode(), "application/vnd.git-lfs+json")

    def do_GET(self):
        if self.path.startswith("/repos/futuroptimist/observatory/git/blobs/"):
            if self.headers.get("Authorization") != "Bearer " + TOKEN:
                self.server.violations.append("wrong-blob-auth")
                return self.reply(401)
            if self.server.redirect:
                return self.reply(302, headers={"Location": self.server.url + "/must-not-follow"})
            sha = self.path.rsplit("/", 1)[1]
            data = self.server.blobs.get(sha)
            if data is None:
                return self.reply(404)
            value = {"sha": sha, "size": len(data), "encoding": "base64",
                     "content": base64.b64encode(data).decode()}
            if self.server.blob_override:
                value.update(self.server.blob_override)
            return self.json_reply(200, value)
        if self.path.startswith("/download/"):
            # LFS batch-provided URLs use no helper credential.
            if self.headers.get("Authorization"):
                self.server.violations.append("credential-leaked-to-transfer")
            data = self.server.lfs.get(self.path.rsplit("/", 1)[1])
            return self.reply(200, data, "application/octet-stream") if data is not None else self.reply(404)
        self.server.violations.append("unexpected-get")
        return self.reply(404)

    def do_POST(self):
        if self.path != "/futuroptimist/observatory.git/info/lfs/objects/batch":
            self.server.violations.append("unexpected-post")
            return self.reply(404)
        if self.headers.get("Authorization") != BASIC:
            return self.reply(401, headers={"WWW-Authenticate": 'Basic realm="mock-lfs"'})
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        rows = []
        for obj in body["objects"]:
            oid, size = obj["oid"], obj["size"]
            row = {"oid": oid, "size": size, "authenticated": True}
            if body["operation"] == "upload":
                if oid not in self.server.lfs:
                    row["actions"] = {"upload": {"href": self.server.url + "/upload/" + oid}}
            elif body["operation"] == "download":
                if oid in self.server.lfs:
                    row["actions"] = {"download": {"href": self.server.url + "/download/" + oid}}
                else:
                    row["error"] = {"code": 404, "message": "object missing"}
            else:
                self.server.violations.append("unexpected-operation")
            rows.append(row)
        return self.json_reply(200, {"transfer": "basic", "objects": rows})

    def do_PUT(self):
        if not self.path.startswith("/upload/"):
            self.server.violations.append("unexpected-put")
            return self.reply(404)
        if self.headers.get("Authorization"):
            self.server.violations.append("credential-leaked-to-transfer")
        oid = self.path.rsplit("/", 1)[1]
        data = self.rfile.read(int(self.headers["Content-Length"]))
        if hashlib.sha256(data).hexdigest() != oid:
            self.server.violations.append("wrong-upload-identity")
            return self.reply(422)
        self.server.puts[oid] += 1
        self.server.lfs[oid] = data
        return self.reply(200)


class TransferTests(unittest.TestCase):
    def setUp(self):
        self.server = MockServer()
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.api = patch.object(uploader, "API", self.server.url)
        self.remote = patch.object(uploader, "REMOTE", self.server.url + "/futuroptimist/observatory.git")
        self.api.start()
        self.remote.start()

    def tearDown(self):
        self.api.stop()
        self.remote.stop()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)

    def add(self, path, data):
        record = object_record(path, data)
        self.server.blobs[record["sha"]] = data
        return record

    def run_transfer(self, mode):
        with tempfile.TemporaryDirectory() as temp:
            return uploader.transfer(uploader.event_manifest(event(mode), context()), TOKEN, Path(temp))

    def test_actual_git_lfs_proof_cold_download_and_dedup(self):
        obj = self.add(uploader.FIXTURE_PATH, uploader.FIXTURE)
        self.assertEqual(self.run_transfer("proof")["result"], "OBSERVATORY_LFS_COLD_TRANSFER_PASS")
        self.assertEqual(self.server.lfs[obj["oid"]], uploader.FIXTURE)
        self.assertEqual(self.run_transfer("proof")["remoteRefWrites"], 0)
        self.assertEqual(self.server.puts[obj["oid"]], 1)
        self.assertEqual(self.server.violations, [])

    def test_assets_require_proof_and_all_bytes_verified_first(self):
        obj = self.add("assets/blender-example.blend", b"BLENDER17-01v0502" + b"x" * (512 * 1024 + 12))
        with patch.object(uploader, "ASSET_OBJECTS", (obj,)):
            with self.assertRaises(uploader.Rejected): self.run_transfer("assets")
            self.assertFalse(self.server.puts)
            self.server.lfs[uploader.FIXTURE_OID] = uploader.FIXTURE
            self.assertEqual(self.run_transfer("assets")["result"], "OBSERVATORY_LFS_COLD_TRANSFER_PASS")
        self.assertEqual(self.server.puts[obj["oid"]], 1)
        self.assertEqual(self.server.violations, [])
        valid = self.add("assets/a.blend", b"BLENDER-v403" + b"safe")
        invalid = self.add("assets/z.blend", b"not a Blender source")
        with patch.object(uploader, "ASSET_OBJECTS", (valid, invalid)):
            with self.assertRaisesRegex(uploader.Rejected, "invalid-blender-header"): self.run_transfer("assets")
        self.assertNotIn(valid["oid"], self.server.puts)

    def test_retired_entrypoint_never_reads_event_or_transfers(self):
        self.add(uploader.FIXTURE_PATH, uploader.FIXTURE)
        with tempfile.TemporaryDirectory() as temp:
            path = Path(temp) / "event.json"
            path.write_text(json.dumps(event()))
            env = {**context(), "GITHUB_EVENT_PATH": str(path), "OBSERVATORY_LFS_TOKEN": TOKEN}
            # Replay the previously valid event, not merely an invalid input.
            stdout, stderr = io.StringIO(), io.StringIO()
            with patch.dict(os.environ, env), patch.object(uploader, "transfer") as transfer, \
                    patch.object(uploader, "event_manifest") as manifest, redirect_stdout(stdout), redirect_stderr(stderr):
                self.assertEqual(uploader.main(), 1)
                transfer.assert_not_called()
                manifest.assert_not_called()
            self.assertEqual(stdout.getvalue(), "")
            self.assertEqual(stderr.getvalue().strip(), "OBSERVATORY_LFS_UPLOAD_STOP=retired")
            result = subprocess.run([sys.executable, "-B", str(ROOT / ".github/workflows/lfs-migration.py")],
                                    env={**os.environ, **env}, capture_output=True, text=True, timeout=10)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(result.stdout, "")
            self.assertEqual(result.stderr.strip(), "OBSERVATORY_LFS_UPLOAD_STOP=retired")
            self.assertNotIn(TOKEN, result.stderr)
            self.assertEqual(self.server.puts, {})
            self.assertEqual(self.server.violations, [])

    def test_blob_identity_and_redirect_fail_closed(self):
        obj = self.add(uploader.FIXTURE_PATH, uploader.FIXTURE)
        chunk = obj
        self.server.blob_override = {"content": base64.b64encode(b"x" * len(uploader.FIXTURE)).decode()}
        with self.assertRaisesRegex(uploader.Rejected, "git-blob-hash-mismatch"):
            uploader.fetch_blob(chunk, TOKEN)
        self.server.blob_override = None
        self.server.redirect = True
        with self.assertRaisesRegex(uploader.Rejected, "blob-api-unavailable"):
            uploader.fetch_blob(chunk, TOKEN)
        self.assertEqual(self.server.violations, [])
        self.assertFalse(self.server.puts)


if __name__ == "__main__":
    unittest.main()
