#!/bin/bash
# attend la fin d'un calcul, rend la main tout de suite s'il s'arrete ou se fige ; usage : suivre.sh <run> <max s>
S="$(dirname "$0")/sortie/$1/suivi.log"; n=0; prev=-1; fige=0
while [ $n -lt ${2:-50} ]; do
  grep -qE "TERMINE|ERREUR" "$S" 2>/dev/null && break
  t=$(stat -c %s "$S" 2>/dev/null || echo 0); if [ "$t" = "$prev" ]; then fige=$((fige+1)); else fige=0; fi; prev=$t
  [ $fige -ge ${3:-8} ] && { echo "(plus de nouvelle ligne depuis ${3:-8} s)"; break; }
  sleep 1; n=$((n+1)); done
tail -n ${4:-6} "$S" 2>/dev/null | cut -c1-185
