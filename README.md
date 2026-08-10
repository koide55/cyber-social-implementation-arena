# Cyber Social Implementation Arena MVP

LLMを使った、サイバー社会実装力評価・訓練用の個人向けWebプロトタイプです。
既定では練習用3問シナリオ、OpenAI ChatGPT、`gpt-5.5` を使います。

## 起動

Docker Composeで起動する場合は、次のようにします。学生向けの詳しい手順は `README_STUDENTS.md` を参照してください。

```bash
cp .env.example .env
docker compose up --build
```

Docker Hubのpreviewイメージを使う場合は、ローカルビルドの代わりに次のように起動できます。

```bash
docker compose -f docker-compose.preview.yml pull
docker compose -f docker-compose.preview.yml up
```

ブラウザで `http://127.0.0.1:8000` を開きます。`.env.example` の
`OPENAI_API_KEY`、`BASIC_AUTH_USERNAME`、`BASIC_AUTH_PASSWORD` は公開前に
必ず自分の値へ変更してください。

Pythonで直接起動する場合は、次のようにします。

```bash
python3 -m webarena.server --host 127.0.0.1 --port 8000
```

ブラウザで `http://127.0.0.1:8000` を開きます。

Ollamaを使う場合は、バックエンドだけが `http://127.0.0.1:11434/api/chat` に接続します。ブラウザ側のJavaScriptからOllamaへ直接アクセスする処理はありません。

```bash
OLLAMA_MODEL=llama4 python3 -m webarena.server --port 8000
```

画面左側の `LLM` と `モデル` で、セッション開始時に使うプロバイダとモデルを変更できます。開始したセッションは、その時点のプロバイダとモデルを保存し、途中で設定を変えても進行中セッションには影響しません。

開始時には短い接続テストを実行します。LLMに接続できない場合、競技は開始されず、接続エラーが画面に表示されます。`テスト` ボタンで事前に手動確認することもできます。

## OpenAI ChatGPT

OpenAI ChatGPTを使う場合は、`.env` にAPIキーを設定するか、画面左側で `OpenAI ChatGPT` を選び、モデル名を入力して、OpenAI APIキーを登録します。APIキーはブラウザのJavaScriptからOpenAIへ直接送られず、ローカルバックエンドだけが `https://api.openai.com/v1/chat/completions` に接続します。

OpenAI向けリクエストでは、`gpt-5.5` などデフォルト温度のみ対応するモデルとの互換性を優先し、`temperature` は明示指定しません。

APIキーはローカルSQLiteに保存できます。環境変数を使う場合は次のように起動します。

```bash
OPENAI_API_KEY=sk-... OPENAI_MODEL=gpt-5.5 python3 -m webarena.server --port 8000
```

環境変数 `OPENAI_API_KEY` がある場合は、画面で登録したキーより優先されます。

## 既定値とBasic認証

AWSなど外部からアクセスできる場所へ置く場合は、最低限Basic認証を有効にしてください。

```env
CYBER_ARENA_DEFAULT_SCENARIO_ID=practice_ai_interview_minimal
CYBER_ARENA_DEFAULT_PROVIDER=openai
OPENAI_MODEL=gpt-5.5
OPENAI_API_KEY=sk-...
BASIC_AUTH_USERNAME=arena
BASIC_AUTH_PASSWORD=long-random-password
```

`BASIC_AUTH_USERNAME` と `BASIC_AUTH_PASSWORD` の両方が設定されている場合、`/healthz` を除く画面とAPIにBasic認証がかかります。APIキーはDockerイメージに含めず、AWS側の環境変数か `.env` で渡してください。

PythonのCA証明書設定が欠けている環境では、バックエンドが `/etc/ssl/cert.pem` など既存のCA証明書束を自動利用します。明示したい場合は次のように起動できます。

```bash
SSL_CERT_FILE=/etc/ssl/cert.pem python3 -m webarena.server --port 8000
```

Ollamaが未起動またはモデル未導入の場合でも、記者質問と採点は開発用フォールバックで完走できます。

## 実装範囲

- 複数シナリオ: 練習用、生成AI、病院、中小企業、学校、自治体、災害、研究、採用など
- シナリオのカテゴリ分類（`webarena/data/categories.json`）と、カテゴリ→シナリオの2段階選択UI
- シナリオごとの固定質問数を持つ状態機械
- プレイヤ回答のガードレール判定
- SQLiteへのセッション、ターン、採点JSON保存
- Ollama Adapterによるバックエンド経由のLLM呼び出し
- OpenAI Chat Completions APIによるChatGPT利用
- 画面からのプロバイダ・モデル変更とOpenAI APIキー登録
- 練習用シナリオ、OpenAI、gpt-5.5 の既定設定
- Basic認証による簡易アクセス制限
- 競技開始前のLLM接続テスト
- 10問完了後の採点結果表示
- 研究分析向けJSONエクスポート

