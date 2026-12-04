import { query, withTransaction } from "../config/db.js";
import {
  areProjectStagesFinished,
  buildRequestReference,
  computeProgressFromStages,
  earliestStageStartDate,
  findMissingConfigurationRequirements,
  findTrackingDateErrors,
} from "../domain/projectConfiguration.js";
import { normalizeProjectName } from "../domain/projectName.js";
import { PROJECT_STATUS } from "../domain/projectStatus.js";
import { hasFolderNameConflictForFile } from "../repositories/fileRepository.js";
import { findQuoteClient } from "../repositories/quoteParticipantRepository.js";
import { createDraftProject } from "./projectService.js";
import { translateProjectConfigurationError } from "./projectConfigurationErrors.js";
import { ConflictError, NotFoundError, ValidationError } from "../errors/appError.js";
import {
  deleteEmptyProjectFolder,
  finalizeProjectConfiguration,
  findProjectConfiguration,
  findProjectFolder,
  findProjectFolderDepth,
  insertProjectFolder,
  listProjectConfigurationFiles,
  listProjectFolders,
  lockProjectForConfiguration,
  moveProjectFileToFolder,
  recordProjectRequestFirstContact,
  renameProjectFolder,
  replaceConfigurationAssignees,
  updateProjectGeneralConfiguration,
  updateTrackingSummary,
} from "../repositories/projectConfigurationRepository.js";
import { evaluateFolderOperation } from "../domain/projectFolderCatalog.js";
import { assertWarrantyDocumentMove, saveStableProjectWarranties } from "./projectWarrantyService.js";
import { saveStableProjectTracking } from "./projectTrackingService.js";

const MISSING_REQUIREMENT_MESSAGES = Object.freeze({
  assigneeIds: "Asigna al menos un responsable.",
  clientId: "El proyecto no tiene cliente.",
  constructionArea: "Indica el área de construcción.",
  generalArea: "Indica el área general.",
  location: "Indica la ubicación del proyecto.",
  name: "Escribe el nombre del proyecto.",
  projectType: "Selecciona el tipo de proyecto.",
  stages: "Agrega al menos una fase.",
  "stages.incomplete": "Completa nombre, estado y fechas de cada fase.",
  zoning: "Describe la zonificación.",
});

/**
 * Convierte un decimal o bigint de PostgreSQL a número y conserva null cuando falta, para que un
 * área no informada no se presente como cero.
 *
 * @param {unknown} value - Valor de la fila.
 * @returns {number|null} Número o null.
 */
function toNumber(value) {
  return value === null || value === undefined ? null : Number(value);
}

/**
 * Convierte la lectura del repositorio en el contrato público de la configuración: datos del
 * proyecto, responsables, fases, hitos, garantías, referencia de la solicitud de origen, requisitos
 * pendientes para finalizar y si todavía es editable (solo draft).
 *
 * @param {object} record - Resultado de `findProjectConfiguration`.
 * @returns {object} Configuración pública.
 */
function toConfiguration(record) {
  const { assignees, milestones, project, request, stages, warranties } = record;
  const configuration = {
    areaUnit: project.area_unit,
    assigneeIds: assignees.map((assignee) => assignee.id),
    assignees,
    client: { id: Number(project.client_id), name: project.client_name },
    clientId: Number(project.client_id),
    conditions: project.conditions,
    constructionArea: toNumber(project.construction_area),
    description: project.description,
    editable: project.status === PROJECT_STATUS.DRAFT,
    equipment: project.equipment,
    estimatedDeliveryDate: project.end_date,
    formattedAddress: project.formatted_address,
    generalArea: toNumber(project.general_area),
    hasPlans: project.has_plans,
    id: Number(project.id),
    latitude: toNumber(project.location_latitude),
    location: project.location,
    longitude: toNumber(project.location_longitude),
    milestones,
    name: project.name,
    procedures: project.procedures,
    progress: computeProgressFromStages(stages),
    trackingCompleted: areProjectStagesFinished(stages),
    projectType: project.project_type,
    providerPlaceId: project.provider_place_id,
    request: buildRequestReference(request),
    stages,
    status: project.status,
    updatedAt: project.updated_at,
    warranties,
    zoning: project.zoning,
  };
  return { ...configuration, missingRequirements: findMissingConfigurationRequirements(configuration) };
}

