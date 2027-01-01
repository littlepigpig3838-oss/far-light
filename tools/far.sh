# 用法：sh tools/far.sh "目標 反應秒 船" ...（同時跑，每趟最多 24 秒）
S=$(mktemp -d); echo "紀錄在 $S"; for a in "$@"; do set -- $a; ( n=tools/_f$1$2.ts; sed "s/o.delay ?? .8/o.delay ?? $2/;s/endsWith('faraway.ts')/includes('_f')/;s/55_000/24_000/" tools/faraway.ts > $n; echo "D$2 $(timeout 32 node $n ${3:-遠行} $1 log 2>&1 | tee "$S/f-$1-$2.txt" | tail -1 | cut -c1-170)"; rm -f $n ) & done; wait