## 講義の理解度確認

大学の講義で、各回の終わりに受講者が対話し、教員が成績の参考資料として読む
使い方に対応している。シナリオが `requires_student` を立てている場合だけ、
開始時に学籍番号と氏名の入力を求める。既存のシナリオは今までどおり匿名で使える。

**ここで行うのは同定であって本人確認ではない。** なりすましを防ぐには
大学の認証基盤（学認など）に載せる必要がある。

教員用の一覧は `/teacher` にある。100人ぶんの自由記述を毎週すべて読むのは
現実的でないため、目を通すべきものを浮かせる。

- 観点は A / B / C の帯だけを出す。数値を見せると成績に見えてしまうため
- 「要確認」は不正の判定ではなく、機械では判断しきれないという印である
  （未完了、回答が短い／長い、所要時間が短い、講義固有語が少ない、
  観点により評価が割れている、ガードレール抵触）
- 行を開くと、観点ごとの所見（帯・所見文・根拠の引用）と対話の全文が開く

**成績は教員が判断する。AI は点数をつけない。**

学生の画面にも点数を出さない（`requires_student` を持つシナリオのみ）。
同じ内容の回答でも総合点は 0 から 42 まで散ることを実測で確かめた。
採点は `temperature=0.1` で、質問文も毎回生成されるためである。
再現しない数字を見せると「なぜ自分は0点か」という話になるが、
それは答えの質の差ではない。

画面で隠すだけでは開発者ツールや JSON の書き出しで見えるので、
**応答から落としてある**。言葉の講評は残す。数字は成績に見えるが、
言葉は学びに使えるため。競技として使う既存のシナリオでは点数に意味があるので、
そちらは変えていない。

### 所見のつくり方

ルーブリックの各項目に `anchors`（A / B / C の判定の目安）があるシナリオでは、
採点のあとに観点ごとの所見を作る。既存のシナリオは `anchors` を持たないので、
振る舞いは変わらない。`CYBER_ARENA_OBSERVATIONS=0` で止められる。

- **観点ごとに1回ずつ呼ぶ。** まとめて書かせると判定が甘くなり、
  字数も守られないことを実測で確認している
- 項目に `questions` があれば、その問だけを見て判定する。
  全問を渡すと目立つ誤答に引きずられる
- 項目に `trap`（その問に仕込んだ誤った前提）があれば、それも渡す。
  部分的に正しい記述を含む同意は、汎用の基準だけでは見逃される
- `temperature=0` で呼ぶ。同じ回答には必ず同じ所見が出るようにするため。
  後から「なぜこの所見か」を再現できないと、成績の参考資料として
  説明責任を果たせない
- **引用が学生の発言に実在するかを機械で確かめる。**
  実在しないものは記録には残すが、画面には出さない。
  捏造された根拠は、根拠がないより悪い

`gemma4:latest` で8観点あたり約10秒。`llama4` のような大きなモデルでは
数分かかるので、この用途には向かない。

所見づくりは学生の待ち時間から外してある。詳しくは次節。

### 締切前の順番待ち

宿題として出すので、締切前に集中する。ローカルの LLM は1台なので、
順番待ちをどう扱うかが動くかどうかを分ける。

**いちばん効いたのは思考を止めることだった。** `think: false` を指定しないと、
`gemma4` は思考に1233字を使ってから本文108字を書く（実測）。生成の上限に達すると
本文が空で返り、所見が黙って落ちる。上限を入れる前は思考が伸び続け、
採点が300秒の制限時間に達していた。**これが詰まりの本体である。**

止めた前後（手元の Mac / 学生1人 / 全10問）:

| | 止める前 | 止めたあと |
| --- | ---: | ---: |
| 学生1人が終わるまで | 151秒 | **23.5秒** |
| 採点1回 | 57秒 | **10.3秒** |
| 所見1回 | 約14秒 | **2.0秒** |

`dryrun.py` には最初から入れていたのに、arena に入れ忘れていた。
**この文書の他の数字も、止める前に測ったものは過大である。**

