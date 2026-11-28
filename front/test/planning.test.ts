import { exampleProject } from "./exampleProject.ts";
import assert from "node:assert/strict";
import test from "node:test";

import { analyzeAR } from "../src/pages/planner/ar/index.ts";
import { getWallTarget, snapCorner } from "../src/pages/planner/ar/geometry.ts";
import { createMesh } from "../src/pages/planner/ar/mesh.ts";
import { createRenderer } from "../src/pages/planner/ar/renderer.ts";
import { wallSegment, walls } from "../src/pages/planner/ar/scene.ts";
import { makeCsv } from "../src/pages/planner/helpers/index.ts";
import {
  newProtection,
  parseVoice,
  positionsFor,
  procurementMissing,
  purchaseTotal,
  readEncryptedRecord,
  serializeProject,
  unlockLocal,
  validateImport,
  visibleItems
} from "../src/pages/planner/mock/index.ts";
import {
  area,
  dimensions,
  inspect,
  rect,
  round,
  validPolygon
} from "../src/pages/planner/planning/index.ts";
import type { Point } from "../src/pages/planner/types/index.ts";
import { readProjectData } from "../src/pages/planner/workspace/index.ts";

test("project names survive a JSON copy independently of the room name", async () => {
  const project = { ...exampleProject(), projectName: "Ремонт квартиры" };
  const copy = validateImport(JSON.parse(await serializeProject(project, null)));
  assert.equal(copy.projectName, "Ремонт квартиры");
  assert.equal(copy.room.name, project.room.name);
  assert.equal(validateImport(exampleProject()).projectName, undefined);
});

test("the example has distinct valid plans and an 80 cm route", () => {
  const project = exampleProject();
  const layouts = [0, 1, 2].map((index) => positionsFor(project, index));
  assert.notDeepEqual(layouts[0], layouts[1]);
  for (const positions of layouts) {
    const checks = inspect(project.room, visibleItems(project), positions, project.passage);
    assert.equal(checks.state, "ok");
    assert.deepEqual(checks.warnings, []);
  }
});

test("moving furniture into a door arc and through the wall produces warnings", () => {
  const project = exampleProject();
  const items = visibleItems(project);
  const positions = { ...positionsFor(project), sofa: { x: 4.25, y: 3.0, r: 0 } };
  const { warnings } = inspect(project.room, items, positions);
  assert(warnings.some((issue) => issue.id === "sofa" && issue.message.includes("контур")));
  assert(warnings.some((issue) => issue.id === "sofa" && issue.message.includes("открыва")));
});

test("a narrow doorway cannot pass the requested minimum clearance", () => {
  const project = exampleProject();
  const door = project.room.openings.find((opening) => opening.type === "door");
  assert(door);
  door.width = 0.73;
  assert.equal(
    inspect(project.room, visibleItems(project), positionsFor(project), 0.8).state,
    "blocked"
  );
});

test("AR recovers meter dimensions and associates door, window and outlet with walls", () => {
  const angle = 0.52;
  const world = ([x, z]: Point, y = -0.8) => [
    1 + x * Math.cos(angle) - z * Math.sin(angle),
    y,
    2 + x * Math.sin(angle) + z * Math.cos(angle)
  ];
  const corners = rect(4, 3).map((p) => world(p));
  const result = analyzeAR(corners, [
    { type: "window", points: [world([1, 0.03], 0.1), world([2.6, 0.02], 0.1)] },
    { type: "door", points: [world([3.7, 2.96]), world([2.8, 2.97])] },
    { type: "socket", points: [world([3.98, 1.2], -0.45)] },
    { type: "socket", points: [world([2, 1.5])] }
  ]);
  assert(result);
  assert.deepEqual(dimensions(result.points), { w: 4, d: 3 });
  assert.equal(area(result.points), 12);
  assert.deepEqual(
    result.openings.map(({ type, wall, width }) => [type, wall, width]),
    [
      ["window", 0, 1.6],
      ["door", 2, 0.9],
      ["socket", 1, 0.08]
    ]
  );
  assert.equal(result.skipped, 1);
});

test("self-intersecting outlines and unsafe imported supplier URLs are handled", () => {
  assert.equal(
    validPolygon([
      [0, 0],
      [4, 2],
      [4, 0],
      [0, 3]
    ]),
    false
  );
  const project = exampleProject();
  const lastItem = project.items.at(-1);
  assert(lastItem);
  lastItem.url = "javascript:alert(1)";
  assert.equal(validateImport(project).items.at(-1)?.url, "");
  assert.throws(() =>
    validateImport({
      ...project,
      room: {
        ...project.room,
        points: [
          [0, 0],
          [1, 2]
        ]
      }
    })
  );
});

