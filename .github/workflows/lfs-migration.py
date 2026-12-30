"""Retired migration implementation retained for historical loopback tests only."""
import base64
import binascii
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import select
import shlex
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

REPO = "futuroptimist/observatory"
REPO_ID = 1514630733
OWNER = "futuroptimist"
OWNER_ID = 80668851
QUEUE_TITLE = "Observatory LFS migration queue"
PREFIX = "@observatory-lfs-migrate-v1 "
API = "https://api.github.com"
REMOTE = "https://github.com/futuroptimist/observatory.git"
MAX_OBJECT = 5 * 1024 * 1024
MAX_TOTAL = 8 * 1024 * 1024
MAX_OBJECTS = 8
SHA1 = re.compile(r"[0-9a-f]{40}\Z")
SHA256 = re.compile(r"[0-9a-f]{64}\Z")
FIXTURE = b'Observatory trusted LFS migration proof v1\n'
FIXTURE_OID = hashlib.sha256(FIXTURE).hexdigest()
FIXTURE_OBJECT = {'path': 'tests/lfs-migration/proof.txt', 'oid': 'f3794d98ee47541148115b0a45cc6ebc5bdfba27562f7fe7f4bd3fc5fd6fc0fa', 'size': 43, 'sha': '87c6f4a2951dade6c7710d4753a45621460965eb'}
FIXTURE_PATH = FIXTURE_OBJECT["path"]
# Static exact existing public Git blobs from #1; never upload another raw Git blob.
ASSET_OBJECTS = (
    {'path': 'assets/crab.blend', 'oid': '930334553b2c52c6a71407dc1e592f59b8da86d8016bab199df8a1fd47d843a4', 'size': 816956, 'sha': '7f820c92f1183eb9e0929ee0d2da1035507c549f'},
    {'path': 'assets/expansion/fabrication.blend', 'oid': 'a79c97ebab5bb618b593d5dbdf0dc779b6305cdd99c4ea254cab376310c1fa2e', 'size': 202616, 'sha': 'd7c572e8ddfa3c999a83da4a864cf1836dabc903'},
    {'path': 'assets/expansion/orchard.blend', 'oid': '0f796818fdbb99664e8ec9e60b335a857c432f4591fffa6017e8d946e6ef9e27', 'size': 204337, 'sha': '345b8413b7d47507c0c8d8d3466a80ef1df598fb'},
    {'path': 'assets/expansion/promenade.blend', 'oid': '6a67284ed6fd2125e788b08d477547c0eeaed7788aa4aa8b275d770f6323e387', 'size': 202801, 'sha': '151c3e02c434b1e17956cc8f2c88087e09118a65'},
    {'path': 'assets/expansion/resource-loop.blend', 'oid': 'de7b784100de92f697eb6f440801a4f2eee8b217dc404ba6ec169a1bc6241232', 'size': 201305, 'sha': 'fa16f4f2ac01261bfc82de84eb9b046966e9a78d'},
    {'path': 'assets/expansion/science-gallery.blend', 'oid': '5b970c72028cbe9d4abd92d9ef5aa866d62d8479607644ada6615d2b32ad9055', 'size': 210615, 'sha': '0d9bad81f4fe5100e0adcbabc95f28d67cbf639a'},
    {'path': 'assets/observatory.blend', 'oid': 'c1e12364fdb8a95da8f318dd24554355f2b9d3c5c6454c6eb5351752f9cefc35', 'size': 4479572, 'sha': 'd10f9c5e075c0c747f63c2f5e0dd7a66d1bb72bd'},
    {'path': 'assets/promenade-board-tv.blend', 'oid': '406de356a08f7f2f1b269be82fe25d276c5a8f267b4ed18a4e41f3b2e8cf5123', 'size': 483736, 'sha': 'bb883f82c10611ee0086de105cc6467c98feb363'},
)


class Rejected(Exception):
    """Only known, fixed diagnostic codes are logged."""


def require(condition, code):
    if not condition:
        raise Rejected(code)


def require_loopback_transport():
    # Historical transport remains testable, but never has a live endpoint or
    # real-token execution path. Require the exact literal mock origin and same
    # repository path; no redirects/proxies/host aliases/userinfo are accepted.
    match = re.fullmatch(r"http://127\.0\.0\.1:([1-9][0-9]{0,4})", API)
    require(match is not None and int(match.group(1)) <= 65535 and
            REMOTE == API + "/" + REPO + ".git", "retired-live-transport")


def require_test_credentials(token):
    require_loopback_transport()
    require(token == "synthetic-test-token", "retired-live-credentials")


def no_duplicates(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "duplicate-json-key")
        result[key] = value
    return result