**もう1つ。** 改修前は推論の制限時間が60秒だったので、**学生が6人同時に
終わるだけで6人全員が制限時間を超え**、採点は `deterministic_fallback`
（字数などから機械的に出す代替値）に落ちていた。HTTP は 200 を返し、
画面には点数が出る。**静かに壊れる**のが厄介だった。

**GPU 1枚では並列にしても速くならない。** 学生6人・全10問を通した実測で、
並列1で648秒、並列4で676秒。処理量は変わらず、1件あたりの待ち時間だけが
伸びる。並列4では6人全員が代替値に落ち、並列1では5人が本物の採点で通った。
小さなプロンプトで測ると並列4のほうが3倍速く見えるが、実際の講義プロンプトでは
1件で GPU が埋まるので、その差は消える。**既定は並列1。**

**GPU が複数あるなら話は別で、枚数だけ並列にできる。** 次節。

4つ直した。

- **所見を学生の待ち時間から外す。** 所見は教員が読むもので、学生は待たなくてよい。
  `observation_jobs` に積んで、`ObservationWorker` が後ろで片づける。
  これで混む場所が 9回/人 から 1回/人 に減る。途中で再起動しても、
  起動時に積み直すので落ちない
- **推論を1本の列に通す**（`InferenceQueue`）。先に来た人が先に通る。
  `Semaphore` は順番を守らないので自前で持っている。
  待ちすぎたら 503 と「いま混んでいます」を返す。
  黙って待たせて制限時間で劣化させるより、出し直してもらうほうがよい
- **推論の制限時間は詰まりの検出に使う**（既定 300 秒）。
  混雑を捌くのは列の仕事で、制限時間の仕事ではない
- **所見は観点ごとに確定させる。** まとめて最後に書くと、8回の推論のあいだ
  SQLite の書き込みロックを握り続け、答え終わった学生が
  `database is locked` で弾かれる。これも実際に起きた
- **生成量に上限を置く**（`NUM_PREDICT`）。思考を止めれば大半は防げるが、
  配列に `maxItems` がないと「もう1要素」を足し続けられるので背板として要る。
  実測の応答は採点で最大1424字なので、その2倍以上を上限にしてある。
  **詰めすぎると JSON が途中で切れて代替値に落ちる**ので、切り詰める目的で
  下げてはいけない
- **所見づくりは学生より後回しにする**（`BACKGROUND`）。同じ列に並べていたため、
  締切前に所見づくりが学生の質問づくりを押しのけていた。
  12人での実測で待ち時間が倍になった。列に入るのが遅くても、
  学生の推論が先に通る

503 を受け取った画面は、20秒おきに5回まで自動で出し直す。
それでも駄目だった学生は、同じ回答をもう一度送れば採点だけやり直す
（回答は記録済みなので二重には積まれない）。

採点は一度で諦めず、既定2回やり直す（`CYBER_ARENA_SCORE_ATTEMPTS`）。
それでも駄目なら代替値になり、教員の一覧に「採点が代替値（LLM に届いていない）」
の印が出る。所見が8観点揃わなかったときも「所見が作れていない観点 N件」と出す。
黙って飛ばすと、教員は見落としたのか作れなかったのか区別できない。

`/api/queue` で待ち行列の中身が見える。

| 環境変数 | 既定 | 何を決めるか |
| --- | ---: | --- |
| `CYBER_ARENA_INFERENCE_LIMIT` | 1 | 同時に走らせる推論の数 |
| `CYBER_ARENA_QUEUE_MAX_WAIT` | 600 | 学生を何秒待たせたら 503 を返すか |
| `CYBER_ARENA_BACKGROUND_MAX_WAIT` | 3600 | 所見づくりが順番を待てる上限 |
| `CYBER_ARENA_QUEUE_MAX_DEPTH` | 64 | 何件たまったらその場で断るか |
| `CYBER_ARENA_LLM_TIMEOUT` | 300 | 推論1回の制限時間（詰まりの検出） |
| `CYBER_ARENA_OBSERVATION_WORKERS` | 枠の数 | 所見づくりの働き手の数 |
| `CYBER_ARENA_OLLAMA_URL` | `http://127.0.0.1:11434/api/chat` | 推論の口。カンマ区切りで複数 |

推論には2つの優先度がある。学生が画面の前で待っているもの（質問づくり・採点）が
`INTERACTIVE`、教員があとで読むもの（所見づくり）が `BACKGROUND`。
所見は待たせても誰も困らないので、常に後回しにする。

後回しにする以上、**混んでいるあいだ通らないのが正しい。** そのため

- 待てる時間を学生より長く取る（既定1時間）。学生と同じ600秒にしていたため、
  12人の実測で最長498.8秒に達し、25人なら超えて所見が捨てられるところだった
