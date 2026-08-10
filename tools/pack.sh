#!/bin/bash
# 研究室の計算機へ運ぶための書庫を作る。
#
#   tools/pack.sh [出力先]
#
# 既定の出力先は /tmp/arena.tgz。
#
# git clone ではなく作業ディレクトリを固める。講義シナリオは arena 側で
# .gitignore してあり（正本は CompOutline）、clone には入らないためである。
# 代わりに、入っているべきものが入っているかをここで確かめる。
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
OUT="${1:-/tmp/arena.tgz}"

# macOS が ._ で始まる伴走ファイルを混ぜるのを止める
export COPYFILE_DISABLE=1

tar czf "$OUT" -C "$ROOT" \
  --exclude=.git \
  --exclude=__pycache__ \
  --exclude='*.pyc' \
  --exclude='*.sqlite3' \
  --exclude='*.sqlite3-wal' \
  --exclude='*.sqlite3-shm' \
  .

echo "作成: $OUT ($(du -h "$OUT" | cut -f1))"

# 入っているべきものを確かめる。忘れると相手側で初めて気づくことになる。
missing=0
for path in \
  webarena/server.py \
  webarena/static/index.html \
  webarena/static/teacher.html \
  tools/crunch.py \
  tests/test_webarena.py
do
  if ! tar tzf "$OUT" | grep -qx "./$path"; then
    echo "  ✗ 入っていない: $path" >&2
    missing=1
  fi
done

lectures=$(tar tzf "$OUT" | grep -c 'webarena/data/scenarios/lec[0-9]*_.*\.json' || true)
echo "  講義シナリオ: ${lectures}本"
if [ "$lectures" -ne 13 ]; then
  echo "  ✗ 13本あるはず。CompOutline から配置してください:" >&2
  echo "      ~/Documents/Playground/CompOutline/assessment/tools/install.sh $ROOT" >&2
  missing=1
fi

junk=$(tar tzf "$OUT" | grep -cE '\.git/|__pycache__|\.sqlite3|/\._' || true)
if [ "$junk" -ne 0 ]; then
  echo "  ✗ 余計なファイルが ${junk}件 入っています" >&2
  missing=1
fi

[ "$missing" -eq 0 ] || exit 1
echo "  ✓ 中身を確認しました"
