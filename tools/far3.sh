# 用三種反應速度同時飛同一趟：sh tools/far3.sh 望月 moon [其他選項]
S=$(mktemp -d); echo "紀錄在 $S"; for w in .5 .8 1.1; do (F="tools/_f$1$2$w.ts"; sed "s/o.delay ?? .8/o.delay ?? $w/;s/endsWith('faraway.ts')/includes('_f')/;s/55_000/25_000/" tools/faraway.ts > "$F"; timeout 45 node "$F" "$@" log > "$S/far-$2-$w.txt"; rm -f "$F"; echo "反應 $w 秒: $(tail -1 "$S/far-$2-$w.txt")") & done; wait
