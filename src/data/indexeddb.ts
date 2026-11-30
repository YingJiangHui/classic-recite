import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import {
  defaultBuiltinCorpusId,
  getBuiltinCorpus,
  isBuiltinCorpusId,
  listBuiltinCorpora,
} from "@/data/builtinCorpus";
import {
  createDefaultSettings,
  createSchedule,
  normalizeSchedule,
  normalizeSettings,
} from "@/domain/schedule";
import type {
  AppExport,
  Corpus,
  ItemMastery,
  ReciteSession,
  ScheduleState,
  Settings,
} from "@/types/corpus";

interface CorpusReciteDB extends DBSchema {
  corpora: { key: string; value: Corpus };
  settings: { key: string; value: Settings };
  schedules: { key: string; value: ScheduleState };
  mastery: { key: string; value: ItemMastery };
  sessions: { key: string; value: ReciteSession };
}

const DB_NAME = "corpus-recite";
const DB_VERSION = 1;
const SETTINGS_KEY = "default";

let dbPromise: Promise<IDBPDatabase<CorpusReciteDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<CorpusReciteDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore("corpora", { keyPath: "id" });
        db.createObjectStore("settings");
        db.createObjectStore("schedules", { keyPath: "corpusId" });
        db.createObjectStore("mastery", { keyPath: "itemId" });
        db.createObjectStore("sessions", { keyPath: "id" });
      },
    });
  }
  return dbPromise;
}

function withBuiltinCorpus(settings: Settings): Settings {
  if (isBuiltinCorpusId(settings.activeCorpusId)) return settings;
  return { ...settings, activeCorpusId: defaultBuiltinCorpusId() };
}

export async function listCorpora(): Promise<Corpus[]> {
  return listBuiltinCorpora();
}

export async function getCorpus(id: string): Promise<Corpus | undefined> {
  if (!isBuiltinCorpusId(id)) return undefined;
  return getBuiltinCorpus(id);
}

export async function getSettings(): Promise<Settings> {
  const db = await getDb();
  const raw = await db.get("settings", SETTINGS_KEY);
  const settings = withBuiltinCorpus(
    normalizeSettings(raw ?? createDefaultSettings()),
  );
  if (
    !raw ||
    raw.dailyNewCount !== settings.dailyNewCount ||
    raw.activeCorpusId !== settings.activeCorpusId ||
    raw.colorMode !== settings.colorMode
  ) {
    await db.put("settings", settings, SETTINGS_KEY);
  }
  return settings;
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDb();
  await db.put(
    "settings",
    withBuiltinCorpus(normalizeSettings(settings)),
    SETTINGS_KEY,
  );
}

export async function getSchedule(corpusId: string): Promise<ScheduleState> {
  const db = await getDb();
  const raw = await db.get("schedules", corpusId);
  return normalizeSchedule(raw ?? createSchedule(corpusId));
}

export async function saveSchedule(schedule: ScheduleState): Promise<void> {
  const db = await getDb();
  await db.put("schedules", normalizeSchedule(schedule));
}

export async function listMastery(corpusId?: string): Promise<ItemMastery[]> {
  const db = await getDb();
  const all = await db.getAll("mastery");
  return corpusId ? all.filter((m) => m.corpusId === corpusId) : all;
}

export async function saveMastery(rows: ItemMastery[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction("mastery", "readwrite");
  await Promise.all(rows.map((row) => tx.store.put(row)));
  await tx.done;
}

export async function listSessions(
  corpusId?: string,
): Promise<ReciteSession[]> {
  const db = await getDb();
  const all = await db.getAll("sessions");
  const filtered = corpusId ? all.filter((s) => s.corpusId === corpusId) : all;
  return filtered.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export async function saveSession(session: ReciteSession): Promise<void> {
  const db = await getDb();
  await db.put("sessions", session);
}

export async function getSession(
  id: string,
): Promise<ReciteSession | undefined> {
  const db = await getDb();
  return db.get("sessions", id);
}

export async function exportAll(): Promise<AppExport> {
  const [corpora, settings, schedules, mastery, sessions] = await Promise.all([
    listCorpora(),
    getSettings(),
    (async () => {
      const db = await getDb();
      return db.getAll("schedules");
    })(),
    listMastery(),
    listSessions(),
  ]);

  const scheduleByCorpus: Record<string, ScheduleState> = {};
  for (const schedule of schedules)
    scheduleByCorpus[schedule.corpusId] = schedule;

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    corpora,
    settings,
    scheduleByCorpus,
    mastery,
    sessions,
  };
}

export async function importAll(payload: AppExport): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(
    ["settings", "schedules", "mastery", "sessions"],
    "readwrite",
  );
  await tx.objectStore("schedules").clear();
  await tx.objectStore("mastery").clear();
  await tx.objectStore("sessions").clear();

  const settings = withBuiltinCorpus(
    normalizeSettings(payload.settings ?? createDefaultSettings()),
  );
  await tx.objectStore("settings").put(settings, SETTINGS_KEY);
  for (const schedule of Object.values(payload.scheduleByCorpus ?? {})) {
    await tx.objectStore("schedules").put(schedule);
  }
  for (const row of payload.mastery ?? []) {
    await tx.objectStore("mastery").put(row);
  }
  for (const session of payload.sessions ?? []) {
    await tx.objectStore("sessions").put(session);
  }
  await tx.done;
}
