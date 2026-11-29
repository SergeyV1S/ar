import type { ChangeEvent } from "react";

import type { XRControlsProps } from "../components/index.ts";
import { getARCollectLabel } from "../helpers/index.ts";

const getMoveLabel = (moving: boolean, itemId?: string) => {
  if (moving) return "Отменить перенос";
  return itemId ? "Переместить предмет" : "Переместить план";
};

export const useXRControls = ({ mode, state, control }: XRControlsProps) => {
  const scan = mode === "scan";
  const changeKind = (event: ChangeEvent<HTMLSelectElement>) => control("kind", event.target.value);
  const changeItem = (event: ChangeEvent<HTMLSelectElement>) =>
    control("selectItem", event.target.value);
  const arrange = () => control("arrange");
  const move = () => control("move");
  const exit = () => control("exit");
  const undo = () => control("undo");
  const save = () => control("save");
  const closeOutline = () => control("closeOutline");
  const collect = () => control("collect");
  const toggleSnap = () => control("toggleSnap");
  const rotate = (event: ChangeEvent<HTMLInputElement>) => control("rotate", event.target.value);
  const findObjects = () => control("findObjects");
  const trace = () => control("trace");
  const removeItem = () => control("removeItem");
  const collectLabel = getARCollectLabel(mode, state);
  const tracing = state.traceStep !== undefined;
  const reviewing = scan && state.closed && !state.arranging && !tracing && !state.finding;
  const showCollect =
    !state.finding &&
    (state.arranging
      ? Boolean(state.movingItem || state.movingPlan)
      : !scan || !state.closed || state.kind !== "corner" || tracing);
  const canClose = scan && !state.closed && !state.closing && (state.count ?? 0) >= 3;
  const canUndo =
    !state.finding &&
    (tracing
      ? Boolean(state.traceStep)
      : Boolean(state.movingItem || state.movingPlan || state.canUndo || (!state.arranging &&
          (!scan || (state.count && !state.closed) || state.kind !== "corner"))));
  const canRotate = state.arranging;
  const canRemove =
    scan && state.arranging && Boolean(state.itemId && state.placedIds?.includes(state.itemId));
  return {
    scan,
    collectLabel,
    showCollect,
    canClose,
    canUndo,
    canRotate,
    canRemove,
    tracing,
    reviewing,
    snap: state.snap !== false,
    changeKind,
    changeItem,
    arrange,
    move,
    moveLabel: getMoveLabel(Boolean(state.movingItem || state.movingPlan), state.itemId),
    exit,
    undo,
    save,
    closeOutline,
    collect,
    toggleSnap,
    rotate,
    findObjects,
    trace,
    removeItem
  };
};
