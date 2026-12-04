/**
 * Normaliza un identificador opcional de seguimiento sin asociar filas por posición.
 * Los esquemas HTTP ya exigen enteros positivos; esta comprobación protege también al servicio.
 *
 * @param {unknown} value - Identificador recibido.
 * @returns {number|null} Identificador positivo o null para una fila nueva.
 */
function optionalPositiveId(value) {
  if (value === undefined || value === null) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : Number.NaN;
}

/**
 * Construye el plan estable de una colección de seguimiento. Actualiza filas identificadas,
 * inserta las nuevas y retira las vigentes omitidas; el orden enviado fija `sortOrder`.
 *
 * @param {object} input - Filas vigentes y enviadas.
 * @param {Array<{id: number}>} input.existing - Filas activas del proyecto.
 * @param {object[]} input.submitted - Filas del cuerpo HTTP.
 * @param {string} input.kind - Nombre público singular de la colección.
 * @returns {{outcome: "allowed", updates: object[], inserts: object[], retireIds: number[]}
 *   | {outcome: "invalid", index: number, reason: string, kind: string}} Plan o error de identidad.
 */
function planStableCollection({ existing, kind, submitted }) {
  const existingIds = new Set(existing.map((row) => Number(row.id)));
  const seen = new Set();
  const updates = [];
  const inserts = [];
  for (const [index, row] of submitted.entries()) {
    const id = optionalPositiveId(row.id);
    if (Number.isNaN(id)) return { index, kind, outcome: "invalid", reason: "INVALID_ID" };
    const entry = { ...row, sortOrder: index + 1 };
    if (id === null) {
      inserts.push(entry);
      continue;
    }
    if (seen.has(id)) return { index, kind, outcome: "invalid", reason: "DUPLICATE_ID" };
    if (!existingIds.has(id)) return { index, kind, outcome: "invalid", reason: "NOT_FOUND" };
    seen.add(id);
    updates.push({ ...entry, id });
  }
  return {
    inserts,
    outcome: "allowed",
    retireIds: [...existingIds].filter((id) => !seen.has(id)),
    updates,
  };
}

/**
 * Detecta dos filas nuevas exactamente iguales en un mismo cuerpo, el caso de duplicación
 * accidental que no dispone todavía de ids. Filas persistidas iguales conservan su identidad.
 *
 * @param {object[]} rows - Filas enviadas.
 * @param {(row: object) => string} fingerprint - Huella funcional estable.
 * @returns {number} Índice del segundo duplicado o -1.
 */
function findDuplicateNewRowIndex(rows, fingerprint) {
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    if (row.id !== undefined && row.id !== null) continue;
    const value = fingerprint(row);
    if (seen.has(value)) return index;
    seen.add(value);
  }
  return -1;
}

/**
 * Planifica un guardado estable de fases e hitos y protege la relación opcional hito → fase.
 * Las claves de reintento resuelven fases nuevas ya guardadas sin usar su nombre.
 * Un hito vigente no puede conservarse si su fase se retira en la misma operación.
 *
 * @param {object} input - Estado vigente y cuerpo validado.
 * @param {Array<{id: number, clientKey?: string|null}>} input.existingStages - Fases activas bloqueadas.
 * @param {Array<{id: number, stageId: number|null}>} input.existingMilestones - Hitos activos bloqueados.
 * @param {object[]} input.stages - Fases enviadas.
 * @param {object[]} input.milestones - Hitos enviados.
 * @returns {{outcome: "allowed", stages: object, milestones: object}
 *   | {outcome: "invalid", collection: string, field: string, index: number, reason: string}} Plan o error.
 */
export function planTrackingSave({ existingMilestones, existingStages, milestones, stages }) {
  const idsByClientKey = new Map(existingStages.filter((stage) => stage.clientKey).map((stage) => [stage.clientKey, stage.id]));
  const resolvedStages = stages.map((stage) => stage.clientKey && idsByClientKey.has(stage.clientKey)
    ? { ...stage, id: idsByClientKey.get(stage.clientKey) }
    : stage);
  const duplicateStage = findDuplicateNewRowIndex(resolvedStages, (stage) => [
    stage.name?.trim().toLowerCase(), stage.status, stage.startDate, stage.endDate,
  ].join("\u0000"));
  if (duplicateStage >= 0) {
    return { collection: "stages", field: "name", index: duplicateStage, outcome: "invalid", reason: "DUPLICATE_ROW" };
  }
  const duplicateMilestone = findDuplicateNewRowIndex(milestones, (milestone) => [
    milestone.title?.trim().toLowerCase(), milestone.dueDate,
  ].join("\u0000"));
  if (duplicateMilestone >= 0) {
    return { collection: "milestones", field: "title", index: duplicateMilestone, outcome: "invalid", reason: "DUPLICATE_ROW" };
  }
  const stagePlan = planStableCollection({ existing: existingStages, kind: "stage", submitted: resolvedStages });
  if (stagePlan.outcome === "invalid") {
    return { collection: "stages", field: "id", index: stagePlan.index, outcome: "invalid", reason: stagePlan.reason };
  }
  const milestonePlan = planStableCollection({ existing: existingMilestones, kind: "milestone", submitted: milestones });
  if (milestonePlan.outcome === "invalid") {
    return { collection: "milestones", field: "id", index: milestonePlan.index, outcome: "invalid", reason: milestonePlan.reason };
  }
  const retainedStageIds = new Set(stagePlan.updates.map((stage) => stage.id));
  const milestonesById = new Map(existingMilestones.map((milestone) => [Number(milestone.id), milestone]));
  for (const [index, milestone] of milestonePlan.updates.entries()) {
    const stageId = milestonesById.get(milestone.id)?.stageId ?? null;
    if (stageId !== null && !retainedStageIds.has(Number(stageId))) {
      const submittedIndex = milestones.findIndex((candidate) => Number(candidate.id) === milestone.id);
      return {
        collection: "milestones",
        field: "id",
        index: submittedIndex >= 0 ? submittedIndex : index,
        outcome: "invalid",
        reason: "STAGE_RETIRED",
      };
    }
  }
  return { milestones: milestonePlan, outcome: "allowed", stages: stagePlan };
}
