#!/usr/bin/env bash
# Neon Vice — asset setup script
# Run once: bash tools/setup.sh
set -e

ASSETS_VC=~/Downloads/assets-vc
ASSETS_RR=~/Downloads/assets-rr
PUBLIC=./public

echo "[setup] Creating public asset dirs..."
mkdir -p "$PUBLIC/maps" "$PUBLIC/vehicles"

echo "[setup] Symlinking map chunks..."
for i in 1 2 3 4 5 6; do
  SRC="$ASSETS_VC/bolum${i}.glb"
  DST="$PUBLIC/maps/bolum${i}.glb"
  if [ -f "$SRC" ]; then
    ln -sf "$(realpath "$SRC")" "$DST" 2>/dev/null || cp "$SRC" "$DST"
    echo "  map chunk $i OK"
  else
    echo "  WARN: $SRC not found, skipping"
  fi
done

echo "[setup] Extracting vehicle assets..."
TMP=$(mktemp -d)
trap "rm -rf $TMP" EXIT

unzip -q "$ASSETS_RR/rr-cars-full-pack.zip" -d "$TMP/full"

# Pick 6 cars as the v1 lineup (chosen by model variety / file size)
CAR_MODELS="24 43 49 63 72 79"
for m in $CAR_MODELS; do
  SRC="$TMP/full/model_${m}.obj"
  if [ -f "$SRC" ]; then
    cp "$SRC" "$PUBLIC/vehicles/car_${m}.obj"
    echo "  car model_${m} OK"
  fi
done

# Copy all textures (shared pool, referenced by name in OBJ material groups)
cp "$TMP/full/"*.png "$PUBLIC/vehicles/" 2>/dev/null || true

echo "[setup] Done. Run: npm run dev"
