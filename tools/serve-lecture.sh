#!/bin/bash
# 研究室の計算機で、講義の理解度確認を動かす。
#
#   tools/serve-lecture.sh [--gpus N] [--port N] [--db パス] [--model 名前]
#
# GPU 1枚につき Ollama を1つ立て、arena に口を並べて渡す。
# 起動前に、実測で踏んだ落とし穴を機械で確かめる。
#
#   - CUDA で動いているか（Vulkan を選ぶと生成が5〜6分の1になる）
#   - モデルが入っているか（無いと 404 になる）
#   - 枠の数と口の数が揃っているか（揃わないとカードが遊ぶ）
#
# 既に動いている ollama serve は止めない。港が塞がっていれば止めて、
# その旨を伝える。勝手に落とすと、他の人の作業を壊しうる。
set -euo pipefail

GPUS=2
PORT=8000
DB="$HOME/.local/share/cyber-arena/arena.sqlite3"
MODEL="gemma4:latest"
BASE_OLLAMA_PORT=11434
LOG_DIR="${TMPDIR:-/tmp}"

while [ $# -gt 0 ]; do
  case "$1" in
    --gpus)  GPUS="$2";  shift 2 ;;
    --port)  PORT="$2";  shift 2 ;;
    --db)    DB="$2";    shift 2 ;;
    --model) MODEL="$2"; shift 2 ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) echo "不明な引数: $1" >&2; exit 2 ;;
  esac
done

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
cd "$ROOT"

say() { printf '%s\n' "$*"; }
die() { printf '✗ %s\n' "$*" >&2; exit 1; }

# ---- 1. Ollama を GPU ごとに立てる ----------------------------------------
endpoints=""
for i in $(seq 0 $((GPUS - 1))); do
  port=$((BASE_OLLAMA_PORT + i))
  log="$LOG_DIR/ollama$i.log"

  if curl -sf -o /dev/null "http://127.0.0.1:$port/api/version"; then
    say "port $port: すでに動いています（そのまま使います）"
  else
    if lsof -iTCP:"$port" -sTCP:LISTEN -t >/dev/null 2>&1; then
      die "port $port は別のプロセスが使っています。止めてからやり直してください"
    fi
    say "port $port: GPU $i で起動します"
    # OLLAMA_VULKAN=0 が要点。NVIDIA でも Vulkan を選ぶことがあり、
    # そうなると生成が CUDA の5〜6分の1になる。nvidia-smi では
    # 両カードが回っているので、GPU の使用だけ見ても気づけない。
    CUDA_VISIBLE_DEVICES="$i" \
    OLLAMA_HOST="127.0.0.1:$port" \
    OLLAMA_VULKAN=0 \
    OLLAMA_KEEP_ALIVE=-1 \
    OLLAMA_CONTEXT_LENGTH=8192 \
      nohup ollama serve > "$log" 2>&1 &
    for _ in $(seq 1 30); do
      curl -sf -o /dev/null "http://127.0.0.1:$port/api/version" && break
      sleep 1
    done
    curl -sf -o /dev/null "http://127.0.0.1:$port/api/version" \
      || die "port $port が上がりませんでした。$log を見てください"
  fi

  # モデルが無いと 404 になる。エラー本文にモデル名が出るが、先に確かめる。
  if ! curl -sf "http://127.0.0.1:$port/api/tags" \
       | grep -q "\"$MODEL\""; then
    die "port $port に $MODEL が入っていません: OLLAMA_HOST=127.0.0.1:$port ollama pull $MODEL"
  fi

  # 1回空打ちして載せる。載せないと backend がログに出ない。
  curl -sf "http://127.0.0.1:$port/api/chat" -d \
    "{\"model\":\"$MODEL\",\"think\":false,\"stream\":false,\"messages\":[{\"role\":\"user\",\"content\":\"ok\"}],\"options\":{\"num_predict\":1}}" \
    > /dev/null || die "port $port で推論できませんでした"

  # 該当なしで grep が 1 を返すので、set -e に食われないようにする
  backend=$( (grep -o 'selecting GPU backend[^"]*library=[A-Za-z]*' "$log" 2>/dev/null \
              || true) | tail -1 | sed 's/.*library=//')
  case "$backend" in
    CUDA) say "  backend: CUDA" ;;
    "")   say "  backend: 判別できません（$log を確認してください）" ;;
    *)    die "backend が $backend です。CUDA になっていません。OLLAMA_VULKAN=0 を確かめてください" ;;
  esac

  endpoints="${endpoints:+$endpoints,}http://127.0.0.1:$port/api/chat"
done

# ---- 2. 生成速度を測って記録に残す ----------------------------------------
say ""
say "生成速度（目安: RTX 6000 Ada / CUDA で 120 tok/s 以上）"
for i in $(seq 0 $((GPUS - 1))); do
  port=$((BASE_OLLAMA_PORT + i))
  curl -sf "http://127.0.0.1:$port/api/chat" -d \
    "{\"model\":\"$MODEL\",\"think\":false,\"stream\":false,\"messages\":[{\"role\":\"user\",\"content\":\"チューリングマシンの構成要素を200字程度で説明してください。\"}],\"options\":{\"temperature\":0,\"seed\":42,\"num_predict\":300}}" \
    | python3 -c "
import json, sys
d = json.load(sys.stdin)
rate = d['eval_count'] / (d['eval_duration'] / 1e9)
mark = '' if rate >= 100 else '   ← 遅い。backend を確かめてください'
print(f'  port $port: {rate:.0f} tok/s{mark}')"
done

# ---- 3. arena を立てる ----------------------------------------------------
mkdir -p "$(dirname "$DB")"
say ""
say "arena を起動します（Ctrl-C で終了）"
say "  学生:  http://$(hostname -f 2>/dev/null || hostname):$PORT/lecture"
say "  教員:  http://$(hostname -f 2>/dev/null || hostname):$PORT/teacher"
say "  競技:  http://$(hostname -f 2>/dev/null || hostname):$PORT/"
say ""

exec env \
  CYBER_ARENA_DEFAULT_PROVIDER=ollama \
  OLLAMA_MODEL="$MODEL" \
  CYBER_ARENA_OLLAMA_URL="$endpoints" \
  CYBER_ARENA_INFERENCE_LIMIT="$GPUS" \
  python3 -m webarena.server --host 0.0.0.0 --port "$PORT" --db "$DB"
