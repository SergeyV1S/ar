import type { RouteObject } from "react-router";
import { Link, useLoaderData } from "react-router";

import { PATHS } from "../../shared/constants/index.ts";
import { WorkspaceMenu } from "./components/index.ts";
import { plannerContext } from "./context/index.ts";
import { usePlannerPage, useWorkspace } from "./hooks/index.ts";
import { PlannerLayout } from "./layout.tsx";
import { plannerLoader } from "./loader.ts";
import { PlannerPage } from "./page.tsx";
import type { ActiveProject } from "./workspace/index.ts";

type WorkspaceData = Extract<Awaited<ReturnType<typeof plannerLoader>>, { kind: "ready" }>;
type ProjectSessionProps = {
  active: ActiveProject;
  workspace: ReturnType<typeof useWorkspace>;
  migrationWarning: string;
};

const ProjectSession = ({ active, workspace, migrationWarning }: ProjectSessionProps) => {
  const model = usePlannerPage(active, workspace.openRoom, workspace.rememberLockedProject);
  return (
    <plannerContext.Provider value={model}>
      <WorkspaceMenu workspace={workspace} migrationWarning={migrationWarning} editor={model.workspaceEditor} />
      <PlannerLayout />
    </plannerContext.Provider>
  );
};

const Workspace = ({ active, migrationWarning }: WorkspaceData) => {
  const workspace = useWorkspace(active);
  if (!workspace.active) return (
    <WorkspaceMenu key='empty' workspace={workspace} migrationWarning={migrationWarning} />
  );
  return (
    <ProjectSession
      key={workspace.active.id}
      active={workspace.active}
      workspace={workspace}
      migrationWarning={migrationWarning}
    />
  );
};

const ProjectRoute = () => {
  const data = useLoaderData<typeof plannerLoader>();
  if (data.kind === "ready") return <Workspace {...data} />;
  return (
    <main className='shell py-8'>
      <p className='form-error' role='alert'>Не удалось открыть хранилище проектов.</p>
      <Link to='.' reloadDocument className='btn'>Повторить</Link>
    </main>
  );
};

const ProjectLoading = () => (
  <main className='shell py-8' role='status'>
    <p>Загружаем проект…</p>
    <div className='rounded-xl bg-purple-soft h-72 mt-4' aria-hidden='true' />
  </main>
);

export const projectRoute = {
  path: PATHS.planner,
  Component: ProjectRoute,
  HydrateFallback: ProjectLoading,
  loader: plannerLoader,
  shouldRevalidate: () => false
} satisfies RouteObject;

export const plannerRoute = { index: true, Component: PlannerPage } satisfies RouteObject;