/**
 * Lee la configuración vigente de un proyecto para el administrador.
 *
 * @param {number} projectId - Proyecto.
 * @returns {Promise<object>} Configuración pública.
 * @throws {NotFoundError} PROJECT_NOT_FOUND si no existe.
 */
export async function getProjectConfiguration(projectId) {
  const record = await findProjectConfiguration(projectId);
  if (!record) throw new NotFoundError("PROJECT_NOT_FOUND", "Proyecto no encontrado.");
  return toConfiguration(record);
}

/**
 * Escribe y relee la configuración en una transacción con el proyecto bloqueado y en draft.
 * Los estados posteriores rechazan la configuración. Traduce errores PostgreSQL tras el rollback,
 * incluidos los fallos diferidos del COMMIT, y conserva la liberación del cliente del pool.
 *
 * @param {number} projectId - Proyecto.
 * @param {(client: import("pg").PoolClient, project: object) => Promise<void>} write - Escritura.
 * @returns {Promise<object>} Configuración pública actualizada.
 * @throws {NotFoundError|ConflictError|ValidationError} Si no existe, ya no es draft o los datos incumplen una regla.
 */
async function writeDraftConfiguration(projectId, write) {
  try {
    return await withTransaction(async (client) => {
      const project = await lockProjectForConfiguration(client, projectId);
      if (!project) throw new NotFoundError("PROJECT_NOT_FOUND", "Proyecto no encontrado.");
      if (project.status !== PROJECT_STATUS.DRAFT) {
        throw new ConflictError("PROJECT_NOT_DRAFT", "Solo se puede configurar un proyecto en borrador.");
      }
      await write(client, project);
      return toConfiguration(await findProjectConfiguration(projectId, client));
    });
  } catch (error) {
    throw translateProjectConfigurationError(error);
  }
}

/**
 * Guarda «Información general» del borrador. No cambia su estado: guardar no habilita el proyecto.
 *
 * @param {{payload: object, projectId: number, user: {id: number}}} params - Datos validados.
 * @returns {Promise<object>} Configuración actualizada.
 * @throws {ValidationError} Si algún responsable no es un administrador o arquitecto activo.
 */
export async function saveProjectGeneralConfiguration({ payload, projectId, user }) {
  return writeDraftConfiguration(projectId, (client) => persistGeneralConfiguration(client, { payload, projectId, user }));
}

/**
 * Persiste los datos generales y reemplaza los responsables usando la transacción del llamador.
 * Si un responsable ya no es elegible, revierte también los datos generales y cualquier alta.
 *
 * @param {import("pg").PoolClient} client - Transacción de alta o edición.
 * @param {{payload: object, projectId: number, user: {id: number}, fieldPrefix?: string}} params - Datos validados y ruta de error.
 * @returns {Promise<void>}
 * @throws {ValidationError} Si hay responsables inelegibles.
 */
async function persistGeneralConfiguration(client, { payload, projectId, user, fieldPrefix = "body" }) {
  const { assigneeIds, ...general } = payload;
  await updateProjectGeneralConfiguration(client, projectId, general);
  const replaced = await replaceConfigurationAssignees(client, { assignedBy: user.id, assigneeIds, projectId });
  if (!replaced) {
    throw new ValidationError("Los datos enviados no son válidos.", {
      [`${fieldPrefix}.assigneeIds`]: "Solo se pueden asignar administradores o arquitectos activos.",
    });
  }
}

/**
 * Guarda «Seguimiento»: fases, hitos y entrega estimada, y recalcula el progreso desde las fases.
 * Valida fechas civiles antes de escribir y guarda el avance de las fases con el proyecto bloqueado.
 *
 * @param {{payload: object, projectId: number, user: {id: number}}} params - Datos validados.
 * @returns {Promise<object>} Configuración actualizada.
 * @throws {ValidationError} Si hay fechas imposibles o intervalos incoherentes.
 */
export async function saveProjectTrackingConfiguration({ payload, projectId, user }) {
  return writeDraftConfiguration(projectId, async (client, project) => {
    const errors = findTrackingDateErrors(payload);
    if (Object.keys(errors).length) {
      throw new ValidationError(undefined, Object.fromEntries(Object.entries(errors).map(([field, message]) => [
        `body.${field.replace(/\.beforeStart$/, "")}`, message,
      ])));
    }
    await saveStableProjectTracking(client, {
      estimatedDeliveryDate: payload.estimatedDeliveryDate,
      milestones: payload.milestones,
      previousProgress: project.progress,
      projectId,
      stages: payload.stages,
      updatedBy: user.id,
    });
  });
}

