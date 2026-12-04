import { computeProgressFromStages } from "../domain/projectConfiguration.js";
import { PROJECT_STATUS } from "../domain/projectStatus.js";
import { planTrackingSave } from "../domain/projectTrackingSave.js";
import { ValidationError } from "../errors/appError.js";
import {
  insertTrackingMilestone,
  insertTrackingStage,
  lockActiveTrackingRows,
  retireTrackingRows,
  updateTrackingMilestone,
  updateTrackingStage,
  updateTrackingSummary,
} from "../repositories/projectConfigurationRepository.js";
import { retireStageFolders, syncStageFolders } from "./projectStageFolderService.js";

const IDENTITY_MESSAGES = Object.freeze({
  DUPLICATE_ID: "El identificador está repetido.",
  DUPLICATE_ROW: "La fila nueva está repetida.",
  INVALID_ID: "El identificador no es válido.",
  NOT_FOUND: "La fila no existe en este proyecto o ya fue retirada.",
  STAGE_RETIRED: "El hito conserva una fase asociada; mantén esa fase o elimina también el hito.",
});

/**
 * Aplica el guardado estable de Seguimiento dentro de la transacción del proyecto bloqueado.
 * Conserva identidades y relaciones y calcula el porcentaje con los avances que quedan guardados.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {object} input - Seguimiento validado y valores definitivos calculados por el servidor.
 * @param {string|null} input.estimatedDeliveryDate - Entrega civil opcional.
 * @param {object[]} input.milestones - Hitos en el orden de la pantalla.
 * @param {number} input.previousProgress - Progreso bloqueado antes del guardado.
 * @param {number} input.projectId - Proyecto bloqueado.
 * @param {object[]} input.stages - Fases en el orden de la pantalla.
 * @param {number} input.updatedBy - Administrador que realiza el cambio.
 * @returns {Promise<void>}
 * @throws {ValidationError} Si un id es ajeno, retirado, inválido, repetido o rompería una relación.
 */
export async function saveStableProjectTracking(client, {
  estimatedDeliveryDate, milestones, previousProgress, projectId, stages, updatedBy,
}) {
  const existing = await lockActiveTrackingRows(client, projectId);
  const plan = planTrackingSave({
    existingMilestones: existing.milestones,
    existingStages: existing.stages,
    milestones,
    stages,
  });
  if (plan.outcome === "invalid") {
    throw new ValidationError(undefined, {
      [`body.${plan.collection}.${plan.index}.${plan.field}`]: IDENTITY_MESSAGES[plan.reason] || "La identidad no es válida.",
    });
  }
  await retireStageFolders(client, { projectId, stageIds: plan.stages.retireIds });
  // Al omitir progress se conserva el valor guardado; null devuelve la fase a la estimación.
  const previousStageProgress = new Map(existing.stages.map((stage) => [stage.id, stage.progress]));
  const updatedStages = plan.stages.updates.map((stage) => ({
    ...stage,
    progress: stage.status === PROJECT_STATUS.IN_PROCESS
      ? (stage.progress === undefined ? previousStageProgress.get(stage.id) : stage.progress)
      : null,
  }));
  for (const stage of updatedStages) await updateTrackingStage(client, { projectId, stage });
  for (const stage of plan.stages.inserts) await insertTrackingStage(client, { projectId, stage });
  for (const milestone of plan.milestones.updates) await updateTrackingMilestone(client, { milestone, projectId });
  for (const milestone of plan.milestones.inserts) await insertTrackingMilestone(client, { milestone, projectId });
  // Primero retira hitos para que una fase omitida nunca quede referenciada por una fila activa.
  await retireTrackingRows(client, { collection: "milestones", ids: plan.milestones.retireIds, projectId });
  await retireTrackingRows(client, { collection: "stages", ids: plan.stages.retireIds, projectId });
  await syncStageFolders(client, { createdBy: updatedBy, projectId });
  await updateTrackingSummary(client, {
    estimatedDeliveryDate,
    previousProgress,
    progress: computeProgressFromStages([...updatedStages, ...plan.stages.inserts]),
    projectId,
    updatedBy,
  });
}
