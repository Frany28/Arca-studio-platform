import assert from "node:assert/strict";
import test from "node:test";

import {
  previewProgress,
  toTrackingForm,
  toTrackingPayload,
} from "../src/pages/project-configuration/utils/projectConfigurationForm.js";

test("Seguimiento conserva los ids persistidos y nunca envía claves locales", () => {
  const form = toTrackingForm({
    estimatedDeliveryDate: "2027-03-01",
    milestones: [{ dueDate: "2027-02-01", id: 31, stageId: 21, title: "Entrega" }],
    stages: [{ endDate: "2027-01-31", id: 21, name: "Diseño", startDate: "2027-01-01", status: "in_process" }],
  });
  form.stages.push({ endDate: null, key: "local-stage", name: "Obra", startDate: null, status: "pending" });
  form.milestones.push({ dueDate: "2027-02-15", key: "local-milestone", title: "Visita" });

  const payload = toTrackingPayload(form);
  assert.equal(payload.stages[0].id, 21);
  assert.equal(payload.milestones[0].id, 31);
  assert.equal(Object.hasOwn(payload.stages[1], "id"), false);
  assert.equal(Object.hasOwn(payload.milestones[1], "id"), false);
  for (const row of [...payload.stages, ...payload.milestones]) assert.equal(Object.hasOwn(row, "key"), false);
  assert.equal(Object.hasOwn(payload.milestones[0], "stageId"), false, "la pantalla no crea ni cambia asociaciones");
});

test("la vista previa usa la misma regla entera que el servidor", () => {
  assert.equal(previewProgress([]), 0);
  assert.equal(previewProgress([{ name: "A", status: "finished" }, { name: "B", status: "pending" }]), 50);
  assert.equal(previewProgress([
    { name: "A", status: "finished" },
    { name: "B", status: "in_process" },
    { name: "C", status: "pending" },
  ]), 33);
});
