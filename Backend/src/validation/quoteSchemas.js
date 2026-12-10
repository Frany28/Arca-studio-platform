import { z } from "zod";

import {
  QUOTE_CONSTRUCTION_AREA_UNITS,
  QUOTE_MAX_ITEMS,
  QUOTE_NOTES_MAX_LENGTH,
  QUOTE_SORT_DIRECTIONS,
  QUOTE_SORT_FIELDS,
} from "../domain/quote.js";
import { describeClientNameError, normalizeClientName } from "../domain/clientName.js";
import { describeProjectNameError, normalizeProjectName } from "../domain/projectName.js";
import { QUOTE_RESTORE_REASON_MAX_LENGTH } from "../domain/quoteRestoration.js";
import { QUOTE_DECIMAL_FORMATS } from "../domain/quoteTotals.js";
import { decodeCursor } from "../utils/pagination.js";
import { scaledDecimalText } from "./decimalSchemas.js";

const positiveId = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const bodyId = z.number({ error: "Es obligatorio." }).int().positive().max(Number.MAX_SAFE_INTEGER);
const pageLimit = z.coerce.number().int().min(1).max(100).optional();
const searchText = z.string().trim().max(100).optional().transform((value) => value || undefined);
// Instantes con zona horaria: el navegador traduce el día local elegido a un intervalo exacto.
const instant = z.iso.datetime({ offset: true, error: "Debe ser una fecha y hora ISO 8601 con zona horaria." });

// Cadena vacía o null eliminan las observaciones.
const quoteNotes = z.union([z.string(), z.null()]).optional()
  .transform((value) => value?.trim() || null)
  .refine((value) => !value || value.length <= QUOTE_NOTES_MAX_LENGTH, `Admite como máximo ${QUOTE_NOTES_MAX_LENGTH} caracteres.`);

const optionalCustomName = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || (value.length >= 2 && value.length <= 150), "El nombre debe tener entre 2 y 150 caracteres.");

const optionalCustomDescription = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || value.length <= 500, "Admite como máximo 500 caracteres.");

const optionalCustomScope = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || value.length <= 2000, "Admite como máximo 2000 caracteres.");

const optionalCustomUnitLabel = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || value.length <= 120, "Admite como máximo 120 caracteres.");

// Cada concepto indica servicio, cantidad, tarifa aplicada y sobrescrituras opcionales exclusivas
// de esta cotización (no alteran el servicio original en el tabulador).
const quoteItem = z.object({
  customDescription: optionalCustomDescription,
  customName: optionalCustomName,
  customScopeAndDeliverables: optionalCustomScope,
  customUnitAllowsDecimals: z.boolean().nullable().optional(),
  customUnitLabel: optionalCustomUnitLabel,
  quantity: scaledDecimalText(QUOTE_DECIMAL_FORMATS.quantity),
  serviceId: bodyId,
  unitRate: scaledDecimalText(QUOTE_DECIMAL_FORMATS.unitRate),
}).strict();

// El cuerpo describe la cotización completa: cada guardado sustituye el contenido y crea una versión.
const quoteContent = {
  clientId: bodyId,
  items: z.array(quoteItem)
    .min(1, "Añade al menos un servicio a la cotización.")
    .max(QUOTE_MAX_ITEMS, `Una cotización admite como máximo ${QUOTE_MAX_ITEMS} servicios.`),
  notes: quoteNotes,
};

// Nombre de un proyecto nuevo: se normaliza (espacios) y se valida con las reglas del dominio.
const newProjectName = z.string({ error: "Escribe el nombre del proyecto." })
  .transform(normalizeProjectName)
  .superRefine((value, context) => {
    const message = describeProjectNameError(value);
    if (message) context.addIssue({ code: "custom", message });
  });

// Coincidencias que el administrador revisó y descartó: confirma que se trata de otra persona.
const acknowledgedIds = z.array(bodyId).max(50, "Demasiadas coincidencias confirmadas.").optional()
  .transform((ids) => [...new Set(ids ?? [])]);

// Cliente que todavía no existe: se crea con su cuenta pendiente al guardar (nunca al escribir).
const newClient = z.object({
  acknowledgedClientIds: acknowledgedIds,
  acknowledgedUserIds: acknowledgedIds,
  name: z.string({ error: "Escribe el nombre del cliente." })
    .transform(normalizeClientName)
    .superRefine((value, context) => {
      const message = describeClientNameError(value);
      if (message) context.addIssue({ code: "custom", message });
    }),
}).strict();

