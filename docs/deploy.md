# 研究室の計算機へのデプロイ

手元の Mac から、GPU の載った計算機に運んで動かす手順。
講義の理解度確認（`/lecture`）を100人規模で使うことを想定している。

実測は RTX 6000 Ada 2枚の機体で行った。**設定を1つ間違えると性能が桁で変わる**ので、
確認の手順まで含めて書いてある。飛ばさないこと。

## 相手側に要るもの

| | 確認 |
| --- | --- |
| Python 3.10 以上 | `python3 -V` |
| Ollama | `ollama -v` |
| NVIDIA ドライバと CUDA | `nvidia-smi` |
| `curl`, `lsof`, `tar` | だいたい入っている |

arena 自体は標準ライブラリだけで動く。`pip install` は要らない。

## 1. 梱包（Mac 側）

```bash
cd ~/Documents/Playground/cyber-social-implementation-arena && tools/pack.sh
```

`/tmp/arena.tgz` ができる。**講義シナリオ13本が入っていることをここで確かめる**
（`.gitignore` してあるので `git clone` には入らない。正本は CompOutline 側）。

13本と出なければ、先に配置する。

```bash
~/Documents/Playground/CompOutline/assessment/tools/install.sh ~/Documents/Playground/cyber-social-implementation-arena
```

## 2. 転送

```bash
scp /tmp/arena.tgz 研究室:/tmp/
```

## 3. 展開（研究室側）

```bash
mkdir -p ~/arena && tar xzf /tmp/arena.tgz -C ~/arena && ls ~/arena/tools/
```

`tar` は無いディレクトリを作らないので、`mkdir -p` を先に。

運べたことを確かめる。GPU も Ollama も要らない。

```bash
cd ~/arena && python3 -m unittest discover -s tests 2>&1 | tail -3
```

`OK` なら中身は揃っている。

## 4. モデルを入れる

GPU 1枚につき Ollama を1つ立てるが、モデルの置き場（`~/.ollama`）は共有なので
**pull は1回でよい**。

```bash
ollama pull gemma4:latest
```

## 5. 起動

```bash
cd ~/arena && tools/serve-lecture.sh --gpus 2 --port 8000
```

このスクリプトが、実測で踏んだ落とし穴を機械で確かめる。

- **CUDA で動いているか。** NVIDIA のカードでも Ollama は Vulkan を選ぶことがあり、
  そうなると生成が **CUDA の5〜6分の1**になる。`nvidia-smi` では両カードが
  75% で回っているので、GPU が使われていることを確かめても気づけない。
  `library=Vulkan` を見つけたら起動を止める
- **モデルが入っているか。** 無いと 404 になる
- **生成速度。** RTX 6000 Ada / CUDA で **120 tok/s 以上**が目安。
  下回ったら backend を疑う

出力がこうなれば正常である。

```
port 11434: GPU 0 で起動します
  backend: CUDA
port 11435: GPU 1 で起動します
  backend: CUDA

生成速度（目安: RTX 6000 Ada / CUDA で 120 tok/s 以上）
  port 11434: 122 tok/s
  port 11435: 137 tok/s

arena を起動します（Ctrl-C で終了）
  学生:  http://koidelab001:8000/lecture
  教員:  http://koidelab001:8000/teacher
  競技:  http://koidelab001:8000/

Inference queue: 2 concurrent, student max wait 600s, background max wait 3600s, max depth 64; 2 observation worker(s).
Ollama endpoints (2):
  slot 0: http://127.0.0.1:11434/api/chat
  slot 1: http://127.0.0.1:11435/api/chat
```

**`Ollama endpoints` の数と `concurrent` の数が一致していること。**
揃っていないとカードが遊ぶ。合わなければ警告が出る。

## 6. 動作確認

### 1人で通す

別の端末から。

```bash
cd ~/arena && python3 tools/crunch.py --base http://127.0.0.1:8000 --students 1
```

`✓ 全員が本物の採点で通った。` を確認する。**`✗` が出たら配ってはいけない。**

所見が作られるまで待って、内容を見る。

```bash
until curl -s http://127.0.0.1:8000/api/queue | python3 -c "import json,sys; o=json.load(sys.stdin)['observations']; print(o); sys.exit(0 if o['pending']+o['running']==0 and o['done'] else 1)"; do sleep 10; done
```

`failed: 0` かつ `done` が増えていること。教員の画面（`/teacher`）で行を開き、
**8観点すべてに引用が付いているか**を見る。

### 負荷をかける

同時受験の上限を知っておく。25人で約14分（実測）。

```bash
python3 tools/crunch.py --base http://127.0.0.1:8000 --students 25
```

読み方は2つ。

- **`✗ N人が代替値で採点された`** — 不味い。推論が制限時間を超え、採点が
  字数から出した数字に落ちている。`CYBER_ARENA_INFERENCE_LIMIT` か
  `CYBER_ARENA_LLM_TIMEOUT` を見直す
- **`△ N人が断られた`** — 設計どおり。混みすぎたら劣化させずに断る。
  画面は20秒おきに5回まで自動で出し直すので、少数なら実害はない

