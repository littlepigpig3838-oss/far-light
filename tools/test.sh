#!/bin/sh
# 把測試分項平行跑：sh tools/test.sh（一項跑完就補下一項）
cd "$(dirname "$0")/.." || exit 1
D=$(mktemp -d); export D; trap 'rm -rf "$D"' EXIT
grep -o "^test('[^']*'" test/sim.test.ts | sed "s/^test('//;s/'$//" > "$D/names"
cat > "$D/one.sh" <<'S'
n=$(sed -n "$1p" "$D/names"); p=$(printf '%s' "$n" | sed 's/[][\\.*^$()+?{}|/]/\\&/g')
timeout 80 node --test --test-reporter=spec --test-name-pattern="^$p\$" test/sim.test.ts > "$D/$1.log" 2>&1; c=$?; [ $c -ne 0 ] || grep -q "pass 1$" "$D/$1.log" || { c=9; echo "沒有剛好跑到一項" >> "$D/$1.log"; }; echo "exit $c $n" >> "$D/$1.log"
S
seq 1 "$(wc -l < "$D/names")" | xargs -P "${JOBS:-6}" -n 1 sh "$D/one.sh"
for f in "$D"/*.log; do tail -1 "$f"; done | sort
dup=$(sort "$D/names" | uniq -d); [ -z "$dup" ] || echo "名稱重複：$dup"
echo "--- 失敗細節"; for f in "$D"/*.log; do tail -1 "$f" | grep -q "exit 0" || grep -vE "^ *at |^$|^T\+" "$f" | head -14 | cut -c1-300; done
bad=0; for f in "$D"/*.log; do tail -1 "$f" | grep -q "exit 0" || bad=$((bad+1)); done; echo "失敗 $bad 項"; [ "$bad" -eq 0 ]