/**
 * Exige exactamente uno de `clientId` (cliente existente) o `newClient` (cliente que se crea al
 * guardar). Un cliente nuevo todavía no tiene proyectos, así que requiere `newProjectName`, y
 * `submissionId` para que un reintento nunca cree otra cuenta. Solo aplica al alta.
 *
 * @param {{ clientId?: number, newClient?: object, projectId?: number, projectRequestId?: number,
 *   submissionId?: string }} body - Cuerpo del alta.
 * @param {import("zod").RefinementCtx} context - Contexto de Zod para registrar el error.
 * @returns {void}
 */
function assertSingleClientSelection(body, context) {
  const hasClient = body.clientId !== undefined;
  const hasNewClient = body.newClient !== undefined;
  if (hasClient && hasNewClient) {
    context.addIssue({ code: "custom", message: "Elige un cliente existente o escribe uno nuevo, no ambos.", path: ["newClient", "name"] });
  } else if (!hasClient && !hasNewClient) {
    context.addIssue({ code: "custom", message: "Selecciona el cliente o escribe el nombre de uno nuevo.", path: ["clientId"] });
  } else if (hasNewClient && (body.projectId !== undefined || body.projectRequestId !== undefined)) {
    context.addIssue({ code: "custom", message: "Un cliente nuevo no tiene proyectos: escribe el nombre del proyecto.", path: ["projectId"] });
  } else if (hasNewClient && body.submissionId === undefined) {
    context.addIssue({ code: "custom", message: "Un cliente nuevo requiere el identificador de envío.", path: ["submissionId"] });
  }
}

/**
 * Exige exactamente uno de `projectId` (proyecto existente), `projectRequestId` (solicitud abierta)
 * o `newProjectName` (proyecto draft que se crea al guardar), y `submissionId` cuando se crea un
 * proyecto. Con una referencia existente sigue siendo opcional (frontend anterior). Solo aplica al alta.
 *
 * @param {{ projectId?: number, projectRequestId?: number, newProjectName?: string,
 *   submissionId?: string }} body - Cuerpo del alta.
 * @param {import("zod").RefinementCtx} context - Contexto de Zod para registrar el error.
 * @returns {void}
 */
function assertSingleProjectSelection(body, context) {
  const hasProject = body.projectId !== undefined;
  const hasProjectRequest = body.projectRequestId !== undefined;
  const hasNewProject = body.newProjectName !== undefined;
  const selections = Number(hasProject) + Number(hasProjectRequest) + Number(hasNewProject);
  if (selections > 1) {
    context.addIssue({ code: "custom", message: "Elige un proyecto, una solicitud o escribe uno nuevo; solo una opción.", path: ["newProjectName"] });
  } else if (selections === 0) {
    context.addIssue({ code: "custom", message: "Selecciona el proyecto o escribe el nombre de uno nuevo.", path: ["projectId"] });
  } else if (hasNewProject && body.submissionId === undefined) {
    context.addIssue({ code: "custom", message: "Un proyecto nuevo requiere el identificador de envío.", path: ["submissionId"] });
  }
}

/**
 * Comprueba que el cursor del listado corresponda al orden solicitado: por código lleva
 * `[id, id]` (el código deriva del id) y por total `["123.45", id]`, ambos con el id del
 * último registro de la página anterior. Por fecha lleva el instante ISO y el id.
 *
 * @param {{ cursor?: string, sort?: string }} query - Consulta recibida.
 * @param {import("zod").RefinementCtx} context - Contexto de Zod para registrar el error.
 * @returns {void}
 */
function assertQuoteCursorMatchesSort(query, context) {
  if (!query.cursor) return;
  const decoded = decodeCursor(query.cursor);
  const id = decoded?.[1];
  const key = decoded?.[0];
  const validId = typeof id === "string" && /^\d+$/.test(id);
  const validKey = query.sort === QUOTE_SORT_FIELDS.TOTAL
    ? typeof key === "string" && /^\d+(\.\d+)?$/.test(key)
    : query.sort === QUOTE_SORT_FIELDS.CREATED ? instant.safeParse(key).success : key === id;
  if (!decoded || !validId || !validKey) context.addIssue({ code: "custom", message: "Cursor inválido.", path: ["cursor"] });
}

/**
 * Exige que el intervalo de fechas sea coherente: `createdFrom` (incluido) debe ser anterior a
 * `createdBefore` (excluido).
 *
 * @param {{ createdFrom?: string, createdBefore?: string }} query - Consulta recibida.
 * @param {import("zod").RefinementCtx} context - Contexto de Zod para registrar el error.
 * @returns {void}
 */
