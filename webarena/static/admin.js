// 管理画面。被験者アカウントの登録・無効化・パスワード再発行と、
// 評価実験（事前・事後インタビュー）の進み具合の確認を行う。

const els = {
  rows: document.querySelector("#rows"),
  empty: document.querySelector("#empty"),
  summary: document.querySelector("#summary"),
  reloadButton: document.querySelector("#reloadButton"),
  createForm: document.querySelector("#createForm"),
  usernameInput: document.querySelector("#usernameInput"),
  displayNameInput: document.querySelector("#displayNameInput"),
  noteInput: document.querySelector("#noteInput"),
  issuedBox: document.querySelector("#issuedBox"),
  issuedUsername: document.querySelector("#issuedUsername"),
  issuedPassword: document.querySelector("#issuedPassword"),
  copyIssuedButton: document.querySelector("#copyIssuedButton"),
  formStatus: document.querySelector("#formStatus"),
  settingsForm: document.querySelector("#settingsForm"),
  providerSelect: document.querySelector("#providerSelect"),
  openaiModelField: document.querySelector("#openaiModelField"),
  openaiModelInput: document.querySelector("#openaiModelInput"),
  openaiModelExamples: document.querySelector("#openaiModelExamples"),
  ollamaModelField: document.querySelector("#ollamaModelField"),
  ollamaModelInput: document.querySelector("#ollamaModelInput"),
  ollamaModelExamples: document.querySelector("#ollamaModelExamples"),
  apiKeyField: document.querySelector("#apiKeyField"),
  apiKeyInput: document.querySelector("#apiKeyInput"),
  testConnButton: document.querySelector("#testConnButton"),
  clearKeyButton: document.querySelector("#clearKeyButton"),
  settingsStatus: document.querySelector("#settingsStatus"),
};

const state = { users: [], experiments: [] };

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "通信エラー");
  return data;
}

function showIssued(username, password) {
  els.issuedUsername.textContent = username;
  els.issuedPassword.textContent = password;
  els.issuedBox.hidden = false;
}

function statusText(session) {
  if (!session) return { label: "未実施", cls: "phase-none", time: "" };
  if (session.status === "result") {
    return { label: "完了", cls: "phase-done", time: session.finished_at || "" };
  }
  return { label: "進行中", cls: "phase-running", time: session.started_at || "" };
}

function phaseCell(session) {
  const td = document.createElement("td");
  const { label, cls, time } = statusText(session);
  const span = document.createElement("span");
  span.className = cls;
  span.textContent = label;
  td.append(span);
  if (session) {
    const link = document.createElement("a");
    link.href = `/api/sessions/${session.id}/export?download=1`;
    link.textContent = " 記録";
    link.title = "対話記録のJSONをダウンロード";
    td.append(link);
  }
  if (time) {
    const timeEl = document.createElement("span");
    timeEl.className = "phase-time";
    timeEl.textContent = time;
    td.append(timeEl);
  }
  return td;
}

function actionButton(label, onClick, secondary = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  if (secondary) button.className = "secondary";
  button.addEventListener("click", onClick);
  return button;
}

function renderRow(user) {
  const tr = document.createElement("tr");
  tr.style.cursor = "default";

  for (const value of [user.username, user.display_name, user.note]) {
    const td = document.createElement("td");
    td.textContent = value || "";
    tr.append(td);
  }

  const statusTd = document.createElement("td");
  statusTd.textContent = user.enabled ? "有効" : "無効";
  if (!user.enabled) statusTd.className = "status-disabled";
  tr.append(statusTd);

  tr.append(phaseCell(user.experiment?.pre));
  tr.append(phaseCell(user.experiment?.post));

  const countTd = document.createElement("td");
  countTd.className = "num";
  countTd.textContent = String(user.session_count ?? 0);
  tr.append(countTd);

  const createdTd = document.createElement("td");
  createdTd.textContent = (user.created_at || "").slice(0, 10);
  tr.append(createdTd);

  const opsTd = document.createElement("td");
  opsTd.append(
    actionButton("パスワード再発行", async () => {
      if (!confirm(`${user.username} のパスワードを再発行しますか？\n古いパスワードは使えなくなります。`)) return;
      try {
        const data = await fetchJson(
          `/api/admin/users/${encodeURIComponent(user.username)}/password`,
          { method: "POST" }
        );
        showIssued(user.username, data.password);
        els.formStatus.textContent = `${user.username} のパスワードを再発行しました`;
      } catch (error) {
        els.formStatus.textContent = error.message;
      }
    }, true)
  );
  opsTd.append(
    actionButton(user.enabled ? "無効にする" : "有効にする", async () => {
      try {
        await fetchJson(`/api/admin/users/${encodeURIComponent(user.username)}`, {
          method: "POST",
          body: JSON.stringify({ enabled: !user.enabled }),
        });
        await load();
      } catch (error) {
        els.formStatus.textContent = error.message;
      }
    }, true)
  );
  tr.append(opsTd);
  return tr;
}

function render() {
  els.rows.innerHTML = "";
  for (const user of state.users) {
    els.rows.append(renderRow(user));
  }
  els.empty.hidden = state.users.length > 0;
  const done = state.users.filter(
    (user) =>
      user.experiment?.pre?.status === "result" &&
      user.experiment?.post?.status === "result"
  ).length;
  els.summary.textContent = `${state.users.length}名登録 / 事前・事後とも完了 ${done}名`;
}

async function load() {
  const data = await fetchJson("/api/admin/users");
  state.users = data.users;
  state.experiments = data.experiment_scenarios || [];
  render();
}

