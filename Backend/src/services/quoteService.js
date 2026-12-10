import { createHash } from "node:crypto";

import { withTransaction } from "../config/db.js";
import { AppError, ConflictError, NotFoundError, ValidationError } from "../errors/appError.js";
import {
  QUOTE_CURRENCY,
  QUOTE_PROJECT_KIND,
  QUOTE_SORT_FIELDS,
  buildQuoteSubmissionContent,
  chooseQuoteUnitOption,
  collectDuplicateServiceErrors,
  collectWholeQuantityErrors,
  formatGeneratedQuoteCode,
  hasQuoteContentChanged,
} from "../domain/quote.js";
import { resolveQuoteReferenceVat } from "../domain/quoteReferenceVat.js";
import { buildQuotePdfReservation, toQuotePdfStatus } from "../domain/quotePdfDocument.js";
import { findQuotePdf, reserveQuotePdf } from "../repositories/quotePdfRepository.js";
import { ensureQuotePdf } from "./quotePdfService.js";
import { calculateQuoteTotals } from "../domain/quoteTotals.js";
import { insertPendingClientAccount } from "../repositories/adminUserRepository.js";
import { insertAuditLog } from "../repositories/auditLogRepository.js";
import { updateProjectGeneralFields } from "../repositories/projectDraftRepository.js";
import {
  findQuoteClient,
  findQuoteClientNameMatches,
  listClientProjectOptions,
  listQuoteClientOptions,
  lockQuoteClientCreation,
  lockQuoteProject,
  lockQuoteProjectRequest,
} from "../repositories/quoteParticipantRepository.js";
import {
  countQuotes,
  findQuoteById,
  findQuoteSubmission,
  insertQuoteItems,
  insertQuoteRecord,
  insertQuoteVersion,
  listQuotes,
  lockQuoteForUpdate,
  lockQuoteSubmission,
  reserveQuoteId,
  retireCurrentQuoteVersion,
  touchQuoteRecord,
} from "../repositories/quoteRepository.js";
import { findServiceVersionUnitOptions, lockQuotableServices } from "../repositories/serviceCatalogRepository.js";
import { decodeCursor, pageResult, parsePageLimit } from "../utils/pagination.js";
import { PROJECT_NAME_ALREADY_EXISTS, createDraftProject } from "./projectService.js";
import { QUOTE_VERSION_CONFLICT_MESSAGE, translateQuoteError } from "./quoteErrors.js";

export const QUOTE_NOT_FOUND_MESSAGE = "La cotización solicitada no existe.";
// Máximo de coincidencias mostradas y confirmables (acknowledged*Ids admite 50).
const CLIENT_NAME_MATCH_LIMIT = 50;

/**
 * Obtiene la clave del cursor de una cotización según el orden solicitado. Conserva los decimales
 * y el instante exacto que entrega el repositorio para que la página siguiente no omita registros.
 *
 * @param {object} quote - Cotización de la fila actual.
 * @param {string} sort - Orden validado del listado.
 * @returns {string} Clave estable del cursor.
 */
function quoteCursorValue(quote, sort) {
  if (sort === QUOTE_SORT_FIELDS.CODE) return String(quote.id);
  if (sort === QUOTE_SORT_FIELDS.TOTAL) return quote.servicesTotal;
  return quote.cursorCreatedAt;
}

/**
 * Obtiene una página del listado de cotizaciones con búsqueda, intervalo de fechas y orden por
 * fecha de creación, código o total, paginada por cursor. No usa caché: los datos cambian por edición directa.
 *
 * @param {object} filters - Consulta validada por quoteListSchema.
 * @returns {Promise<{ quotes: Array<object>, nextCursor: string|null }>} Página del listado.
 */
export async function getQuotesPage(filters) {
  const limit = parsePageLimit(filters.limit);
  const rows = await listQuotes({
    createdBefore: filters.createdBefore,
    createdFrom: filters.createdFrom,
    cursor: decodeCursor(filters.cursor),
    direction: filters.direction,
    limit,
    search: filters.search,
    sort: filters.sort,
  });
  const page = pageResult(rows, limit, ({ cursorCreatedAt, ...quote }) => quote,
    (quote) => [quoteCursorValue(quote, filters.sort), String(quote.id)]);
  return { nextCursor: page.nextCursor, quotes: page.items };
}