function assertCreatedRange(query, context) {
  if (query.createdFrom && query.createdBefore && Date.parse(query.createdFrom) >= Date.parse(query.createdBefore)) {
    context.addIssue({ code: "custom", message: "La fecha inicial debe ser anterior a la final.", path: ["createdFrom"] });
  }
}

export const quoteListSchema = z.object({
  query: z.object({
    createdBefore: instant.optional(),
    createdFrom: instant.optional(),
    cursor: z.string().optional(),
    direction: z.enum([QUOTE_SORT_DIRECTIONS.ASC, QUOTE_SORT_DIRECTIONS.DESC]).optional().default(QUOTE_SORT_DIRECTIONS.DESC),
    limit: pageLimit,
    search: searchText,
    sort: z.enum([QUOTE_SORT_FIELDS.CODE, QUOTE_SORT_FIELDS.CREATED, QUOTE_SORT_FIELDS.TOTAL]).optional().default(QUOTE_SORT_FIELDS.CREATED),
  }).passthrough().superRefine((query, context) => {
    assertCreatedRange(query, context);
    assertQuoteCursorMatchesSort(query, context);
  }),
});

const quoteIdParams = z.object({ quoteId: positiveId });

export const quoteDetailSchema = z.object({ params: quoteIdParams });

// Historial de PDF: cursor opaco con el número de la última versión vista.
export const quotePdfVersionsSchema = z.object({
  params: quoteIdParams,
  query: z.object({ cursor: z.string().max(200).optional(), limit: pageLimit }).passthrough(),
});

// timeZone se acepta por compatibilidad; los PDF persistentes usan la zona canónica guardada.
export const quotePdfSchema = z.object({
  params: quoteIdParams,
  query: z.object({ timeZone: z.string().trim().max(64).optional(), version: positiveId.max(2147483647).optional() }).passthrough(),
});

const projectType = z.enum(["residential", "commercial", "corporate", "advertising_stand"], {
  error: "Selecciona un tipo de proyecto válido.",
});

// Datos generales opcionales del proyecto: siguen las mismas reglas de `projectConfigurationSchemas.js`
// (área positiva en NUMERIC(10,2), unidad arquitectónica tal cual y coordenadas decimales en pareja).
const optionalConstructionArea = z.number({ error: "Escribe un área de construcción válida." })
  .positive("El área debe ser mayor que cero.")
  .max(99999999.99, "El área supera el máximo permitido.")
  .nullable()
  .optional();

const optionalAreaUnit = z.enum(QUOTE_CONSTRUCTION_AREA_UNITS, {
  error: "Selecciona una unidad de área válida.",
}).optional();

const optionalProjectLocation = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || value.length <= 255, "Admite como máximo 255 caracteres.");

const optionalFormattedAddress = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || value.length <= 500, "Admite como máximo 500 caracteres.");

const optionalProviderPlaceId = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : value?.trim() || null))
  .refine((value) => !value || value.length <= 255, "Admite como máximo 255 caracteres.");

const optionalLatitude = z.number({ error: "La latitud debe ser un número decimal." })
  .min(-90, "La latitud debe estar entre -90 y 90.")
  .max(90, "La latitud debe estar entre -90 y 90.")
  .nullable()
  .optional();

const optionalLongitude = z.number({ error: "La longitud debe ser un número decimal." })
  .min(-180, "La longitud debe estar entre -180 y 180.")
  .max(180, "La longitud debe estar entre -180 y 180.")
  .nullable()
  .optional();

const optionalProjectGeneralFields = {
  areaUnit: optionalAreaUnit,
  constructionArea: optionalConstructionArea,
  formattedAddress: optionalFormattedAddress,
  latitude: optionalLatitude,
  location: optionalProjectLocation,
  longitude: optionalLongitude,
  projectType: projectType.optional(),
  providerPlaceId: optionalProviderPlaceId,
};

/**
 * Exige que latitud y longitud se envíen juntas (ambas decimales, ambas null para limpiar o ambas
 * ausentes). Mantiene la misma regla de coordenadas que la configuración de proyectos.
 *
 * @param {{ latitude?: number|null, longitude?: number|null }} body - Cuerpo recibido.
 * @param {import("zod").RefinementCtx} context - Contexto de Zod para registrar el error.
 * @returns {void}
 */
