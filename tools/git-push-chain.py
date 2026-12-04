#!/usr/bin/env python3
"""Recreate the local commit chain of space-game-entry on GitHub via the Git
Database API, byte-identically (message verbatim incl. trailing newline, tz
preserved from the local commit), so SHAs match the local repo exactly.
Empty-repo bootstrap: PUT /contents first (API rejects blobs on empty repos),
then blobs/trees/commits, then force-update refs/heads/main. Prints SHAs."""
import base64
import json
import subprocess
import sys
import urllib.request
import urllib.error
from datetime import datetime, timezone, timedelta

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

HOST = "api.github.com"
BASE = f"https://{HOST}"
REPO_DIR = "/home/hatch/workspace/makefun/work/space-game-entry"
OWNER_REPO = "dhebagus/space-game-entry"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused")


def call(method, path, body=None):
    url = BASE + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Accept", "application/vnd.github+json")
    req.add_header("X-GitHub-Api-Version", "2022-11-28")
    if data:
        req.add_header("Content-Type", "application/json")
    add_surrogate_to_request(req, "custom.github-api", allowed_hosts=[HOST])
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=60) as resp:
            return read_json_response(resp)
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code} on {method} {path}: {e.read().decode(errors='replace')[:500]}", file=sys.stderr)
        raise


def git(*args, input_bytes=None):
    r = subprocess.run(["git"] + list(args), cwd=REPO_DIR, input=input_bytes,
                       capture_output=True, check=True)
    return r.stdout


def parse_person(name, email, raw_date):
    # raw_date: "<unix ts> <+HHMM>"
    ts, tz = raw_date.split(" ")
    sign = 1 if tz[0] == "+" else -1
    off = timedelta(hours=sign * int(tz[1:3]), minutes=sign * int(tz[3:5]))
    dt = datetime.fromtimestamp(int(ts), tz=timezone(off))
    return {"name": name, "email": email, "date": dt.strftime("%Y-%m-%dT%H:%M:%S") + tz[:3] + ":" + tz[3:]}


def chain():
    out = git("log", "--reverse", "--format=%H%x00%T%x00%P%x00%an%x00%ae%x00%ad%x00%cn%x00%ce%x00%cd", "--date=raw").decode()
    commits = []
    for line in out.strip().split("\n"):
        sha, tree, parents, an, ae, ad, cn, ce, cd = line.split("\x00")
        msg = git("log", "--format=%B", "-n", "1", sha)
        # GitHub's /git/commits appends one "\n" to the message it stores, so send
        # the message with its single trailing newline removed (verified 4 Dec 2026:
        # verbatim "...\n" came back stored as "...\n\n", SHA 2d85f418, not local).
        text = msg.decode()
        if text.endswith("\n"):
            text = text[:-1]
        commits.append({
            "sha": sha, "tree": tree,
            "parents": parents.split(" ") if parents else [],
            "message": text,
            "author": parse_person(an, ae, ad),
            "committer": parse_person(cn, ce, cd),
        })
    return commits


def ensure_blob(sha):
    raw = git("cat-file", "blob", sha)
    res = call("POST", f"/repos/{OWNER_REPO}/git/blobs",
               {"content": base64.b64encode(raw).decode(), "encoding": "base64"})
    assert res["sha"] == sha, f"blob mismatch {res['sha']} != {sha}"
    return sha


def ensure_tree(tree_sha):
    out = git("ls-tree", tree_sha).decode()
    entries = []
    for line in out.strip().split("\n"):
        meta, path = line.split("\t", 1)
        mode, typ, sha = meta.split(" ")
        if typ == "blob":
            ensure_blob(sha)
            entries.append({"path": path, "mode": mode, "type": "blob", "sha": sha})
        elif typ == "tree":
            ensure_tree(sha)
            entries.append({"path": path, "mode": mode, "type": "tree", "sha": sha})
        else:
            raise RuntimeError(f"unexpected type {typ}")
    res = call("POST", f"/repos/{OWNER_REPO}/git/trees", {"tree": entries})
    assert res["sha"] == tree_sha, f"tree mismatch {res['sha']} != {tree_sha}"
    print(f"tree ok {tree_sha[:8]}")
    return tree_sha


def main() -> int:
    commits = chain()
    print(f"chain: {len(commits)} commits")
    for c in commits:
        print(" ", c["sha"][:8], c["message"].splitlines()[0][:60])
    # Bootstrap the empty repo so /git/blobs accepts objects.
    try:
        call("GET", f"/repos/{OWNER_REPO}/git/refs/heads/main")
        print("main ref already exists")
    except urllib.error.HTTPError as e:
        if e.code in (404, 409):
            print("bootstrapping empty repo via PUT /contents ...")
            call("PUT", f"/repos/{OWNER_REPO}/contents/.bootstrap",
                 {"message": "bootstrap empty repository", "content": base64.b64encode(b"bootstrap\n").decode(), "branch": "main"})
            print("bootstrap ok")
        else:
            raise
    for c in commits:
        ensure_tree(c["tree"])
        body = {"message": c["message"], "tree": c["tree"], "parents": c["parents"],
                "author": c["author"], "committer": c["committer"]}
        res = call("POST", f"/repos/{OWNER_REPO}/git/commits", body)
        print(f"commit {c['sha'][:8]} -> api {res['sha'][:8]}")
        if res["sha"] != c["sha"]:
            print(f"MISMATCH: expected {c['sha']} got {res['sha']}")
            return 1
    ref = call("PATCH", f"/repos/{OWNER_REPO}/git/refs/heads/main",
               {"sha": commits[-1]["sha"], "force": True})
    print("main ->", ref["object"]["sha"])
    assert ref["object"]["sha"] == commits[-1]["sha"]
    print("CHAIN REPRODUCED OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
