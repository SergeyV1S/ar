import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";

import { PATHS } from "@/shared/constants";
import type { CatalogCity } from "@/shared/api/requests";
import type { PlanAnalysis } from "@/shared/helpers";

import { getReplacementCriteria, isLegacyRetailOffer } from "../helpers/catalogSelection.ts";
import { applyVoicePatch, getARLayoutUpdate, getItemLayoutUpdate, getScanLayoutUpdate, makeProjectBrief, upsertItem } from "../helpers/index.ts";
import { planItems, positionsFor, visibleItems } from "../mock/index.ts";
import { area, clamp, dimensions, inspect, placementMargin, variants } from "../planning/index.ts";
import { isCatalogCategory } from "../types/index.ts";
import type {
  ARMode,
  Action,
  CatalogSearch,
  Item,
  PlannerModal,
  Position,
  Positions,
  Project,
  Room,
  ScanResult,
  VoicePatch
} from "../types/index.ts";
import type { ActiveProject } from "../workspace/index.ts";
import { getProjectTitle } from "../workspace/index.ts";
import { usePlannerAR } from "./usePlannerAR.ts";
import { useLayoutIdeas } from "./useLayoutIdeas.ts";
import { useProjectFiles } from "./useProjectFiles.ts";
import { useProjectStorage } from "./useProjectStorage.ts";
import { useRetailCatalog } from "./useRetailCatalog.ts";

