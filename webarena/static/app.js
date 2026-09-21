const state = {
  scenarios: [],
  categories: [],
  session: null,
  scenario: null,
  turns: [],
  score: null,
  settings: null,
};

const ALL_CATEGORIES = "all";

const els = {
  categorySelect: document.querySelector("#categorySelect"),
  brandEyebrow: document.querySelector("#brandEyebrow"),
  brandTitle: document.querySelector("#brandTitle"),
  scenarioSelectLabel: document.querySelector("#scenarioSelectLabel"),
  scenarioSelect: document.querySelector("#scenarioSelect"),
  modeSelect: document.querySelector("#modeSelect"),
  difficultySelect: document.querySelector("#difficultySelect"),
  providerSelect: document.querySelector("#providerSelect"),
  modelInput: document.querySelector("#modelInput"),
  modelExamples: document.querySelector("#modelExamples"),
  apiKeyField: document.querySelector("#apiKeyField"),
  apiKeyInput: document.querySelector("#apiKeyInput"),
  saveSettingsButton: document.querySelector("#saveSettingsButton"),
  testConnectionButton: document.querySelector("#testConnectionButton"),
  settingsStatus: document.querySelector("#settingsStatus"),
  startButton: document.querySelector("#startButton"),
  studentFields: document.querySelector("#studentFields"),
  studentIdInput: document.querySelector("#studentIdInput"),
  studentNameInput: document.querySelector("#studentNameInput"),
  scenarioMeta: document.querySelector("#scenarioMeta"),
  sessionTitle: document.querySelector("#sessionTitle"),
  sessionStatus: document.querySelector("#sessionStatus"),
  notice: document.querySelector(".notice"),
  chatLog: document.querySelector("#chatLog"),
  answerForm: document.querySelector("#answerForm"),
  answerInput: document.querySelector("#answerInput"),
  charCount: document.querySelector("#charCount"),
  sendButton: document.querySelector("#sendButton"),
  progressRing: document.querySelector("#progressRing"),
  progressText: document.querySelector("#progressText"),
  questionTheme: document.querySelector("#questionTheme"),
  rubricList: document.querySelector("#rubricList"),
  scorePanel: document.querySelector("#scorePanel"),
  exportLink: document.querySelector("#exportLink"),
  totalScore: document.querySelector("#totalScore"),
  subscoreList: document.querySelector("#subscoreList"),
  scoreTotalBlock: document.querySelector("#scoreTotalBlock"),
  teacherGradedNote: document.querySelector("#teacherGradedNote"),
  overallComment: document.querySelector("#overallComment"),
  bestPhrases: document.querySelector("#bestPhrases"),
  improvements: document.querySelector("#improvements"),
  messageTemplate: document.querySelector("#messageTemplate"),
};

const rubricLabels = {
  technical_accuracy: "技術的正確さ",
  risk_organization: "リスク整理力",
  social_implementation: "社会実装力",
  plain_language: "一般向け説明力",
  cutout_resilience: "切り取られ耐性",
  practical_advice: "実践的助言",
  expertise: "専門家としての説得力",
  trustworthy_attitude: "姿勢・信頼感",
};

const rubricMax = {
  technical_accuracy: 20,
  risk_organization: 15,
  social_implementation: 15,
  plain_language: 15,
  cutout_resilience: 10,
  practical_advice: 10,
  expertise: 10,
  trustworthy_attitude: 5,
};

// 締切前は順番待ちが深くなり、サーバが 503 を返すことがある。
// 学生に押し直させると、そこで諦める人が出る。自動で待って出し直す。
// 入口の種類。html 側で描画前に決めてある。
const TRACK = ["lecture", "experiment"].includes(
  document.documentElement.dataset.track
)
  ? document.documentElement.dataset.track
  : "arena";
const IS_LECTURE = TRACK === "lecture";
const IS_EXPERIMENT = TRACK === "experiment";
// 講義と実験は、モデルや難易度を利用者に触らせない（条件を揃える）。
const IS_FIXED_TRACK = IS_LECTURE || IS_EXPERIMENT;

const QUEUE_RETRY_LIMIT = 5;
const QUEUE_RETRY_SECONDS = 20;

async function fetchJson(url, options = {}) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    const data = await response.json();
    if (response.ok) return data;
    if (response.status === 503 && attempt < QUEUE_RETRY_LIMIT) {
      els.sessionStatus.textContent = `順番待ち（${attempt + 1}回目）`;
      await new Promise((done) => setTimeout(done, QUEUE_RETRY_SECONDS * 1000));
      continue;
    }
    throw new Error(data.error || data.message || "通信エラー");
  }
}