/**
 * Devuelve los indicadores del módulo que dependen de las cotizaciones guardadas.
 * Hoy solo el total, que alimenta «Cotizaciones totales» en la cabecera del módulo.
 *
 * @returns {Promise<{ total: number }>} Resumen.
 */
export async function getQuoteSummary() {
  return { total: await countQuotes() };
}

/**
 * Obtiene una cotización con su versión vigente, conceptos y disponibilidad del PDF persistente.
 * Responde 404 si no existe y no consulta Storage ni genera documentos durante esta lectura.
 *
 * @param {number} quoteId - Identificador validado.
 * @returns {Promise<object>} Cotización.
 * @throws {NotFoundError} QUOTE_NOT_FOUND si no existe.
 */
export async function getQuote(quoteId) {
  const quote = await findQuoteById(quoteId);
  if (!quote) throw new NotFoundError("QUOTE_NOT_FOUND", QUOTE_NOT_FOUND_MESSAGE);
  return { ...quote, pdf: toQuotePdfStatus(await findQuotePdf(quote.version.id)) };
}

/**
 * Lista los clientes activos que pueden asociarse a una cotización, en orden alfabético.
 * La paginación usa el nombre y el id del último cliente como cursor.
 *
 * @param {object} filters - Consulta validada por quoteClientOptionsSchema.
 * @returns {Promise<{ clients: Array<object>, nextCursor: string|null }>} Página de clientes.
 */
export async function getQuoteClientOptions(filters) {
  const limit = parsePageLimit(filters.limit);
  const rows = await listQuoteClientOptions({ cursor: decodeCursor(filters.cursor), limit, search: filters.search });
  const page = pageResult(rows, limit, (client) => client, (client) => [client.name, String(client.id)]);
  return { clients: page.items, nextCursor: page.nextCursor };
}

/**
 * Busca personas registradas con un nombre igual o parecido al de un cliente nuevo para que el
 * administrador elija una existente o confirme que es otra persona. Solo lectura.
 *
 * @param {{ name: string }} filters - Nombre normalizado por quoteClientMatchesSchema.
 * @returns {Promise<{ matches: Array<object> }>} Coincidencias, exactas primero.
 */
export async function getQuoteClientNameMatches({ name }) {
  return { matches: await findQuoteClientNameMatches(name, undefined, CLIENT_NAME_MATCH_LIMIT) };
}

/**
 * Crea en la transacción del alta la ficha y la cuenta pendiente de un cliente nuevo. Bajo el
 * bloqueo de creación vuelve a buscar coincidencias: cualquiera que el administrador no haya
 * confirmado (incluida una creada en paralelo) devuelve 409 CLIENT_NAME_MATCHES con la lista.
 *
 * @param {{ query: Function }} client - Cliente de la transacción del alta.
 * @param {{ name: string, acknowledgedClientIds: Array<number>, acknowledgedUserIds: Array<number> }} newClient - Cliente nuevo validado.
 * @returns {Promise<{ clientId: number, userId: number }>} Identificadores creados.
 * @throws {AppError} CLIENT_NAME_MATCHES (409) o CLIENT_ROLE_UNAVAILABLE (409).
 */
async function createQuoteClientAccount(client, newClient) {
  await lockQuoteClientCreation(client);
  const matches = await findQuoteClientNameMatches(newClient.name, client, CLIENT_NAME_MATCH_LIMIT);
  const acknowledged = { client: new Set(newClient.acknowledgedClientIds), user: new Set(newClient.acknowledgedUserIds) };
  if (matches.some((match) => !acknowledged[match.kind].has(match.id))) {
    throw new AppError({
      code: "CLIENT_NAME_MATCHES",
      details: { matches },
      message: "Hay personas registradas con un nombre igual o parecido. Selecciona una o confirma que es otra persona.",
      status: 409,
    });
  }
  const account = await insertPendingClientAccount(client, { name: newClient.name });
  if (!account) throw new ConflictError("CLIENT_ROLE_UNAVAILABLE", "El rol de cliente no está disponible; no se puede crear el cliente.");
  return account;
}

