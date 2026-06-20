# 学生向けセットアップ手順

このWebアプリは、サイバー社会実装力を練習するための演習環境です。ブラウザから回答し、LLMが記者役と採点補助を担当します。ルール、状態管理、採点枠組み、ログ保存はアプリ側で管理します。初期表示では、操作に慣れるための練習用3問シナリオが選ばれます。

## 1. 必要なもの

- Docker Desktop または Docker Engine
- Git
- LLMを使うための次のどちらか
  - Ollamaを自分のPCにインストールする
  - OpenAI APIキーを用意する

OllamaとOpenAIの両方を用意する必要はありません。授業でお試し用のOpenAI APIキーが配布されている場合は、`.env` の `OPENAI_API_KEY` に設定してください。

## 2. 起動

リポジトリのフォルダで次を実行します。

Docker Hubのpreviewイメージを使う場合は、こちらを使います。授業で配布された版を試すだけなら、この方法が簡単です。

```bash
cp .env.example .env
docker compose -f docker-compose.preview.yml pull
docker compose -f docker-compose.preview.yml up
```

ソースコードから自分のPCでビルドする場合は、こちらを使います。

```bash
cp .env.example .env
docker compose up --build
```

起動したら、ブラウザで次を開きます。

```text
http://127.0.0.1:8000
```

`.env` にBasic認証のユーザー名とパスワードを設定している場合は、ブラウザで開いたときにログイン画面が表示されます。授業で指定された値を入力してください。

終了するときは、ターミナルで `Ctrl+C` を押します。バックグラウンド起動した場合は次で止めます。

```bash
docker compose down
```

previewイメージ用のComposeで起動した場合は、停止時も同じファイルを指定します。

```bash
docker compose -f docker-compose.preview.yml down
```

## 3. Ollamaを使う場合

ホストPC側でOllamaを起動し、使うモデルを用意します。

```bash
ollama pull llama4
ollama list
```

OpenAIではなくOllamaを初期設定にしたい場合は、`.env` で既定プロバイダを切り替えます。

```env
CYBER_ARENA_DEFAULT_PROVIDER=ollama
CYBER_ARENA_OLLAMA_URL=http://host.docker.internal:11434/api/chat
OLLAMA_MODEL=llama4
OPENAI_API_KEY=
```

画面左側で `Ollama Local` を選び、`テスト` を押して接続確認してください。接続に失敗する場合、Ollamaが起動しているか、モデル名が一致しているかを確認します。

LinuxでDockerコンテナからOllamaに届かない場合は、Ollamaがホスト外部からの接続を受けられる設定になっているか確認してください。共有PCや学内ネットワークでは、Ollamaを不用意に外部公開しないでください。

## 4. OpenAI ChatGPTを使う場合

`.env` にAPIキーとモデル名を設定します。既定のモデルは `gpt-5.5` です。

```env
CYBER_ARENA_DEFAULT_PROVIDER=openai
OPENAI_MODEL=gpt-5.5
OPENAI_API_KEY=sk-...
```

その後、コンテナを再起動します。

```bash
docker compose down
docker compose up --build
```

画面左側で `OpenAI ChatGPT` を選び、`テスト` を押して接続確認してください。APIキーはブラウザからOpenAIへ直接送られず、ローカルのバックエンドだけがOpenAI APIへ接続します。

## 5. 演習の流れ

1. まず練習用シナリオで操作を確認します。
2. 画面左側でLLMプロバイダとモデルを確認します。
3. `テスト` を押してLLM接続を確認します。
4. `開始` を押して演習を始めます。
5. 記者からの質問に、専門家として回答します。
6. 最後まで回答すると、AI採点またはフォールバック採点の結果が表示されます。

演習開始時にも接続テストが自動で実行されます。LLMに接続できない場合、演習は開始されません。

## 6. ログとデータ

セッション、回答、採点、LLM呼び出しログはDocker volumeに保存されます。コンテナを作り直しても通常は残ります。

データを完全に消して最初からやり直す場合だけ、次を実行します。

```bash
docker compose down -v
```

この操作を行うと、保存済みの演習ログも削除されます。

## 7. よくあるトラブル

- `port is already allocated`
  - `.env` の `CYBER_ARENA_PORT=8001` のようにポート番号を変えてから再起動してください。
- Ollama接続テストに失敗する
  - Ollamaが起動しているか、`ollama list` に対象モデルがあるか、`.env` の `OLLAMA_MODEL` が正しいか確認してください。
- OpenAI接続テストに失敗する
  - `.env` の `OPENAI_API_KEY` が空でないか、モデル名が利用可能か、ネットワーク接続があるか確認してください。
- ブラウザでユーザー名とパスワードを聞かれる
  - `.env` の `BASIC_AUTH_USERNAME` と `BASIC_AUTH_PASSWORD`、または授業で配布された値を確認してください。
- `gpt-5.5` でtemperatureエラーが出る
  - 最新版ではOpenAI向けに `temperature` を明示送信しないため、このエラーは解消済みです。
