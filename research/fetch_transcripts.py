#!/usr/bin/env python3
"""Download YouTube captions as plain text for research.

Usage:  pip install yt-dlp
        python fetch_transcripts.py VIDEO_ID [VIDEO_ID ...]
        python fetch_transcripts.py --search "AI automation agency pricing" --top 20

Works best from a home connection; YouTube blocks most cloud/datacenter IPs.
Writes transcripts/<id>.txt.
"""
import argparse, json, os, re, subprocess, sys, time

OUT = "transcripts"


def search(query, n):
    res = subprocess.run(["yt-dlp", "--flat-playlist", "-j", f"ytsearch{n}:{query}"],
                         capture_output=True, text=True).stdout
    vids = [json.loads(l) for l in res.splitlines()]
    vids.sort(key=lambda v: -(v.get("view_count") or 0))
    for v in vids:
        print(f"{v.get('view_count') or 0:>10}  {v['id']}  {v.get('title')}")
    return [v["id"] for v in vids]


def vtt_to_text(path):
    lines, prev = [], None
    for l in open(path, encoding="utf-8"):
        l = l.strip()
        if not l or "-->" in l or l.startswith(("WEBVTT", "Kind:", "Language:")):
            continue
        l = re.sub(r"<[^>]+>", "", l)
        if l != prev:
            lines.append(l)
            prev = l
    return " ".join(lines)


def fetch(vid):
    tmp = os.path.join(OUT, "_subs")
    os.makedirs(tmp, exist_ok=True)
    subprocess.run(["yt-dlp", "-q", "--no-warnings", "--skip-download", "--write-auto-subs",
                    "--write-subs", "--sub-langs", "en-orig,en", "--sub-format", "vtt",
                    "-o", os.path.join(tmp, "%(id)s"), f"https://www.youtube.com/watch?v={vid}"])
    for lang in ("en-orig", "en"):  # en-orig = original English, not machine-translated
        p = os.path.join(tmp, f"{vid}.{lang}.vtt")
        if os.path.exists(p):
            text = vtt_to_text(p)
            open(os.path.join(OUT, f"{vid}.txt"), "w", encoding="utf-8").write(text)
            print(f"{vid}: {len(text.split())} words")
            return
    print(f"{vid}: no captions (try Whisper)", file=sys.stderr)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="*")
    ap.add_argument("--search")
    ap.add_argument("--top", type=int, default=20)
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    ids = a.ids or (search(a.search, 50)[: a.top] if a.search else [])
    for i in ids:
        fetch(i)
        time.sleep(3)  # be gentle to avoid rate limits