/**
 * Lista los proyectos no eliminados de un cliente para asociarlos a una cotización. Se admite
 * un cliente inactivo para poder editar cotizaciones ya guardadas con él.
 *
 * @param {object} options - Cliente y consulta validados por quoteProjectOptionsSchema.
 * @param {number} options.clientId - Cliente propietario.
 * @param {object} options.filters - Búsqueda y paginación.
 * @returns {Promise<{ projects: Array<object>, nextCursor: string|null }>} Página de proyectos.
 * @throws {NotFoundError} QUOTE_CLIENT_NOT_FOUND si el cliente no existe.
 */
export async function getClientProjectOptions({ clientId, filters }) {
  if (!(await findQuoteClient(clientId))) {
    throw new NotFoundError("QUOTE_CLIENT_NOT_FOUND", "El cliente seleccionado no existe.");
  }
  const limit = parsePageLimit(filters.limit);
  const rows = await listClientProjectOptions({ clientId, cursor: decodeCursor(filters.cursor, 3), limit, search: filters.search });
  const page = pageResult(rows, limit, (project) => project, (project) => [project.name, project.kind, String(project.id)]);
  return { nextCursor: page.nextCursor, projects: page.items };
}

/**
 * Valida y bloquea con FOR SHARE el cliente y el destino (proyecto o solicitud); si no cambian,
 * conserva sus nombres copiados. Una selección nueva debe seguir disponible: proyecto no eliminado
 * o solicitud abierta; con `newProjectName` el proyecto se crea después y `project` es null.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} options - Datos de la operación.
 * @param {number} options.clientId - Cliente elegido.
 * @param {number} [options.projectId] - Proyecto existente elegido.
 * @param {number} [options.projectRequestId] - Solicitud abierta elegida.
 * @param {string} [options.newProjectName] - Nombre del proyecto draft que se creará.
 * @param {object|null} options.current - Cotización vigente al editar; null al crear.
 * @returns {Promise<{ client: { id: number, name: string }, project: { id: number, kind: string, name: string }|null }>} Participantes.
 * @throws {ValidationError} Con el campo del cliente, proyecto o solicitud que no sea válido.
 */
async function resolveQuoteParticipants(client, { clientId, current, newProjectName, projectId, projectRequestId }) {
  const fields = {};
  const keepsClient = current?.client.id === clientId;
  const projectKind = projectRequestId === undefined ? QUOTE_PROJECT_KIND.PROJECT : QUOTE_PROJECT_KIND.REQUEST;
  const targetId = projectRequestId ?? projectId;
  const currentProjectKind = current?.project.kind ?? QUOTE_PROJECT_KIND.PROJECT;
  const keepsProject = keepsClient && current?.project.id === targetId && currentProjectKind === projectKind;

  const clientRecord = await findQuoteClient(clientId, client, true);
  if (!clientRecord) fields.clientId = "El cliente seleccionado no existe.";
  else if (!keepsClient && !clientRecord.isAvailable) fields.clientId = "El cliente seleccionado está inactivo o fue eliminado.";

  if (newProjectName !== undefined) {
    if (Object.keys(fields).length) throw new ValidationError(undefined, fields);
    return { client: { id: clientId, name: clientRecord.name }, project: null };
  }

  const project = projectKind === QUOTE_PROJECT_KIND.REQUEST
    ? await lockQuoteProjectRequest(client, projectRequestId)
    : await lockQuoteProject(client, projectId);
  const field = projectKind === QUOTE_PROJECT_KIND.REQUEST ? "projectRequestId" : "projectId";
  const entityName = projectKind === QUOTE_PROJECT_KIND.REQUEST ? "La solicitud seleccionada" : "El proyecto seleccionado";
  if (!project) fields[field] = `${entityName} no existe.`;
  else if (project.clientId !== clientId) {
    fields[field] = projectKind === QUOTE_PROJECT_KIND.REQUEST
      ? "La solicitud seleccionada no pertenece al cliente seleccionado."
      : "El proyecto no pertenece al cliente seleccionado.";
  }
  else if (!keepsProject && !project.isAvailable) {
    fields[field] = projectKind === QUOTE_PROJECT_KIND.REQUEST
      ? "La solicitud seleccionada ya no está en verificación o revisión."
      : "El proyecto seleccionado fue eliminado.";
  }

  if (Object.keys(fields).length) throw new ValidationError(undefined, fields);
  return {
    client: { id: clientId, name: keepsClient ? current.client.name : clientRecord.name },
    project: {
      id: targetId,
      kind: projectKind,
      name: keepsProject ? current.project.name : project.name,
      status: projectKind === QUOTE_PROJECT_KIND.REQUEST ? "request" : project.status ?? null,
    },
  };
}