function setBusy(isBusy) {
  els.startButton.disabled = isBusy;
  els.saveSettingsButton.disabled = isBusy;
  els.testConnectionButton.disabled = isBusy;
  els.sendButton.disabled = isBusy || !state.session || state.session.status !== "questioning";
  els.answerInput.disabled = isBusy || !state.session || state.session.status !== "questioning";
  els.sessionStatus.textContent = isBusy ? "処理中" : statusLabel(state.session?.status);
}

function statusLabel(status) {
  if (status === "questioning") return "進行中";
  if (status === "scoring") return "採点中";
  if (status === "result") return "完了";
  return "未開始";
}

function renderScenarioMeta(scenario) {
  if (!scenario) {
    els.scenarioMeta.textContent = "";
    return;
  }
  els.sessionTitle.textContent = scenario.title;
  els.scenarioMeta.innerHTML = "";
  const fields = [
    ["あなたの役割", scenario.player_role],
    ["相手", scenario.interviewer_role],
    ["対象", scenario.audience],
  ];
  for (const [label, value] of fields) {
    const block = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = label;
    block.append(strong, document.createTextNode(value));
    els.scenarioMeta.append(block);
  }
  renderRequestEmail(scenario.request_email);
  renderPlayerInstructions(scenario.player_instructions);
  renderGuardrailWarning(scenario.guardrail_warning);
}

function renderGuardrailWarning(warning) {
  const text = String(warning || "").trim();
  if (!els.notice) return;
  els.notice.textContent =
    text || "実在の個人情報、顧客情報、未公開情報、機密情報は入力しないでください。";
}

function requestEmailSubject(requestEmail) {
  if (!requestEmail || typeof requestEmail !== "object") return "";
  return String(requestEmail.subject || "").trim();
}

function requestEmailBody(requestEmail) {
  if (!requestEmail) return "";
  if (typeof requestEmail === "string") return requestEmail.trim();
  if (typeof requestEmail !== "object") return "";
  return String(requestEmail.body || "").trim();
}

function renderRequestEmail(requestEmail) {
  const subject = requestEmailSubject(requestEmail);
  const body = requestEmailBody(requestEmail);
  if (!subject && !body) return;

  const details = document.createElement("details");
  details.className = "request-email";

  const summary = document.createElement("summary");
  summary.textContent = "依頼メール";
  details.append(summary);

  const content = document.createElement("div");
  content.className = "request-email-body";
  if (subject) {
    const subjectEl = document.createElement("p");
    subjectEl.className = "request-email-subject";
    subjectEl.textContent = `件名：${subject}`;
    content.append(subjectEl);
  }
  if (body) {
    const bodyEl = document.createElement("pre");
    bodyEl.className = "request-email-text";
    bodyEl.textContent = body;
    content.append(bodyEl);
  }
  details.append(content);
  els.scenarioMeta.append(details);
}

function renderPlayerInstructions(instructions) {
  const text = String(instructions || "").trim();
  if (!text) return;

  const details = document.createElement("details");
  details.className = "request-email player-instructions";

  const summary = document.createElement("summary");
  summary.textContent = "プレイヤ向け指示";
  details.append(summary);

  const content = document.createElement("div");
  content.className = "request-email-body";
  const bodyEl = document.createElement("pre");
  bodyEl.className = "request-email-text";
  bodyEl.textContent = text;
  content.append(bodyEl);
  details.append(content);
  els.scenarioMeta.append(details);
}

function renderRubric(scenario) {
  els.rubricList.innerHTML = "";
  const items = scenario?.rubric?.items || [];
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "rubric-item";
    const name = document.createElement("strong");
    name.textContent = item.label;
    const max = document.createElement("span");
    max.textContent = `${item.max}点`;
    row.append(name, max);
    els.rubricList.append(row);
  }
}

function renderProgress(payload) {
  const progress = payload?.progress || { current_question: 0, total_questions: 10 };
  const total = progress.total_questions || 10;
  const current = Math.min(progress.current_question || 0, total);
  const degrees = Math.round((current / total) * 360);
  els.progressRing.style.setProperty("--progress", `${degrees}deg`);
  els.progressText.textContent = `${current}/${total}`;
  const plan = payload?.scenario?.question_plan || [];
  els.questionTheme.textContent = plan[Math.max(current - 1, 0)] || "開始待ち";
}

