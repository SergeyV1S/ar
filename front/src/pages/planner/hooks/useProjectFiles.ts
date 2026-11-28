import { useState } from "react";
import { flushSync } from "react-dom";

import { download } from "../../../shared/helpers/index.ts";
import { makeCsv } from "../helpers/index.ts";
import { procurementMissing } from "../mock/index.ts";
import { drawPlan } from "../planning/index.ts";
import type {
  ExportFormat,
  Inspection,
  Item,
  Positions,
  Project
} from "../types/index.ts";
import { getProjectTitle } from "../workspace/index.ts";

type Options = {
  project: Project;
  allItems: Item[];
  bought: Item[];
  positions: Positions;
  inspection: Inspection;
  isProtected: boolean;
  backup: () => Promise<string>;
  close: () => void;
  notify: (message: string) => void;
};

export const useProjectFiles = ({
  project,
  allItems,
  bought,
  positions,
  inspection,
  isProtected,
  backup,
  close,
  notify
}: Options) => {
  const [printImage, setPrintImage] = useState("");

  const exportData = async (format: ExportFormat) => {
    if ((format === "pdf" || format === "csv") && project.mode === "office" && procurementMissing(project).length) {
      notify("Заполните поля и реквизиты служебной закупки перед выгрузкой.");
      return;
    }
    const filename = project.room.name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 60) || "Комната";
    if (format === "csv") {
      download(
        `Смета — ${filename}.csv`,
        makeCsv(project, bought, positions),
        "text/csv;charset=utf-8"
      );
      close();
      notify("Смета выгружена в CSV.");
    } else if (format === "json") {
      let contents: string;
      try {
        contents = await backup();
      } catch {
        notify("Не удалось подготовить защищённую копию проекта.");
        return;
      }
      const title = isProtected
        ? "Защищённый проект"
        : getProjectTitle(project).replace(/[\\/:*?"<>|]/g, "_").slice(0, 60);
      download(`Метрика — ${title}.json`, contents, "application/json;charset=utf-8");
      close();
      notify("Файл проекта выгружен.");
    } else {
      const canvas = document.createElement("canvas");
      drawPlan(canvas, project, allItems, positions, inspection, { width: 1000, height: 590 });
      if (format === "png") {
        canvas.toBlob((image) => {
          if (!image) { notify("Не удалось выгрузить изображение плана."); return; }
          download(`План — ${filename}.png`, image, "image/png");
          notify("План выгружен в PNG.");
        });
        return;
      }
      const image = canvas.toDataURL();
      flushSync(() => {
        close();
        setPrintImage(image);
      });
      const ready =
        document.querySelector<HTMLImageElement>("#print-view img")?.decode?.() ??
        Promise.resolve();
      ready.catch(() => {}).finally(() => window.print());
    }
  };

  const exportCopy = () => exportData("json");

  return { printImage, exportData, exportCopy };
};