/**
 * Elige la versión de servicio de cada concepto. Un servicio ya cotizado conserva su versión
 * (nombre, unidad y tarifa de referencia no cambian al editar otros datos) aunque esté inactivo;
 * uno nuevo en la cotización debe existir, estar activo y tener versión vigente.
 *
 * @param {Array<{ serviceId: number }>} items - Conceptos recibidos.
 * @param {Map<number, object>} services - Estado de los servicios bloqueados.
 * @param {object|null} current - Cotización vigente al editar.
 * @returns {Array<number>} Versión de servicio por concepto, en el mismo orden.
 * @throws {ValidationError} Con `fields.items.N.serviceId` si un servicio no puede cotizarse.
 */
function chooseServiceVersions(items, services, current) {
  const fields = {};
  const quotedVersions = new Map((current?.items ?? []).map((item) => [item.service.id, item.service.versionId]));
  const versionIds = items.map((item, index) => {
    if (quotedVersions.has(item.serviceId)) return quotedVersions.get(item.serviceId);
    const service = services.get(item.serviceId);
    const path = `items.${index}.serviceId`;
    if (!service) fields[path] = "El servicio seleccionado no existe.";
    else if (!service.isActive) fields[path] = "El servicio está inactivo y no puede añadirse a la cotización.";
    else if (service.currentVersionId === null) fields[path] = "El servicio no tiene una versión vigente registrada.";
    return service?.currentVersionId ?? null;
  });
  if (Object.keys(fields).length) throw new ValidationError(undefined, fields);
  return versionIds;
}

/**
 * Elige la unidad copiada de cada concepto: la ya cotizada con esa misma versión o la única
 * unidad del servicio.
 *
 * @param {Array<{ serviceId: number }>} items - Conceptos recibidos.
 * @param {Array<number>} versionIds - Versión de servicio por concepto.
 * @param {Map<number, Array<object>>} unitOptionsByVersion - Unidades copiadas por versión.
 * @param {object|null} current - Cotización vigente al editar.
 * @returns {Array<object>} Unidad elegida por concepto, en el mismo orden.
 * @throws {ValidationError} Con `fields.items.N.serviceId` si la versión no tiene una unidad cotizable.
 */
function chooseUnitOptions(items, versionIds, unitOptionsByVersion, current) {
  const fields = {};
  const quotedPositions = new Map((current?.items ?? []).map((item) => [`${item.service.id}:${item.service.versionId}`, item.unit.position]));
  const options = items.map((item, index) => {
    const choice = chooseQuoteUnitOption({
      quotedPosition: quotedPositions.get(`${item.serviceId}:${versionIds[index]}`) ?? null,
      unitOptions: unitOptionsByVersion.get(versionIds[index]) ?? [],
    });
    if (choice.error) fields[`items.${index}.serviceId`] = choice.error;
    return choice.option ?? null;
  });
  if (Object.keys(fields).length) throw new ValidationError(undefined, fields);
  return options;
}

/**
 * Resuelve los conceptos en la transacción: rechaza servicios repetidos, bloquea los servicios
 * FOR SHARE (SERVICE_MODALITY_IN_USE), fija versión y unidad (su tarifa es la de referencia),
 * exige cantidades enteras en unidades sin decimales y calcula los importes con el motor único.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} options - Datos de la operación.
 * @param {Array<{ serviceId: number, quantity: string, unitRate: string }>} options.items - Conceptos validados.
 * @param {object|null} options.current - Cotización vigente al editar; null al crear.
 * @param {{ enabled: boolean, rate: string|null }} options.referenceVat - IVA referencial que se aplica.
 * @returns {Promise<{ lines: Array<object>, servicesTotal: string, referenceVat: { enabled: boolean,
 *   rate: string|null, amount: string } }>} Conceptos con subtotal, total de servicios e IVA referencial.
 * @throws {ValidationError} Si algún concepto no puede guardarse.
 */
