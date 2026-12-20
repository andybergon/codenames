import { playerCopyKey } from "../brand.js";
import { translate } from "../locales.js";
import { evaluateBotGuess } from "../play/bots.js";
import { CLOUD_MODELS, isPartnerModel, isServerModel } from "../play/inference-models.js";
import { PLAYER_ROLE } from "../play/game-state.js";
import { getWordsForSet } from "../word-data.js";
import results from "./results.json" with { type: "json" };
import "./style.css";

function element(tag, style, ...children) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  node.append(...children);
  return node;
}

const text = (value) => element("p", "", value);
const strong = (value) => element("strong", "", value);
const heading = (value) => element("h3", "", value);
const badge = (value) => element("span", "guide-badge", value);
const pair = (label, value) => element("div", "", element("dt", "", label), element("dd", "", value));
const facts = (...rows) => element("dl", "guide-facts", ...rows);
const details = (summary, ...children) =>
  element("details", "guide-disclosure", element("summary", "", summary), ...children);

function setupPanel({ language, seat, wordSet, settings, labels, hostModel, bridges, loginRequired }, t, format) {
  const isOwner = seat.role === PLAYER_ROLE.SPYMASTER;
  const server = isServerModel(settings.modelId);
  const partner = isPartnerModel(settings.modelId);
  const four = partner && !isOwner;
  const combined = partner && isOwner;
  const model = server ? "BGE-small" : labels.model;
  const humanModel = !server
    ? model
    : (partner ? hostModel : settings.modelId) === CLOUD_MODELS.google
      ? "Gemini Embedding 2"
      : "EmbeddingGemma 2";
  const hostNote = loginRequired ? "guideSignIn" : !hostModel
    ? "guideUnavailable"
    : hostModel === CLOUD_MODELS.google
      ? "guideGoogle"
      : hostModel === CLOUD_MODELS.cloudflare
        ? "guideCloudflare"
        : "guidePrivate";
  const animal = seat.side === "blue" ? "cat" : "dog";
  const name = (owner) =>
    t(playerCopyKey(seat.side, owner ? PLAYER_ROLE.SPYMASTER : PLAYER_ROLE.OPERATIVE));
  const title = (owner) => {
    const art = element("img", "guide-art");
    art.alt = "";
    art.src = "/role-art/" + animal + (owner ? "-owner" : "") + ".webp";
    return element(
      "header",
      "guide-role-title",
      art,
      element(
        "div",
        "",
        heading(t(owner ? "guideOwner" : "guidePet")),
        element("span", "guide-byline", name(owner), " · ", t(owner ? "guideKey" : "guidePublic")),
      ),
      badge(t(owner === isOwner ? "guideYou" : "guideBot")),
    );
  };
  const top = facts(
    pair(t("guideNext"), name(isOwner)),
    pair(t("boardWords"), labels.words + " · " + format(getWordsForSet(wordSet, language).length)),
    pair(t("clueVocabulary"), format(settings.candidateCount)),
    pair(t("botRuntime"), t(server ? "guideServer" : "guideOnDevice")),
  );
  top.classList.add("guide-strip");
  const owner = element(
    "article",
    "guide-panel",
    title(true),
    text(t("guideOwnerIntro")),
    facts(
      pair(t(four ? "guideStrategy" : "embeddingModel"), four ? "Four" : model),
      pair(t("clueScoring"), four ? t("guideConsensus") : labels.style),
      pair(t("preferMulti"), format(settings.multiTolerance) + " " + t("guidePoints")),
      pair(t("clueReuse"), labels.clueReuse),
      pair(t("retryMissedTargets"), labels.missedTargets),
    ),
    details(t("guideOwnerMore"), text(t(four ? "guideFourDetail" : "guideOwnerDetail")),
      text(t("guideOwnerPreference"))),
  );
  const pet = element(
    "article",
    "guide-panel",
    title(false),
    text(t("guidePetIntro")),
    combined ? facts(
      pair(t("guideHumanClues"), "Combined + SWOW"),
      pair(t("guideUncached"), humanModel),
      pair(t("extraGuess"), t("guideStopAtCount")),
      pair(t("guideBotClues"), model),
    ) : facts(
      pair(t("guideHumanClues"), humanModel),
      pair(t("guideBotClues"), model),
      pair(t("operativeAggression"), labels.aggression),
      pair(t("operativeConcepts"), bridges ? t("guideGuarded") : labels.operativeConcepts),
      pair(t("operativeNoise"), labels.operativeNoise),
      pair(t("extraGuess"), labels.bonus),
    ),
    combined ? details(t("guidePetMore"), text(t("guidePartnerPlan")), text(t("guideCombined")),
      text(t("guideSwow"))) :
      details(t("guidePetMore"), text(t("guideGuesserDetail")), text(t("guideConcept"))),
  );
  const humanRole = isOwner ? owner : pet;
  humanRole.querySelector("dl").before(element("p", "guide-foot", t("guideSeatNote")));
  const notes = element(
    "div",
    "guide-folds",
    details(
      t("guideModelMore"),
      text(t("guideLocalDetail")),
      text(t(partner ? "guidePartnerServer" : "guideServerDetail")),
      text(t(hostNote)),
      text(t("guideTraining")),
    ),
    details(t("guideMatch"), text(t("guideEmbedding"))),
    details(t("guideRules"), text(t("guideRuleDetail")), facts(pair(t("newBoardWords"), labels.reuse))),
  );
  return [top, ...(partner ? [element("div", "guide-intro",
    badge(t(four ? "partnerFour" : "partnerSwow")), text(t("guideOpponents")))] : []),
    element("div", "guide-pair", owner, pet), notes];
}

