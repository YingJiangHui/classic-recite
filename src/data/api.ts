/**
 * Pages call only these functions. Swap the implementation to HTTP later.
 * Corpus content is builtin (app disk); IndexedDB holds learning progress only.
 */
export {
  listCorpora,
  getCorpus,
  getSettings,
  saveSettings,
  getSchedule,
  saveSchedule,
  listMastery,
  saveMastery,
  listSessions,
  saveSession,
  getSession,
  saveReciteDraft,
  getReciteDraft,
  deleteReciteDraft,
  listReciteDrafts,
  exportAll,
  importAll,
} from "@/data/indexeddb";