async function resolveQuoteLines(client, { current, items, referenceVat }) {
  const fields = {};
  collectDuplicateServiceErrors(items, fields);
  if (Object.keys(fields).length) throw new ValidationError(undefined, fields);

  const serviceIds = [...new Set(items.map((item) => item.serviceId))].sort((left, right) => left - right);
  const services = await lockQuotableServices(client, serviceIds);
  const versionIds = chooseServiceVersions(items, services, current);
  const unitOptionsByVersion = await findServiceVersionUnitOptions(client, [...new Set(versionIds)]);
  const unitOptions = chooseUnitOptions(items, versionIds, unitOptionsByVersion, current);
  const lines = items.map((item, index) => ({
    customDescription: item.customDescription ?? null,
    customName: item.customName ?? null,
    customScopeAndDeliverables: item.customScopeAndDeliverables ?? null,
    customUnitAllowsDecimals: item.customUnitAllowsDecimals ?? null,
    customUnitLabel: item.customUnitLabel ?? null,
    quantity: item.quantity,
    referenceRate: unitOptions[index].referenceRate,
    serviceId: item.serviceId,
    serviceVersionId: versionIds[index],
    serviceVersionUnitOptionId: unitOptions[index].id,
    unitAllowsDecimals: item.customUnitAllowsDecimals ?? unitOptions[index].unitAllowsDecimals,
    unitRate: item.unitRate,
  }));
  collectWholeQuantityErrors(lines, fields);
  if (Object.keys(fields).length) throw new ValidationError(undefined, fields);

  const totals = calculateQuoteTotals({ items: lines, referenceVat });
  return {
    lines: lines.map((line, index) => ({ ...line, subtotal: totals.items[index].subtotal })),
    referenceVat: { amount: totals.referenceVat.amount, enabled: totals.referenceVat.enabled, rate: totals.referenceVat.rate },
    servicesTotal: totals.servicesTotal,
  };
}

/**
 * Registra la versión vigente, sus conceptos y la reserva del PDF con su instantánea completa.
 * Todas las escrituras comparten la transacción comercial, sin transferencias S3 dentro de ella.
 * La comparten el alta, la edición y la restauración comercial (`version.restoration`).
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} version - Datos resueltos de la versión (ver insertQuoteVersion).
 * @returns {Promise<void>}
 */
export async function writeQuoteVersion(client, version) {
  const versionId = await insertQuoteVersion(client, { ...version, currency: QUOTE_CURRENCY });
  await insertQuoteItems(client, versionId, version.lines);
  const quote = await findQuoteById(version.quoteId, client);
  await reserveQuotePdf(buildQuotePdfReservation(quote), client);
}

/**
 * Calcula la huella SHA-256 (hex) del contenido de un alta, guardada con la cotización para
 * reconocer un reintento de la misma operación.
 *
 * @param {object} payload - Cuerpo validado por quoteCreateSchema.
 * @returns {string} 64 caracteres hexadecimales.
 */
function fingerprintQuoteSubmission(payload) {
  return createHash("sha256").update(buildQuoteSubmissionContent(payload)).digest("hex");
}

/**
 * Resuelve un alta repetida: si el mismo autor ya registró una cotización con ese `submissionId`,
 * la devuelve cuando el contenido coincide y rechaza el envío cuando difiere, en lugar de presentar
 * una cotización anterior como si correspondiera al contenido nuevo.
 *
 * @param {{ query: Function }} client - Cliente de la transacción (con el bloqueo del envío).
 * @param {object} options - Envío recibido.
 * @param {string} options.submissionId - UUID del alta.
 * @param {string} options.fingerprint - Huella del contenido recibido.
 * @param {number} options.userId - Administrador autenticado.
 * @returns {Promise<object|null>} Cotización ya registrada o null si el envío es nuevo.
 * @throws {ConflictError} QUOTE_SUBMISSION_REUSED si el identificador ya guardó otro contenido.
 */
async function findReplayedQuote(client, { fingerprint, submissionId, userId }) {
  const previous = await findQuoteSubmission(client, userId, submissionId);
  if (!previous) return null;
  if (previous.fingerprint !== fingerprint) {
    throw new ConflictError(
      "QUOTE_SUBMISSION_REUSED",
      "Este envío ya guardó una cotización con otro contenido. Recarga el formulario antes de guardar de nuevo.",
    );
  }
  return findQuoteById(previous.id, client);
}