def invalid_constant(_):
    raise Rejected("non-finite-json")


def parse_json(raw):
    try:
        return json.loads(raw, object_pairs_hook=no_duplicates, parse_constant=invalid_constant)
    except (ValueError, UnicodeError, RecursionError):
        raise Rejected("invalid-json") from None


def fields(value, names):
    return type(value) is dict and set(value) == set(names)


def matches(pattern, value):
    return type(value) is str and pattern.fullmatch(value) is not None


def owner(value):
    return type(value) is dict and type(value.get("id")) is int and value["id"] == OWNER_ID and value.get("login") == OWNER


def event_manifest(event, context):
    require(context.get("GITHUB_EVENT_NAME") == "issue_comment" and
            context.get("GITHUB_REPOSITORY") == REPO and
            context.get("GITHUB_REPOSITORY_ID") == str(REPO_ID) and
            context.get("GITHUB_ACTOR") == OWNER and
            context.get("GITHUB_ACTOR_ID") == str(OWNER_ID) and
            context.get("GITHUB_TRIGGERING_ACTOR") == OWNER and
            context.get("GITHUB_REF") == "refs/heads/main" and
            matches(SHA1, context.get("GITHUB_SHA")), "untrusted-workflow-context")
    require(type(event) is dict and event.get("action") == "created", "untrusted-event")
    repo = event.get("repository")
    require(type(repo) is dict and type(repo.get("id")) is int and repo["id"] == REPO_ID and
            repo.get("full_name") == REPO and repo.get("default_branch") == "main", "wrong-repository")
    require(owner(event.get("sender")), "wrong-actor")
    issue, comment = event.get("issue"), event.get("comment")
    require(type(issue) is dict and owner(issue.get("user")) and
            "pull_request" not in issue and issue.get("title") == QUEUE_TITLE and
            issue.get("state") == "open" and not issue.get("locked") and
            type(issue.get("number")) is int and issue["number"] > 0 and
            issue.get("url") == f"{API}/repos/{REPO}/issues/{issue['number']}", "wrong-queue")
    require(type(comment) is dict and owner(comment.get("user")) and
            comment.get("author_association") in ("OWNER", "MEMBER") and
            type(comment.get("id")) is int and comment["id"] > 0 and
            comment.get("issue_url") == issue["url"], "wrong-comment-owner")
    body = comment.get("body")
    require(type(body) is str and body in (PREFIX + "proof", PREFIX + "assets"), "invalid-command")
    mode = body[len(PREFIX):]
    return validate_manifest({"mode": mode, "objects": [FIXTURE_OBJECT] if mode == "proof" else list(ASSET_OBJECTS)})


def validate_manifest(manifest):
    # No user-supplied path, hash, URL, size, JSON or shell argument. Every
    # coordinate must be exactly the static reviewed migration allowlist.
    require(fields(manifest, ("mode", "objects")) and manifest["mode"] in ("proof", "assets"), "invalid-mode")
    expected = [FIXTURE_OBJECT] if manifest["mode"] == "proof" else list(ASSET_OBJECTS)
    objects = manifest["objects"]
    require(type(objects) is list and objects == expected and 1 <= len(objects) <= MAX_OBJECTS, "object-allowlist-mismatch")
    require(sum(o["size"] for o in objects) <= MAX_TOTAL and len({o["oid"] for o in objects}) == len(objects), "object-budget-limit")
    for obj in objects:
        require(fields(obj, ("path", "sha", "oid", "size")) and matches(SHA1, obj["sha"]) and matches(SHA256, obj["oid"]) and type(obj["size"]) is int and 0 < obj["size"] <= MAX_OBJECT, "invalid-object-identity")
    return manifest


def git_blob_sha(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode("ascii") + b"\0" + data).hexdigest()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def fetch_blob(obj, token):
    require_test_credentials(token)
    # Fixed repository and validated hexadecimal coordinate: no user URLs.
    require(matches(SHA1, obj["sha"]), "invalid-blob-sha")
    url = f"{API}/repos/{REPO}/git/blobs/{obj['sha']}"
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}", "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Observatory-LFS-migration/1"})
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect()).open(req, timeout=15) as response:
            require(response.status == 200, "blob-http-status")
            # Bounded base64 length plus documented line breaks and small JSON envelope.
            limit = 2 * obj["size"] + 4096
            raw = response.read(limit + 1)
    except (urllib.error.URLError, TimeoutError, OSError):
        raise Rejected("blob-api-unavailable") from None
    require(len(raw) <= limit, "blob-response-limit")
    result = parse_json(raw)
    require(type(result) is dict and result.get("sha") == obj["sha"] and
            type(result.get("size")) is int and result["size"] == obj["size"] and
            result.get("encoding") == "base64" and type(result.get("content")) is str, "blob-response-contract")
    try:
        encoded = result["content"].replace("\n", "").replace("\r", "")
        data = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise Rejected("invalid-blob-base64") from None
    require(len(data) == obj["size"] and git_blob_sha(data) == obj["sha"], "git-blob-hash-mismatch")
    return data


