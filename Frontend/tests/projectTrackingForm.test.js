import assert from "node:assert/strict";
import test from "node:test";

import {
  previewProgress, toTrackingForm, toTrackingPayload, validateTrackingForm,
} from "../src/pages/project-configuration/utils/projectConfigurationForm.js";

const stage = (overrides = {}) => ({
  key: "s-local", name: "Propuesta inicial", status: "pending",
  startDate: "2026-12-04", endDate: "2026-12-10", ...overrides,
});
const milestone = (overrides = {}) => ({
  key: "m-local", title: "Entrega de propuesta", dueDate: "2026-12-10", ...overrides,
});
const tracking = (overrides = {}) => ({
  estimatedDeliveryDate: "2026-12-15", stages: [stage()], milestones: [milestone()], ...overrides,
});

test("Seguimiento exige fases y campos marcados antes de avanzar", () => {
  assert.deepEqual(validateTrackingForm(tracking()), {});
  assert.match(validateTrackingForm(tracking({ stages: [] })).stages, /al menos una fase/);
  const incomplete = validateTrackingForm(tracking({
    stages: [stage({ name: "", status: "invalid", startDate: null, endDate: null })],
    milestones: [milestone({ title: "", dueDate: null })],
  }));
  for (const field of ["stages.0.name", "stages.0.status", "stages.0.startDate", "stages.0.endDate", "milestones.0.title", "milestones.0.dueDate"]) {
    assert.ok(incomplete[field], field);
  }
});

test("las fechas civiles tienen que existir y los intervalos ser coherentes", () => {
  const invalid = validateTrackingForm(tracking({
    estimatedDeliveryDate: "2026-12-03",
    stages: [stage({ startDate: "2026-12-20", endDate: "2026-12-10" })],
    milestones: [milestone({ dueDate: "2026-02-30" })],
  }));
  assert.ok(invalid["stages.0.endDate"]);
  assert.ok(invalid["estimatedDeliveryDate.beforeStart"]);
  assert.ok(invalid["milestones.0.dueDate"]);
  assert.deepEqual(validateTrackingForm(tracking({
    estimatedDeliveryDate: null, milestones: [],
  })), {});
});

test("no se permiten fases exactamente repetidas y se respeta el límite", () => {
  const duplicate = validateTrackingForm(tracking({ stages: [stage(), stage({ key: "s-other" })] }));
  assert.ok(duplicate["stages.1.name"]);
  const tooMany = validateTrackingForm(tracking({
    stages: Array.from({ length: 501 }, (_, i) => stage({ key: `s-${i}`, name: `Fase ${i}` })),
  }));
  assert.ok(tooMany.stages);
});

test("las fases e hitos recuperados conservan identidades y orden en el payload", () => {
  const original = toTrackingForm({
    estimatedDeliveryDate: null,
    stages: [
      { id: 22, name: "Ejecución", status: "finished", startDate: "2026-12-10", endDate: "2026-12-20" },
      { id: 15, name: "Diseño", status: "pending", startDate: "2026-12-04", endDate: "2026-12-08" },
    ],
    milestones: [
      { id: 93, stageId: 22, title: "Entrega", dueDate: "2026-12-20" },
      { id: 81, stageId: null, title: "Revisión", dueDate: "2026-12-08" },
    ],
  });
  const payload = toTrackingPayload(original);
  assert.deepEqual(payload.stages.map(({ id }) => id), [22, 15]);
  assert.deepEqual(payload.milestones.map(({ id }) => id), [93, 81]);
  assert.equal(payload.milestones[0].stageId, undefined);
  assert.equal(previewProgress(original.stages), 50);
});

test("la vista previa nunca indica 100 % si queda una fase pendiente", () => {
  const stages = Array.from({ length: 200 }, (_, index) => stage({
    key: `s-${index}`, name: `Fase ${index + 1}`, status: index === 199 ? "pending" : "finished",
  }));
  assert.equal(previewProgress(stages), 99);
  stages[199].status = "finished";
  assert.equal(previewProgress(stages), 100);
  stages.push(stage({ key: "nueva", name: "Fase nueva", status: "pending" }));
  assert.equal(previewProgress(stages), 99);
  assert.equal(previewProgress([]), 0);
});

test("el avance manual se recupera, se valida y recalcula al editar las fases", () => {
  const stages = toTrackingForm({
    stages: [
      stage({ id: 1, status: "in_process", progress: 60 }),
      stage({ id: 2, name: "Ejecución" }),
      stage({ id: 3, name: "Entrega" }),
    ],
  }).stages;
  const form = tracking({ stages });
  assert.deepEqual(validateTrackingForm(form), {});
  assert.equal(previewProgress(stages), 20);
  assert.equal(previewProgress(stages.slice(0, 2)), 30);
  stages[0].progress = "0";
  assert.equal(toTrackingPayload(form).stages[0].progress, 0);
  assert.equal(previewProgress(stages), 0);
  stages[0].progress = "";
  assert.equal(toTrackingPayload(form).stages[0].progress, null);
  assert.equal(previewProgress(stages), 17);
  stages[0].progress = "101";
  assert.ok(validateTrackingForm(form)["stages.0.progress"]);
});
