# Speech-to-text check of the narration clips (I cannot listen to them): transcribe each
# nar/<key>.voice.wav with Whisper and print it next to the script text.
import glob, os, re
from faster_whisper import WhisperModel
HERE = os.path.dirname(os.path.abspath(__file__))
model = WhisperModel("small.en", device="cpu", compute_type="int8")
norm = lambda s: re.sub(r"[^a-z0-9 ]", "", s.lower()).split()
for wav in sorted(glob.glob(os.path.join(HERE, "*.voice.wav"))):
    key = os.path.basename(wav)[:-10]
    want = open(os.path.join(HERE, key + ".txt")).read().strip()
    segs, info = model.transcribe(wav, beam_size=5)
    got = " ".join(s.text.strip() for s in segs)
    print("== %s (%.1f s): script %d words, heard %d words" % (key, info.duration, len(norm(want)), len(norm(got))))
    print("   HEARD:", got, flush=True)
