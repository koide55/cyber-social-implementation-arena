// 教員用の一覧。100人ぶんを1画面で見て、目を通すべきものだけを開く。
const els = {
  scenarioFilter: document.querySelector("#scenarioFilter"),
  onlyFlagged: document.querySelector("#onlyFlagged"),
  reloadButton: document.querySelector("#reloadButton"),
  summary: document.querySelector("#summary"),
  rows: document.querySelector("#rows"),
  empty: document.querySelector("#empty"),
};

const state = { sessions: [], labels: {}, queue: null };

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
  return payload;
}

function minutes(seconds) {
  if (seconds === null || seconds === undefined) return "—";
  const m = Math.round(seconds / 60);
  return m < 1 ? "1分未満" : `${m}分`;
}

function timestamp(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}

// 観点は帯だけを出す。数値を見せると成績に見えてしまうため
function gradeChips(grades) {
  const wrap = document.createElement("div");
  wrap.className = "grade-chips";
  const keys = Object.keys(grades || {});
  if (!keys.length) {
    wrap.textContent = "—";
    return wrap;
  }
  for (const key of keys) {
    const chip = document.createElement("span");
    chip.className = `chip chip-${grades[key]}`;
    chip.textContent = grades[key];
    chip.title = state.labels[key] || key;
    wrap.append(chip);
  }
  return wrap;
}

function flagCell(flags) {
  const wrap = document.createElement("div");
  wrap.className = "flag-list";
  if (!flags.length) {
    wrap.innerHTML = '<span class="flag-none">—</span>';
    return wrap;
  }
  for (const f of flags) {
    const tag = document.createElement("span");
    tag.className = "flag";
    tag.textContent = f;
    wrap.append(tag);
  }
  return wrap;
}

function render() {
  const onlyFlagged = els.onlyFlagged.checked;
  const rows = state.sessions.filter((s) => !onlyFlagged || s.flags.length);
  els.rows.innerHTML = "";
  els.empty.hidden = rows.length > 0;

  for (const s of rows) {
    const tr = document.createElement("tr");
    if (s.flags.length) tr.classList.add("needs-review");

    const cells = [
      s.student_id || "—",
      s.student_name || "（匿名）",
      s.scenario_title,
      timestamp(s.finished_at || s.started_at),
      minutes(s.elapsed_seconds),
      String(s.answer_chars),
    ];
    for (const [i, text] of cells.entries()) {
      const td = document.createElement("td");
      td.textContent = text;
      if (i >= 3 && i <= 5) td.className = "num";
      tr.append(td);
    }
    const gradeTd = document.createElement("td");
    gradeTd.append(gradeChips(s.grades));
    tr.append(gradeTd);

    const flagTd = document.createElement("td");
    flagTd.append(flagCell(s.flags));
    tr.append(flagTd);

    // 行を開くと、所見と対話がその場で開く
    tr.addEventListener("click", () => toggleDetail(tr, s));
    els.rows.append(tr);
  }

  const flagged = state.sessions.filter((s) => s.flags.length).length;
  // 所見が空の行があるとき、それが不具合か順番待ちかを区別できるようにする
  const q = state.queue;
  const backlog =
    q && q.pending + q.running > 0 ? `　所見を作成中 ${q.pending + q.running}件` : "";
  const failed = q && q.failed ? `　所見づくりに失敗 ${q.failed}件` : "";
  els.summary.textContent =
    `${state.sessions.length}件中 要確認 ${flagged}件` +
    (onlyFlagged ? `（${rows.length}件を表示）` : "") +
    backlog +
    failed;
}

// 所見は根拠の引用つきで出す。引用が実在しないものはサーバ側で空にしてある
function renderDetail(detail) {
  const box = document.createElement("div");

  const obs = document.createElement("div");
  obs.className = "detail-observations";
  if (!detail.observations.length) {
    obs.innerHTML = '<p class="detail-empty">所見はまだありません。</p>';
  }
  for (const o of detail.observations) {
    const row = document.createElement("div");
    row.className = "observation";
    const head = document.createElement("p");
    head.className = "observation-head";
    head.innerHTML =
      `<span class="chip chip-${o.grade}">${o.grade}</span>` +
      `<strong>${o.label}</strong>`;
    const comment = document.createElement("p");
    comment.className = "observation-comment";
    comment.textContent = o.comment;
    row.append(head, comment);
    const quote = document.createElement("p");
    quote.className = o.quote ? "observation-quote" : "observation-noquote";
    quote.textContent = o.quote
      ? `「${o.quote}」`
      : "根拠なし（引用が学生の発言に見つからないため表示しない）";
    row.append(quote);
    obs.append(row);
  }

  const talk = document.createElement("details");
  talk.className = "detail-turns";
  const summary = document.createElement("summary");
  summary.textContent = "対話の全文";
  talk.append(summary);
  for (const t of detail.turns) {
    const p = document.createElement("p");
    p.className = `turn turn-${t.speaker}`;
    p.textContent = t.content;
    talk.append(p);
  }

  box.append(obs, talk);
  return box;
}

async function toggleDetail(tr, session) {
  const next = tr.nextElementSibling;
  if (next && next.classList.contains("detail-row")) {
    next.remove();
    return;
  }
  const row = document.createElement("tr");
  row.className = "detail-row";
  const td = document.createElement("td");
  td.colSpan = 8;
  td.textContent = "読み込み中";
  row.append(td);
  tr.after(row);
  try {
    const detail = await fetchJson(`/api/teacher/sessions/${session.session_id}`);
    td.textContent = "";
    td.append(renderDetail(detail));
  } catch (error) {
    td.textContent = error.message;
  }
}

async function load() {
  const scenarioId = els.scenarioFilter.value;
  const url = scenarioId
    ? `/api/teacher/sessions?scenario_id=${encodeURIComponent(scenarioId)}`
    : "/api/teacher/sessions";
  const payload = await fetchJson(url);
  state.sessions = payload.sessions;
  // 順番待ちが見えないと、所見が空の理由が分からない
  state.queue = await fetchJson("/api/queue")
    .then((q) => q.observations)
    .catch(() => null);
  render();
}

async function loadScenarios() {
  const payload = await fetchJson("/api/scenarios");
  for (const scenario of payload.scenarios) {
    // 観点の名前は回ごとに違うので、表示用に控えておく
    for (const item of scenario.rubric?.items || []) {
      state.labels[item.key] = item.label;
    }
    if (!scenario.requires_student) continue; // 講義の回だけ絞り込みに出す
    const option = document.createElement("option");
    option.value = scenario.id;
    option.textContent = scenario.title;
    els.scenarioFilter.append(option);
  }
}

els.reloadButton.addEventListener("click", () => load().catch(showError));
els.scenarioFilter.addEventListener("change", () => load().catch(showError));
els.onlyFlagged.addEventListener("change", render);

function showError(error) {
  els.summary.textContent = error.message;
}

loadScenarios()
  .then(load)
  .catch(showError);
