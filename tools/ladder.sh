# bash tools/ladder.sh [racks per pairing] [pairing...], such as "Rookie Casual"   Plays every AI pairing that has a target in SPEC 13.6, ten racks' worth of processes at a time.
cd "$(dirname "$0")/.."; N=${1:-1000}; shift; [ $# -eq 0 ] && set -- "Rookie Casual" "Casual Club" "Club Pro" "Pro Master" "Rookie Master"; D=tools/scratch/ladder; mkdir -p $D; rm -f $D/*.txt; P=$((N/20))
for p in "$@"; do for s in $(seq 1 20); do echo "$p $s"; done; done | xargs -P 10 -L 1 bash -c 'node tools/tournament.ts 8ball '$P' $0 $1 $(($2*9000)) > '$D'/$0-$1-$2.txt 2>&1'
python - $D <<'P'
import re,glob,sys
for p in ('Rookie-Casual','Casual-Club','Club-Pro','Pro-Master','Rookie-Master'):
    a=b=0; mx=0; bad=0
    for f in glob.glob(f'{sys.argv[1]}/{p}-*.txt'):
        l=open(f,encoding='utf-8').read(); m=re.search(r': (\d+)-(\d+)',l)
        if not m: bad+=1; print(l[-300:]); continue
        a+=int(m[1]); b+=int(m[2]); mx=max([mx]+[int(x) for x in re.findall(r'max (\d+) ms',l)])
    if not a+b: continue
    lo,hi=(1,5) if p=='Rookie-Master' else (25,40); w=100*a/max(1,a+b); print(f"{'ok  ' if lo<=w<=hi and not bad else 'OUT '} {p}: lower level won {a} of {a+b}, {w:.1f}% (target {lo} to {hi}%), slowest decision {mx} ms, errors {bad}")
P
