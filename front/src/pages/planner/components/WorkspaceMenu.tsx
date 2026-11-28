import { Button, Field } from "@/shared/components";

import { useWorkspaceMenu } from "../hooks/index.ts";
import type { WorkspaceEditor, useWorkspace } from "../hooks/index.ts";
import { PROJECT_NAME_LIMIT } from "../types/index.ts";
import { Dialog } from "./Dialog.tsx";
import { Header } from "./Header.tsx";
import { Privacy } from "./Privacy.tsx";
import { ProjectListItem } from "./ProjectListItem.tsx";

type WorkspaceMenuProps = {
  workspace: ReturnType<typeof useWorkspace>;
  migrationWarning: string;
  editor?: WorkspaceEditor;
};

const titles = {
  projects: "Проекты",
  new: "Новый проект",
  rename: "Переименовать проект",
  delete: "Удалить проект",
  "unlock-import": "Открыть защищённую копию",
  "protect-import": "Задать пароль проекта"
} as const;

export const WorkspaceMenu = ({ workspace, migrationWarning, editor }: WorkspaceMenuProps) => {
  const {
    activeId,
    menu,
    entries,
    error,
    busy,
    fileInput,
    openProjects,
    close,
    openNew,
    openRename,
    openDelete,
    openPrivacy,
    exportCopy,
    selectProject,
    submitName,
    removeProject,
    chooseFile,
    readFile,
    unlockImport,
    protectImport
  } = useWorkspaceMenu(workspace, editor);
  const details = editor?.details;
  const title = details?.title ?? entries.find((entry) => entry.id === activeId)?.title;

  const showContent = () => {
    switch (menu?.name) {
      case "projects":
        return (
          <>
            {busy && entries.length === 0 && (
              <p role='status' className='support-text'>
                Загружаем проекты…
              </p>
            )}
            {entries.length > 0 && (
              <ul
                className='mb-4 grid max-h-64 gap-1 overflow-y-auto overflow-x-visible list-none pl-0'
                aria-label='Сохранённые проекты'
              >
                {entries.map((entry) => {
                  const current = entry.id === activeId;
                  const entryTitle = current ? (details?.title ?? entry.title) : entry.title;
                  return (
                    <ProjectListItem
                      key={entry.id}
                      id={entry.id}
                      title={entryTitle}
                      protected={entry.protected}
                      isCurrent={current}
                      hasDetails={!!details}
                      canRemove={!!editor?.canRemove}
                      busy={busy}
                      onSelect={selectProject}
                      onRename={openRename}
                      onSecurity={openPrivacy}
                      onExport={exportCopy}
                      onImport={chooseFile}
                      onRemove={openDelete}
                    />
                  );
                })}
              </ul>
            )}
            <div className='flex flex-col gap-2' role='group' aria-label='Добавление проектов'>
              <Button icon='plus' className='primary' disabled={busy} onClick={openNew}>
                Новый проект
              </Button>
            </div>
          </>
        );
      case "new":
      case "rename":
        return (
          <form onSubmit={submitName}>
            <Field label='Название проекта'>
              <input
                name='projectName'
                defaultValue={menu.name === "rename" ? details?.title : ""}
                maxLength={PROJECT_NAME_LIMIT}
                required
                autoFocus
                disabled={busy}
              />
            </Field>
            <div className='form-actions'>
              <Button onClick={openProjects} disabled={busy}>
                Назад
              </Button>
              <Button type='submit' className='primary' disabled={busy}>
                {menu.name === "rename" ? "Сохранить название" : "Создать проект"}
              </Button>
            </div>
          </form>
        );
      case "delete":
        return (
          <>
            <p className='support-text wrap-anywhere'>
              Удалить «{title ?? "Текущий проект"}» из этого браузера?
            </p>
            <div className='form-actions'>
              {/* <Button onClick={openProjects} disabled={busy}>Отмена</Button> */}
              <Button icon='trash' className='danger' disabled={busy} onClick={removeProject}>
                Удалить
              </Button>
            </div>
          </>
        );
      case "unlock-import":
        return (
          <form onSubmit={unlockImport}>
            <Field label='Пароль проекта'>
              <input
                name='password'
                type='password'
                autoComplete='current-password'
                required
                autoFocus
                disabled={busy}
              />
            </Field>
            <div className='form-actions'>
              <Button onClick={openProjects} disabled={busy}>
                Отмена
              </Button>
              <Button type='submit' className='primary' disabled={busy}>
                Импортировать проект
              </Button>
            </div>
          </form>
        );
      case "protect-import":
        return <Privacy isProtected={false} protect={protectImport} error='' busy={busy} />;
    }
  };

  return (
    <>
      {details && (
        <a className='skip-link' href='#main-content'>
          К содержанию
        </a>
      )}
      <Header openProjects={openProjects} />
      {migrationWarning && (
        <div className='shell pt-3 pb-0!'>
          <p className='form-error' role='alert'>
            {migrationWarning}
          </p>
        </div>
      )}
      {!activeId && (
        <main id='main-content' className='shell py-8'>
          <h1 className='mb-4 text-2xl font-extrabold'>Нет сохранённых проектов</h1>
          <div className='flex flex-wrap gap-2'>
            <Button icon='plus' className='primary' disabled={busy} onClick={openNew}>
              Новый проект
            </Button>
            <Button icon='upload' disabled={busy} onClick={chooseFile}>
              Импортировать JSON
            </Button>
          </div>
          {!menu && error && (
            <p role='alert' className='form-error'>
              {error}
            </p>
          )}
        </main>
      )}
      <input
        type='file'
        aria-label='Файл проекта'
        ref={fileInput}
        accept='.json,application/json'
        onChange={readFile}
        hidden
      />
      {menu && (
        <Dialog key={menu.name} title={titles[menu.name]} icon='folder' close={close}>
          {showContent()}
          {error && (
            <p role='alert' className='form-error'>
              {error}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
};
