import { useState } from "react";
import { useNavigate } from "react-router";

import { PATHS } from "@/shared/constants";

import { initialProject } from "../mock/index.ts";
import { addProject, deleteProject, openProject } from "../workspace/index.ts";
import type { ActiveProject } from "../workspace/index.ts";
import type { Project, Protection } from "../types/index.ts";

export const useWorkspace = (initial: ActiveProject | null) => {
  const navigate = useNavigate();
  const [session, setSession] = useState({ active: initial, openRoom: false });

  const showProject = async (active: ActiveProject | null, openRoom = false) => {
    // Commit the route before mounting an editor with its initial room dialog.
    await navigate(PATHS.planner, { replace: true, flushSync: true });
    setSession({ active, openRoom });
  };

  const selectProject = async (id: string) => showProject(await openProject(id));
  const createProject = async (projectName: string) =>
    showProject(await addProject({ ...initialProject(), projectName }), true);
  const importProject = async (project: Project, protection?: Protection) =>
    showProject(await addProject(project, protection));
  const removeProject = async (id: string, revision: number) =>
    showProject(await deleteProject(id, revision));

  const rememberLockedProject = (active: ActiveProject) => setSession((current) =>
    current.active?.id === active.id ? { active, openRoom: false } : current
  );

  return { ...session, selectProject, createProject, importProject, removeProject, rememberLockedProject };
};
