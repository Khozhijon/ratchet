#!/usr/bin/env python3
"""Assemble the Ratchet demo video from the slide stills (scripts/render-slides.cjs), real terminal
recordings (video/record.sh), replays of a real agent session (video/replay.py), both rendered with agg, and the Chatterbox narration
(video/narrate.sh). Output: video/build/ratchet-demo.mp4 (1920x1080, under 5 minutes).
Run with nice -n 19; ffmpeg is limited to 3 threads."""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
B = os.path.join(HERE, "build"); S = os.path.join(B, "stills"); N = os.path.join(HERE, "nar")
BG = "0x0d1117"
ENC = ["-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "20", "-threads", "3"]
FIT = "scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=" + BG

def run(*a):
    subprocess.run(a, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

def dur(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout.strip()
    return float(out)

def gif(cast):
    """Render a cast with agg (idle gaps capped), return the gif path."""
    g = os.path.join(B, os.path.basename(cast)[:-5] + ".gif")
    run("agg", "--theme", "github-dark", "--font-size", "30", "--idle-time-limit", "2.5", "--last-frame-duration", "1", cast, g)
    return g

def fades(secs, d=0.25):
    """Short dips to the background colour, so cuts between clips are not abrupt."""
    return "fade=t=in:st=0:d=%.2f:color=%s,fade=t=out:st=%.2f:d=%.2f:color=%s" % (d, BG, max(0.0, secs - d), d, BG)

def clip_still(name, png, secs):
    out = os.path.join(B, "v-%s.mp4" % name)
    run("ffmpeg", "-y", "-loop", "1", "-t", "%.2f" % secs, "-i", png, "-vf", FIT + ",fps=30," + fades(secs), *ENC, "-an", out)
    return out

def clip_gif(name, g, secs):
    """Constant-rate clip of a gif; speeds it up if it is longer than secs, holds the last frame if shorter."""
    raw = dur(g)
    speed = max(1.0, raw / secs)
    hold = max(0.0, secs - raw / speed)
    out = os.path.join(B, "v-%s.mp4" % name)
    run("ffmpeg", "-y", "-i", g, "-vf", "setpts=PTS/%.4f,fps=30,tpad=stop_mode=clone:stop_duration=%.2f,%s,%s" % (speed, hold, FIT, fades(secs)),
        *ENC, "-an", "-t", "%.2f" % secs, out)
    return out

def scene(key, parts):
    """parts: list of (kind, path, weight). Scene length = narration + 1.2 s, split by weight."""
    wav = os.path.join(N, key + ".voice.wav")
    total = dur(wav) + 1.2
    wsum = sum(p[2] for p in parts)
    clips = []
    for i, (kind, path, w) in enumerate(parts):
        secs = total * w / wsum
        clips.append((clip_gif if kind == "gif" else clip_still)("%s-%d" % (key, i), path, secs))
    lst = os.path.join(B, "l-%s.txt" % key)
    open(lst, "w").write("".join("file '%s'\n" % c for c in clips))
    out = os.path.join(B, "scene-%s.mp4" % key)
    # Narration starts 0.4 s in; audio padded to the scene length.
    run("ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-i", wav, "-filter_complex",
        "[1:a]adelay=400|400,apad,aresample=48000[a]", "-map", "0:v", "-map", "[a]", "-c:v", "copy",
        "-c:a", "aac", "-b:a", "160k", "-t", "%.2f" % total, out)
    return out

def main():
    st = lambda n: os.path.join(S, n)
    casts = {k: gif(os.path.join(B, k + ".cast")) for k in ["s1", "s3", "r1", "r2", "r3"]}
    plan = [
        ("00", [("png", st("slide-01.png"), 1)]),
        ("01", [("png", st("slide-02.png"), 1), ("gif", casts["s1"], 3)]),
        ("02", [("png", st("slide-03.png"), 1), ("png", st("meko-knowledge-crop.png"), 1), ("png", st("slide-04.png"), 1)]),
        ("03", [("gif", casts["s3"], 1)]),
        ("04", [("gif", casts["r1"], 1)]),
        ("05", [("gif", casts["r2"], 4), ("png", st("slide-06.png"), 1)]),
        ("06", [("gif", casts["r3"], 1)]),
        ("06b", [("png", st("slide-08.png"), 1)]),
        ("07", [("png", st("meko-review-crop.png"), 1), ("png", st("meko-kiro-crop.png"), 1)]),
        ("08", [("png", st("slide-10.png"), 1), ("png", st("slide-11.png"), 3), ("png", st("slide-12.png"), 3)]),
        ("09", [("png", st("slide-15.png"), 2), ("png", st("site-1.png"), 1), ("png", st("slide-16.png"), 2)]),
    ]
    scenes = [scene(k, parts) for k, parts in plan]
    lst = os.path.join(B, "l-all.txt")
    open(lst, "w").write("".join("file '%s'\n" % s for s in scenes))
    out = os.path.join(B, "ratchet-demo.mp4")
    run("ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-movflags", "+faststart", out)
    print(json.dumps({"video": out, "seconds": round(dur(out), 1), "scenes": [round(dur(s), 1) for s in scenes]}))

if __name__ == "__main__":
    main()
