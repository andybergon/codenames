import {
  calibrationProgress,
  clearCalibrationAnswer,
  loadCalibrationState,
  mergeCalibrationRound,
  mergeCalibrationState,
  normalizeCalibrationRound,
  normalizeCalibrationState,
  saveCalibrationState,
  upsertCalibrationAnswer,
} from "./store.js";
import {
  applyRemoteCalibrationRecord,
  createCalibrationRemoteSync,
  reconcileCalibrationAnswers,
} from "./sync.js";
import { translate } from "../locales.js";
import { LANGUAGE } from "../word-data.js";
import { italianTrial } from "./italian-trial.js";

const DEFAULT_MANIFEST_URL = "/data/calibration/manifest.json";

export function createCalibrationMode(options = {}) {
  const root = document.querySelector("#calibration-mode");
  if (!root) {
    return { setActive() {} };
  }

  const trial = italianTrial(window.location.search);
  const language = trial ? LANGUAGE.ITALIAN : LANGUAGE.ENGLISH;
  const text = (key, values) => translate(language, key, values);
  const storage = trial?.storage;
  let state = loadCalibrationState(storage);
  let savedLocally = true;

  function persist() {
    savedLocally = saveCalibrationState(state, storage);
  }

  function renderStatus() {
    elements.status.textContent = trial && !savedLocally
      ? text("calibrationStorageWarning")
      : statusMessage;
  }

  let activeRoundId = trial?.id ?? state.rounds[0]?.round.roundId ?? null;
  let taskIndex = 0;
  let selectedGuesses = [];
  let active = false;
  let initialized = false;
  let statusMessage = "";
  let emptyBaselineIsPass = false;

  if (trial) root.lang = language;
  root.replaceChildren(buildShell(text));
  const elements = {
    roundSelect: root.querySelector("#calibration-round"),
    progress: root.querySelector("#calibration-progress"),
    taskNav: root.querySelector("#calibration-task-nav"),
    clue: root.querySelector("#calibration-clue"),
    number: root.querySelector("#calibration-number"),
    board: root.querySelector("#calibration-board"),
    guessOrder: root.querySelector("#calibration-guess-order"),
    judgment: root.querySelector("#calibration-judgment"),
    note: root.querySelector("#calibration-note"),
    status: root.querySelector("#calibration-status"),
    previous: root.querySelector("#calibration-previous"),
    next: root.querySelector("#calibration-next"),
    saveNext: root.querySelector("#calibration-save-next"),
    clear: root.querySelector("#calibration-clear"),
    exportButton: root.querySelector("#calibration-export"),
    importButton: root.querySelector("#calibration-import"),
    importInput: root.querySelector("#calibration-import-input"),
    syncStatus: root.querySelector("#calibration-sync-status"),
    syncKey: root.querySelector("#calibration-sync-key"),
    syncConnect: root.querySelector("#calibration-sync-connect"),
  };
  const remoteSync = trial ? null : createCalibrationRemoteSync({
    onStatus: renderSyncStatus,
    onConflict: handleRemoteConflict,
  });
  if (trial) {
    elements.syncStatus.closest(".calibration-sync").remove();
    elements.roundSelect.closest("label").remove();
    elements.judgment.closest(".calibration-optional").remove();
    const position = document.createElement("span");
    position.className = "trial-position";
    elements.progress.before(position);
    elements.position = position;
    elements.clue.setAttribute("aria-live", "polite");
    const navigation = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = text("calibrationJump");
    elements.taskNav.replaceWith(navigation);
    navigation.append(summary, elements.taskNav);
    elements.navigation = navigation;
  }

  elements.roundSelect.addEventListener("change", () => {
    activeRoundId = elements.roundSelect.value;
    taskIndex = firstUnansweredIndex(activeRound());
    statusMessage = "";
    loadCurrentAnswer();
    render();
  });
  elements.previous.addEventListener("click", () => moveTask(-1));
  elements.next.addEventListener("click", () => moveTask(1));
  elements.saveNext.addEventListener("click", recordPassAndAdvance);
  elements.clear.addEventListener("click", clearCurrentAnswer);
  elements.judgment.addEventListener("change", () => {
    persistCurrentDraft();
  });
  elements.note.addEventListener("input", () => {
    persistCurrentDraft();
  });
  elements.exportButton.addEventListener("click", exportState);
  elements.importButton.addEventListener("click", () => elements.importInput.click());
  elements.importInput.addEventListener("change", () => {
    void importFile(elements.importInput.files?.[0]);
    elements.importInput.value = "";
  });
  elements.syncConnect.addEventListener("click", () => {
    void connectDatabase();
  });
  elements.syncKey.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void connectDatabase();
    }
  });

  return {
    language,
    async setActive(nextActive) {
      active = nextActive;
      root.hidden = !active;
      if (!active) return;
      if (!initialized) {
        initialized = true;
        await loadBuiltInRounds(options.manifestUrl ?? DEFAULT_MANIFEST_URL);
        render();
        if (remoteSync) void loadRemoteAnswers({ reposition: true }).then(render);
        return;
      }
      render();
    },
  };

  async function loadBuiltInRounds(manifestUrl) {
    try {
      if (trial) {
        state = mergeCalibrationRound(state, await trial.load());
      } else {
        await loadManifest(manifestUrl);
      }
      persist();
      activeRoundId ??= state.rounds[0]?.round.roundId ?? null;
    } catch (error) {
      statusMessage = trial
        ? (activeRound() ? text("calibrationRestore") : text("calibrationUnavailable"))
        : state.rounds.length > 0
          ? "Built-in rounds could not be refreshed. Saved rounds remain available."
          : error.message;
    }
    taskIndex = firstUnansweredIndex(activeRound());
    loadCurrentAnswer();
  }

  async function loadManifest(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Calibration manifest returned ${response.status}.`);
    }
    const manifest = await response.json();
    for (const roundUrl of manifest.rounds ?? []) {
      const roundResponse = await fetch(new URL(roundUrl, response.url));
      if (!roundResponse.ok) {
        throw new Error(`Calibration round returned ${roundResponse.status}.`);
      }
      state = mergeCalibrationRound(state, await roundResponse.json());
    }
  }

  function showProgress(storedRound) {
    const { answered, taskCount, complete } = calibrationProgress(storedRound);
    const count = `${answered}/${taskCount}`;
    elements.progress.textContent = storedRound
      ? text("calibrationProgress", { count, complete })
      : text("calibrationNoRound");
    if (trial) {
      elements.position.textContent = storedRound
        ? `${storedRound.round.title} · ${taskIndex + 1}`
        : "";
      elements.exportButton.disabled = !answered;
      elements.importButton.disabled = !storedRound;
    }
  }

  function taskLabel(number, answered) {
    return text("calibrationTask", { number, answered });
  }

  function showNextClue() {
    render();
    if (trial) {
      elements.navigation.open = false;
      elements.position.parentElement.scrollIntoView({ block: "start" });
      elements.clue.tabIndex = -1;
      elements.clue.focus({ preventScroll: true });
    }
  }

  function render() {
    renderRoundOptions();
    const storedRound = activeRound();
    const task = currentTask();
    showProgress(storedRound);
    elements.taskNav.replaceChildren(
      ...(storedRound?.round.tasks ?? []).map(({ taskId }, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "calibration-task-dot";
        if (trial) button.textContent = String(index + 1);
        button.dataset.state = storedRound.answers[taskId]
          ? "answered"
          : "unanswered";
        button.setAttribute("aria-label", taskLabel(index + 1, storedRound.answers[taskId]));
        button.setAttribute("aria-current", String(index === taskIndex));
        button.addEventListener("click", () => {
          taskIndex = index;
          statusMessage = "";
          loadCurrentAnswer();
          showNextClue();
        });
        return button;
      }),
    );
    renderTask(task);
    elements.previous.disabled = !task || taskIndex === 0;
    elements.next.disabled =
      !task || taskIndex === storedRound.round.tasks.length - 1;
    elements.saveNext.disabled = !task || hasDraftContent();
    elements.saveNext.textContent =
      taskIndex === storedRound?.round.tasks.length - 1
        ? text("calibrationPass")
        : text("calibrationPassNext");
    elements.clear.disabled = !task || !storedRound.answers[task.taskId];
    if (!trial) elements.exportButton.disabled = state.rounds.length === 0;
    renderStatus();
  }

  function renderRoundOptions() {
    const selected = activeRoundId;
    elements.roundSelect.replaceChildren(
      ...state.rounds.map(({ round, answers }) => {
        const option = document.createElement("option");
        const answered = Object.keys(answers).length;
        option.value = round.roundId;
        option.textContent = `${round.title} (${answered}/${round.tasks.length})`;
        return option;
      }),
    );
    elements.roundSelect.disabled = state.rounds.length === 0;
    if (selected && state.rounds.some(({ round }) => round.roundId === selected)) {
      elements.roundSelect.value = selected;
    }
  }

  function renderTask(task, focusLayoutId = null) {
    elements.board.replaceChildren();
    if (!task) {
      elements.clue.textContent = text("calibrationNoClue");
      elements.number.textContent = "";
      elements.guessOrder.textContent = "";
      elements.judgment.value = "";
      elements.note.value = "";
      return;
    }
    elements.clue.textContent = task.clue;
    elements.number.textContent = String(task.number);
    elements.board.replaceChildren(
      ...task.words.map((entry) => {
        const button = document.createElement("button");
        const guessPosition = selectedGuesses.indexOf(entry.layoutId);
        button.type = "button";
        button.className = "calibration-word";
        button.dataset.layoutId = String(entry.layoutId);
        button.dataset.selected = String(guessPosition >= 0);
        button.setAttribute("aria-pressed", String(guessPosition >= 0));
        button.setAttribute(
          "aria-label",
          guessPosition >= 0
            ? `${entry.word}, ${text("calibrationGuess")} ${guessPosition + 1}`
            : entry.word,
        );
        const label = document.createElement("span");
        label.textContent = entry.word;
        button.append(label);
        if (guessPosition >= 0) {
          const order = document.createElement("b");
          order.textContent = String(guessPosition + 1);
          order.setAttribute("aria-hidden", "true");
          button.append(order);
        }
        button.addEventListener("click", () => toggleGuess(entry.layoutId));
        return button;
      }),
    );
    renderGuessOrder(task);
    if (focusLayoutId !== null) {
      elements.board
        .querySelector(`[data-layout-id="${focusLayoutId}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  function renderGuessOrder(task) {
    const words = new Map(task.words.map((entry) => [entry.layoutId, entry.word]));
    elements.guessOrder.textContent =
      selectedGuesses.length > 0
        ? selectedGuesses
            .map((layoutId, index) => `${index + 1}. ${words.get(layoutId)}`)
            .join("  ")
        : text("calibrationNoGuesses", { passed: emptyBaselineIsPass });
  }

  function toggleGuess(layoutId) {
    const existingIndex = selectedGuesses.indexOf(layoutId);
    if (existingIndex >= 0) {
      selectedGuesses.splice(existingIndex, 1);
    } else {
      const task = currentTask();
      if (selectedGuesses.length >= (trial ? task.number : task.number + 1)) {
        statusMessage = text("calibrationLimit", { count: task.number + 1 });
        renderTask(task, layoutId);
        renderStatus();
        return;
      }
      selectedGuesses.push(layoutId);
    }
    persistCurrentDraft();
    renderTask(currentTask(), layoutId);
    renderStatus();
  }

  function persistCurrentDraft() {
    const task = currentTask();
    if (!task) return false;
    if (!hasDraftContent()) {
      if (emptyBaselineIsPass) {
        state = upsertCalibrationAnswer(
          state,
          activeRoundId,
          task.taskId,
          {
            guessedLayoutIds: [],
            judgment: null,
            note: "",
          },
        );
        persist();
        remoteSync?.save(
          activeRoundId,
          task.taskId,
          activeRound().answers[task.taskId],
        );
        statusMessage = text("calibrationPassKept");
        renderPersistenceState();
        return true;
      }
      if (activeRound()?.answers[task.taskId]) {
        state = clearCalibrationAnswer(state, activeRoundId, task.taskId);
        const deletedAt = activeRound().deletions[task.taskId];
        persist();
        remoteSync?.clear(activeRoundId, task.taskId, deletedAt);
        statusMessage = text("calibrationEmpty");
      } else {
        statusMessage = "";
      }
      renderPersistenceState();
      return false;
    }
    state = upsertCalibrationAnswer(
      state,
      activeRoundId,
      task.taskId,
      {
        guessedLayoutIds: selectedGuesses,
        judgment: elements.judgment.value,
        note: elements.note.value,
      },
    );
    persist();
    remoteSync?.save(
      activeRoundId,
      task.taskId,
      activeRound().answers[task.taskId],
    );
    statusMessage = text("calibrationSaved");
    renderPersistenceState();
    return true;
  }

  function recordPassAndAdvance() {
    const task = currentTask();
    if (!task || hasDraftContent()) return;
    state = upsertCalibrationAnswer(
      state,
      activeRoundId,
      task.taskId,
      {
        guessedLayoutIds: [],
        judgment: null,
        note: "",
      },
    );
    persist();
    remoteSync?.save(
      activeRoundId,
      task.taskId,
      activeRound().answers[task.taskId],
    );
    emptyBaselineIsPass = true;
    if (taskIndex < activeRound().round.tasks.length - 1) {
      taskIndex += 1;
      loadCurrentAnswer();
      statusMessage = text("calibrationPassed");
    } else {
      statusMessage = text("calibrationPassSaved");
    }
    showNextClue();
  }

  function hasDraftContent() {
    return (
      selectedGuesses.length > 0 ||
      elements.judgment.value !== "" ||
      elements.note.value.trim() !== ""
    );
  }

  function renderPersistenceState() {
    const storedRound = activeRound();
    const task = currentTask();
    showProgress(storedRound);
    const currentDot = elements.taskNav.children[taskIndex];
    if (currentDot) {
      const answered = Boolean(storedRound?.answers[task?.taskId]);
      currentDot.dataset.state = answered
        ? "answered"
        : "unanswered";
      currentDot.setAttribute("aria-label", taskLabel(taskIndex + 1, answered));
    }
    updateActiveRoundOption();
    elements.clear.disabled = !task || !storedRound?.answers[task.taskId];
    elements.saveNext.disabled = !task || hasDraftContent();
    renderStatus();
  }

  function clearCurrentAnswer() {
    const task = currentTask();
    if (!task) return;
    state = clearCalibrationAnswer(state, activeRoundId, task.taskId);
    const deletedAt = activeRound().deletions[task.taskId];
    persist();
    remoteSync?.clear(activeRoundId, task.taskId, deletedAt);
    emptyBaselineIsPass = false;
    statusMessage = text("calibrationCleared");
    loadCurrentAnswer();
    render();
  }

  function moveTask(offset) {
    const tasks = activeRound()?.round.tasks ?? [];
    taskIndex = Math.max(0, Math.min(tasks.length - 1, taskIndex + offset));
    statusMessage = "";
    loadCurrentAnswer();
    showNextClue();
  }

  function loadCurrentAnswer() {
    const task = currentTask();
    const answer = task ? activeRound()?.answers[task.taskId] : null;
    selectedGuesses = [...(answer?.guessedLayoutIds ?? [])];
    elements.judgment.value = answer?.judgment ?? "";
    elements.note.value = answer?.note ?? "";
    emptyBaselineIsPass = Boolean(
      answer &&
        answer.guessedLayoutIds.length === 0 &&
        answer.judgment === null &&
        answer.note === "",
    );
  }

  async function importFile(file) {
    if (!file) return;
    try {
      const value = JSON.parse(await file.text());
      const importedRound = normalizeCalibrationRound(value);
      if (trial) {
        const imported = normalizeCalibrationState(value);
        trial.validateImport(value, imported, activeRound()?.round);
        state = mergeCalibrationState(state, imported);
      } else if (importedRound) {
        state = mergeCalibrationRound(state, importedRound);
        activeRoundId = importedRound.roundId;
      } else {
        const imported = normalizeCalibrationState(value);
        if (imported.rounds.length === 0) {
          throw new Error("The file contains no valid calibration rounds.");
        }
        state = mergeCalibrationState(state, imported);
        activeRoundId = imported.rounds[0].round.roundId;
      }
      persist();
      if (remoteSync) queueAllLocalAnswers();
      taskIndex = firstUnansweredIndex(activeRound());
      loadCurrentAnswer();
      statusMessage = text("calibrationImported");
    } catch (error) {
      statusMessage = text("calibrationImportFailed", { message: error.message });
    }
    render();
  }

  async function loadRemoteAnswers({ reposition = false } = {}) {
    const remoteAnswers = await remoteSync.load();
    if (!remoteAnswers) return;
    const reconciled = reconcileCalibrationAnswers(state, remoteAnswers);
    state = reconciled.state;
    persist();
    for (const upload of reconciled.uploads) {
      if (upload.method === "DELETE") {
        remoteSync.clear(upload.roundId, upload.taskId, upload.updatedAt);
      } else {
        remoteSync.save(upload.roundId, upload.taskId, upload.answer);
      }
    }
    await remoteSync.flush();
    if (reposition) {
      taskIndex = firstUnansweredIndex(activeRound());
    }
    loadCurrentAnswer();
  }

  function queueAllLocalAnswers() {
    for (const storedRound of state.rounds) {
      for (const [taskId, answer] of Object.entries(storedRound.answers)) {
        remoteSync.save(storedRound.round.roundId, taskId, answer);
      }
      for (const [taskId, updatedAt] of Object.entries(
        storedRound.deletions,
      )) {
        remoteSync.clear(storedRound.round.roundId, taskId, updatedAt);
      }
    }
  }

  async function connectDatabase() {
    if (!remoteSync) return;
    const key = elements.syncKey.value;
    if (!key) return;
    elements.syncConnect.disabled = true;
    const connected = await remoteSync.authenticate(key);
    elements.syncConnect.disabled = false;
    if (!connected) return;
    elements.syncKey.value = "";
    await loadRemoteAnswers();
    render();
  }

  function handleRemoteConflict(record) {
    if (!record || !applyRemoteCalibrationRecord(state, record)) return;
    persist();
    if (
      record.roundId === activeRoundId &&
      record.taskId === currentTask()?.taskId
    ) {
      loadCurrentAnswer();
    }
    statusMessage = "A newer database version was restored.";
    render();
  }

  function renderSyncStatus(syncState) {
    const labels = {
      checking: "Checking database…",
      syncing: "Saving to database…",
      synced: "Database synced",
      auth_required: "Database key required",
      not_configured: "Local only",
      offline: "Saved locally · database pending",
      rejected: "Saved locally · database rejected",
    };
    elements.syncStatus.textContent = labels[syncState] ?? labels.offline;
    elements.syncStatus.dataset.state = syncState;
    const needsKey = syncState === "auth_required";
    elements.syncKey.hidden = !needsKey;
    elements.syncConnect.hidden = !needsKey;
  }

  function exportState() {
    const blob = new Blob([`${JSON.stringify(state, null, 2)}\n`], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${trial?.id ?? "codenames-calibration"}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 0);
    statusMessage = text("calibrationExported");
    renderStatus();
  }

  function activeRound() {
    return state.rounds.find(({ round }) => round.roundId === activeRoundId) ?? null;
  }

  function currentTask() {
    return activeRound()?.round.tasks[taskIndex] ?? null;
  }

  function updateActiveRoundOption() {
    const storedRound = activeRound();
    const option = [...elements.roundSelect.options].find(
      ({ value }) => value === activeRoundId,
    );
    if (!storedRound || !option) return;
    const progress = calibrationProgress(storedRound);
    option.textContent =
      `${storedRound.round.title} (${progress.answered}/${progress.taskCount})`;
  }
}