test("voice parser produces editable meter dimensions and a ruble budget", () => {
  const result = parseVoice(
    "Комната четыре на три, диван 220 сантиметров на 95 см, бюджет восемьдесят тысяч, материал ЛДСП",
    exampleProject()
  );
  assert.deepEqual(result.patch.size, [4, 3]);
  assert(result.patch.sofa);
  assert.equal(result.patch.sofa.w, 2.2);
  assert.equal(result.patch.sofa.d, 0.95);
  assert.equal(result.patch.budget, 80000);
  assert.equal(result.patch.material, "ЛДСП");
});

test("office export requires procurement information and supplier details", () => {
  const project = exampleProject();
  project.mode = "office";
  const lastItem = project.items.at(-1);
  assert(lastItem);
  project.items.push({
    ...lastItem,
    id: "supplier-offer",
    mode: "office",
    owned: false,
    seller: "ООО Компания"
  });
  assert.equal(procurementMissing(project).length, 6);
  const supplier = project.items.at(-1);
  assert(supplier);
  supplier.details = "ИНН 0000000000";
  project.procurement = {
    purpose: "Кабинет",
    person: "Ответственный",
    article: "Мебель",
    reason: "По габаритам и цене",
    offer: "https://example.org/offer"
  };
  assert.deepEqual(procurementMissing(project), []);
});

test("the workspace reads existing browser projects and reports damaged data", () => {
  const project = exampleProject();
  project.room.name = "Сохранённая гостиная";

  const ready = readProjectData(JSON.stringify(project));
  assert.equal(ready.kind, "ready");
  assert.equal(ready.project.room.name, project.room.name);

  const locked = readProjectData(JSON.stringify({ encrypted: true, salt: "salt", iv: "iv", body: "body" }));
  assert.equal(locked.kind, "locked");
  assert.equal(locked.record.body, "body");

  const invalid = readProjectData("false");
  assert.equal(invalid.kind, "unreadable");
});

test("reopening a project keeps saved openings and furniture moved beyond the wall", () => {
  const project = exampleProject();
  const position = { x: 36, y: 1, r: 0 };
  project.room.points = rect(35, 4);
  project.room.openings = Array.from({ length: 41 }, (_, index) => ({
    id: `socket-${index}`, type: "socket", wall: 0, offset: index / 2, width: 0.08, hinge: "start"
  }));
  project.layouts = { retail: { 0: { sofa: position } } };

  const saved = readProjectData(JSON.stringify(project));
  assert.equal(saved.kind, "ready");
  assert.deepEqual(saved.project.layouts.retail[0].sofa, position);
  assert.equal(saved.project.room.openings.length, 41);
});

test("audit room keeps a passable layout and identifies the blocking table when moved", () => {
  const project = exampleProject();
  const door = { id: "door", type: "door", wall: 0, offset: 0.2, width: 0.9, hinge: "start" };
  project.room = { ...project.room, points: rect(2.8, 2), openings: [door] };
  const table = { ...project.items[0], id: "table", name: "Стол", kind: "table", w: 1.2, d: 1.5 };
  project.items = [table];
  for (const variant of [0, 1, 2]) {
    const positions = positionsFor(project, variant);
    assert.deepEqual(inspect(project.room, [table], positions).warnings, []);
  }
  const blocked = inspect(project.room, [table], { table: { x: 1.05, y: 0.3, r: 0 } });
  assert.equal(blocked.state, "blocked");
  assert(
    blocked.warnings.some((warning) => warning.id === "table" && warning.message.includes("Стол"))
  );
  for (const width of [0.799, 0.8, 0.801]) {
    const room = { ...project.room, points: rect(4, 3), openings: [{ ...door, width }] };
    assert.equal(inspect(room, [], {}).state, width < 0.8 ? "blocked" : "ok");
  }
});

test("estimate quantities and services round-trip without adding plan objects", () => {
  const project = exampleProject();
  const table = {
    ...project.items[0],
    id: "table",
    owned: false,
    mode: "retail",
    price: 10000,
    quantity: 2
  };
  project.items = [table, { ...table, id: "chair", quantity: 1, price: 4000 }];
  assert.equal(purchaseTotal(project.items), 24000);
  const service = { ...table, kind: "service", w: 0, d: 0, h: 0, quantity: 1 };
  project.items.push(
    { ...service, id: "delivery", price: 1500 },
    { ...service, id: "assembly", price: 2000 }
  );
  const restored = validateImport(project);
  assert.equal(purchaseTotal(restored.items), 27500);
  assert.deepEqual(Object.keys(positionsFor(restored)).sort(), ["chair", "table"]);
  assert.throws(() => validateImport({ ...project, items: [{ ...table, quantity: 0 }] }));
});

