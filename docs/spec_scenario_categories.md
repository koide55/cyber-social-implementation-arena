# シナリオのカテゴリ分類機能 仕様書

- ステータス: ドラフト（未実装）
- 対象バージョン: MVP以降
- 関連ファイル: `webarena/data/scenarios/*.json`, `webarena/server.py`, `webarena/static/index.html`, `webarena/static/app.js`

## 1. 背景・目的

現在シナリオは11件あり、`webarena/data/scenarios/*.json` を `title` 昇順に読み込み、画面左側の単一の `<select id="scenarioSelect">` に一列で表示している（`server.py: list_scenarios()` / `app.js: loadScenarios()`）。

シナリオには `difficulty`（basic/intermediate/advanced/practice等）はあるが、業種・分野を表す情報がなく、絞り込みや分類ができない。現状は次のような業種・分野別シナリオが並んでいる。

| scenario_id | 分野 | difficulty |
|---|---|---|
| practice_ai_interview_minimal | 入門・練習 | practice |
| ai_media_interview_basic | 入門・練習 | normal |
| hospital_cyber_resilience_interview_basic | 医療 | basic |
| high_school_pta_ai_learning_interview_basic | 教育・学校 | basic |
| municipal_ai_chatbot_governance_interview_intermediate | 自治体・公共 | intermediate |
| sme_ai_adoption_interview_basic | 中小企業・産業 | basic |
| ai_financial_fraud_impersonation_interview_intermediate | 金融・詐欺対策 | intermediate |
| ai_hiring_fairness_interview_advanced | 採用・人事 | advanced |
| generative_ai_advertising_rights_interview_intermediate | 広告・マーケティング | intermediate |
| research_ai_integrity_interview_intermediate | 研究・学術 | intermediate |
| disaster_ai_misinformation_media_interview_intermediate | 災害・防災 | intermediate |

今後もシナリオ追加が続く前提のため、業種・分野を安定した分類軸として導入し、シナリオ選択のスキャンコストを下げる。

## 2. 対象範囲（スコープ）

含む:
- シナリオJSONへの `category` フィールド追加
- カテゴリのマスタ定義（id・表示名・表示順）
- `GET /api/scenarios` のレスポンス拡張
- シナリオ選択UIのカテゴリ絞り込み（2段階選択）
- 既存11シナリオへのカテゴリ付与
- カテゴリ妥当性のテスト追加

含まない（Out of scope、将来検討）:
- シナリオ1件に対する複数カテゴリ付与（タグ的な多対多分類）
- カテゴリのフリーテキスト検索・キーワード検索
- カテゴリ自体の管理画面（追加・編集UI）
- サムネイル画像やカード型レイアウトへの全面刷新

## 3. カテゴリ設計

### 3.1 分類軸

「業種・対象分野」を主軸とする。理由:
- シナリオは `audience`（読者・視聴者層）と `interviewer_role`（媒体）が業種単位で作られており、既存11件が自然に1業種1カテゴリへ収まる。
- `difficulty` は既存フィールドで別軸として残す（絞り込みの二重掛けは本仕様では扱わない。UIの`難易度`セレクトは現状どおりモード設定として残す）。

### 3.2 カテゴリ一覧（初期マスタ）

新規ファイル `webarena/data/categories.json` を作成し、次の内容を初期値とする。

```json
[
  { "id": "basics", "label": "入門・練習", "order": 0 },
  { "id": "healthcare", "label": "医療", "order": 10 },
  { "id": "education", "label": "教育・学校", "order": 20 },
  { "id": "government", "label": "自治体・公共", "order": 30 },
  { "id": "business", "label": "中小企業・産業", "order": 40 },
  { "id": "finance_fraud", "label": "金融・詐欺対策", "order": 50 },
  { "id": "hr_hiring", "label": "採用・人事", "order": 60 },
  { "id": "marketing_ads", "label": "広告・マーケティング", "order": 70 },
  { "id": "research_academia", "label": "研究・学術", "order": 80 },
  { "id": "disaster_crisis", "label": "災害・防災", "order": 90 },
  { "id": "other", "label": "その他", "order": 999 }
]
```

`other` は未分類・想定外分野の受け皿として常設する（後述4.4のフォールバック用）。新しい業種のシナリオを追加する際は、まずこのマスタに新しい `id`/`label` を追加してから該当シナリオに割り当てる運用とする。

### 3.3 既存シナリオへの割り当て

| scenario_id | category |
|---|---|
| practice_ai_interview_minimal | basics |
| ai_media_interview_basic | basics |
| hospital_cyber_resilience_interview_basic | healthcare |
| high_school_pta_ai_learning_interview_basic | education |
| municipal_ai_chatbot_governance_interview_intermediate | government |
| sme_ai_adoption_interview_basic | business |
| ai_financial_fraud_impersonation_interview_intermediate | finance_fraud |
| ai_hiring_fairness_interview_advanced | hr_hiring |
| generative_ai_advertising_rights_interview_intermediate | marketing_ads |
| research_ai_integrity_interview_intermediate | research_academia |
| disaster_ai_misinformation_media_interview_intermediate | disaster_crisis |

## 4. データ・API仕様

### 4.1 シナリオJSONスキーマ変更

各 `webarena/data/scenarios/*.json` に必須フィールド `category` を追加する。

```json
{
  "scenario_id": "hospital_cyber_resilience_interview_basic",
  "category": "healthcare",
  ...
}
```

### 4.2 カテゴリマスタの読み込み

`server.py` に以下を追加する。