def clean_env(home):
    return {"PATH": os.environ["PATH"], "HOME": str(home), "XDG_CONFIG_HOME": str(home),
            "LANG": "C.UTF-8", "LC_ALL": "C.UTF-8", "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_TERMINAL_PROMPT": "0"}


def zstd_header(path, home):
    # Bounded prefix only; no Blender execution or full decompression.
    try:
        p = subprocess.Popen(["zstd", "-d", "-c", "--memory=64MB", "--", str(path)],
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, env=clean_env(home))
    except OSError:
        raise Rejected("zstd-unavailable") from None
    try:
        deadline = time.monotonic() + 5
        result = b""
        while len(result) < 32:
            remaining = deadline - time.monotonic()
            require(remaining > 0 and select.select([p.stdout], [], [], remaining)[0], "zstd-header-timeout")
            part = os.read(p.stdout.fileno(), 32 - len(result))
            if not part:
                break
            result += part
        return result
    finally:
        p.kill()
        p.wait(timeout=5)
        p.stdout.close()


def validate_blender_header(path, home):
    with path.open("rb") as source:
        prefix = source.read(32)
    if prefix.startswith(b"\x28\xb5\x2f\xfd"):
        prefix = zstd_header(path, home)
    elif prefix.startswith(b"\x1f\x8b"):
        try:
            with gzip.open(path, "rb") as source:
                prefix = source.read(32)
        except (OSError, EOFError):
            raise Rejected("invalid-gzip-header") from None
    # Actual Blender 4.x and 5.x file headers differ; this is only a magic
    # smoke check, not an assertion that the complete source is loadable.
    require(len(prefix) >= 12 and prefix.startswith(b"BLENDER") and
            (re.match(rb"BLENDER[-_][vV][0-9]{3}", prefix) or
             re.match(rb"BLENDER[0-9]{2}[-_][0-9]{2}[vV][0-9]{4}", prefix)),
            "invalid-blender-header")


def assemble(obj, destination, token, mode, home):
    data = fetch_blob(obj, token)
    require(len(data) == obj["size"] and hashlib.sha256(data).hexdigest() == obj["oid"], "lfs-object-hash-mismatch")
    with destination.open("xb") as output:
        output.write(data)
    if mode == "proof":
        require(data == FIXTURE, "wrong-proof-fixture")
    else:
        validate_blender_header(destination, home)


def credential_helper(path):
    require_loopback_transport()
    # The helper never stores credentials or sends them to any other host.
    # The URL is a module constant, not event data. Tests patch it in-process.
    parsed = urllib.parse.urlsplit(REMOTE)
    allowed_path = parsed.path.lstrip("/")
    script = """#!/usr/bin/env python3
import os, sys
from urllib.parse import unquote
values = dict(line.rstrip('\\n').split('=', 1) for line in sys.stdin if '=' in line)
if len(sys.argv) == 2 and sys.argv[1] == 'get':
    path = unquote(values.get('path', '')).lstrip('/')
    if (values.get('protocol') == SCHEME and values.get('host') == HOST and
            not any(piece in ('.', '..') for piece in path.split('/')) and
            (path in REPO_PATHS or any(path == p + '/info/lfs' or path.startswith(p + '/info/lfs/') for p in REPO_PATHS))):
        token = os.environ.get('OBSERVATORY_LFS_TOKEN', '')
        if token == 'synthetic-test-token':
            print('username=x-access-token')
            print('password=' + token)
            print()
"""
    constants = f"SCHEME = {parsed.scheme!r}\nHOST = {parsed.netloc!r}\nREPO_PATHS = {tuple({allowed_path, allowed_path.removesuffix('.git')})!r}\n"
    path.write_text(script.replace("import os, sys\n", "import os, sys\n" + constants))
    path.chmod(0o700)


def run_git(repo, env, args, code, *, pointer=None, output=None):
    try:
        result = subprocess.run(["git", "-C", str(repo), *args], input=pointer,
            stdout=output if output is not None else subprocess.PIPE,
            stderr=subprocess.DEVNULL, env=env, timeout=90, check=False)
    except (OSError, subprocess.TimeoutExpired):
        raise Rejected(code) from None
    require(result.returncode == 0, code)
    return result.stdout