function renderTurns(turns) {
  els.chatLog.innerHTML = "";
  if (!turns.length) {
    appendSystemMessage("開始すると記者から最初の質問が届きます。");
    return;
  }
  for (const turn of turns) {
    appendTurn(turn);
  }
  els.chatLog.scrollTop = els.chatLog.scrollHeight;
}

function appendSystemMessage(text) {
  appendTurn({ speaker: "system", content: text });
}

function appendTurn(turn) {
  const node = els.messageTemplate.content.firstElementChild.cloneNode(true);
  const speaker = node.querySelector(".message-speaker");
  const body = node.querySelector(".message-body");
  const labels = {
    interviewer: "記者",
    player: "あなた",
    player_rejected: "未採用の入力",
    system: "System",
  };
  node.classList.toggle("player", turn.speaker === "player");
  node.classList.toggle("rejected", turn.speaker === "player_rejected");
  node.classList.toggle("system", turn.speaker === "system");
  speaker.textContent = labels[turn.speaker] || turn.speaker;
  body.textContent = turn.content;
  els.chatLog.append(node);
}

function renderScore(score, sessionId) {
  if (!score) {
    els.scorePanel.classList.add("hidden");
    return;
  }
  els.scorePanel.classList.remove("hidden");
  els.exportLink.href = `/api/sessions/${sessionId}/export?download=1`;
  // 講義の理解度確認では点数を出さない。同じ内容でも総合点は散るので、
  // 再現しない数字を成績のように見せない。サーバも数字を返さない。
  const hideNumbers = score.total_score === undefined;
  els.scoreTotalBlock.classList.toggle("hidden", hideNumbers);
  els.teacherGradedNote.classList.toggle("hidden", !hideNumbers);
  els.totalScore.textContent = hideNumbers ? "" : score.total_score;
  els.subscoreList.innerHTML = "";
  const rubricItems = state.scenario?.rubric?.items || [];
  const rubricByKey = Object.fromEntries(rubricItems.map((item) => [item.key, item]));
  for (const [key, value] of Object.entries(score.subscores || {})) {
    const row = document.createElement("div");
    row.className = "subscore-item";
    const label = document.createElement("strong");
    label.textContent = rubricByKey[key]?.label || rubricLabels[key] || key;
    const points = document.createElement("span");
    points.textContent = `${value} / ${rubricByKey[key]?.max || rubricMax[key] || "-"}`;
    row.append(label, points);
    els.subscoreList.append(row);
  }
  els.overallComment.textContent = score.overall_comment || "";
  renderList(els.bestPhrases, score.best_phrases || []);
  renderList(els.improvements, score.improvement_suggestions || []);
}

function renderList(target, items) {
  target.innerHTML = "";
  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    target.append(li);
  }
}

function activeModelValue() {
  return els.modelInput.value.trim();
}

function renderModelExamples() {
  const provider = els.providerSelect.value;
  const examples = state.settings?.model_examples?.[provider] || [];
  els.modelExamples.innerHTML = "";
  for (const model of examples) {
    const option = document.createElement("option");
    option.value = model;
    els.modelExamples.append(option);
  }
}

function renderSettings(settings) {
  state.settings = settings;
  els.providerSelect.value = settings.provider || "ollama";
  els.modelInput.value =
    els.providerSelect.value === "openai"
      ? settings.openai_model || "gpt-5.5"
      : settings.ollama_model || "llama4";
  renderModelExamples();
  renderApiKeyState();
}

function renderApiKeyState() {
  const isOpenAI = els.providerSelect.value === "openai";
  els.apiKeyField.classList.toggle("hidden", !isOpenAI);
  const settings = state.settings;
  if (!settings) {
    els.settingsStatus.textContent = "設定を読み込み中";
    return;
  }
  if (isOpenAI) {
    if (settings.openai_api_key_configured) {
      const source = settings.openai_api_key_source === "environment" ? "環境変数" : "ローカル保存";
      els.settingsStatus.textContent = `OpenAIキー設定済み (${source}: ${settings.openai_api_key_hint})`;
    } else {
      els.settingsStatus.textContent = "OpenAIキー未登録";
    }
  } else {
    els.settingsStatus.textContent = `Ollama: ${els.modelInput.value || "モデル未指定"}`;
  }
}

async function loadSettings() {
  const settings = await fetchJson("/api/settings");
  renderSettings(settings);
}

