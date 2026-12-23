#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="$ROOT_DIR/adapters/flan-t5-base/model.safetensors"
EXPECTED_SIZE=990345061
URL="https://huggingface.co/google/flan-t5-base/resolve/main/model.safetensors"

mkdir -p "$(dirname "$TARGET")"

echo "Downloading google/flan-t5-base model.safetensors (resumable, target ~944.5 MB)..."
until [ -f "$TARGET" ] && [ "$(stat -f%z "$TARGET" 2>/dev/null || stat -c%s "$TARGET")" -eq "$EXPECTED_SIZE" ]; do
  curl -L -C - --retry 5 --retry-delay 3 --connect-timeout 20 --speed-limit 10000 --speed-time 30 \
    -o "$TARGET" "$URL" || true
  CURRENT="$(stat -f%z "$TARGET" 2>/dev/null || stat -c%s "$TARGET" || echo 0)"
  echo "Progress: $CURRENT / $EXPECTED_SIZE bytes"
  if [ "$CURRENT" -lt "$EXPECTED_SIZE" ]; then
    echo "Connection interrupted — retrying in 3s..."
    sleep 3
  fi
done

echo "Download complete! Verifying live FLAN-T5-Base + Rank-64 LoRA adapter load..."
"$ROOT_DIR/backend/.venv/bin/python" -c "
import sys
sys.path.insert(0, '$ROOT_DIR/backend')
from app.services.flan_t5_service import flan_t5_service
ok, msg = flan_t5_service.load_model()
print('LOAD:', ok, '|', msg)
assert ok, msg
res = flan_t5_service.generate(
    question='Which movies were released after 2000 and have an IMDb rating above 8?',
    schema_text='Node properties: Movie {title: STRING, released: INTEGER, imdbRating: FLOAT} Relationship properties: The relationships: (:Person)-[:ACTED_IN]->(:Movie)',
    num_beams=4,
    allow_schema_fallback=False,
)
print('SAMPLE CYPHER:', res['cypher'])
print('DEVICE:', flan_t5_service.get_status()['device'])
"
echo "Done! Set AUTO_LOAD_MODELS=true in .env and restart uvicorn to enable live FLAN-T5 inference."