/**
 * Crea el proyecto draft del alta y expresa un nombre ya usado (proyecto o solicitud activa del
 * cliente) como error del campo `newProjectName`, igual que las demás validaciones del formulario.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} options - Datos del proyecto (ver createDraftProject).
 * @returns {Promise<{ id: number, name: string }>} Proyecto draft creado.
 * @throws {ValidationError} Con `fields.newProjectName` si el nombre no está disponible.
 */
async function createQuoteDraftProject(client, options) {
  try {
    return await createDraftProject(client, options);
  } catch (error) {
    if (error?.code === PROJECT_NAME_ALREADY_EXISTS) throw new ValidationError(undefined, { newProjectName: error.message });
    throw error;
  }
}

/**
 * Extrae los datos generales opcionales del proyecto recibidos en el alta o edición de una
 * cotización (`projectType`, `constructionArea`, `areaUnit`, `location`, `formattedAddress`,
 * `providerPlaceId`, `latitude`, `longitude`).
 *
 * @param {object} payload - Cuerpo validado por quoteCreateSchema o quoteUpdateSchema.
 * @returns {{ areaUnit?: string, constructionArea?: number|null, formattedAddress?: string|null,
 *   latitude?: number|null, location?: string|null, longitude?: number|null, projectType?: string,
 *   providerPlaceId?: string|null }} Campos generales.
 */
function extractProjectGeneralFields(payload) {
  return {
    areaUnit: payload.areaUnit,
    constructionArea: payload.constructionArea,
    formattedAddress: payload.formattedAddress,
    latitude: payload.latitude,
    location: payload.location,
    longitude: payload.longitude,
    projectType: payload.projectType,
    providerPlaceId: payload.providerPlaceId,
  };
}

/**
 * Indica si la cotización trae al menos un dato general del proyecto para persistir en `projects`.
 * Permite omitir la actualización de `public.projects` cuando los campos opcionales no se enviaron.
 *
 * @param {object} fields - Campos devueltos por extractProjectGeneralFields.
 * @returns {boolean} true si al menos un campo fue informado.
 */
function hasProjectGeneralFields(fields) {
  return Object.values(fields).some((value) => value !== undefined);
}

/**
 * Crea cotización, versión, conceptos, reserva PDF y proyecto draft opcional atómicamente.
 * Tras liberar la transacción intenta almacenar el documento; su disponibilidad se devuelve en pdf.
 * El código COT-001 deriva del id reservado y el envío mantiene su idempotencia existente.
 *
 * Idempotencia: lo primero es el bloqueo consultivo del `submissionId`, antes de cualquier
 * comprobación. Un reintento simultáneo espera al primero y, tras su COMMIT, encuentra la
 * cotización registrada (nunca llega a comprobar el nombre del proyecto que el primero creó); uno
 * con otro contenido recibe 409 QUOTE_SUBMISSION_REUSED. uq_quotes_created_by_submission es la
 * última barrera. Dos altas distintas con el mismo nombre de proyecto nuevo se resuelven con
 * uq_projects_client_active_name: la segunda espera al COMMIT de la primera y recibe el error del campo.
 * Sin `submissionId` (clientes anteriores a la idempotencia) el alta se registra como antes, sin
 * bloqueo ni comprobación de repetición, con identificador y huella NULL.
 *
 * Cliente nuevo (`newClient`, exige `submissionId`): tras comprobar la repetición se crean su ficha
 * y su cuenta pendiente (createQuoteClientAccount) y después todo lo demás. Un reintento devuelve la
 * misma cotización sin crear otra cuenta; cualquier fallo revierte cliente, usuario y cotización.
 *
 * @param {object} options - Datos de la operación.
 * @param {object} options.payload - Cuerpo validado por quoteCreateSchema.
 * @param {{ id: number }} options.user - Administrador autenticado.
 * @returns {Promise<{ quote: object, replayed: boolean }>} Cotización (currentVersion = 1 si es
 *   nueva) y si el envío repetía un alta ya registrada.
 * @throws {ValidationError} Si el cliente, el proyecto, su nombre o algún concepto no son válidos.
 * @throws {ConflictError} QUOTE_SUBMISSION_REUSED si el identificador ya guardó otro contenido.
 * @throws {AppError} CLIENT_NAME_MATCHES (409) si hay coincidencias de nombre sin confirmar.
 */
