cd "$(dirname "$0")/.."; S=$(mktemp -d); trap 'rm -rf "$S"' EXIT
for g in ${*:-rust mist ring rime hidden-1}; do timeout 60 node tools/voyage.ts $g > "$S/v_$g.txt" 2>&1 & done; wait
for g in ${*:-rust mist ring rime hidden-1}; do echo "=== $g"; cut -c1-190 "$S/v_$g.txt" | head -${N:-34}; echo ...; tail -4 "$S/v_$g.txt" | cut -c1-330; done
