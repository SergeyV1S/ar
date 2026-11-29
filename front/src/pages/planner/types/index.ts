import type { CatalogCriteria } from "./catalog.ts";
import type { FurnitureWish, LayoutAdvice } from "@/shared/helpers";

export { CATALOG_CATEGORIES, isCatalogCategory } from "./catalog.ts";
export type { CatalogCategory, CatalogCriteria, CatalogSearch } from "./catalog.ts";

export type Point = number[];
export type Position = { x: number; y: number; r: number };
export type Positions = Record<string, Position>;
export type Box = { x: number; y: number; w: number; d: number };
export type Opening = {
  id: string;
  type: string;
  wall: number;
  offset: number;
  width: number;
  hinge: string;
};
export type Room = {
  name: string;
  points: Point[];
  source: string;
  verified: string;
  openings: Opening[];
  photo?: string;
};
export type Item = {
  id: string;
  name: string;
  kind: string;
  w: number;
  d: number;
  h: number;
  owned: boolean;
  source: string;
  verified: string;
  mode?: string;
  price?: number;
  quantity?: number;
  offerReason?: string;
  demo?: boolean;
  catalogCity?: string;
  catalogCityId?: string;
  catalogCheckedAt?: string;
  wishId?: string;
  cap?: number;
  access?: number;
  material: string;
  materials?: string[];
  seller?: string;
  url?: string;
  availability?: string;
  sku?: string;
  details?: string;
  illustration?: string;
  photo?: string;
};
export const PROJECT_NAME_LIMIT = 80;

export type Project = {
  version: number;
  projectName?: string;
  room: Room;
  budget?: number;
  budgetConfirmed?: boolean;
  catalogCity?: string;
  material: string;
  mode: string;
  passage: number;
  variant: number;
  items: Item[];
  layouts: Record<string, Record<number, Positions>>;
  layoutIdeas?: Record<string, Record<number, LayoutIdea>>;
  procurement: Record<string, string>;
  brief?: ProjectBrief;
};
export type LayoutIdea = { title: string; reason: string };
export type ProjectWish = FurnitureWish & { id: string };
export type ProjectBrief = {
  phrase: string;
  summary: string;
  wishes: ProjectWish[];
  layout?: LayoutAdvice;
};
export type VoicePatch = Partial<Pick<Project, "budget" | "material" | "mode">> & {
  size?: [number, number];
  sofa?: Item;
  purchase?: CatalogCriteria;
};
export type Protection = { salt: Uint8Array<ArrayBuffer>; key: CryptoKey };
export type EncryptedRecord = { encrypted: true; salt: string; iv: string; body: string };
export type Inspection = {
  warnings: { id?: string; other?: string; message: string }[];
  path: Point[];
  state: string;
};
type DialogName =
  | "room"
  | "outline"
  | "voice"
  | "wishes"
  | "add-owned"
  | "add-buy"
  | "catalog-search"
  | "item"
  | "procurement"
  | "checks"
  | "privacy"
  | "ar-scan"
  | "ar-view"
  | "replan-confirm";

export type PlannerModal = { name: DialogName; id?: string | number };
export type Action = (name: DialogName | "variant" | "replan", id?: string | number) => void;
export type ScanFeature = { type: string; points: Point[] };
export type ScanResult = {
  points: Point[];
  openings: Opening[];
  skipped: number;
  positions?: Positions;
  photo?: string;
};
export type XRState = {
  text?: string;
  kind?: string;
  ready?: boolean;
  count?: number;
  positioned?: boolean;
  closed?: boolean;
  closing?: boolean;
  wallLength?: number;
  area?: number;
  perimeter?: number;
  rotation?: number;
  snap?: boolean;
  arranging?: boolean;
  movingPlan?: boolean;
  movingItem?: boolean;
  finding?: boolean;
  traceStep?: number;
  canUndo?: boolean;
  measuredItems?: Item[];
  measurement?: string;
  viewEdited?: boolean;
  itemId?: string;
  placedIds?: string[];
};
export type ARMode = "scan" | "view";
export type ExportFormat = "pdf" | "csv" | "png" | "json";

export type RoomProps = {
  project: Project;
  save: (room: Room, passage: number) => void;
  close: () => void;
};