function turnPanel({ settings, labels }, t, format, demoState) {
  // Synthetic words and scores. The decision gets only the four remaining
  // public candidates and scores. It has no reference to the sample key.
  const cards = t("guideCards").split("|");
  const example = element("div", "guide-cards");
  const note = text("");
  const owner = element("button", "", t("guideOwnerView"));
  const pet = element("button", "", t("guidePetView"));
  const toggle = element("div", "guide-toggle", owner, pet);
  toggle.setAttribute("role", "group");
  toggle.setAttribute("aria-label", t("guideExample"));
  function view(showKey) {
    demoState.showKey = showKey;
    owner.setAttribute("aria-pressed", String(showKey));
    pet.setAttribute("aria-pressed", String(!showKey));
    const key = ["fish", "fish", "neutral", "bone", "assassinTeam"];
    example.replaceChildren(
      ...cards.map((word, i) => {
        const card = element("div", "guide-word", strong(word));
        if (showKey) {
          card.dataset.card = key[i];
          card.append(element("span", "", t(key[i])));
        }
        return card;
      }),
    );
    note.textContent = t(showKey ? "guideSeeKey" : "guideHideKey");
  }
  for (const button of [owner, pet]) {
    button.type = "button";
    button.addEventListener("click", () => view(button === owner));
  }
  view(demoState.showKey);
  const board = element(
    "article",
    "guide-panel",
    element("header", "guide-row", heading(t("guideExample")), toggle),
    element("div", "guide-example-clue", t("guideSample"), badge("2")),
    example,
    note,
  );
  const slider = element("input", "");
  slider.type = "range";
  slider.min = "0.22";
  slider.max = "0.45";
  slider.step = "0.01";
  slider.value = String(demoState.similarity);
  slider.id = "guide-strength";
  const score = element("strong", "guide-score");
  const control = element("label", "guide-row", t("guideScore"), score);
  control.htmlFor = slider.id;
  const limits = facts();
  const decision = element("div", "guide-outcome");
  decision.setAttribute("role", "status");
  function update() {
    const similarity = slider.valueAsNumber;
    demoState.similarity = similarity;
    const { layoutId, thresholds, reason } = evaluateBotGuess({
      candidates: [similarity, 0.22, 0.06, 0.12].map((s, i) => ({ layoutId: i + 1, similarity: s })),
      aggression: settings.operativeAggression,
      clueNumber: 2,
      guessesMade: 1,
      ownRemaining: 6,
      opponentRemaining: 6,
      noise: "none",
    });
    score.textContent = format(similarity, 2);
    slider.setAttribute("aria-valuetext", score.textContent);
    limits.replaceChildren(
      pair(t("guideRunnerUp"), cards[2] + " · " + format(0.22, 2)),
      pair(t("guideMinimum"), format(thresholds.minimumSimilarity, 3)),
      pair(t("guideGap"), format(thresholds.minimumGap, 3)),
    );
    decision.dataset.choice = layoutId === null ? "pass" : "pick";
    decision.replaceChildren(
      strong(t(layoutId === null ? "guidePass" : "guidePick")),
      element(
        "span",
        "",
        t(
          reason === "minimum-similarity"
            ? "guideLow"
            : reason === "minimum-gap"
              ? "guideTie"
              : "guidePickReason",
        ),
      ),
    );
  }
  slider.addEventListener("input", update);
  update();
  const demo = element(
    "article",
    "guide-panel",
    element(
      "header",
      "guide-row",
      heading(t("guideTry")),
      badge(element("span", "", labels.aggression)),
    ),
    text(t(isPartnerModel(settings.modelId) ? "guidePartnerTry" : "guideTryDetail")),
    element("div", "guide-exercise", element("div", "guide-slider", control, slider, decision), limits),
  );
  return [board, demo];
}

