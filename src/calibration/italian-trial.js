// An invitation selects exactly one built-in form. Query text is never a fetch URL.
const forms = new Set(["italian-a-v1", "italian-b-v1"]);

export function italianTrial(search) {
  const params = new URLSearchParams(search);
  const id = params.get("round");
  if (params.get("mode") !== "calibrate" || !forms.has(id)) return null;

  // Keep the two forms and ordinary synced rounds in separate stores. The
  // exported JSON uses the standard format, including answer corrections.
  return {
    id,
    storage: {
      getItem: key => localStorage.getItem(key + ":" + id),
      setItem: (key, value) => localStorage.setItem(key + ":" + id, value),
    },
    async load() {
      const response = await fetch("/data/calibration/" + id + ".json");
      if (!response.ok) throw new Error("Impossibile caricare la prova.");
      const round = await response.json();
      if (round.roundId !== id || round.tasks?.length !== 100) {
        throw new Error("Serie di indizi non valida.");
      }
      return round;
    },
    validateImport(raw, imported, expected) {
      const entry = imported.rounds[0];
      if (raw?.rounds?.length !== 1 || imported.rounds.length !== 1 ||
          expected?.roundId !== id ||
          JSON.stringify(entry.round) !== JSON.stringify(expected)) {
        throw new Error("Unrelated calibration export");
      }
      // Normalizing an invalid list could turn it into a pass. A pass has
      // to be explicit, so reject malformed or extra guesses before merging.
      const limits = new Map(expected.tasks.map(task => [task.taskId, task.number]));
      for (const [task, answer] of Object.entries(raw.rounds[0].answers ?? {})) {
        const guesses = answer?.guessedLayoutIds;
        if (!limits.has(task) || !Array.isArray(guesses) ||
            guesses.length > limits.get(task) || new Set(guesses).size !== guesses.length ||
            !guesses.every(id => Number.isInteger(id) && id >= 0 && id < 25) ||
            answer.judgment || answer.note) {
          throw new Error("Invalid Italian guesses");
        }
      }
    },
  };
}
