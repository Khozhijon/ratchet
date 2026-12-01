#!/bin/sh
# Narration with Chatterbox's built-in default voice (no cloning), on CPU in a container,
# capped at 3 CPUs / 3 threads and started only while the 5-minute load is under 15.
#   video/narrate.sh [KEY...]   -> video/nar/<key>.voice.wav for each video/nar/<key>.txt
# The model cache is shared with the QNX entry (qnx/captures/video/tts-cache), so nothing is re-downloaded.
set -e
cd "$(dirname "$0")"
CACHE=/Users/khozhi/LocationKH/qnx/captures/video/tts-cache
until [ "$(python3 -c 'import os;print(int(os.getloadavg()[1] < 15))')" = 1 ]; do echo "load high, waiting"; sleep 120; done
nice -n 19 docker run --rm --cpus=3 -e OMP_NUM_THREADS=3 -e MKL_NUM_THREADS=3 \
  -v "$PWD/nar":/v/nar -v "$CACHE":/v/tts-cache -w /v -e HF_HOME=/v/tts-cache/hf -e PIP_CACHE_DIR=/v/tts-cache/pip \
  python:3.11-slim sh -c "apt-get update -qq >/dev/null && apt-get install -y -qq libgomp1 libsndfile1 >/dev/null 2>&1; pip install -q --root-user-action=ignore chatterbox-tts soundfile 2>&1 | tail -3; python /v/nar/chatterbox_gen.py all $*"
