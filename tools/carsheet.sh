#!/bin/bash
# usage: carsheet.sh out id1 id2 ... (front+rear views, montage)
O=${OUT:-/tmp}; n=$1; shift; i=0; mkdir -p $O/cs; J='['; for c in "$@"; do J="$J{\"n\":\"$c-f\",\"js\":\"show(['$c'],.62,1.3,6.6,9.5)\"},{\"n\":\"$c-r\",\"js\":\"show(['$c'],2.55,1.7,6.6,9.5)\"},"; done; J="${J%,}]"
timeout 110 node tools/shots.mjs "http://localhost:5199/car.html" $O/cs/$n "$J" 640 330 2>&1 | grep -v "^[a-z0-9_A-Z]*-[fr] \[" ; L=""; for c in "$@"; do L="$L $O/cs/$n-$c-f.png $O/cs/$n-$c-r.png"; done
python3 - $L <<'P'
P
k=$(echo $L | wc -w); ffmpeg -y -v error $(for f in $L; do echo -n "-i $f "; done) -filter_complex "$(for ((q=0;q<k;q++)); do echo -n "[$q]"; done)xstack=inputs=$k:layout=$(for ((q=0;q<k;q++)); do c=$((q%4)); r=$((q/4)); [ $q -gt 0 ] && echo -n "|"; echo -n "$(( c*640 ))_$(( r*330 ))"; done)" $O/sheet-$n.png; echo ok
