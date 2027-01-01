# 星球示範火箭全部試飛：sh tools/missions.sh [每步秒數] [只飛名稱含此字]
D=${1:-.1}; S=$(mktemp -d); trap 'rm -rf "$S"' EXIT; node -e "import('./src/sim/missions.ts').then(m=>{for(const b of m.PLACES)for(const k of m.loads(b)){const n=m.nameOf(b,k);const T=k==='sat'?['orbit']:k==='rover'?['rover']:m.thick(b)?['land']:['round'];for(const t of T)console.log(n,t,b.id)}})" | grep "${2:-.}" > "$S/ms.txt"
xargs -P 4 -L 1 sh -c 'timeout 58 node tools/orders.ts "$0" $1 $2 '$D' || { echo "$0 $1 失敗或逾時"; exit 1; }' < "$S/ms.txt"