/**
 * Guarda «Garantías» (opcionales) del borrador con identificadores estables (Fase 1.2, B8): actualiza
 * por id, inserta las nuevas y retira las omitidas conservando su historial y sus documentos.
 *
 * @param {{payload: {warranties: object[]}, projectId: number, user: {id: number}}} params - Datos.
 * @returns {Promise<object>} Configuración actualizada.
 */
export async function saveProjectWarrantiesConfiguration({ payload, projectId, user }) {
  return writeDraftConfiguration(projectId, (client) => saveStableProjectWarranties(client, {
    createdBy: user.id,
    projectId,
    warranties: payload.warranties,
  }));
}

/**
 * Confirma «Finalizar configuración»: con el proyecto bloqueado comprueba que sigue en draft y que
 * los requisitos y fechas guardadas son válidos; entonces lo pasa a pending con la fecha de
 * inicio de su primera fase y el progreso vigente, registra historial y auditoría y notifica al cliente. Es la única vía
 * draft → pending; no inicia el proyecto (in_process sigue siendo una acción aparte).
 *
 * @param {{projectId: number, user: {id: number}}} params - Proyecto y administrador.
 * @returns {Promise<object>} Configuración final (status pending, editable false).
 * @throws {ValidationError} Con un campo por requisito pendiente.
 */
export async function finalizeProjectDraftConfiguration({ projectId, user }) {
  return writeDraftConfiguration(projectId, async (client, project) => {
    const current = toConfiguration(await findProjectConfiguration(projectId, client));
    const dateErrors = findTrackingDateErrors(current);
    if (current.missingRequirements.length) {
      throw new ValidationError(
        "Completa la información obligatoria antes de finalizar la configuración.",
        Object.fromEntries(current.missingRequirements.map((code) => [code,
          MISSING_REQUIREMENT_MESSAGES[code] || dateErrors[code] || "Requerido.",
        ])),
      );
    }
    if (current.progress !== project.progress) {
      await updateTrackingSummary(client, {
        estimatedDeliveryDate: current.estimatedDeliveryDate,
        previousProgress: project.progress,
        progress: current.progress,
        projectId,
        updatedBy: user.id,
      });
    }
    await finalizeProjectConfiguration(client, {
      changedBy: user.id,
      projectId,
      startDate: earliestStageStartDate(current.stages),
    });
  });
}

/**
 * Crea un borrador manual y guarda, si se envía, toda la información general en la misma transacción.
 * Reutiliza el alta común (unicidad por cliente, slug, auditoría y carpetas) y bloquea el cliente
 * con FOR SHARE para comprobar que sigue disponible.
 *
 * @param {{clientId: number, name: string, general?: object, user: {id: number}}} params - Datos validados.
 * @returns {Promise<{projectId: number, configuration?: object}>} Borrador creado y, si procede, su configuración.
 * @throws {ValidationError} Si el cliente no existe o no está disponible.
 * @throws {ConflictError} PROJECT_NAME_ALREADY_EXISTS si el nombre ya se usa para ese cliente.
 */
export async function createManualDraftProject({ clientId, name, general, user }) {
  try {
    return await withTransaction(async (client) => {
      const owner = await findQuoteClient(clientId, client, true);
      if (!owner?.isAvailable) {
        throw new ValidationError("Los datos enviados no son válidos.", { "body.clientId": "Selecciona un cliente disponible." });
      }
      const normalizedName = normalizeProjectName(name);
      const project = await createDraftProject(client, { clientId, name: normalizedName, origin: "manual", userId: user.id });
      if (!general) return { projectId: project.id };
      await persistGeneralConfiguration(client, {
        fieldPrefix: "body.general",
        payload: { ...general, name: normalizedName },
        projectId: project.id,
        user,
      });
      return { projectId: project.id, configuration: toConfiguration(await findProjectConfiguration(project.id, client)) };
    });
  } catch (error) {
    throw translateProjectConfigurationError(error);
  }
}

/**
 * Registra el primer contacto real con el cliente de una solicitud aprobada (idempotente).
 *
 * @param {{projectRequestId: number, user: {id: number}}} params - Solicitud y administrador.
 * @returns {Promise<{firstContactAt: string, alreadyRecorded: boolean}>} Fecha registrada.
 * @throws {NotFoundError|ConflictError} Si no existe o no está aprobada.
 */
