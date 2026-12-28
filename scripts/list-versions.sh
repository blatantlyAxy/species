#!/usr/bin/env bash
# Print every Mayfly version as label<TAB>commit<TAB>note<TAB>summary, oldest first.
# A version is the last commit on `dev` whose package.json carries it; its summary is the subject of the first
# commit that brought it in. extras.tsv adds builds that never reached dev's history in that form
# (label<TAB>ref<TAB>note<TAB>optional summary), each placed by version order.
set -eu
REPO=$1; EXTRAS=$2; DEV=${3:-origin/dev}
tmp=$(mktemp)
for h in $(git -C "$REPO" rev-list --reverse --topo-order "$DEV"); do
  v=$(git -C "$REPO" show "$h:package.json" 2>/dev/null | grep -m1 '"version"' | sed 's/.*: *"\(.*\)".*/\1/') || true
  [ -n "$v" ] || continue
  p=$(git -C "$REPO" rev-list --parents -n1 "$h" | wc -w)
  printf '%s\t%s\t%s\n' "$v" "$h" "$p" >> "$tmp"
done
clean() { sed -E 's/^(Species |v)?[0-9]+\.[0-9]+\.[0-9]+( preview)?:? *//; s/ *\((#[0-9]+|v[0-9.]+)\)//g; s/\t/ /g'; }
devhead=$(git -C "$REPO" rev-parse "$DEV")
{
  awk -F'\t' '{last[$1]=$2; if(!($1 in first) && $3==2) first[$1]=$2; if(!($1 in seen)){seen[$1]=1; o[++n]=$1}}
    END{for(i=1;i<=n;i++){v=o[i]; f=(v in first)?first[v]:last[v]; print v"\t"last[v]"\t"f}}' "$tmp" |
  while IFS=$'\t' read -r v last first; do
    note=""; src=$first
    if [ "$last" = "$devhead" ]; then note="Latest on dev"; src=$last; fi
    printf '%s\t%s\t%s\t%s\n' "$v" "$last" "$note" "$(git -C "$REPO" log -1 --format=%s "$src" | clean)"
  done
  while IFS=$'\t' read -r label ref note summary; do
    [ -n "$label" ] || continue
    c=$(git -C "$REPO" rev-parse "$ref")
    [ -n "$summary" ] || summary=$(git -C "$REPO" log -1 --format=%s "$c" | clean)
    printf '%s\t%s\t%s\t%s\n' "$label" "$c" "$note" "$summary"
  done < "$EXTRAS"
} | sort -t$'\t' -k1,1V
rm -f "$tmp"
