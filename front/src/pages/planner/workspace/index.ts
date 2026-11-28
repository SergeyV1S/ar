import { isRecord, newId } from "../../../shared/helpers/index.ts";

import { demoProject, needsProtection, readEncryptedRecord, serializeProject, validateImport } from "../mock/index.ts";
import type { EncryptedRecord, Project, Protection } from "../types/index.ts";

const DATABASE = "metrika-workspace";
const DIRECTORY = "directory";
const PROJECTS = "projects";
const ROOT = "root";
const LEGACY_KEY = "metrika-project-v1";
export const PROJECT_CHANGED = "Проект уже изменён или удалён в другой вкладке.";

type ProjectEntry = { id: string; title: string; protected: boolean; revision: number };
type Directory = { entries: ProjectEntry[]; activeId: string | null; migrationError: boolean };
type SavedProject =
  | { kind: "ready"; project: Project }
  | { kind: "locked"; record: EncryptedRecord }
  | { kind: "unreadable" };
type StoredProject = { id: string; revision: number; saved: SavedProject };
export type ActiveProject = StoredProject & { protection?: Protection };

export const getProjectTitle = (project: Project) => project.projectName ?? project.room.name;

export const readProjectData = (input: unknown): SavedProject => {
  try {
    if (typeof input !== "string") return { kind: "unreadable" };
    const raw: unknown = JSON.parse(input);
    const encrypted = readEncryptedRecord(raw);
    if (encrypted) return { kind: "locked", record: encrypted };
    return { kind: "ready", project: validateImport(raw) };
  } catch {
    return { kind: "unreadable" };
  }
};

const isEntry = (entry: unknown): entry is ProjectEntry =>
  isRecord(entry) && typeof entry.id === "string" && typeof entry.title === "string" &&
  typeof entry.protected === "boolean" && typeof entry.revision === "number" &&
  Number.isSafeInteger(entry.revision) && entry.revision >= 0;

const isDirectory = (input: unknown): input is Directory =>
  isRecord(input) && Array.isArray(input.entries) && input.entries.every(isEntry) &&
  new Set(input.entries.map((entry) => entry.id)).size === input.entries.length &&
  (input.activeId === null || typeof input.activeId === "string") &&
  typeof input.migrationError === "boolean";

const requestResult = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

let connection: Promise<IDBDatabase> | undefined;
const openDatabase = () => {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DIRECTORY);
      request.result.createObjectStore(PROJECTS);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Хранилище проектов занято другой вкладкой."));
    };
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
};

const runTransaction = async <T>(
  mode: IDBTransactionMode,
  operation: (directory: IDBObjectStore, projects: IDBObjectStore) => Promise<T>
) => {
  const db = await openDatabase();
  const transaction = db.transaction([DIRECTORY, PROJECTS], mode);
  const complete = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Операция сохранения прервана."));
  });
  try {
    const [result] = await Promise.all([
      operation(transaction.objectStore(DIRECTORY), transaction.objectStore(PROJECTS)),
      complete
    ]);
    return result;
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // A failed request may already have aborted the transaction.
    }
    throw error;
  }
};

const readDirectory = async (store: IDBObjectStore) => {
  const raw: unknown = await requestResult(store.get(ROOT));
  if (raw === undefined) return null;
  if (!isDirectory(raw)) throw new Error("Не удалось прочитать список проектов.");
  return raw;
};

const requireDirectory = async (store: IDBObjectStore) => {
  const directory = await readDirectory(store);
  if (!directory) throw new Error("Список проектов ещё не загружен.");
  return directory;
};

const makeEntry = (id: string, revision: number, saved: SavedProject, protectedCopy = false): ProjectEntry => {
  if (protectedCopy || saved.kind === "locked" || (saved.kind === "ready" && needsProtection(saved.project))) {
    return { id, revision, title: `Защищённый проект · ${id.slice(-6)}`, protected: true };
  }
  const title = saved.kind === "ready" ? getProjectTitle(saved.project) : "Повреждённый проект";
  return { id, revision, title, protected: false };
};

