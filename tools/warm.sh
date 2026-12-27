#!/bin/bash
# After a release: asks the file mirror for every file of public/ once, then again for those it refused. tools/warm.sh [commit]
cd "$(dirname "$0")/.."; B=https://cdn.jsdelivr.net/gh/sathvik3115/neon-vice@$(git rev-parse "${1:-HEAD}"); L=$(git ls-files public)
for r in 1 2 3; do L=$(echo "$L" | xargs -P 16 -I{} curl -s -m 60 -o /dev/null -w "%{http_code} {}\n" "$B/{}" | grep -v ^200 | cut -d' ' -f2); [ -z "$L" ] && { echo "all there after round $r"; exit; }; echo "round $r: $(echo "$L" | wc -l) refused"; sleep 5; done
echo "$L"; exit 1