- `CATEGORY_FILE = ROOT / "data" / "categories.json"`
- `load_categories() -> list[dict]`: JSONを読み込み、`order` 昇順でソートして返す。
- `bootstrap_uncached()` 実行時にカテゴリ一覧をロードし、シナリオの `category` がマスタに存在するか検証する。存在しない場合は `other` に読み替え、サーバ起動ログに警告を出す（既存の「LLM接続不可時はフォールバックで動作継続」という設計方針に合わせ、起動失敗にはしない）。

DBスキーマは変更しない（`scenarios` テーブルの `scenario_json` に `category` を含む形でそのまま保存されるため、`ensure_column` 等のマイグレーションは不要）。

### 4.3 `GET /api/scenarios` レスポンス拡張

現状:
```json
{ "scenarios": [...], "default_scenario_id": "..." }
```

変更後:
```json
{
  "scenarios": [
    {
      "id": "hospital_cyber_resilience_interview_basic",
      "category": "healthcare",
      "title": "...",
      "description": "...",
      "...": "既存フィールドは維持"
    }
  ],
  "categories": [
    { "id": "basics", "label": "入門・練習", "order": 0 },
    { "id": "healthcare", "label": "医療", "order": 10 }
  ],
  "default_scenario_id": "practice_ai_interview_minimal"
}
```

- `list_scenarios()`（`server.py`）が各シナリオ辞書に `"category": scenario.get("category", "other")` を追加する。
- `do_GET` の `/api/scenarios` ハンドラが `categories: load_categories()` を追加で返す。
- 既存の `question_plan` / `rubric` / `must_cover` / `avoid` 等の既存フィールドは変更しない（後方互換）。

### 4.4 バリデーション・フォールバック方針

- シナリオJSONに `category` が無い、またはマスタに存在しないIDの場合は `other` として扱う。アプリを落とさないことを優先する（既存のLLM/ガードレール設計と同じ「壊れたら安全側にフォールバック」方針）。
- `tests/test_webarena.py` に以下を追加する。
  - 全シナリオファイルが `category` を持つこと
  - 全シナリオの `category` が `categories.json` のいずれかの `id` と一致すること

## 5. UI仕様

### 5.1 変更概要

サイドバーのシナリオ選択を、現在の単一 `<select>` から「カテゴリ選択 → シナリオ選択」の2段階選択に変更する。カード型UIへの全面刷新は行わず、既存レイアウトへの最小差分とする。

### 5.2 画面構成（`index.html`）

`#scenarioSelect` の直前に `#categorySelect` を追加する。

```html
<section class="control-group">
  <label for="categorySelect">カテゴリ</label>
  <select id="categorySelect"></select>
</section>

<section class="control-group">
  <label for="scenarioSelect">シナリオ</label>
  <select id="scenarioSelect"></select>
</section>
```

### 5.3 挙動（`app.js`）

- `loadScenarios()` が `/api/scenarios` から `categories` を受け取り、`categorySelect` の先頭に「すべて（N件）」オプションを追加し、続けて各カテゴリを `order` 昇順で追加する。カテゴリ名の末尾に該当シナリオ件数を表示する（例: `医療 (2)`）。該当シナリオが0件のカテゴリは表示しない。
- `categorySelect` の初期値は、サーバから返る `default_scenario_id` が属するカテゴリとする。
- `categorySelect` の `change` イベントで `scenarioSelect` の中身を選択カテゴリに属するシナリオのみへ絞り込み、先頭のシナリオを自動選択して `renderScenarioMeta` / `renderRubric` / `renderProgress` を再描画する。
- `scenarioSelect` の `change` イベントは現行どおり（メタ情報・ルーブリック・進捗の再描画）。
- 「すべて」選択時は `scenarioSelect` を `<optgroup label="カテゴリ名">` でグルーピングして全件表示する（カテゴリ横断で探したいケースに対応）。
- セッション開始後（`state.session` が存在する間）はカテゴリ・シナリオ選択を無効化する（現行の `startButton` 押下後の状態と同様の考え方。既存コードに選択ロック処理が無ければ本仕様では追加しない＝現状踏襲）。

### 5.4 非対応・注意事項

- 検索ボックスによるキーワード絞り込みは本仕様に含めない。
- モバイル幅でのレイアウト崩れが無いか、実装時に既存の `styles.css` の `.control-group` スタイルを流用して確認する。

## 6. 移行作業（実装時のタスク一覧）

1. `webarena/data/categories.json` を新規作成
2. 既存11シナリオJSONに `category` フィールドを追加（3.3の対応表どおり）
3. `server.py`: `load_categories()` 追加、`list_scenarios()` に `category` を追加、`/api/scenarios` レスポンスに `categories` を追加、bootstrap時のカテゴリ検証を追加
4. `index.html`: `#categorySelect` を追加
5. `app.js`: カテゴリ絞り込みロジックを追加
6. `tests/test_webarena.py`: カテゴリ関連のアサーションを追加
7. `README.md` の「実装範囲」節にカテゴリ分類機能を追記

## 7. 新規シナリオ追加時の運用ルール（実装後）

- 新しいシナリオJSONを追加する際は、既存カテゴリで表現できるか確認し、できなければ `categories.json` に新しいカテゴリを追加してから `category` を設定する。
- 既存カテゴリに追加する場合、そのカテゴリ配下でも `title` 昇順で一覧表示されるため、タイトルの付け方に注意する（現行仕様を踏襲）。

## 8. 将来拡張（本仕様のスコープ外）

- シナリオへの複数タグ付与とタグ横断検索
- カテゴリ・難易度の組み合わせフィルタ
- カード型グリッドUIへの刷新とシナリオ概要のプレビュー表示
- 受講者の受験履歴に基づくカテゴリ別レコメンド
