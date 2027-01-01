#!/usr/bin/env python3
"""Bring Dawn back from nothing but seed.txt and an internet connection.

  restore.py public  [--seed seed.txt] [--every] [--out dawn]
      No key. Fetches every file the Seed names from any mirror that answers and keeps only bytes whose
      SHA-256 is the one in the Seed. --every asks all mirrors and shows which still hold each file.
  restore.py private --store <git url or folder> [--ref REF] --cards cards.txt [--out dawn]
      Needs M key cards. Checks and opens the newest sealed set: the full canon with its history,
      memory, USER/SOUL, connectors and skills. Run "public" first (it fetches shares.py and its parts).

Needs python3 (3.8+), and for "private" also git, pip and age (https://age-encryption.org).
"""
import argparse, glob, hashlib, os, shutil, subprocess, sys, tarfile, tempfile, time, urllib.error, urllib.request

UA = {"User-Agent": "dawn-seed/1"}


def parse_seed(text):
    """'file <sha256> <name>' and 'mirror <kind> <base url>' lines; everything else is for people."""
    files, mirrors = {}, []
    for line in text.splitlines():
        p = line.split()
        if len(p) == 3 and p[0] == "file" and len(p[1]) == 64:
            files[p[2]] = p[1]
        elif len(p) == 3 and p[0] == "mirror":
            mirrors.append((p[1], p[2]))
    if not files or not mirrors:
        raise SystemExit("this is not a Dawn Seed (no file/mirror lines)")
    return files, mirrors


def get(url, timeout=40):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
        return r.read()


def probe(kind, base, name, sha):
    """-> (state, data). Wrong bytes are reported, never used."""
    url = f"{base}{sha}/raw/" if kind == "by-hash" else base + name
    try:
        data = get(url)
    except urllib.error.HTTPError as e:
        return ("missing" if e.code == 404 else f"down {e.code}"), None
    except Exception as e:
        return f"down {type(e).__name__}", None
    return ("ok", data) if hashlib.sha256(data).hexdigest() == sha else ("WRONG BYTES", None)


def public(a):
    with open(a.seed, encoding="utf-8") as f:
        files, mirrors = parse_seed(f.read())
    lost = 0
    for name, sha in files.items():
        good = None
        for kind, base in mirrors:
            state, data = probe(kind, base, name, sha)
            print(f"{state:12} {name:46} {base}", flush=True)
            if data is not None:
                good = data
                if not a.every:
                    break
        if good is None:
            lost += 1
            print(f"LOST         {name}: no mirror holds the right bytes")
            continue
        path = os.path.join(a.out, name)
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        with open(path, "wb") as f:
            f.write(good)
    print(f"public layer: {len(files) - lost}/{len(files)} files restored into {a.out}/")
    return 1 if lost else 0


def run(*cmd, **kw):
    return subprocess.run(cmd, check=True, **kw)


def sums_ok(folder, listing):
    n = 0
    with open(os.path.join(folder, listing), encoding="utf-8") as f:
        for line in f:
            sha, name = line.rstrip("\n").split("  ", 1)
            h = hashlib.sha256()
            with open(os.path.join(folder, name), "rb") as g:
                for block in iter(lambda: g.read(1 << 20), b""):
                    h.update(block)
            if h.hexdigest() != sha:
                raise SystemExit(f"{name}: wrong bytes, stop (try the other store)")
            n += 1
    return n


def private(a):
    t0 = time.time()
    target = os.path.join(a.out, "restore-set")
    if os.path.exists(target):
        raise SystemExit(f"{target} already exists: move it away first")
    os.makedirs(a.out, exist_ok=True)
    work = tempfile.mkdtemp(prefix=".open-", dir=a.out)  # mode 0700
    try:
        store = a.store
        if not os.path.isdir(os.path.join(store, "sealed")):
            store = os.path.join(work, "store")
            run("git", "init", "-q", store)
            run("git", "-C", store, "fetch", "-q", "--depth", "1", a.store, a.ref)
            run("git", "-C", store, "checkout", "-q", "FETCH_HEAD")
        newest = sorted(glob.glob(os.path.join(store, "sealed", "*")))[-1]
        print(f"sealed set {os.path.basename(newest)}: {sums_ok(newest, 'SHA256SUMS')} part(s) intact", flush=True)
        lib = os.path.join(work, "lib")
        run(sys.executable, "-m", "pip", "install", "-q", "--no-index", "--no-deps", "--disable-pip-version-check",
            "--target", lib, *sorted(glob.glob(os.path.join(a.out, "vendor", "*.whl"))))
        key = os.path.join(work, "age.key")
        with open(a.cards, encoding="utf-8") as f:
            if subprocess.run([sys.executable, os.path.join(a.out, "shares.py"), "combine", "--out", key], stdin=f,
                              stdout=subprocess.DEVNULL, env={**os.environ, "PYTHONPATH": lib}).returncode:
                raise SystemExit("the cards did not rebuild a key")
        plain = os.path.join(work, "set.tar.gz")
        age = subprocess.Popen(["age", "-d", "-i", key, "-o", plain], stdin=subprocess.PIPE)
        try:
            for part in sorted(glob.glob(os.path.join(newest, "restore-set.tar.gz.age.part-*"))):
                with open(part, "rb") as f:
                    shutil.copyfileobj(f, age.stdin)
            age.stdin.close()
        except BrokenPipeError:
            pass  # age refused and left: its exit code says so
        if age.wait():
            raise SystemExit("the cards rebuilt a key, but it does not open this set")
        os.remove(key)
        with tarfile.open(plain) as t:
            t.extractall(work, **({"filter": "data"} if hasattr(tarfile, "data_filter") else {}))
        print(f"opened: {sums_ok(os.path.join(work, 'restore-set'), 'INVENTORY.sha256')} files byte-exact", flush=True)
        os.rename(os.path.join(work, "restore-set"), target)
        run("git", "clone", "-q", "-b", "main", os.path.join(target, "dawn-ai.bundle"), os.path.join(a.out, "dawn-ai"))
        print(f"private layer: restored in {time.time() - t0:.0f} s. Read {target}/RESTORE.md, "
              f"then {a.out}/dawn-ai/tools/restore_drill/RUNBOOK.md")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    return 0


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    u = sub.add_parser("public")
    u.add_argument("--seed", default="seed.txt")
    u.add_argument("--every", action="store_true")
    r = sub.add_parser("private")
    r.add_argument("--store", required=True)
    r.add_argument("--ref", default="main")
    r.add_argument("--cards", required=True)
    for s in (u, r):
        s.add_argument("--out", default="dawn")
    a = p.parse_args()
    return public(a) if a.cmd == "public" else private(a)


if __name__ == "__main__":
    sys.exit(main())