export async function recordFirstContact({ projectRequestId, user }) {
  const result = await recordProjectRequestFirstContact({ projectRequestId, userId: user.id });
  if (result.outcome === "not_found") throw new NotFoundError("PROJECT_REQUEST_NOT_FOUND", "Solicitud no encontrada.");
  if (result.outcome === "invalid_state") {
    throw new ConflictError("PROJECT_REQUEST_INVALID_STATE", "Solo se registra el primer contacto de una solicitud aprobada.");
  }
  return { alreadyRecorded: result.outcome === "already_recorded", firstContactAt: result.firstContactAt };
}

/**
 * Lista carpetas y archivos del borrador para «Gestión de archivos».
 *
 * @param {number} projectId - Proyecto.
 * @returns {Promise<{folders: object[], files: object[]}>} Árbol plano y archivos.
 * @throws {NotFoundError} Si el proyecto no existe.
 */
export async function getProjectConfigurationFiles(projectId) {
  const record = await findProjectConfiguration(projectId);
  if (!record) throw new NotFoundError("PROJECT_NOT_FOUND", "Proyecto no encontrado.");
  const [folders, files] = await Promise.all([listProjectFolders(projectId), listProjectConfigurationFiles(projectId)]);
  return { files, folders };
}

/**
 * Crea una carpeta personalizada (en la raíz o dentro de otra del mismo proyecto) en un borrador.
 * Regla del catálogo: en la raíz (D7 resuelta) y dentro de cualquier carpeta salvo en la portada, que
 * responde 409 PROJECT_FOLDER_SUBFOLDERS_NOT_ALLOWED, y sin superar MAX_FOLDER_DEPTH (409
 * PROJECT_FOLDER_TOO_DEEP).
 *
 * @param {{name: string, parentId: number|null, projectId: number, user: {id: number}}} params - Carpeta.
 * @returns {Promise<object>} Carpeta creada.
 * @throws {NotFoundError|ConflictError|ValidationError} Si el proyecto o la madre no son válidos.
 */
export async function createProjectFolder({ name, parentId, projectId, user }) {
  try {
    return await withTransaction(async (client) => {
      const project = await lockProjectForConfiguration(client, projectId);
      if (!project) throw new NotFoundError("PROJECT_NOT_FOUND", "Proyecto no encontrado.");
      if (project.status !== PROJECT_STATUS.DRAFT) throw new ConflictError("PROJECT_NOT_DRAFT", "Solo se puede configurar un proyecto en borrador.");
      const found = parentId ? await findProjectFolder(client, projectId, parentId) : null;
      if (parentId && !found) {
        throw new ValidationError("Los datos enviados no son válidos.", { "body.parentId": "La carpeta superior no existe." });
      }
      const parent = found ? { ...found, depth: await findProjectFolderDepth(client, found.id) } : null;
      const verdict = evaluateFolderOperation({ operation: "create_child", parent });
      if (verdict.reason === "FOLDER_TOO_DEEP") throw new ConflictError("PROJECT_FOLDER_TOO_DEEP", "Se alcanzó la profundidad máxima de carpetas.");
      if (verdict.outcome === "forbidden") {
        throw new ConflictError("PROJECT_FOLDER_SUBFOLDERS_NOT_ALLOWED", "Esta carpeta no admite subcarpetas.");
      }
      return insertProjectFolder(client, { createdBy: user.id, name, parentId, projectId });
    });
  } catch (error) {
    throw translateProjectConfigurationError(error);
  }
}

/**
 * Crea el error público de una operación sobre una carpeta predeterminada del catálogo.
 * La API rechaza renombrarlas o eliminarlas (Fase 1.2) y no ofrece ninguna ruta para mover carpetas.
 *
 * @returns {ConflictError} Error 409 PROJECT_FOLDER_PROTECTED.
 */
function createProtectedFolderError() {
  return new ConflictError("PROJECT_FOLDER_PROTECTED", "Las carpetas predeterminadas del proyecto no se pueden renombrar ni eliminar.");
}

/**
 * Renombra una carpeta personalizada de un borrador.
 * Una carpeta predeterminada responde 409 PROJECT_FOLDER_PROTECTED.
 *
 * @param {{folderId: number, name: string, projectId: number}} params - Carpeta y nombre.
 * @returns {Promise<{folders: object[]}>} Carpetas actualizadas.
 * @throws {NotFoundError|ConflictError} Si la carpeta no existe o está protegida.
 */