async function saveSettings({ quiet = false } = {}) {
  const provider = els.providerSelect.value;
  const model = activeModelValue();
  const body = {
    provider,
    ollama_model: provider === "ollama" ? model : state.settings?.ollama_model,
    openai_model: provider === "openai" ? model : state.settings?.openai_model,
  };
  if (els.apiKeyInput.value.trim()) {
    body.openai_api_key = els.apiKeyInput.value.trim();
  }
  if (!quiet) {
    els.settingsStatus.textContent = "保存中";
  }
  const settings = await fetchJson("/api/settings", {
    method: "POST",
    body: JSON.stringify(body),
  });
  els.apiKeyInput.value = "";
  renderSettings(settings);
  if (!quiet) {
    els.settingsStatus.textContent =
      provider === "openai" && settings.openai_api_key_configured
        ? `保存しました (${settings.openai_api_key_hint})`
        : "保存しました";
  }
  return settings;
}

async function testConnection({ quiet = false } = {}) {
  const provider = els.providerSelect.value;
  const body = {
    provider,
    model: activeModelValue(),
  };
  if (els.apiKeyInput.value.trim()) {
    body.openai_api_key = els.apiKeyInput.value.trim();
  }
  if (!quiet) {
    els.settingsStatus.textContent = "接続テスト中";
  }
  const result = await fetchJson("/api/llm/test", {
    method: "POST",
    body: JSON.stringify(body),
  });
  els.settingsStatus.textContent = `接続OK: ${result.provider} / ${result.model}`;
  return result;
}

function applyPayload(payload) {
  state.session = payload.session;
  state.scenario = payload.scenario;
  state.turns = payload.turns || [];
  state.score = payload.score || null;
  renderScenarioMeta(state.scenario);
  renderRubric(state.scenario);
  renderProgress(payload);
  renderTurns(state.turns);
  renderScore(state.score, state.session?.id);
  els.sessionStatus.textContent = statusLabel(state.session?.status);
  const canAnswer = state.session?.status === "questioning";
  els.answerInput.disabled = !canAnswer;
  els.sendButton.disabled = !canAnswer;
}

function scenariosInCategory(categoryId) {
  if (categoryId === ALL_CATEGORIES) return state.scenarios;
  return state.scenarios.filter((scenario) => scenario.category === categoryId);
}

function populateCategorySelect() {
  els.categorySelect.innerHTML = "";
  const allOption = document.createElement("option");
  allOption.value = ALL_CATEGORIES;
  allOption.textContent = `すべて (${state.scenarios.length})`;
  els.categorySelect.append(allOption);

  for (const category of state.categories) {
    const count = scenariosInCategory(category.id).length;
    if (!count) continue;
    const option = document.createElement("option");
    option.value = category.id;
    option.textContent = `${category.label} (${count})`;
    els.categorySelect.append(option);
  }
}

function populateScenarioSelect(categoryId) {
  els.scenarioSelect.innerHTML = "";
  if (categoryId === ALL_CATEGORIES) {
    for (const category of state.categories) {
      const items = scenariosInCategory(category.id);
      if (!items.length) continue;
      const group = document.createElement("optgroup");
      group.label = category.label;
      for (const scenario of items) {
        group.append(scenarioOption(scenario));
      }
      els.scenarioSelect.append(group);
    }
  } else {
    for (const scenario of scenariosInCategory(categoryId)) {
      els.scenarioSelect.append(scenarioOption(scenario));
    }
  }
}

function scenarioOption(scenario) {
  const option = document.createElement("option");
  option.value = scenario.id;
  option.textContent = scenario.title;
  return option;
}

function renderSelectedScenario(scenario) {
  if (!scenario) return;
  // 受講者の入力欄は、シナリオが要求するときだけ出す。
  // 既存のシナリオは今までどおり匿名で使える。
  els.studentFields.hidden = !scenario.requires_student;
  renderScenarioMeta(scenario);
  renderRubric(scenario);
  renderProgress({
    scenario,
    progress: { current_question: 0, total_questions: scenario.question_plan.length },
  });
}

function applyTrackLabels() {
  if (IS_LECTURE) {
    document.title = "理解度確認";
    els.brandEyebrow.textContent = "コンピュータシステム通論";
    els.brandTitle.textContent = "理解度確認";
    els.scenarioSelectLabel.textContent = "回";
  }
  if (IS_EXPERIMENT) {
    document.title = "脅威モデリング AIインタビュー";
    els.brandEyebrow.textContent = "Threat Modeling Study";
    els.brandTitle.textContent = "脅威モデリング AIインタビュー";
    els.scenarioSelectLabel.textContent = "インタビュー";
  }
}

