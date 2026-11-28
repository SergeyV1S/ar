import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent, MouseEvent } from "react";

import { getImportError } from "../helpers/index.ts";
import { needsProtection, newProtection, readEncryptedRecord, unlockLocal, validateImport } from "../mock/index.ts";
import type { EncryptedRecord, Project, Protection } from "../types/index.ts";
import { PROJECT_NAME_LIMIT } from "../types/index.ts";
import { listProjects } from "../workspace/index.ts";
import type { useWorkspace } from "./useWorkspace.ts";

export type WorkspaceEditor = {
  beforeLeaving: (operation: (revision: number) => Promise<void>) => Promise<void>;
  canRemove: boolean;
  details?: {
    title: string;
    rename: (name: string) => Promise<void>;
    openPrivacy: () => void;
    exportCopy: () => Promise<void>;
  };
};

type Menu =
  | { name: "projects" | "new" | "rename" | "delete" }
  | { name: "unlock-import"; record: EncryptedRecord }
  | { name: "protect-import"; project: Project };

export const useWorkspaceMenu = (
  workspace: ReturnType<typeof useWorkspace>,
  editor?: WorkspaceEditor
) => {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof listProjects>>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const activeId = workspace.active?.id;
  const { beforeLeaving, details } = editor ?? {};

  const run = async (task: () => Promise<void>, fallback: string) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error && !(failure instanceof DOMException) ? failure.message : fallback);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const showMenu = (next: Menu | null) => {
    if (running.current) return;
    setError("");
    setMenu(next);
  };
  const close = () => showMenu(null);
  const openNew = () => showMenu({ name: "new" });
  const openRename = () => showMenu({ name: "rename" });
  const openDelete = () => showMenu({ name: "delete" });
  const openProjects = () => {
    if (running.current) return;
    setEntries([]);
    showMenu({ name: "projects" });
    void run(async () => setEntries(await listProjects()), "Не удалось загрузить список проектов.");
  };
  const openPrivacy = () => {
    close();
    details?.openPrivacy();
  };
  const exportCopy = () => {
    close();
    void details?.exportCopy();
  };

  const leave = (task: (revision: number) => Promise<void>) =>
    beforeLeaving ? beforeLeaving(task) : task(0);

  const selectProject = (event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.value;
    if (id === activeId) {
      close();
      return;
    }
    void run(() => leave(() => workspace.selectProject(id)), "Не удалось открыть проект.");
  };

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("projectName");
    if (typeof value !== "string" || !value.trim() || value.trim().length > PROJECT_NAME_LIMIT) {
      setError("Введите название проекта.");
      return;
    }
    const name = value.trim();
    if (menu?.name === "rename" && details) {
      void run(async () => {
        await details.rename(name);
        setMenu(null);
      }, "Не удалось переименовать проект.");
      return;
    }
    void run(() => leave(() => workspace.createProject(name)), "Не удалось создать проект.");
  };

  const removeProject = () => {
    if (!activeId || !editor?.canRemove) return;
    void run(() => leave((revision) => workspace.removeProject(activeId, revision)), "Не удалось удалить проект.");
  };

  const chooseFile = () => {
    if (!running.current) fileInput.current?.click();
  };
  const importProject = (project: Project, protection?: Protection) =>
    leave(() => workspace.importProject(project, protection));

  const readFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void run(async () => {
      let project: Project;
      try {
        if (file.size > 24 * 1024 * 1024) throw new Error("Файл проекта превышает 24 МБ.");
        const raw: unknown = JSON.parse(await file.text());
        const record = readEncryptedRecord(raw);
        if (record) {
          setMenu({ name: "unlock-import", record });
          return;
        }
        project = validateImport(raw);
      } catch (failure) {
        throw new Error(getImportError(failure));
      }
      if (needsProtection(project)) {
        setMenu({ name: "protect-import", project });
        return;
      }
      await importProject(project);
    }, "Не удалось импортировать проект.");
  };

  const unlockImport = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (menu?.name !== "unlock-import") return;
    const password = String(new FormData(event.currentTarget).get("password") ?? "");
    void run(async () => {
      const result = await unlockLocal(menu.record, password).catch(() => {
        throw new Error("Пароль не подошёл или файл проекта повреждён.");
      });
      await importProject(result.project, result.protection);
    }, "Не удалось импортировать проект.");
  };
  const protectImport = (password: string) => {
    if (menu?.name !== "protect-import") return;
    void run(async () => {
      const key = await newProtection(password);
      await importProject(menu.project, key);
    }, "Не удалось зашифровать и импортировать проект.");
  };

  return {
    activeId, menu, entries, error, busy, fileInput, openProjects, close, openNew, openRename,
    openDelete, openPrivacy, exportCopy, selectProject, submitName, removeProject, chooseFile,
    readFile, unlockImport, protectImport
  };
};
