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

Ollamaが未起動またはモデル未導入の場合でも、記者質問と採点は開発用フォールバックで完走できます。

## 実装範囲

- 1シナリオ: 生成AIリスクに関するテレビ取材
- 固定10問の状態機械
- プレイヤ回答のガードレール判定
- SQLiteへのセッション、ターン、採点JSON保存
- Ollama Adapterによるバックエンド経由のLLM呼び出し
- 10問完了後の採点結果表示
- 研究分析向けJSONエクスポート

## API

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
