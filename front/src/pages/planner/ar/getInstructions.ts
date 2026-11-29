import type { ARMode, Point, XRState } from "../types/index.ts";
import { maxCorners } from "./geometry.ts";
import { traceInstructions } from "./itemTrace.ts";

export const getInstructions = (
  mode: ARMode,
  origin: Point | null,
  { kind, count = 0, ready, closed, closing, arranging, movingPlan, movingItem, itemId, finding, traceStep }: XRState,
  pending: number
) => {
  if (movingPlan) return "Наведите прицел на новое место начала плана и подтвердите перенос.";
  if (movingItem) {
    if (!ready) return "Наведите прицел на место внутри контура, где поместится предмет.";
    return "Подтвердите новое положение предмета.";
  }
  if (arranging) {
    return itemId ? "Поверните предмет или включите перенос." : "Поверните план целиком, переместите его или выберите мебель.";
  }
  if (mode === "view") {
    if (origin) return "Отметьте вторую точку вдоль стены вправо от начала плана.";
    return "Наведите прицел на угол пола, соответствующий началу плана.";
  }
  if (finding)
    return "Покажите мебель с двух сторон. 3D-модели появятся после завершения поиска.";
  if (traceStep !== undefined) return traceInstructions[traceStep];
  if (kind === "corner") {
    if (closed) return "Найдите мебель камерой, выделите её вручную или отметьте проёмы.";
    if (!count && !ready) return "Наведите камеру на пол и медленно подвигайте телефоном.";
    if (!count) return "Наведите прицел на стык стен с полом и отметьте первый угол.";
    if (closing) return "Прицел на первом углу. Замкните контур.";
    if (count >= maxCorners) return "Достигнут предел углов. Замкните контур.";
    return "Наведите прицел на следующий угол у пола. Закрепите стену, когда она появится.";
  }
  if (kind === "socket") return "Наведитесь на розетку или на пол прямо под ней.";
  if (pending) return "Отметьте второй край на той же стене.";
  return "Отметьте первый край у стены. Для двери начните со стороны петель.";
};
