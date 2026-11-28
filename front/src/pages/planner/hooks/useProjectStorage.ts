import { useEffect, useRef, useState } from "react";

import { initialProject, needsProtection, newProtection, serializeProject, unlockLocal } from "../mock/index.ts";
import type { EncryptedRecord, Project, Protection } from "../types/index.ts";
import { getSavedProject, PROJECT_CHANGED, saveProject } from "../workspace/index.ts";
import type { ActiveProject } from "../workspace/index.ts";

export const useProjectStorage = (
  initial: ActiveProject,
  close: () => void,
  notify: (message: string) => void,
  rememberLockedProject: (active: ActiveProject) => void
) => {
  const [project, setProject] = useState(() => initial.saved.kind === "ready" ? initial.saved.project : initialProject());
  const [revision, setRevision] = useState(0);
  const [locked, setLocked] = useState<EncryptedRecord | null>(
    initial.saved.kind === "locked" ? initial.saved.record : null
  );
  const [pending, setPending] = useState<Project | null>(() =>
    initial.saved.kind === "ready" && !initial.protection && needsProtection(initial.saved.project)
      ? initial.saved.project
      : null
  );
  const [isProtected, setIsProtected] = useState(Boolean(initial.protection));
  const [privacyError, setPrivacyError] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [status, setStatus] = useState("");

  const writes = useRef(Promise.resolve());
  const latestProject = useRef(project);
  const protection = useRef<Protection | null>(initial.protection ?? null);
  const savedRevision = useRef(initial.revision);
  const exclusive = useRef(false);
  const disposed = useRef(false);
  // An operation may finish while the previous editor is being unmounted.
  useEffect(() => {
    disposed.current = false;
    return () => { disposed.current = true; };
  }, []);

  const replaceProject = (next: Project) => {
    latestProject.current = next;
    setProject(next);
  };

  const persist = (next: Project, key: Protection | null) => {
    const write = writes.current.catch(() => {}).then(async () => {
      savedRevision.current = await saveProject(initial.id, savedRevision.current, next, key);
    });
    writes.current = write;
    return write;
  };

  const persistBeforeApplying = async (next: Project, key: Protection | null) => {
    const previous = writes.current;
    try {
      await persist(next, key);
    } catch (error) {
      writes.current = previous;
      throw error;
    }
  };

  const showSaveError = (error: unknown) => {
    const conflict = error instanceof Error && error.message === PROJECT_CHANGED;
    const detail = conflict ? ` ${error.message}` : "";
    setStatus(`Ошибка сохранения.${detail}`);
    notify("Не удалось сохранить проект. Скачайте копию JSON, чтобы сохранить изменения.");
  };

  const update = (patch: Partial<Project>) => {
    if (exclusive.current || disposed.current || locked || pending) return;
    const next = { ...latestProject.current, ...patch };
    if (!protection.current && needsProtection(next)) {
      setPrivacyError("");
      setPending(next);
      return;
    }
    replaceProject(next);
    const write = persist(next, protection.current);
    write.then(
      () => {
        if (!disposed.current && writes.current === write) setStatus("");
      },
      (error: unknown) => {
        if (!disposed.current && writes.current === write) showSaveError(error);
      }
    );
  };

  const runExclusive = async <T>(operation: () => Promise<T>) => {
    if (exclusive.current || disposed.current) throw new Error("Дождитесь окончания текущей операции.");
    exclusive.current = true;
    try {
      return await operation();
    } finally {
      exclusive.current = false;
    }
  };

  const beforeLeaving = (operation: (revision: number) => Promise<void>) =>
    runExclusive(async () => {
      try {
        await writes.current.catch(() => persist(latestProject.current, protection.current));
        setStatus("");
      } catch {
        throw new Error("Не удалось сохранить текущий проект. Скачайте копию JSON перед переключением.");
      }
      await operation(savedRevision.current);
    });

  const rename = (name: string) => runExclusive(async () => {
    const next = { ...latestProject.current, projectName: name };
    await persistBeforeApplying(next, protection.current);
    replaceProject(next);
    setStatus("");
  });

  const backup = () => serializeProject(latestProject.current, protection.current);

  const cancelPending = () => {
    if (exclusive.current) return;
    setPending(null);
    setPrivacyError("");
  };

  const protect = async (password: string) => {
    if (exclusive.current) return;
    setPrivacyError("");
    try {
      await runExclusive(async () => {
        const key = await newProtection(password);
        const next = pending ?? latestProject.current;
        await persistBeforeApplying(next, key);
        protection.current = key;
        replaceProject(next);
        if (pending) setRevision((current) => current + 1);
        setPending(null);
        setIsProtected(true);
        setStatus("");
        close();
        notify("Локальная копия зашифрована.");
      });
    } catch {
      setPrivacyError("Не удалось зашифровать проект. Проверьте хранилище и откройте приложение по HTTPS.");
    }
  };

  const lock = async () => {
    if (exclusive.current) return;
    try {
      await runExclusive(async () => {
        await writes.current;
        const saved = await getSavedProject(initial.id);
        if (saved.saved.kind !== "locked") throw new Error();
        savedRevision.current = saved.revision;
        setLocked(saved.saved.record);
        protection.current = null;
        setIsProtected(false);
        replaceProject(initialProject());
        rememberLockedProject(saved);
        setRevision((current) => current + 1);
        close();
      });
    } catch {
      setPrivacyError("Не удалось проверить сохранённую копию. Проект остался открытым.");
    }
  };

  const unlock = async (password: FormDataEntryValue | null) => {
    if (!locked || exclusive.current) return;
    setUnlocking(true);
    setPrivacyError("");
    try {
      await runExclusive(async () => {
        const result = await unlockLocal(locked, String(password));
        protection.current = result.protection;
        replaceProject(result.project);
        setRevision((current) => current + 1);
        setIsProtected(true);
        setLocked(null);
      });
    } catch {
      setPrivacyError("Пароль не подошёл или сохранённый проект повреждён.");
    } finally {
      setUnlocking(false);
    }
  };

  const resetPrivacyError = () => setPrivacyError("");

  return {
    project,
    revision,
    locked,
    unreadable: initial.saved.kind === "unreadable",
    pendingProtection: Boolean(pending),
    canCancelProtection: Boolean(pending && pending !== project),
    cancelPending,
    beforeLeaving,
    rename,
    backup,
    isProtected,
    privacyError,
    unlocking,
    status,
    update,
    protect,
    lock,
    unlock,
    resetPrivacyError
  };
};
