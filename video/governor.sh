#!/bin/sh
# Pauses the narration container while the 5-minute load is 15 or more, resumes it under 14.
# Stops by itself when no python:3.11-slim container is left.
while :; do
  C=$(docker ps -q --filter ancestor=python:3.11-slim | head -1)
  [ -z "$C" ] && { echo "no narration container, done"; exit 0; }
  L=$(python3 -c 'import os;print(os.getloadavg()[1])')
  S=$(docker inspect -f '{{.State.Paused}}' "$C")
  if [ "$(python3 -c "print(int($L >= 15))")" = 1 ] && [ "$S" = false ]; then docker pause "$C" >/dev/null; echo "$(date +%H:%M) load $L: paused"; fi
  if [ "$(python3 -c "print(int($L < 14))")" = 1 ] && [ "$S" = true ]; then docker unpause "$C" >/dev/null; echo "$(date +%H:%M) load $L: resumed"; fi
  sleep 60
done