export async function createQuote({ payload, user }) {
  // Una cotización nueva se calcula con la tasa referencial fija (QUOTE_REFERENCE_VAT_RATE).
  const referenceVat = resolveQuoteReferenceVat({ stored: null });
  const submission = payload.submissionId
    ? { fingerprint: fingerprintQuoteSubmission(payload), submissionId: payload.submissionId, userId: user.id }
    : null;
  try {
    const result = await withTransaction(async (client) => {
      if (submission) {
        await lockQuoteSubmission(client, user.id, submission.submissionId);
        const replayed = await findReplayedQuote(client, submission);
        if (replayed) return { quote: replayed, replayed: true };
      }

      // Cliente nuevo: ficha y cuenta pendiente en esta misma transacción (un fallo posterior las revierte).
      const account = payload.newClient ? await createQuoteClientAccount(client, payload.newClient) : null;
      const clientId = account?.clientId ?? payload.clientId;
      const participants = await resolveQuoteParticipants(client, { ...payload, clientId, current: null });
      const { lines, referenceVat: vat, servicesTotal } = await resolveQuoteLines(client, { current: null, items: payload.items, referenceVat });
      const quoteId = await reserveQuoteId(client);
      const code = formatGeneratedQuoteCode(quoteId);
      // El draft (con su comprobación de nombre) se crea antes de escribir la cotización: un nombre
      // ocupado se rechaza sin escrituras previas, y el ROLLBACK revierte todo si algo falla después.
      const projectFields = extractProjectGeneralFields(payload);
      const project = participants.project
        ?? await createQuoteDraftProject(client, {
          areaUnit: projectFields.areaUnit ?? null,
          clientId,
          constructionArea: projectFields.constructionArea ?? null,
          formattedAddress: projectFields.formattedAddress ?? null,
          latitude: projectFields.latitude ?? null,
          location: projectFields.location ?? null,
          longitude: projectFields.longitude ?? null,
          name: payload.newProjectName,
          projectType: projectFields.projectType ?? null,
          providerPlaceId: projectFields.providerPlaceId ?? null,
          quoteId,
          userId: user.id,
        });
      // Si se eligió un proyecto existente y se enviaron datos generales, se guardan en `public.projects`.
      if (participants.project && participants.project.kind !== QUOTE_PROJECT_KIND.REQUEST && hasProjectGeneralFields(projectFields)) {
        await updateProjectGeneralFields(client, { ...projectFields, projectId: participants.project.id });
      }
      if (account) {
        await insertAuditLog({
          action: "user.create_pending_from_quote",
          description: `Cliente y cuenta pendiente creados al guardar la cotización ${code}.`,
          entityId: account.userId,
          entityType: "user",
          newValues: { clientId: account.clientId, quoteId, role: "client", status: "pending", userId: account.userId },
          userId: user.id,
        }, client);
      }
      await insertQuoteRecord(client, {
        code,
        id: quoteId,
        submissionFingerprint: submission?.fingerprint ?? null,
        submissionId: submission?.submissionId ?? null,
        userId: user.id,
      });
      await writeQuoteVersion(client, {
        client: participants.client,
        lines,
        notes: payload.notes,
        project,
        quoteId,
        referenceVat: vat,
        servicesTotal,
        userId: user.id,
        versionNumber: 1,
      });
      return { quote: await findQuoteById(quoteId, client), replayed: false };
    });
    // La cotización ya está confirmada y el cliente de la transacción está liberado.
    return { ...result, quote: { ...result.quote, pdf: await ensureQuotePdf(result.quote) } };
  } catch (error) {
    throw translateQuoteError(error);
  }
}

/**
 * Representa el contenido versionado de una cotización guardada con la misma forma que el
 * contenido resuelto de un guardado, para compararlos. También compara una versión de origen
 * restaurada con la vigente.
 *
 * @param {object} quote - Cotización de findQuoteById.
 * @returns {object} Contenido comparable.
 */
