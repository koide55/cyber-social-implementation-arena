# Docker でのビルド・公開・デプロイ

arena を Docker イメージにして Docker Hub（`koide/cyber-social-implementation-arena-server`）へ
置き、Linux サーバで動かす手順。arena は標準ライブラリだけで動くので、
イメージにも追加の依存は入らない。

**このイメージは private に置く。** 講義の理解度確認13本と脅威モデリングの
事前・事後インタビュー、その予備（`scenarios_reserve/`）と採点観点が
そのまま入るためである。`.dockerignore` では除いていない。除くと今度は
配布のたびに人が入れ直すことになり、そちらのほうが落ちる。

学生向けの preview イメージは別物で、public な
`koide/cyber-social-implementation-arena` のまま置いてある
（`docker-compose.preview.yml` と README_STUDENTS.md が指している）。
問題文が入る前の版なので、混ぜないこと。

## 0. 前提

- ビルドする手元マシンに Docker（`docker --version`）
- Docker Hub のアカウント（ここでは namespace を `koide` とする）
- タグ運用は `latest` と日付タグ（例 `2026-09-17`）の併用

**重要（Mac でビルドする場合）**: Apple Silicon の Mac で普通に `docker build` すると
`arm64` のイメージができ、多くの Linux サーバ（`amd64`）では動かない。
必ず下の `buildx --platform linux/amd64` を使うこと。

## 1. Docker Hub にログインし、private リポジトリを先に作る（手元マシン）

```bash
docker login
```

ユーザ名とパスワード（またはアクセストークン）を入力する。
このログインは自分の手で行う。

続けて、Docker Hub の画面で
`koide/cyber-social-implementation-arena-server` を **private** で作る。

**先に作ること。** 無いリポジトリへ `docker push` すると Docker Hub が
自動で作るが、そのとき **public になる**。気づかないまま問題文が出る。
作ったあと、Repository の Settings で Visibility が Private になっているかを
目で確かめる。

## 2. ビルドしてタグ付け

日付タグは適宜変える（`date +%Y-%m-%d` で当日の日付になる）。

### 2a. サーバが amd64（普通のクラウド/研究室の x86 機）の場合

Mac からでもクロスビルドできる。buildx はそのまま push まで行う。

```bash
cd ~/Documents/Playground/cyber-social-implementation-arena
TAG=$(date +%Y-%m-%d)   # 例: 2026-09-17

docker buildx build \
  --platform linux/amd64 \
  -t koide/cyber-social-implementation-arena-server:latest \
  -t koide/cyber-social-implementation-arena-server:$TAG \
  --push .
```

`--push` がついているので、ビルドと同時に Docker Hub へ登録される（→ 手順3は不要）。

### 2b. 手元がビルド先サーバと同じアーキテクチャ（Linux amd64 上でビルド）の場合

素の `docker build` でよい。

```bash
cd ~/…/cyber-social-implementation-arena
TAG=$(date +%Y-%m-%d)

docker build \
  -t koide/cyber-social-implementation-arena-server:latest \
  -t koide/cyber-social-implementation-arena-server:$TAG .
```

### 2c. amd64 と arm64 の両対応にしたい場合（任意）

```bash
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  -t koide/cyber-social-implementation-arena-server:latest \
  -t koide/cyber-social-implementation-arena-server:$TAG \
  --push .
```

## 3. push（手順2bで素の build をした場合のみ）

```bash
docker push koide/cyber-social-implementation-arena-server:latest
docker push koide/cyber-social-implementation-arena-server:$TAG
```

buildx に `--push` を付けた場合（2a / 2c）は済んでいるので不要。

## 4. 動作確認（手元で 1 回起動してみる）

```bash
docker run --rm -p 8000:8000 \
  -e BASIC_AUTH_USERNAME=arena-admin \
  -e BASIC_AUTH_PASSWORD=test-pass \
  -e OPENAI_MODEL=gpt-5.5 \
  koide/cyber-social-implementation-arena-server:latest
```

`http://127.0.0.1:8000/healthz` が 200 を返せば OK。停止は Ctrl-C。

## 5. Linux サーバで動かす

サーバに `docker-compose.server.yml` と `.env.server.example` を置く。