function assertCoordinatePair(body, context) {
  const bothOmitted = body.latitude === undefined && body.longitude === undefined;
  const bothNull = body.latitude === null && body.longitude === null;
  const bothPresent = typeof body.latitude === "number" && typeof body.longitude === "number";
  if (!bothOmitted && !bothNull && !bothPresent) {
    context.addIssue({ code: "custom", message: "Latitud y longitud deben enviarse juntas.", path: ["latitude"] });
  }
}

// El alta admite un cliente nuevo y un proyecto nuevo por nombre, y un identificador de envío
// opcional: con él es idempotente; sin él (clientes anteriores a la idempotencia) se comporta como antes.
export const quoteCreateSchema = z.object({
  body: z.object({
    ...quoteContent,
    ...optionalProjectGeneralFields,
    clientId: bodyId.optional(),
    newClient: newClient.optional(),
    newProjectName: newProjectName.optional(),
    projectId: bodyId.optional(),
    projectRequestId: bodyId.optional(),
    submissionId: z.uuid({ error: "Identificador de envío inválido." }).optional(),
  }).strict().superRefine((body, context) => {
    assertSingleProjectSelection(body, context);
    assertSingleClientSelection(body, context);
    assertCoordinatePair(body, context);
  }),
});

// Coincidencias de un nombre de cliente nuevo antes de guardar (solo lectura).
export const quoteClientMatchesSchema = z.object({
  query: z.object({
    name: z.string().transform(normalizeClientName).pipe(z.string().min(2).max(150)),
  }).passthrough(),
});

// Restauración comercial de una versión histórica: motivo obligatorio, versión vigente leída e
// identificador de envío (UUID) que hace idempotente el reintento de la misma restauración.
export const quoteRestoreSchema = z.object({
  params: z.object({ quoteId: positiveId, versionNumber: positiveId.max(2147483647) }),
  body: z.object({
    expectedVersion: z.number({ error: "Indica la versión vigente que estás viendo." }).int().min(1),
    reason: z.string({ error: "Escribe el motivo de la restauración." }).trim()
      .min(1, "Escribe el motivo de la restauración.")
      .max(QUOTE_RESTORE_REASON_MAX_LENGTH, `Admite como máximo ${QUOTE_RESTORE_REASON_MAX_LENGTH} caracteres.`),
    requestId: z.uuid({ error: "Identificador de envío inválido." }),
  }).strict(),
});

export const quoteUpdateSchema = z.object({
  params: quoteIdParams,
  body: z.object({
    ...quoteContent,
    ...optionalProjectGeneralFields,
    expectedVersion: z.number({ error: "Indica la versión vigente que estás editando." }).int().min(1),
    projectId: bodyId.optional(),
    projectRequestId: bodyId.optional(),
  }).strict().superRefine((body, context) => {
    const selected = Number(body.projectId !== undefined) + Number(body.projectRequestId !== undefined);
    if (selected !== 1) {
      context.addIssue({ code: "custom", message: "Selecciona un proyecto o una solicitud.", path: ["projectId"] });
    }
    assertCoordinatePair(body, context);
  }),
});

/**
 * Comprueba que un cursor de opciones tenga la forma exacta de su selector. Clientes usan
 * `[nombre, id]`; destinos de cotización usan `[nombre, tipo, id]` para separar ids coincidentes.
 *
 * @param {string|undefined} value - Cursor opaco recibido.
 * @param {"client"|"target"} type - Selector al que pertenece el cursor.
 * @returns {boolean} true si está ausente o es válido.
 */
function isValidNameCursor(value, type) {
  if (!value) return true;
  const decoded = decodeCursor(value, type === "client" ? 2 : 3);
  const clientCursor = decoded?.length === 2 && /^\d+$/.test(String(decoded[1]));
  const targetCursor = decoded?.length === 3
    && ["project", "request"].includes(decoded[1])
    && /^\d+$/.test(String(decoded[2]));
  return Boolean(decoded && typeof decoded[0] === "string" && (type === "client" ? clientCursor : targetCursor));
}

const optionsQueryFields = {
  limit: pageLimit,
  search: searchText,
};

export const quoteClientOptionsSchema = z.object({
  query: z.object({
    ...optionsQueryFields,
    cursor: z.string().optional().refine((value) => isValidNameCursor(value, "client"), "Cursor inválido."),
  }).passthrough(),
});

export const quoteProjectOptionsSchema = z.object({
  params: z.object({ clientId: positiveId }),
  query: z.object({
    ...optionsQueryFields,
    cursor: z.string().optional().refine((value) => isValidNameCursor(value, "target"), "Cursor inválido."),
  }).passthrough(),
});