function comparisonTable(labels, rows) {
  const table = element("table", "guide-table");
  const top = element("tr", "");
  for (const label of labels) {
    const cell = element("th", "", label);
    cell.scope = "col";
    top.append(cell);
  }
  const body = element("tbody", "");
  for (const [name, ...values] of rows) {
    const header = element("th", "", name);
    header.scope = "row";
    body.append(element("tr", "", header, ...values.map((v) => element("td", "", v))));
  }
  table.append(element("thead", "", top), body);
  return table;
}

function researchPanel(t, format, selected, remember) {
  const pct = (n, d = 1) => format(100 * n, d) + "%";
  const label = {
    four: "guideFour",
    hybrid: "guideHybrid",
    standalone: "guideStandalone",
    union: "guideUnion",
  };
  const partners = { "cohere-v4": "Cohere v4", "mpnet-base": "MPNet", "voyage-4-large": "Voyage 4" };
  const picker = element("select", "");
  picker.id = "guide-partner";
  for (const [id, title] of Object.entries(partners)) picker.add(new Option(title, id));
  picker.value = selected;
  const numbers = element("div", "guide-result");
  const mistakes = element("div", "guide-errors");
  const judgment = element("p", "guide-judgment");
  numbers.setAttribute("aria-live", "polite");
  function update() {
    remember(picker.value);
    const cells = results.partners[picker.value];
    const table = comparisonTable(
      ["guideStrategy", "guideRight", "guideMulti", "guideTurns", "guideVet"].map((k) => t(k)),
      Object.entries(cells).map(([k, row]) => [
        t(label[k]),
        format(row.rate, 3),
        pct(row.multi),
        format(row.meanTurns, 2),
        format(row.vet),
      ]),
    );
    table.setAttribute(
      "aria-label",
      partners[picker.value] + " · " + t("guideMatchCount", { count: results.games }),
    );
    numbers.replaceChildren(table);
    const breakdown = comparisonTable(
      ["guideStrategy", "guideWrong", "guideNeutral", "guideEarly", "guideTurns"].map((k) => t(k)),
      Object.entries(cells).map(([k, row]) => [
        t(label[k]),
        format(row.wrong),
        format(row.neutral),
        pct(row.early),
        format(row.meanTurns, 2),
      ]),
    );
    breakdown.setAttribute("aria-label", partners[picker.value] + " · " + t("guideMistakes"));
    const { estimate, lower, upper } = results.vsFour[picker.value];
    judgment.textContent = t(upper >= 0 ? "guideTooClose" : "guideJudgment");
    const difference = t("guideDelta", {
      delta: format(estimate, 3),
      low: format(lower, 3),
      high: format(upper, 3),
    });
    mistakes.replaceChildren(text(difference), breakdown);
  }
  picker.addEventListener("change", update);
  update();
  const owner = element(
    "article",
    "guide-panel",
    element(
      "header",
      "guide-row",
      heading(t("guideUnknown")),
      element("label", "guide-picker", t("guidePartner"), picker),
    ),
    numbers,
    judgment,
    element(
      "p",
      "guide-foot",
      t("guideMatchCount", { count: format(results.games) }) +
        " · " +
        t("guideNovel", { outside: results.outside, boards: format(results.openings) }),
    ),
    details(
      t("guideRead"),
      ...Object.values(label).map((k) => element("p", "", strong(t(k) + ". "), t(k + "Detail"))),
    ),
    details(t("guideExamples"), text(t("guideWinExample")), text(t("guideLossExample"))),
    details(t("guideTestDetails"), text(t("guideTestNote")), mistakes),
  );
  const tiers = comparisonTable(
    [t("guideClues"), t("guideCurrent"), "Greedy", "Planner"],
    Object.entries(results.sweep).map(([size, row]) => [
      Number(size) / 1000 + "k",
      format(row["bge-small"], 3),
      format(row["plan-greedy"], 3),
      format(row["plan-wide"], 3),
    ]),
  );
  tiers.classList.add("guide-tiers");
  tiers.setAttribute("aria-label", t("guideVocabulary"));
  const known = element(
    "article",
    "guide-panel",
    heading(t("guideKnown")),
    comparisonTable(
      [t("guideStrategy"), t("guideRight")],
      [
        [t("guideCurrent"), format(results.known["bge-small"], 3)],
        ["Greedy", format(results.known["plan-greedy"], 3)],
        ["Planner", format(results.known["plan-wide"], 3)],
      ],
    ),
    element("p", "guide-foot", t("guideMatchCount", { count: format(results.knownGames) })),
    details("Greedy & Planner", text(t("guideGreedyDetail")), text(t("guidePlannerDetail"))),
    details(
      t("guideVocabulary"),
      text(t("guideSizeDetail", { count: format(results.sweepGames) })),
      tiers,
    ),
  );
  const human = element(
    "article",
    "guide-panel",
    heading(t("guideHuman")),
    comparisonTable(
      [t("guideStrategy"), t("guideRecall")],
      [
        ["EmbeddingGemma 2", pct(results.recall.gemma, 2)],
        ["Gemini Embedding 2", pct(results.recall.gemini, 2)],
        [t("guideMix"), pct(results.recall.local, 2)],
        ["Combined", pct(results.recall.mobile, 2)],
        ["Combined + SWOW", pct(results.recall.mobileNorms, 2)],
      ],
    ),
    element("p", "guide-foot", t("guideRecorded", { count: format(results.humanClues) })),
    details(
      t("guideMix") + ", Combined & SWOW",
      text(t("guideLocalMix")),
      text(t("guideCombined")),
      text(t("guideSwow")),
      text(t("guideRecallHelp")),
    ),
  );
  return [
    element("div", "guide-intro", badge(t("guideEvidence")), text(t("guideScope"))),
    owner,
    element("div", "guide-pair", known, human),
  ];
}