```bash
# サーバ側
cp .env.server.example .env
# .env を編集: BASIC_AUTH_USERNAME / BASIC_AUTH_PASSWORD は必須。
# OPENAI_API_KEY は環境変数で固定するならここに、管理画面から入れるなら空のまま。

docker compose -f docker-compose.server.yml pull
docker compose -f docker-compose.server.yml up -d
docker compose -f docker-compose.server.yml logs -f   # 起動ログ
```

- 管理画面: `http://<サーバ>:8000/admin`（管理者アカウントでログイン）
  - 「LLM設定」で OpenAI の鍵とモデルを登録（環境変数で入れた場合はそちらが優先）
  - 「新規登録」で被験者アカウントを作成し、発行パスワードを配布
- 被験者の入口: `http://<サーバ>:8000/experiment`
- 教員/実施者の一覧: `http://<サーバ>:8000/teacher`

### 公開時の注意

- `BASIC_AUTH_*` を空のまま公開しない（`/healthz` 以外も無認証で開く）。
- 平文 HTTP で鍵やパスワードをやり取りしないよう、前段に TLS 終端（nginx / caddy 等）を
  置くのが望ましい。その場合は compose の ports を `127.0.0.1:8000:8000` にして、
  リバースプロキシからだけ見えるようにする。
- 被験者アカウント・セッション・ログは名前付きボリューム `cyber_arena_data`（`/data`）に
  残る。消すと復元できないので、バックアップは `docker run --rm -v cyber_arena_data:/data
  -v "$PWD":/backup busybox tar czf /backup/arena-data.tgz -C /data .` のように取る。

## 6. 推論の同時実行数を決める

`CYBER_ARENA_INFERENCE_LIMIT` は、arena が同時に走らせる推論の本数である。

**server.py の既定は 1 で、これは GPU 1枚で Ollama を回す場合の値である。**
枠が GPU の口に対応しているので、増やしても速くならず待ち時間だけが伸びる
（`tools/serve-lecture.sh` は `--gpus` の枚数を入れている）。OpenAI には
対応する制約がないので、この既定のままだと全員が1本の列に並ぶ。
`docker-compose.server.yml` では 8 を入れてある。

### 決め方

上げれば伸びることは確かめてある。往復を1秒で固定した stub に置き換え、
学生6人が同時に全10問を終える場面で測った。

| limit | 全体 | 同時に走った最大 |
| --- | --- | --- |
| 1 | 72.3秒 | 1 |
| 2 | 36.2秒 | 2 |
| 6 | 12.2秒 | 6 |
| 12 | 12.2秒 | 6 |

きれいに反比例する。キュー以外に直列化する箇所は無い。

**limit を人数まで上げても、12秒より速くはならない。** 1人あたりの12回
（接続テスト1・質問10・採点1）は、前の答えを見て次を作るので直列である。
limit が効くのは**同時に送信が重なった人数**の分だけで、受験者の総数では
ない。学生は大半の時間を入力に使っているので、必要な値は人数よりずっと
小さくなる。

実際の値は計算機ではなく OpenAI 側で決まるので、`tools/crunch.py` を
本番の鍵で当てて確かめること。

```bash
python3 tools/crunch.py --base http://<サーバ>:8000 --students 6
```

`✗ 〜人が代替値で採点された` が出たら、推論が制限時間を超えている。

### 上限のほう

- **OpenAI のレート制限。** 429 が返ると `LLMError` になり、採点は
  `SCORE_ATTEMPTS`（既定2）だけやり直すが、質問づくりは1回で落ちる。
  再送は入っていない。アカウントの tier の RPM / TPM を見てから上げること
- **待ち行列の深さ。** `CYBER_ARENA_QUEUE_MAX_DEPTH`（既定64）を超えると
  503 を返す。100人が一斉に始めると当たる（測った範囲で20件）。画面は
  自動で出し直すので落ちはしないが、深さを増やすより limit を見直すほうがよい
- **所見の働き手。** `CYBER_ARENA_OBSERVATION_WORKERS` は既定で limit と
  同じ数になる。上げると背後の負荷も同じだけ増える。学生より後回しの
  優先度で並ぶので、順番は追い越されない

## 7. 更新（新しい版を出したとき）

```bash
# 手元: 新しいタグでビルドして push（手順2）
# サーバ:
docker compose -f docker-compose.server.yml pull
docker compose -f docker-compose.server.yml up -d
```

特定版に固定したいときは `.env` の `CYBER_ARENA_IMAGE_TAG` を日付タグにする。