export function toStoredContent(quote) {
  return {
    clientId: quote.client.id,
    items: quote.items.map((item) => ({
      customDescription: item.custom?.description ?? null,
      customName: item.custom?.name ?? null,
      customScopeAndDeliverables: item.custom?.scopeAndDeliverables ?? null,
      customUnitAllowsDecimals: item.custom?.unitAllowsDecimals ?? null,
      customUnitLabel: item.custom?.unitLabel ?? null,
      quantity: item.quantity,
      serviceId: item.service.id,
      serviceVersionId: item.service.versionId,
      serviceVersionUnitOptionId: item.unit.optionId,
      unitRate: item.unitRate,
    })),
    notes: quote.notes,
    ...(quote.project.kind === QUOTE_PROJECT_KIND.REQUEST
      ? { projectRequestId: quote.project.id }
      : { projectId: quote.project.id }),
    referenceVat: { enabled: quote.referenceVat.enabled, rate: quote.referenceVat.rate },
  };
}

/**
 * Bloquea la cotización, exige expectedVersion vigente y versiona solo cambios efectivos.
 * La versión, conceptos y reserva PDF se escriben atómicamente; después del COMMIT se almacena.
 * Sin cambios efectivos no crea versión ni genera o sube otro documento.
 *
 * @param {object} options - Datos de la operación.
 * @param {number} options.quoteId - Cotización a editar.
 * @param {object} options.payload - Cuerpo validado por quoteUpdateSchema.
 * @param {{ id: number }} options.user - Administrador autenticado.
 * @returns {Promise<{ quote: object, changed: boolean }>} Resultado; `changed` es false cuando no
 *   había cambios efectivos y no se creó versión.
 * @throws {NotFoundError} QUOTE_NOT_FOUND si la cotización no existe.
 * @throws {ConflictError} QUOTE_VERSION_CONFLICT si otra edición se confirmó antes.
 * @throws {ValidationError} Si el cliente, el proyecto o algún concepto no son válidos.
 */
export async function updateQuote({ payload, quoteId, user }) {
  try {
    const result = await withTransaction(async (client) => {
      const current = await lockQuoteForUpdate(client, quoteId);
      if (!current) throw new NotFoundError("QUOTE_NOT_FOUND", QUOTE_NOT_FOUND_MESSAGE);
      if (current.currentVersion !== payload.expectedVersion) {
        throw new ConflictError("QUOTE_VERSION_CONFLICT", QUOTE_VERSION_CONFLICT_MESSAGE);
      }

      const participants = await resolveQuoteParticipants(client, { ...payload, current });
      // Conserva el IVA de la versión guardada: su tasa histórica, o sin IVA si es anterior a la regla.
      const referenceVat = resolveQuoteReferenceVat({ stored: current.referenceVat });
      const { lines, referenceVat: vat, servicesTotal } = await resolveQuoteLines(client, { current, items: payload.items, referenceVat });
      const next = {
        clientId: payload.clientId,
        items: lines,
        notes: payload.notes,
        projectId: payload.projectId,
        projectRequestId: payload.projectRequestId,
        referenceVat,
      };
      const projectFields = extractProjectGeneralFields(payload);
      const projectFieldsUpdated = Boolean(
        participants.project && participants.project.kind !== QUOTE_PROJECT_KIND.REQUEST && hasProjectGeneralFields(projectFields),
      );
      if (projectFieldsUpdated) {
        await updateProjectGeneralFields(client, { ...projectFields, projectId: participants.project.id });
      }
      if (!hasQuoteContentChanged(toStoredContent(current), next)) {
        return { changed: projectFieldsUpdated, quote: current };
      }

      await retireCurrentQuoteVersion(client, quoteId);
      await writeQuoteVersion(client, {
        ...participants,
        lines,
        notes: payload.notes,
        quoteId,
        referenceVat: vat,
        servicesTotal,
        userId: user.id,
        versionNumber: current.currentVersion + 1,
      });
      await touchQuoteRecord(client, quoteId, user.id);
      return { changed: true, quote: await findQuoteById(quoteId, client) };
    });
    const pdf = result.changed ? await ensureQuotePdf(result.quote) : toQuotePdfStatus(await findQuotePdf(result.quote.version.id));
    return { ...result, quote: { ...result.quote, pdf } };
  } catch (error) {
    throw translateQuoteError(error);
  }
}