def new_repo(root, name, token):
    require_test_credentials(token)
    repo, home = root / name, root / (name + "-home")
    repo.mkdir()
    home.mkdir()
    helper = home / "credential-helper"
    credential_helper(helper)
    env = clean_env(home)
    env["OBSERVATORY_LFS_TOKEN"] = token
    run_git(repo, env, ["init", "-q", "--template="], "git-init")
    values = {"remote.origin.url": REMOTE, "remote.origin.pushurl": REMOTE,
              "lfs.url": REMOTE + "/info/lfs", "lfs.pushurl": REMOTE + "/info/lfs",
              "remote.origin.lfsurl": REMOTE + "/info/lfs", "remote.origin.lfspushurl": REMOTE + "/info/lfs",
              "lfs.storage": str(repo / ".git/lfs"), "lfs.concurrenttransfers": "1",
              "lfs.transfer.maxretries": "1", "lfs.skipdownloaderrors": "false",
              "credential.helper": "!" + shlex.quote(str(helper)), "credential.useHttpPath": "true"}
    for k, v in values.items():
        run_git(repo, env, ["config", "--local", k, v], "git-local-config")
    # No worktree checkout, ref, hooks, global config, or ambient git credentials.
    require(run_git(repo, env, ["for-each-ref"], "git-ref-check") == b"", "unexpected-local-ref")
    endpoint = run_git(repo, env, ["lfs", "env"], "git-lfs-env").decode("utf-8", "strict")
    require(any(line.split(" (", 1)[0] == "Endpoint=" + REMOTE + "/info/lfs" for line in endpoint.splitlines()),
            "wrong-lfs-endpoint")
    return repo, env


def store_object(repo, obj):
    oid = obj["oid"]
    return repo / ".git/lfs/objects" / oid[:2] / oid[2:4] / oid


def pointer(obj):
    return f"version https://git-lfs.github.com/spec/v1\noid sha256:{obj['oid']}\nsize {obj['size']}\n".encode("ascii")


def cold_verify(repo, env, obj, destination):
    require(not store_object(repo, obj).exists() and not destination.exists(), "non-cold-lfs-cache")
    with destination.open("xb") as output:
        run_git(repo, env, ["lfs", "smudge"], "lfs-cold-download-failed", pointer=pointer(obj), output=output)
    require(destination.stat().st_size == obj["size"], "cold-size-mismatch")
    with destination.open("rb") as source:
        require(hashlib.file_digest(source, "sha256").hexdigest() == obj["oid"], "cold-hash-mismatch")
    require(run_git(repo, env, ["for-each-ref"], "git-ref-check") == b"", "unexpected-local-ref")


def transfer(manifest, token, root):
    require_test_credentials(token)
    manifest = validate_manifest(manifest)
    # Validate all objects before any upload. A malformed later object cannot
    # authorize a partially checked earlier one.
    writer, writer_env = new_repo(root, "writer", token)
    cold, cold_env = new_repo(root, "cold", token)
    for obj in manifest["objects"]:
        dest = store_object(writer, obj)
        dest.parent.mkdir(parents=True, exist_ok=True)
        assemble(obj, dest, token, manifest["mode"], root)
    if manifest["mode"] == "assets":
        proof = {"oid": FIXTURE_OID, "size": len(FIXTURE)}
        cold_verify(cold, cold_env, proof, root / "prior-proof")
        require((root / "prior-proof").read_bytes() == FIXTURE, "prior-proof-mismatch")
    # Git LFS batch protocol asks the endpoint which objects need uploading;
    # objects already present are not transferred again. No git push/ref write.
    run_git(writer, writer_env, ["lfs", "push", "--object-id", "origin",
                                *[o["oid"] for o in manifest["objects"]]], "lfs-object-upload-failed")
    require(run_git(writer, writer_env, ["for-each-ref"], "git-ref-check") == b"", "unexpected-local-ref")
    for index, obj in enumerate(manifest["objects"]):
        cold_verify(cold, cold_env, obj, root / f"hydrated-{index}")
    # Only validated paths and public content-addressed coordinates, never
    # object contents, token, signed URLs, remote error output, or raw event.
    return {"mode": manifest["mode"], "objects": [{k: o[k] for k in ("path", "oid", "size")}
                                                for o in manifest["objects"]],
            "result": "OBSERVATORY_LFS_COLD_TRANSFER_PASS", "remoteRefWrites": 0}


def main():
    # The one-time migration is complete. Fail before reading event payload,
    # credentials or network, even if an old invocation is replayed manually.
    print("OBSERVATORY_LFS_UPLOAD_STOP=retired", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