const seed = (store: IDBObjectStore, projects: IDBObjectStore) => {
  const demo = demoProject();
  const demoId = newId();
  const entries = [makeEntry(demoId, 0, { kind: "ready", project: demo })];
  projects.add(JSON.stringify(demo), demoId);
  let migrationError = false;
  let migratedLegacy: string | null = null;
  try {
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy !== null) {
      const saved = readProjectData(legacy);
      migrationError = saved.kind === "unreadable";
      if (!migrationError) {
        const legacyId = newId();
        projects.add(legacy, legacyId);
        entries.unshift(makeEntry(legacyId, 0, saved));
        migratedLegacy = legacy;
      }
    }
  } catch {
    migrationError = true;
  }
  const directory = { entries, activeId: entries[0].id, migrationError };
  store.add(directory, ROOT);
  return { directory, migratedLegacy };
};

const loadProject = async (store: IDBObjectStore, entry: ProjectEntry): Promise<StoredProject> => ({
  id: entry.id,
  revision: entry.revision,
  saved: readProjectData(await requestResult(store.get(entry.id)))
});

const getActiveEntry = ({ activeId, entries }: Directory) =>
  entries.find(({ id }) => id === activeId) ?? entries[0];

export const loadWorkspace = async () => {
  const { active, directory, migratedLegacy } = await runTransaction("readwrite", async (store, projects) => {
    const existing = await readDirectory(store);
    const seeded = existing ? { directory: existing, migratedLegacy: null } : seed(store, projects);
    const entry = getActiveEntry(seeded.directory);
    return { active: entry ? await loadProject(projects, entry) : null, ...seeded };
  });
  let legacyCopyRemains = false;
  if (migratedLegacy !== null) {
    try {
      const current = localStorage.getItem(LEGACY_KEY);
      if (current === migratedLegacy) localStorage.removeItem(LEGACY_KEY);
      else legacyCopyRemains = current !== null;
    } catch {
      legacyCopyRemains = true;
    }
  }
  let migrationWarning = "";
  if (directory.migrationError) {
    migrationWarning = "Не удалось перенести старый проект. Исходная запись осталась в браузере.";
  } else if (legacyCopyRemains) {
    migrationWarning = "Проект перенесён. В браузере также осталась запись старой версии.";
  }
  return { active, migrationWarning };
};

export const listProjects = () => runTransaction("readonly", async (store) =>
  (await requireDirectory(store)).entries
);

export const openProject = (id: string) => runTransaction("readwrite", async (store, projects) => {
  const directory = await requireDirectory(store);
  const entry = directory.entries.find((candidate) => candidate.id === id);
  if (!entry) throw new Error("Проект уже удалён.");
  store.put({ ...directory, activeId: id }, ROOT);
  return loadProject(projects, entry);
});

export const getSavedProject = (id: string) => runTransaction("readonly", async (store, projects) => {
  const directory = await requireDirectory(store);
  const entry = directory.entries.find((candidate) => candidate.id === id);
  if (!entry) throw new Error("Проект уже удалён.");
  return loadProject(projects, entry);
});

export const addProject = async (project: Project, protection?: Protection) => {
  const serialized = await serializeProject(project, protection ?? null);
  const id = newId();
  const saved = { kind: "ready", project } as const;
  return runTransaction("readwrite", async (store, projects): Promise<ActiveProject> => {
    const directory = await requireDirectory(store);
    projects.add(serialized, id);
    const entry = makeEntry(id, 0, saved, Boolean(protection));
    store.put({ ...directory, activeId: id, entries: [entry, ...directory.entries] }, ROOT);
    return { id, revision: 0, saved, protection };
  });
};

export const saveProject = async (id: string, revision: number, project: Project, protection: Protection | null) => {
  const serialized = await serializeProject(project, protection);
  return runTransaction("readwrite", async (store, projects) => {
    const directory = await requireDirectory(store);
    const current = directory.entries.find((entry) => entry.id === id);
    if (!current || current.revision !== revision) {
      throw new Error(PROJECT_CHANGED);
    }
    const next = makeEntry(id, revision + 1, { kind: "ready", project }, Boolean(protection));
    projects.put(serialized, id);
    store.put({ ...directory, entries: directory.entries.map((entry) => entry.id === id ? next : entry) }, ROOT);
    return next.revision;
  });
};

export const deleteProject = (id: string, revision: number) => runTransaction("readwrite", async (store, projects) => {
  const directory = await requireDirectory(store);
  const current = directory.entries.find((entry) => entry.id === id);
  if (!current || current.revision !== revision) {
    throw new Error(PROJECT_CHANGED);
  }
  const entries = directory.entries.filter((entry) => entry.id !== id);
  const next = entries[0];
  projects.delete(id);
  store.put({ ...directory, entries, activeId: next?.id ?? null }, ROOT);
  return next ? loadProject(projects, next) : null;
});