function firstUnansweredIndex(storedRound) {
  if (!storedRound) return 0;
  const index = storedRound.round.tasks.findIndex(
    ({ taskId }) => !storedRound.answers[taskId],
  );
  return index === -1 ? 0 : index;
}

function buildShell(text) {
  const fragment = document.createDocumentFragment();
  const heading = document.createElement("div");
  heading.className = "calibration-heading";
  heading.innerHTML = `
    <div>
      <p class="eyebrow">${text("calibrationEyebrow")}</p>
      <h2>${text("calibrationTitle")}</h2>
      <p>${text("calibrationHelp")}</p>
    </div>
    <div class="calibration-file-actions">
      <div class="calibration-sync">
        <span id="calibration-sync-status" aria-live="polite">Checking database…</span>
        <input id="calibration-sync-key" type="password" autocomplete="current-password" placeholder="One-time sync key" aria-label="Calibration database sync key" hidden />
        <button id="calibration-sync-connect" class="button secondary" type="button" hidden>Connect</button>
      </div>
      <button id="calibration-import" class="button secondary" type="button">${text("calibrationImport")}</button>
      <button id="calibration-export" class="button secondary" type="button">${text("calibrationExport")}</button>
      <input id="calibration-import-input" type="file" accept="application/json,.json" hidden />
    </div>`;

  const controls = document.createElement("div");
  controls.className = "calibration-controls";
  controls.innerHTML = `
    <label>Round
      <select id="calibration-round"></select>
    </label>
    <strong id="calibration-progress" class="calibration-progress">${text("calibrationNoRound")}</strong>`;

  const task = document.createElement("article");
  task.className = "calibration-task";
  task.innerHTML = `
    <div class="calibration-task-heading">
      <div>
        <span class="calibration-task-label">${text("clue")}</span>
        <strong id="calibration-clue">${text("calibrationLoading")}</strong>
      </div>
      <div class="calibration-number">
        <span>${text("number")}</span>
        <strong id="calibration-number"></strong>
      </div>
    </div>
    <p class="calibration-instruction">${text("calibrationInstructions")}</p>
    <div id="calibration-board" class="calibration-board" role="group" aria-label="${text("calibrationBoard")}"></div>
    <p id="calibration-guess-order" class="calibration-guess-order" aria-live="polite"></p>
    <div class="calibration-optional">
      <label>Would you give this clue?
        <select id="calibration-judgment">
          <option value="">Optional</option>
          <option value="good">Good</option>
          <option value="unsure">Unsure</option>
          <option value="bad">Bad</option>
        </select>
      </label>
      <label>Note
        <input id="calibration-note" type="text" maxlength="2000" placeholder="Optional correction or context" />
      </label>
    </div>
    <div class="calibration-actions">
      <button id="calibration-previous" class="button secondary" type="button">${text("calibrationPrevious")}</button>
      <button id="calibration-clear" class="button secondary" type="button">${text("calibrationClear")}</button>
      <button id="calibration-save-next" class="button secondary" type="button">${text("calibrationPassNext")}</button>
      <button id="calibration-next" class="button primary" type="button">${text("calibrationNext")}</button>
    </div>
    <p id="calibration-status" class="calibration-status" aria-live="polite"></p>`;

  const navigation = document.createElement("nav");
  navigation.id = "calibration-task-nav";
  navigation.className = "calibration-task-nav";
  navigation.setAttribute("aria-label", text("calibrationTasks"));

  fragment.append(heading, controls, task, navigation);
  return fragment;
}