export function createGuide(root) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  let partner = "cohere-v4";
  const demo = { showKey: true, similarity: 0.24 };
  function activate(selected, writeUrl) {
    for (const tab of tabs) {
      const current = selected === tab;
      tab.setAttribute("aria-selected", String(current));
      tab.tabIndex = current ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !current;
    }
    if (writeUrl) {
      const url = new URL(window.location.href);
      if (selected === tabs[0]) url.searchParams.delete("section");
      else url.searchParams.set("section", selected.id.slice(6));
      window.history.replaceState(window.history.state, "", url);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => activate(tab, true));
    tab.addEventListener("keydown", (event) => {
      const to = {
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        ArrowRight: (i + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      tabs[to].focus();
      activate(tabs[to], true);
    });
  });
  return {
    render(snapshot) {
      const section = new URL(window.location.href).searchParams.get("section");
      const t = (key, args) => translate(snapshot.language, key, args);
      const format = (value, d = 0) =>
        value.toLocaleString(snapshot.language, { minimumFractionDigits: d, maximumFractionDigits: d });
      const sections = {
        setup: setupPanel(snapshot, t, format),
        turn: turnPanel(snapshot, t, format, demo),
        strategies: researchPanel(t, format, partner, (next) => {
          partner = next;
        }),
      };
      for (const [name, children] of Object.entries(sections)) {
        const panel = root.querySelector("#guide-" + name + "-panel");
        const expanded = [...panel.querySelectorAll("details")].map((d) => d.open);
        panel.replaceChildren(...children);
        panel.querySelectorAll("details").forEach((d, i) => {
          d.open = expanded[i] ?? false;
        });
      }
      activate(tabs.find((tab) => tab.id === "guide-" + section) ?? tabs[0], false);
    },
  };
}