export async function updateProjectFolder({ folderId, name, projectId }) {
  await writeDraftConfiguration(projectId, async (client) => {
    const outcome = await renameProjectFolder(client, { folderId, name, projectId });
    if (outcome === "not_found") throw new NotFoundError("PROJECT_FOLDER_NOT_FOUND", "Carpeta no encontrada.");
    if (outcome === "protected") throw createProtectedFolderError();
  });
  return { folders: await listProjectFolders(projectId) };
}

/**
 * Elimina una carpeta personalizada vacía de un borrador; con contenido responde 409
 * PROJECT_FOLDER_NOT_EMPTY y una carpeta predeterminada, 409 PROJECT_FOLDER_PROTECTED.
 *
 * @param {{folderId: number, projectId: number}} params - Carpeta.
 * @returns {Promise<{folders: object[]}>} Carpetas restantes.
 * @throws {NotFoundError|ConflictError} Si la carpeta no existe, tiene contenido o está protegida.
 */
export async function deleteProjectFolder({ folderId, projectId }) {
  await writeDraftConfiguration(projectId, async (client) => {
    const outcome = await deleteEmptyProjectFolder(client, { folderId, projectId });
    if (outcome === "not_found") throw new NotFoundError("PROJECT_FOLDER_NOT_FOUND", "Carpeta no encontrada.");
    if (outcome === "not_empty") throw new ConflictError("PROJECT_FOLDER_NOT_EMPTY", "La carpeta tiene archivos o subcarpetas.");
    if (outcome === "protected") throw createProtectedFolderError();
  });
  return { folders: await listProjectFolders(projectId) };
}

/**
 * Mueve un archivo del borrador a una carpeta del mismo proyecto o a la raíz. El nombre lógico es
 * único por carpeta: si el destino ya tiene otro archivo con ese nombre responde 409
 * DUPLICATE_PROJECT_FILE sin mover nada (se comprueba con el proyecto bloqueado).
 *
 * @param {{fileId: number, folderId: number|null, projectId: number}} params - Archivo y destino.
 * @returns {Promise<{files: object[], folders: object[]}>} Archivos y carpetas actualizados.
 * @throws {ValidationError|ConflictError|NotFoundError} Carpeta inexistente, homónimo o archivo ajeno.
 */
export async function moveProjectFile({ fileId, folderId, projectId }) {
  await writeDraftConfiguration(projectId, async (client) => {
    const target = folderId ? await findProjectFolder(client, projectId, folderId) : null;
    if (folderId && !target) {
      throw new ValidationError("Los datos enviados no son válidos.", { "body.folderId": "La carpeta no existe." });
    }
    // B8: un documento que respalda garantías vigentes debe seguir en «Documentos › Garantías».
    await assertWarrantyDocumentMove(client, { fileId, targetFolderId: folderId });
    if (await hasFolderNameConflictForFile(client, { fileId, folderId, projectId })) {
      throw new ConflictError("DUPLICATE_PROJECT_FILE", "Ya existe un archivo con ese nombre en la carpeta destino.");
    }
    if (!(await moveProjectFileToFolder(client, { fileId, folderId, projectId }))) {
      throw new NotFoundError("FILE_NOT_FOUND", "Archivo no encontrado.");
    }
  });
  return getProjectConfigurationFiles(projectId);
}

/**
 * Comprueba antes de transferir que el proyecto es un borrador y que la carpeta destino existe.
 * El registro del archivo lo repite con el proyecto bloqueado.
 *
 * @param {{folderId: number|null, projectId: number}} params - Proyecto y carpeta.
 * @returns {Promise<void>} Finaliza si el destino es válido.
 */
export async function assertDraftUploadTarget({ folderId, projectId }) {
  const record = await findProjectConfiguration(projectId);
  if (!record) throw new NotFoundError("PROJECT_NOT_FOUND", "Proyecto no encontrado.");
  if (record.project.status !== PROJECT_STATUS.DRAFT) throw new ConflictError("PROJECT_NOT_DRAFT", "Solo se puede configurar un proyecto en borrador.");
  const target = folderId ? await findProjectFolder({ query }, projectId, folderId) : null;
  if (folderId && !target) {
    throw new ValidationError("Los datos enviados no son válidos.", { "query.folderId": "La carpeta no existe." });
  }
}