**前の回の所見が残っていると結果が濁る。** DB を変えるか、
`所見 待ち0` を確認してから次を回すこと。

### 画面を見る

**ブラウザで `/lecture` を開いて目で確かめる。** 自動では確認できない。

- 左側に**学籍番号と氏名の欄**が出ているか
- **LLM の設定欄と難易度・モードの選択が消えている**か
- 消えた箇所に**不自然な空白や浮いた区切り線**が残っていないか
- 回の一覧が**第1回から第13回の順**に並んでいるか

## 7. 学生に配るもの

```
http://<研究室の計算機>:8000/lecture
```

学籍番号と氏名を入力して開始する。所要は15〜25分。

学生には**点数が出ない**。「AI は点数をつけません。成績は担当教員が判断します」
と画面に出る。同じ内容の回答でも総合点は 0 から 42 まで散るので、
再現しない数字を成績のように見せないためである。

教員は `/teacher` で提出一覧・所見・対話の全文を読む。**競技側（`/`）は
従来のまま**で、学生の一覧には出ない。

## 8. 常駐させる

授業期間中つけっぱなしにするなら systemd に登録する。
`~/.config/systemd/user/cyber-arena.service`:

```ini
[Unit]
Description=Cyber Social Implementation Arena (lecture)
After=network.target

[Service]
Type=exec
WorkingDirectory=%h/arena
ExecStart=%h/arena/tools/serve-lecture.sh --gpus 2 --port 8000
Restart=on-failure
RestartSec=10

[Install]
WantedBy=default.target
```

```bash
systemctl --user daemon-reload && systemctl --user enable --now cyber-arena
loginctl enable-linger "$USER"   # ログアウトしても残す
```

`loginctl enable-linger` を忘れるとログアウトで落ちる。
**この unit は筆者の手元で試せていない**（Linux と GPU が要るため）。
初回は `systemctl --user status cyber-arena` で確かめること。

再起動しても所見は失われない。`running` のまま残ったものは起動時に積み直し、
`Requeued N observation job(s)` と出る。

## 9. 更新のしかた

Mac で直してから、同じ手順でもう一度運ぶ。

```bash
# Mac
cd ~/Documents/Playground/cyber-social-implementation-arena && tools/pack.sh && scp /tmp/arena.tgz 研究室:/tmp/
```

```bash
# 研究室
systemctl --user stop cyber-arena     # 常駐させている場合
tar xzf /tmp/arena.tgz -C ~/arena
systemctl --user start cyber-arena
```

**DB は上書きされない**（`--exclude='*.sqlite3'`）。提出済みの回答と所見は残る。
テーブルの追加は起動時に自動で行われる。

git 履歴は運ばれないので、研究室側で直した内容を Mac に戻すのは面倒になる。
**研究室側でもコードを育てるなら、リポジトリを push して clone すること。**

## 10. うまくいかないとき

実際に踏んだものだけを挙げる。

| 症状 | 原因 | 対処 |
| --- | --- | --- |
| 遅い（生成が 20〜25 tok/s） | Ollama が Vulkan を選んでいる | `OLLAMA_VULKAN=0`。`nvidia-smi` では気づけないのでログで backend を見る |
| `HTTP 502 ... model 'x' not found` | モデルが入っていない／名前違い | `ollama pull`。`curl .../api/tags` で確認 |
| 所見が8観点揃わない | `think` を渡していない古い版 | 最新を運ぶ。`think:false` が無いと本文が空で返る |
| 採点が代替値になる | 生成が止まらない（古い版）／混雑 | 最新を運ぶ。それでも出るなら並列数と制限時間を見直す |
| `database is locked` | 所見の書き込みが長く握っている（古い版） | 最新を運ぶ |
| カードの片方が遊ぶ | 口の数と枠の数が合っていない | 起動時の警告に従う。`--gpus` を枚数に合わせる |
| 5分ほど放置すると初回が遅い | モデルが VRAM から降りている | `OLLAMA_KEEP_ALIVE=-1`（スクリプトが指定済み） |
| `port 11434 は別のプロセスが使っています` | systemd の ollama が動いている | `sudo systemctl stop ollama && sudo systemctl disable ollama` |

いずれでもないときは、失敗した推論の記録を見る。

```bash
sqlite3 ~/.local/share/cyber-arena/arena.sqlite3 \
  "SELECT purpose, duration_ms/1000||'s', substr(error,1,100) FROM llm_calls WHERE status!='ok' ORDER BY id DESC LIMIT 5;"
```

`duration_ms` が制限時間ちょうどなら詰まり、それより短ければ Ollama 側のエラーで、
本文に理由が出る。

## 11. 計算機を替えたら

**この文書の数字は RTX 6000 Ada 2枚 / CUDA / `gemma4:latest`（Q4_K_M）のものである。**
機体や設定を変えたら測り直すこと。手順は上の「負荷をかける」と同じ。

実測値は [README](../README.md) の「実測値」節にある。