els.createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  els.formStatus.textContent = "登録中";
  try {
    const data = await fetchJson("/api/admin/users", {
      method: "POST",
      body: JSON.stringify({
        username: els.usernameInput.value.trim(),
        display_name: els.displayNameInput.value.trim(),
        note: els.noteInput.value.trim(),
      }),
    });
    showIssued(data.user.username, data.password);
    els.formStatus.textContent = `${data.user.username} を登録しました`;
    els.createForm.reset();
    await load();
  } catch (error) {
    els.formStatus.textContent = error.message;
  }
});

els.copyIssuedButton.addEventListener("click", async () => {
  const text = `${els.issuedUsername.textContent} / ${els.issuedPassword.textContent}`;
  try {
    await navigator.clipboard.writeText(text);
    els.formStatus.textContent = "コピーしました";
  } catch {
    els.formStatus.textContent = "コピーできませんでした。手で控えてください";
  }
});

// ---- LLM設定（実験共通） ----
let settingsState = null;

function fillDatalist(el, values) {
  el.innerHTML = "";
  for (const v of values || []) {
    const opt = document.createElement("option");
    opt.value = v;
    el.append(opt);
  }
}

function applyProviderVisibility() {
  const isOpenai = els.providerSelect.value === "openai";
  els.openaiModelField.hidden = !isOpenai;
  els.apiKeyField.hidden = !isOpenai;
  els.ollamaModelField.hidden = isOpenai;
}

function renderSettings(s) {
  settingsState = s;
  els.providerSelect.innerHTML = "";
  for (const p of s.providers || []) {
    const opt = document.createElement("option");
    opt.value = p.value;
    opt.textContent = p.label;
    els.providerSelect.append(opt);
  }
  els.providerSelect.value = s.provider;
  els.openaiModelInput.value = s.openai_model || "";
  els.ollamaModelInput.value = s.ollama_model || "";
  fillDatalist(els.openaiModelExamples, (s.model_examples || {}).openai);
  fillDatalist(els.ollamaModelExamples, (s.model_examples || {}).ollama);
  els.apiKeyInput.value = "";
  applyProviderVisibility();

  let keyMsg;
  if (s.openai_api_key_source === "environment") {
    keyMsg = `APIキー: 環境変数で設定済み（${s.openai_api_key_hint}）。` +
      `環境変数がある間は画面からの変更より優先されます。`;
    els.apiKeyInput.placeholder = "環境変数が優先されます";
  } else if (s.openai_api_key_source === "local") {
    keyMsg = `APIキー: 登録済み（${s.openai_api_key_hint}）。` +
      `変更する場合のみ入力してください。`;
    els.apiKeyInput.placeholder = "変更する場合のみ入力";
  } else {
    keyMsg = "APIキー: 未設定。OpenAIを使うには登録が必要です。";
    els.apiKeyInput.placeholder = "sk-... を登録";
  }
  els.settingsStatus.textContent =
    `現在: ${s.provider === "openai" ? "OpenAI ChatGPT" : "Ollama Local"} / ` +
    `モデル ${s.provider === "openai" ? s.openai_model : s.ollama_model}。 ${keyMsg}`;
}

async function loadSettings() {
  try {
    renderSettings(await fetchJson("/api/settings"));
  } catch (error) {
    els.settingsStatus.textContent = `設定の読み込みに失敗: ${error.message}`;
  }
}

async function saveSettings() {
  const provider = els.providerSelect.value;
  const body = {
    provider,
    openai_model: els.openaiModelInput.value.trim(),
    ollama_model: els.ollamaModelInput.value.trim(),
  };
  const key = els.apiKeyInput.value.trim();
  if (key) body.openai_api_key = key;
  await fetchJson("/api/settings", {
    method: "POST",
    body: JSON.stringify(body),
  });
  await loadSettings();
  els.settingsStatus.textContent = "設定を保存しました。 " + els.settingsStatus.textContent;
}

els.providerSelect.addEventListener("change", applyProviderVisibility);

els.settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  els.settingsStatus.textContent = "保存中…";
  try {
    await saveSettings();
  } catch (error) {
    els.settingsStatus.textContent = `保存に失敗: ${error.message}`;
  }
});

els.testConnButton.addEventListener("click", async () => {
  els.settingsStatus.textContent = "接続テスト中…";
  try {
    // 未保存の入力値でそのままテストできるようにする。
    const provider = els.providerSelect.value;
    const body = { provider };
    if (provider === "openai") {
      body.model = els.openaiModelInput.value.trim();
      const key = els.apiKeyInput.value.trim();
      if (key) body.openai_api_key = key;
    } else {
      body.model = els.ollamaModelInput.value.trim();
    }
    const result = await fetchJson("/api/llm/test", {
      method: "POST",
      body: JSON.stringify(body),
    });
    els.settingsStatus.textContent =
      `接続テスト成功: ${result.provider} / ${result.model}`;
  } catch (error) {
    els.settingsStatus.textContent = `接続テスト失敗: ${error.message}`;
  }
});

els.clearKeyButton.addEventListener("click", async () => {
  if (!confirm("登録済みのOpenAI APIキーを削除しますか？")) return;
  els.settingsStatus.textContent = "削除中…";
  try {
    await fetchJson("/api/settings", {
      method: "POST",
      body: JSON.stringify({ clear_openai_api_key: true }),
    });
    await loadSettings();
    els.settingsStatus.textContent = "APIキーを削除しました。 " + els.settingsStatus.textContent;
  } catch (error) {
    els.settingsStatus.textContent = `削除に失敗: ${error.message}`;
  }
});

els.reloadButton.addEventListener("click", () => {
  load().catch((error) => {
    els.formStatus.textContent = error.message;
  });
});

load().catch((error) => {
  els.formStatus.textContent = error.message;
});
loadSettings();