test("office backups require the original password and retain partial procurement fields", async () => {
  const project = { ...exampleProject(), mode: "office", procurement: { purpose: "Архив" } };
  await assert.rejects(serializeProject(project, null));
  const password = "test-password";
  const encoded = await serializeProject(project, await newProtection(password));
  assert(!encoded.includes("Архив"));
  const record = readEncryptedRecord(JSON.parse(encoded));
  assert(record);
  await assert.rejects(unlockLocal(record, "incorrect"));
  const restored = await unlockLocal(record, password);
  assert.equal(restored.project.procurement.purpose, "Архив");
  assert(procurementMissing(restored.project).length);
});

test("a project can retain missing prices without treating a free item as unknown", () => {
  const project = exampleProject();
  const base = { ...project.items[0], owned: false, mode: project.mode };
  const draft = {
    ...project,
    items: [
      { ...base, id: "known", price: 1250, quantity: 2 },
      { ...base, id: "free", price: 0 },
      { ...base, id: "unknown", price: undefined }
    ]
  };
  const restored = validateImport(JSON.parse(JSON.stringify(draft)));
  assert.deepEqual(
    restored.items.map((item) => item.price),
    [1250, 0, undefined]
  );
  assert.equal(purchaseTotal(restored.items), 2500);
  const csv = makeCsv(restored, restored.items, {});
  assert.match(csv, /"Сумма известных цен";"2500"/);
  assert.match(csv, /"Предварительная разница";"77500"/);
  assert.match(csv, /"Цена не указана/);
});

test("scan straightens slightly skewed walls and drops redundant corners", () => {
  const angle = 0.37;
  const world = ([x, z]: Point) => [
    x * Math.cos(angle) - z * Math.sin(angle),
    0,
    x * Math.sin(angle) + z * Math.cos(angle)
  ];
  const corners = [
    [0, 0],
    [4, 0.03],
    [4.04, 3],
    [2, 3.05],
    [0.02, 2.97]
  ].map(world);
  const result = analyzeAR(corners, []);
  assert(result);
  const extent = dimensions(result.points);
  assert(Math.abs(extent.w - 4) < 0.06 && Math.abs(extent.d - 3) < 0.06);
  assert.equal(result.points.length, 4);
  assert(Math.abs(area(result.points) - 12) < 0.12);
});

test("closing on the first corner keeps the outline and reports both wall sizes", () => {
  const corners: Point[] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 0, 3],
    [0, 0, 3]
  ];
  const result = analyzeAR(corners, []);
  assert(result);
  assert.equal(result.points.length, 4);
  const repeated = analyzeAR(
    [
      [0, 0, 0],
      [4, 0, 0],
      [4, 0, 3],
      [0.01, 0, 0.01]
    ],
    []
  );
  assert.equal(repeated, null);
});

test("square snapping aligns a corner to the previous wall direction", () => {
  const snapped = snapCorner([3.02, 0, 2.01], [0, 0, 2], true);
  assert.equal(round(snapped[2]), 2);
  const free = snapCorner([3.02, 0, 2.01], [0, 0, 2], false);
  assert.equal(round(free[0]), 3.02);
});

test("wall preview uses the floor and the same corner for measurement and placement", () => {
  const first = [0, -1, 0];
  const second = [2, -1, 2];
  assert.deepEqual(getWallTarget([first], [2, -0.92, 2], true)?.point, second);
  const third = getWallTarget([first, second], [0, -0.87, 4.1], true);
  assert(third);
  assert.equal(third.point[1], -1);
  assert.equal(round(third.point[0] + third.point[2]), 4);
  assert.equal(getWallTarget([first, second], [2.01, -1, 2.01], true), null);
  assert.deepEqual(getWallTarget([first, second, third.point], [0.02, -0.95, 0], true), {
    point: first,
    length: Math.hypot(third.point[0], third.point[2]),
    closes: true
  });
});

