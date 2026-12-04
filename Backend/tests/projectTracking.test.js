import assert from "node:assert/strict";
import test from "node:test";

import { planTrackingSave } from "../src/domain/projectTrackingSave.js";
import { projectTrackingConfigurationSchema } from "../src/validation/projectConfigurationSchemas.js";

test("el plan de seguimiento actualiza por id, inserta nuevas y retira solo las omitidas", () => {
  const plan = planTrackingSave({
    existingMilestones: [{ id: 10, stageId: 1 }, { id: 11, stageId: null }],
    existingStages: [{ id: 1 }, { id: 2 }],
    milestones: [{ id: 10, title: "Entrega", dueDate: "2027-02-01" }, { title: "Visita", dueDate: "2027-02-10" }],
    stages: [
      { id: 1, name: "Diseño", status: "finished", startDate: "2027-01-01", endDate: "2027-01-10" },
      { name: "Obra", status: "pending", startDate: null, endDate: null },
    ],
  });
  assert.equal(plan.outcome, "allowed");
  assert.deepEqual(plan.stages.updates.map((row) => [row.id, row.sortOrder]), [[1, 1]]);
  assert.deepEqual(plan.stages.inserts.map((row) => row.sortOrder), [2]);
  assert.deepEqual(plan.stages.retireIds, [2]);
  assert.deepEqual(plan.milestones.updates.map((row) => row.id), [10]);
  assert.deepEqual(plan.milestones.retireIds, [11]);
});

test("el plan rechaza ids repetidos, ajenos y un hito conservado cuya fase se retira", () => {
  const base = {
    existingMilestones: [{ id: 10, stageId: 1 }],
    existingStages: [{ id: 1 }, { id: 2 }],
    milestones: [{ id: 10, title: "Entrega", dueDate: "2027-02-01" }],
    stages: [{ id: 1, name: "Diseño" }],
  };
  assert.equal(planTrackingSave({ ...base, stages: [...base.stages, { ...base.stages[0] }] }).reason, "DUPLICATE_ID");
  assert.equal(planTrackingSave({ ...base, milestones: [{ ...base.milestones[0], id: 99 }] }).reason, "NOT_FOUND");
  const related = planTrackingSave({ ...base, stages: [{ id: 2, name: "Obra" }] });
  assert.deepEqual([related.collection, related.index, related.reason], ["milestones", 0, "STAGE_RETIRED"]);
  const duplicatedNew = planTrackingSave({
    existingMilestones: [], existingStages: [], milestones: [],
    stages: [
      { name: "Diseño", status: "pending", startDate: null, endDate: null },
      { name: " diseño ", status: "pending", startDate: null, endDate: null },
    ],
  });
  assert.deepEqual([duplicatedNew.collection, duplicatedNew.index, duplicatedNew.reason], ["stages", 1, "DUPLICATE_ROW"]);
});

test("el contrato acepta ids opcionales y rechaza repetirlos", () => {
  const body = {
    estimatedDeliveryDate: null,
    milestones: [{ dueDate: "2027-02-01", id: 10, title: "Entrega" }],
    stages: [{ endDate: null, id: 1, name: "Diseño", startDate: null, status: "pending" }],
  };
  assert.equal(projectTrackingConfigurationSchema.safeParse({ body, params: { projectId: 5 } }).success, true);
  const duplicate = projectTrackingConfigurationSchema.safeParse({
    body: { ...body, stages: [...body.stages, { ...body.stages[0] }] },
    params: { projectId: 5 },
  });
  assert.equal(duplicate.success, false);
  assert.deepEqual(duplicate.error.issues.at(-1).path, ["body", "stages", 1, "id"]);
});