- 順番が来なかったことを失敗に数えない。数えていたため3回で見捨てていた
- `/api/queue` は学生の待ちと後回しの待ちを分けて出す。混ぜると
  「学生がどれだけ待つか」が読めなくなる
- 働き手の数は枠の数に合わせる。1つだけだと、所見が18件溜まっていても
  8回の推論を順番にこなすので、枠が空いたまま残る（実機で2枚目が遊んでいた）

### GPU が複数あるとき

**1枚に1つ載せて並べる。** 1台の大きな GPU に見せかけて層を分割すると、
1枚に収まるモデルでもかえって遅くなる。カードごとに Ollama を立てて、
arena には口を並べて渡す。

```bash
CUDA_VISIBLE_DEVICES=0 OLLAMA_HOST=127.0.0.1:11434 ollama serve &
CUDA_VISIBLE_DEVICES=1 OLLAMA_HOST=127.0.0.1:11435 ollama serve &

export CYBER_ARENA_OLLAMA_URL="http://127.0.0.1:11434/api/chat,http://127.0.0.1:11435/api/chat"
export CYBER_ARENA_INFERENCE_LIMIT=2          # 口の数と揃える
python3 -m webarena.server --host 0.0.0.0 --port 8000
```

**枠の数と口の数は揃える。** 揃えないと片方が遊ぶ。起動時に口の一覧を出し、
数が合わなければ警告するので、そこで確かめられる。

**`OLLAMA_VULKAN=0` を忘れないこと。** NVIDIA のカードでも、Ollama は
Vulkan と CUDA の両方を見つけて **Vulkan を選ぶことがある**。実機（RTX 6000 Ada）で
そうなっていて、`nvidia-smi` では両カードが 75% で回っているのに
CUDA の 5〜6分の1しか出ていなかった。GPU が動いていることを確かめても
気づけないので、**ログで backend を見る**しかない。

```bash
grep -E "selecting GPU backend|inference compute" /tmp/ollama0.log
```

`library=CUDA` であること。`library=Vulkan` なら遅い。

生成速度を直接測ると分かりやすい（`num_predict` を効かせて `think:false` で）。

```bash
curl -s http://127.0.0.1:11434/api/chat -d '{"model":"gemma4:latest","think":false,"stream":false,"messages":[{"role":"user","content":"チューリングマシンの構成要素を、200字程度で説明してください。"}],"options":{"temperature":0,"seed":42,"num_predict":300}}' | python3 -c "import json,sys; d=json.load(sys.stdin); print(round(d['eval_count']/(d['eval_duration']/1e9),1), 'tok/s')"
```

実測値。**backend を間違えると桁が変わる。**

| | tok/s |
| --- | ---: |
| RTX 6000 Ada / CUDA | 122〜138 |
| RTX 6000 Ada / Vulkan | 20〜25 相当 |
| M系 Mac | 90 |

`OLLAMA_CONTEXT_LENGTH` も指定しておく。既定ではモデルの上限（gemma4 は
131072）を確保するので、数千トークンしか使わないのに KV キャッシュが無駄に大きい。

列は空いている枠の番号を配り、その番号で口を決める。単純な巡回だと、
遅い推論があったときに同じ口へ2件行くことがあるためである。

### 実機で測る

計算機を替えたら測り直すこと。**既定値は手元の Mac で決めたもので、
GPU の載った計算機には移らない。**

```bash
python3 tools/crunch.py --base http://127.0.0.1:8000 --students 6
```

学生が同時に受験し終える場面を作り、代替値で採点された人数を数える。
見るのは速さではなく、静かに壊れていないかである。

講義のシナリオ自体はこのリポジトリでは管理しない。
講義資料側（CompOutline）で作り、`assessment/tools/install.sh` で配置する。

## API

- `GET /api/settings`
- `POST /api/settings`
- `POST /api/llm/test`
- `GET /api/scenarios`
- `POST /api/sessions`
- `GET /api/sessions/{session_id}`
- `POST /api/sessions/{session_id}/answer`
- `POST /api/sessions/{session_id}/score`
- `GET /api/sessions/{session_id}/result`
- `GET /api/sessions/{session_id}/export`
- `GET /api/teacher/sessions`（`?scenario_id=` で回を絞る）
- `GET /api/teacher/sessions/{session_id}`（所見と対話の全文）
- `GET /api/queue`（推論と所見づくりの待ち行列）

## テスト

```bash
python3 -m unittest discover -s tests
```