async function loadScenarios() {
  // 入口ごとに絞る。混ざっていると、学生は13回ぶんから自分の回を探し、
  // 競技の利用者は関係のない講義シナリオを13本見ることになる。
  const data = await fetchJson(`/api/scenarios?track=${TRACK}`);
  state.scenarios = data.scenarios;
  state.categories = data.categories || [];

  const defaultScenario = IS_FIXED_TRACK
    ? state.scenarios[0]
    : state.scenarios.find((scenario) => scenario.id === data.default_scenario_id) ||
      state.scenarios[0];

  populateCategorySelect();
  const defaultCategory = defaultScenario ? defaultScenario.category : ALL_CATEGORIES;
  const categoryExists = Array.from(els.categorySelect.options).some(
    (option) => option.value === defaultCategory
  );
  els.categorySelect.value = categoryExists ? defaultCategory : ALL_CATEGORIES;

  populateScenarioSelect(els.categorySelect.value);
  if (defaultScenario) {
    els.scenarioSelect.value = defaultScenario.id;
    renderSelectedScenario(defaultScenario);
  }
  renderTurns([]);
}

async function startSession() {
  setBusy(true);
  try {
    if (!IS_FIXED_TRACK && els.apiKeyInput.value.trim()) {
      await saveSettings({ quiet: true });
    }
    els.settingsStatus.textContent = "開始前接続テスト中";
    const payload = await fetchJson("/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        scenario_id: els.scenarioSelect.value,
        student_id: els.studentIdInput.value,
        student_name: els.studentNameInput.value,
        // 講義の回はモデルも難易度も教員の設定に固定する。
        // サーバ側でも落としてあるので、ここは画面の都合。
        ...(IS_FIXED_TRACK
          ? {}
          : {
              mode: els.modeSelect.value,
              difficulty: els.difficultySelect.value,
              provider: els.providerSelect.value,
              model: activeModelValue(),
            }),
      }),
    });
    applyPayload(payload);
    els.answerInput.value = "";
    updateCharCount();
    els.answerInput.focus();
  } catch (error) {
    appendSystemMessage(error.message);
  } finally {
    setBusy(false);
  }
}

async function sendAnswer(event) {
  event.preventDefault();
  const answer = els.answerInput.value.trim();
  if (!answer || !state.session) return;
  setBusy(true);
  try {
    const payload = await fetchJson(`/api/sessions/${state.session.id}/answer`, {
      method: "POST",
      body: JSON.stringify({ answer }),
    });
    applyPayload(payload);
    if (payload.accepted === false && payload.message) {
      appendSystemMessage(payload.message);
      els.chatLog.scrollTop = els.chatLog.scrollHeight;
    } else {
      els.answerInput.value = "";
      updateCharCount();
    }
  } catch (error) {
    appendSystemMessage(error.message);
  } finally {
    setBusy(false);
  }
}

function updateCharCount() {
  els.charCount.textContent = `${els.answerInput.value.length} / 1200`;
}

els.startButton.addEventListener("click", startSession);
els.saveSettingsButton.addEventListener("click", () => {
  setBusy(true);
  saveSettings()
    .catch((error) => {
      els.settingsStatus.textContent = error.message;
    })
    .finally(() => setBusy(false));
});
els.testConnectionButton.addEventListener("click", () => {
  setBusy(true);
  testConnection()
    .catch((error) => {
      els.settingsStatus.textContent = `接続失敗: ${error.message}`;
      appendSystemMessage(`LLM接続テストに失敗しました。\n${error.message}`);
    })
    .finally(() => setBusy(false));
});
els.answerForm.addEventListener("submit", sendAnswer);
els.answerInput.addEventListener("input", updateCharCount);
els.providerSelect.addEventListener("change", () => {
  if (state.settings) {
    els.modelInput.value =
      els.providerSelect.value === "openai"
        ? state.settings.openai_model || "gpt-5.5"
        : state.settings.ollama_model || "llama4";
  }
  renderModelExamples();
  renderApiKeyState();
});
els.modelInput.addEventListener("input", renderApiKeyState);
els.categorySelect.addEventListener("change", () => {
  populateScenarioSelect(els.categorySelect.value);
  const selected = state.scenarios.find((scenario) => scenario.id === els.scenarioSelect.value);
  renderSelectedScenario(selected);
});
els.scenarioSelect.addEventListener("change", () => {
  const selected = state.scenarios.find((scenario) => scenario.id === els.scenarioSelect.value);
  renderSelectedScenario(selected);
});

applyTrackLabels();
Promise.all([loadScenarios(), loadSettings()]).catch((error) => {
  appendSystemMessage(error.message);
});
