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

const IDENTITY_MESSAGES = Object.freeze({
  DUPLICATE_ID: "El identificador está repetido.",
  DUPLICATE_ROW: "La fila nueva está repetida.",
  INVALID_ID: "El identificador no es válido.",
  NOT_FOUND: "La fila no existe en este proyecto o ya fue retirada.",
  STAGE_RETIRED: "El hito conserva una fase asociada; mantén esa fase o elimina también el hito.",
});

/**
 * Aplica el guardado estable de Seguimiento dentro de la transacción del proyecto bloqueado.
 * Actualiza por id, inserta filas nuevas y retira las omitidas conservando identidades y relaciones.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {object} input - Seguimiento validado y valores definitivos calculados por el servidor.
 * @param {string|null} input.estimatedDeliveryDate - Entrega civil opcional.
 * @param {object[]} input.milestones - Hitos en el orden de la pantalla.
 * @param {number} input.previousProgress - Progreso bloqueado antes del guardado.
 * @param {number} input.progress - Progreso calculado desde las fases enviadas.
 * @param {number} input.projectId - Proyecto bloqueado.
 * @param {object[]} input.stages - Fases en el orden de la pantalla.
 * @param {number} input.updatedBy - Administrador que realiza el cambio.
 * @returns {Promise<void>}
 * @throws {ValidationError} Si un id es ajeno, retirado, inválido, repetido o rompería una relación.
 */
export async function saveStableProjectTracking(client, {
  estimatedDeliveryDate, milestones, previousProgress, progress, projectId, stages, updatedBy,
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
  for (const stage of plan.stages.updates) await updateTrackingStage(client, { projectId, stage });
  for (const stage of plan.stages.inserts) await insertTrackingStage(client, { projectId, stage });
  for (const milestone of plan.milestones.updates) await updateTrackingMilestone(client, { milestone, projectId });
  for (const milestone of plan.milestones.inserts) await insertTrackingMilestone(client, { milestone, projectId });
  // Primero retira hitos para que una fase omitida nunca quede referenciada por una fila activa.
  await retireTrackingRows(client, { collection: "milestones", ids: plan.milestones.retireIds, projectId });
  await retireTrackingRows(client, { collection: "stages", ids: plan.stages.retireIds, projectId });
  await updateTrackingSummary(client, {
    estimatedDeliveryDate,
    previousProgress,
    progress,
    projectId,
    updatedBy,
  });
}
