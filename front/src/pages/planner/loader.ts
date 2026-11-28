import { loadWorkspace } from "./workspace/index.ts";

export const plannerLoader = async () => {
  try {
    return { kind: "ready", ...await loadWorkspace() } as const;
  } catch {
    return { kind: "error" } as const;
  }
};
