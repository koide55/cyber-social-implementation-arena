# Cyber Social Implementation Arena MVP

ローカルLLMを使った、サイバー社会実装力評価・訓練用の個人向けWebプロトタイプです。

## 起動

```bash
python3 -m webarena.server --host 127.0.0.1 --port 8000
```

ブラウザで `http://127.0.0.1:8000` を開きます。

Ollamaを使う場合は、バックエンドだけが `http://127.0.0.1:11434/api/chat` に接続します。ブラウザ側のJavaScriptからOllamaへ直接アクセスする処理はありません。

```bash
OLLAMA_MODEL=llama4 python3 -m webarena.server --port 8000
```

画面左側の `LLM` と `モデル` で、セッション開始時に使うプロバイダとモデルを変更できます。開始したセッションは、その時点のプロバイダとモデルを保存し、途中で設定を変えても進行中セッションには影響しません。

## OpenAI ChatGPT

OpenAI ChatGPTを使う場合は、画面左側で `OpenAI ChatGPT` を選び、モデル名を入力して、OpenAI APIキーを登録します。APIキーはブラウザのJavaScriptからOpenAIへ直接送られず、ローカルバックエンドだけが `https://api.openai.com/v1/chat/completions` に接続します。

APIキーはローカルSQLiteに保存できます。環境変数を使う場合は次のように起動します。

```bash
OPENAI_API_KEY=sk-... OPENAI_MODEL=gpt-4o-mini python3 -m webarena.server --port 8000
```

環境変数 `OPENAI_API_KEY` がある場合は、画面で登録したキーより優先されます。

Ollamaが未起動またはモデル未導入の場合でも、記者質問と採点は開発用フォールバックで完走できます。

## 実装範囲

- 1シナリオ: 生成AIリスクに関するテレビ取材
- 固定10問の状態機械
- プレイヤ回答のガードレール判定
- SQLiteへのセッション、ターン、採点JSON保存
- Ollama Adapterによるバックエンド経由のLLM呼び出し
- OpenAI Chat Completions APIによるChatGPT利用
- 画面からのプロバイダ・モデル変更とOpenAI APIキー登録
- 10問完了後の採点結果表示
- 研究分析向けJSONエクスポート

## API

- `GET /api/settings`
- `POST /api/settings`
- `GET /api/scenarios`
- `POST /api/sessions`
- `GET /api/sessions/{session_id}`
- `POST /api/sessions/{session_id}/answer`
- `POST /api/sessions/{session_id}/score`
- `GET /api/sessions/{session_id}/result`
- `GET /api/sessions/{session_id}/export`

## テスト

```bash
python3 -m unittest discover -s tests
```