test("preview and confirmed walls have vertical faces and only close on request", () => {
  const corners = [[0, -1, 0], [3, -1, 0], [3, -1, 2]];
  const mesh = createMesh();
  walls(mesh, corners.slice(0, 1), -1, false);
  assert.equal(mesh.glass.length, 0);
  wallSegment(mesh, corners[0], corners[1], -1, true);
  const face = mesh.finish();
  assert.equal(face.glass.length, 6 * 7);
  assert(face.glass[1] < -0.9 && face.glass[2 * 7 + 1] > 0);
  assert(face.solid.length > 0);

  mesh.reset();
  walls(mesh, corners, -1, false);
  assert.equal(mesh.glass.length, 2 * face.glass.length);
  mesh.reset();
  walls(mesh, corners, -1, true);
  assert.equal(mesh.glass.length, 3 * face.glass.length);
});

test("AR rendering clears the XR framebuffer while it is bound", () => {
  const framebuffer = {};
  const commands: unknown[][] = [];
  const noop = () => {};
  const gl = {
    createShader: () => ({}),
    shaderSource: noop,
    compileShader: noop,
    getShaderParameter: () => true,
    createProgram: () => ({}),
    attachShader: noop,
    linkProgram: noop,
    deleteShader: noop,
    getProgramParameter: () => true,
    useProgram: noop,
    getAttribLocation: () => 0,
    enableVertexAttribArray: noop,
    getUniformLocation: () => null,
    uniform1f: noop,
    createBuffer: () => ({}),
    bindBuffer: noop,
    vertexAttribPointer: noop,
    enable: noop,
    depthFunc: noop,
    clearColor: noop,
    FRAMEBUFFER: 0x8d40,
    COLOR_BUFFER_BIT: 0x4000,
    DEPTH_BUFFER_BIT: 0x0100,
    bindFramebuffer: (target: number, buffer: WebGLFramebuffer | null) => commands.push(["bind", target, buffer]),
    clear: (mask: number) => commands.push(["clear", mask])
  };
  // This fake implements the WebGL methods used to initialize the renderer and clear the frame.
  const renderer = createRenderer(gl as unknown as WebGLRenderingContext);
  renderer.clear(framebuffer);
  assert.deepEqual(commands, [
    ["bind", gl.FRAMEBUFFER, framebuffer],
    ["clear", gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT]
  ]);
});

test("a socket and a window on the same wall are not deduplicated", () => {
  const world = ([x, z]: Point, y = 0) => [x, y, z];
  const result = analyzeAR(
    [
      world([0, 0]),
      world([4, 0]),
      world([4, 3]),
      world([0, 3])
    ],
    [
      { type: "window", points: [world([1, 0]), world([2.4, 0])] },
      { type: "window", points: [world([1.05, 0]), world([2.42, 0])] },
      { type: "socket", points: [world([3.4, 0], 0.2)] }
    ]
  );
  assert(result);
  assert.deepEqual(
    result.openings.map(({ type, width }) => [type, width]),
    [
      ["window", 1.4],
      ["socket", 0.08]
    ]
  );
});

test("a voice request for two chairs applies the limit to both and keeps the project budget", () => {
  const { patch } = parseVoice("Хочу добавить два стула, бюджет 12 000 ₽", exampleProject());
  assert.equal(patch.purchase?.category, "chair");
  assert.equal(patch.purchase?.quantity, 2);
  assert.equal(patch.purchase?.maxTotal, 12000);
  assert.equal(patch.budget, undefined);
});

test("the spoken unit limit is separate from size and project limits", () => {
  const { patch } = parseVoice(
    "Подбери стул 2 шт. шириной до 50 см, бюджет 6 тысяч за штуку, бюджет проекта 50 тысяч",
    exampleProject()
  );
  assert.equal(patch.purchase?.quantity, 2);
  assert.equal(patch.purchase?.maxUnit, 6000);
  assert.equal(patch.purchase?.maxTotal, undefined);
  assert.equal(patch.purchase?.maxWidth, 0.5);
  assert.equal(patch.budget, 50000);
});

test("voice separates furniture already in the room from a new purchase", () => {
  const { patch } = parseVoice(
    "Комната 4 на 3, диван 220 см, хочу купить два стула из массива до 12 тысяч",
    exampleProject()
  );
  assert.deepEqual(patch.size, [4, 3]);
  assert.equal(patch.sofa?.w, 2.2);
  assert.equal(patch.purchase?.category, "chair");
  assert.equal(patch.purchase?.quantity, 2);
  assert.equal(patch.purchase?.maxTotal, 12000);
  assert.equal(patch.purchase?.material, "Массив");
});
