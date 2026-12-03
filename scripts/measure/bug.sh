#!/usr/bin/env bash
# 仕込みバグの適用と取消し。
#   scripts/measure/bug.sh apply B01 [B02 ...]   指定したバグを適用する（all で全件）
#   scripts/measure/bug.sh revert                適用中のバグをすべて取り消す
#   scripts/measure/bug.sh status                適用中のバグを表示する
set -euo pipefail
cd "$(dirname "$0")/../.."
STATE=.bugs-applied

case "${1:-status}" in
  apply)
    shift
    [ "${1:-}" = all ] && set -- $(ls demo/seeded-bugs/*.patch | xargs -n1 basename | sed 's/\.patch$//')
    for id in "$@"; do
      git apply "demo/seeded-bugs/$id.patch"
      echo "$id" >> "$STATE"
      echo "applied $id"
    done
    ;;
  revert)
    [ -f "$STATE" ] || { echo "no bugs applied"; exit 0; }
    tac "$STATE" | while read -r id; do
      git apply -R "demo/seeded-bugs/$id.patch"
      echo "reverted $id"
    done
    rm -f "$STATE"
    ;;
  status)
    [ -f "$STATE" ] && cat "$STATE" || echo "no bugs applied"
    ;;
  *)
    echo "usage: scripts/measure/bug.sh apply <ID...|all> | revert | status" >&2
    exit 2
    ;;
esac