export const usePlannerPage = (
  initial: ActiveProject,
  openRoom: boolean,
  rememberLockedProject: (active: ActiveProject) => void
) => {
  const { pathname } = useLocation();
  const [dialog, setDialog] = useState<{ path: string; modal: PlannerModal | null }>({
    path: pathname,
    modal: openRoom && pathname === PATHS.planner ? { name: "room" } : null
  });
  if (dialog.path !== pathname) setDialog({ path: pathname, modal: null });
  const modal = dialog.modal;
  const setModal = (next: PlannerModal | null) => setDialog({ path: pathname, modal: next });
  const [search, setSearch] = useSearchParams();
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [zoom, setZoom] = useState(1);
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = useCallback((message: string) => {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 4600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = () => setModal(null);
  const {
    project,
    revision,
    locked,
    unreadable,
    isProtected,
    privacyError,
    unlocking,
    status,
    update,
    protect,
    lock,
    unlock,
    pendingProtection,
    canCancelProtection,
    cancelPending,
    beforeLeaving,
    rename,
    backup,
    resetPrivacyError
  } = useProjectStorage(initial, close, notify, rememberLockedProject);
  const { items, mode, room, layouts, variant, passage } = project;
  const allItems = useMemo(() => planItems({ items, mode }), [items, mode]);
  const queryItem = search.get("item");
  const selected = allItems.find((item) => item.id === queryItem)?.id ?? null;
  const setSelected = (id: string | null) => {
    if (id === queryItem) return;
    const next = new URLSearchParams(search);
    if (id === null) next.delete("item");
    else next.set("item", id);
    setSearch(next, { replace: true, preventScrollReset: true });
  };
  const bought = useMemo(
    () => visibleItems({ items, mode }).filter((item) => !item.owned),
    [items, mode]
  );
  const positions = useMemo(
    () => positionsFor({ items, mode, room, layouts, variant, passage }),
    [items, mode, room, layouts, variant, passage]
  );
  const inspection = useMemo(
    () => inspect(room, allItems, positions, passage),
    [room, allItems, positions, passage]
  );
  const { requestLayouts, proposingLayouts } = useLayoutIdeas(project, allItems, positions, update, notify);
  const retail = useRetailCatalog({
    project, positions, revision, enabled: mode === "retail" && !locked && !pendingProtection, update, notify
  });
  const [catalogDraft, setCatalogDraft] = useState<Partial<CatalogSearch>>({});
  const openCatalogDraft = (draft?: Partial<CatalogSearch>) => {
    setCatalogDraft({ city: project.catalogCity, ...draft });
    setModal({ name: "catalog-search" });
  };
  const openCatalogSearch = () => openCatalogDraft(retail.search);
  const replaceCatalogItem = (id: string) => {
    const item = project.items.find((item) => item.id === id && isLegacyRetailOffer(item));
    if (!item) return;
    const criteria = getReplacementCriteria(item);
    if (isCatalogCategory(criteria.category)) openCatalogDraft({ ...criteria, replaceId: id });
  };
  const confirmCatalogSearch = (search: CatalogSearch, city: CatalogCity) => {
    retail.start(search, city);
    close();
  };
  const action: Action = (name, id) => {
    if (name === "variant") {
      if (typeof id !== "number" || !variants[id]) return;
      update({ variant: id });
      setSelected(null);
      return;
    }
    if (name === "replan") {
      close();
      void requestLayouts();
      return;
    }
    if (name === "ar-view" && !allItems.some((item) => positions[item.id])) {
      notify("Сначала добавьте и разместите мебель на плане.");
      return;
    }
    if (name === "ar-scan" || name === "ar-view") resetARError();
    if (name === "privacy") resetPrivacyError();
    setModal({ name, id });
  };

  const move = (id: string, pos: Position) => {
    const { w, d } = dimensions(project.room.points);
    const limit = {
      ...pos,
      x: clamp(pos.x, -5, w + placementMargin),
      y: clamp(pos.y, -5, d + placementMargin)
    };
    update({
      layouts: {
        ...project.layouts,
        [project.mode]: {
          ...project.layouts[project.mode],
          [project.variant]: { ...positions, [id]: limit }
        }
      }
    });
  };

  const saveRoom = (room: Room, passage: number) => {
    const geometryChanged =
      room.points.some(
        ([x, y], i) => x !== project.room.points[i]?.[0] || y !== project.room.points[i]?.[1]
      ) ||
      room.points.length !== project.room.points.length ||
      JSON.stringify(room.openings) !== JSON.stringify(project.room.openings);
    update({
      room,
      passage,
      ...(geometryChanged || passage !== project.passage ? { layouts: {}, layoutIdeas: undefined } : {})
    });
    close();
    notify("Параметры комнаты сохранены.");
  };

  const saveARScan = (data: ScanResult, starterItems: Item[]) => {
    const room: Room = {
      ...project.room,
      points: data.points,
      openings: data.openings,
      source: "xr",
      verified: "review"
    };
    const positions = data.positions ?? {};
    update({ room, ...getScanLayoutUpdate(project, positions, starterItems) });
    setSelected(null);
    const message = Object.keys(positions).length ? "Контур и расстановка сохранены." : "Контур измерен.";
    notify(
      data.skipped
        ? `${message} Проёмов вдали от измеренных стен пропущено: ${data.skipped}.`
        : message
    );
  };

  const saveARViewLayout = (next: Positions) => update({
    layouts: {
      ...project.layouts,
      [project.mode]: { ...project.layouts[project.mode], [project.variant]: next }
    }
  });

  const saveOutline = (room: Room, positions: Positions, items: Item[]) => {
    if (!Object.keys(positions).length) {
      saveRoom(room, project.passage);
      return;
    }
    update({ room, ...getARLayoutUpdate(project, positions, items) });
    setSelected(null);
    close();
    notify("Комната и мебель сохранены.");
  };

  const storeItem = (item: Item) => {
    const old = project.items.find((candidate) => candidate.id === item.id);
    if (!old && project.items.length >= 60) {
      notify("В одном проекте можно хранить до 60 предметов.");
      return;
    }
    if (!item.name.trim()) {
      notify("Введите название мебели.");
      return;
    }
    const redraw =
      !old || (["w", "d", "access", "kind"] as const).some((key) => old[key] !== item[key]);
    update({
      items: upsertItem(project.items, item),
      ...(redraw ? { layoutIdeas: undefined } : {}),
      ...getItemLayoutUpdate(
        project,
        item,
        redraw && (item.kind !== "service" || Boolean(old && old.kind !== "service"))
      )
    });
    close();
    notify(old ? "Изменения сохранены." : "Мебель добавлена в проект.");
  };

  const removeItem = (id: string) => {
    const layouts = Object.fromEntries(
      Object.entries(project.layouts).map(([mode, alternatives]) => [
        mode,
        Object.fromEntries(
          Object.entries(alternatives).map(([index, plan]) => [
            index,
            Object.fromEntries(Object.entries(plan).filter(([key]) => key !== id))
          ])
        )
      ])
    );
    update({ items: project.items.filter((item) => item.id !== id), layouts, layoutIdeas: undefined });
    setSelected(null);
    close();
    notify("Позиция удалена.");
  };

  const acceptVoice = (patch: VoicePatch) => {
    if (patch.size || patch.sofa || patch.budget !== undefined || patch.material || patch.mode)
      update(applyVoicePatch(project, patch));
    if (patch.purchase && (patch.mode ?? project.mode) === "retail") {
      openCatalogDraft(patch.purchase);
      return;
    }
    close();
    notify(patch.purchase
      ? "Подбор Divan.ru доступен в режиме «Новая покупка»."
      : "Голосовой ввод применён. Проверьте размеры на плане.");
  };
  const acceptWishes = (phrase: string, analysis: PlanAnalysis) => {
    update({
      brief: makeProjectBrief(project.brief, phrase, analysis),
      ...(analysis.budget === undefined ? {} : { budget: analysis.budget, budgetConfirmed: true })
    });
    close();
    notify("Пожелания сохранены.");
  };

  const openARHelp = (mode: ARMode) => setModal({ name: mode === "scan" ? "ar-scan" : "ar-view" });
  const { arSupport, arError, xrMode, xrState, xrItems, overlay, launchAR, controlAR, resetARError } =
    usePlannerAR({
      project,
      items: allItems,
      positions,
      close,
      openHelp: openARHelp,
      saveScan: saveARScan,
      saveViewLayout: saveARViewLayout,
      notify
    });
  const { printImage, exportData, exportCopy } =
    useProjectFiles({
      project,
      allItems,
      bought,
      positions,
      inspection,
      isProtected,
      backup,
      close,
      notify
    });

  const openProcurement = () => action("procurement");
  const openPrivacy = () => action("privacy");
  const replan = () => action("replan");
  const backFromARHelp = () => {
    if (modal?.name === "ar-scan") action("outline");
    else close();
  };
  const launchSelectedAR = () => launchAR(modal?.name === "ar-scan" ? "scan" : "view");
  const dialogItem =
    modal?.name === "item"
      ? project.items.find((candidate) => candidate.id === modal.id)
      : undefined;
  const roomArea = area(project.room.points);

  const saveProcurement = (procurement: Project["procurement"]) => {
    update({ procurement });
    close();
    notify("Данные закупки сохранены.");
  };
  const canRemove = !locked && !pendingProtection;
  const workspaceEditor = {
    beforeLeaving,
    canRemove,
    details: canRemove && !unreadable
      ? { title: getProjectTitle(project), rename, openPrivacy, exportCopy }
      : undefined
  };
  return {
    project,
    retail,
    catalogDraft,
    openCatalogSearch,
    replaceCatalogItem,
    confirmCatalogSearch,
    locked,
    unreadable,
    pendingProtection,
    canCancelProtection,
    cancelPending,
    isProtected,
    privacyError,
    unlocking,
    status,
    modal,
    selected,
    view,
    setView,
    zoom,
    setZoom,
    toast,
    printImage,
    arSupport,
    arError,
    xrMode,
    xrState,
    xrItems,
    overlay,
    allItems,
    bought,
    positions,
    inspection,
    action,
    close,
    setSelected,
    update,
    move,
    saveRoom,
    saveOutline,
    storeItem,
    removeItem,
    acceptVoice,
    acceptWishes,
    protect,
    lock,
    unlock,
    exportData,
    saveProcurement,
    controlAR,
    workspaceEditor,
    openProcurement,
    replan,
    proposingLayouts,
    backFromARHelp,
    launchSelectedAR,
    dialogItem,
    roomArea
  };
};
