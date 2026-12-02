#!/usr/bin/env bash
# Download OpenStreetMap data for the campus as 3x3 tiles from the OSM API.
# Usage: bash scripts/fetch_osm.sh raw    (then: python3 scripts/process.py raw campus.json)
set -euo pipefail
OUT=${1:-raw}; mkdir -p "$OUT"
W=-88.2400; S=40.0950; E=-88.2170; N=40.1170; n=0
for i in 0 1 2; do for j in 0 1 2; do
  n=$((n+1))
  b=$(python3 -c "W,S,E,N=$W,$S,$E,$N;i,j=$i,$j;print(f'{W+(E-W)*i/3:.5f},{S+(N-S)*j/3:.5f},{W+(E-W)*(i+1)/3:.5f},{S+(N-S)*(j+1)/3:.5f}')")
  curl -sf -H "User-Agent: illinois-simulator-builder" -o "$OUT/tile_$n.json" "https://api.openstreetmap.org/api/0.6/map.json?bbox=$b"
  echo "tile $n $b"; sleep 1
done; done
