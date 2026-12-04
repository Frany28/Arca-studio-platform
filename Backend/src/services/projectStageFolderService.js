import { ConflictError, ValidationError } from "../errors/appError.js";
import {
  findStageWithFolderDependencies,
  retireEmptyStageFolders,
  upsertStageFolders,
} from "../repositories/projectStageFolderRepository.js";
import { ensureProjectSystemFolders } from "../repositories/projectSystemFolderRepository.js";

/**
 * Autoriza y prepara el retiro de fases únicamente cuando sus carpetas están libres de dependencias.
 * El retiro lógico de sus ubicaciones forma parte de la misma transacción de Seguimiento.
 *
 * @param {import("pg").PoolClient} client - Cliente con el proyecto bloqueado.
 * @param {{projectId: number, stageIds: number[]}} input - Fases que dejan de estar vigentes.
 * @returns {Promise<void>}
 * @throws {ValidationError} Si una carpeta contiene archivos o tiene subcarpetas.
 */
export async function retireStageFolders(client, input) {
  const stage = await findStageWithFolderDependencies(client, input);
  if (stage !== null) {
    throw new ValidationError(undefined, { "body.stages": `La fase «${stage}» tiene archivos o subcarpetas asociados y no puede retirarse.` });
  }
  await retireEmptyStageFolders(client, input);
}

/**
 * Actualiza las carpetas de Seguimiento con las fases persistidas dentro de la transacción.
 * Reutiliza la provisión del catálogo para borradores antiguos y revierte si quedan categorías ausentes.
 *
 * @param {import("pg").PoolClient} client - Cliente con el proyecto bloqueado.
 * @param {{projectId: number, createdBy: number}} input - Proyecto y autor de carpetas nuevas.
 * @returns {Promise<void>}
 * @throws {ConflictError} Si el proyecto no tiene todas las categorías necesarias.
 */
export async function syncStageFolders(client, input) {
  if (await upsertStageFolders(client, input)) return;
  await ensureProjectSystemFolders(client, input);
  if (await upsertStageFolders(client, input)) return;
  throw new ConflictError("PROJECT_STAGE_FOLDER_CATALOG_INCOMPLETE", "Faltan categorías de archivos del proyecto. No se pudo guardar Seguimiento.");
}
