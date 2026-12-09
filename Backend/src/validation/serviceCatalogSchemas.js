import { z } from "zod";

import { QUOTE_DECIMAL_FORMATS } from "../domain/quoteTotals.js";
import {
  DEFAULT_SERVICE_KIND,
  SERVICE_DESCRIPTION_MAX_LENGTH,
  SERVICE_KINDS,
  SERVICE_SCOPE_MAX_LENGTH,
} from "../domain/serviceCatalog.js";
import { PRESENTATION_LABEL_MAX_LENGTH, normalizePresentationLabel } from "../domain/serviceUnitOptions.js";
import { decodeCursor } from "../utils/pagination.js";
import { scaledDecimalText } from "./decimalSchemas.js";

const MAX_INTEGER = 2147483647;
const RATE_FORMAT = QUOTE_DECIMAL_FORMATS.unitRate;

const positiveId = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
// Denominación opcional de la unidad base; null la retira (el servicio usa solo la base).
const unitDenominationId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable().optional();
const expectedVersion = z.number({ error: "Indica la versión vigente que estás editando." }).int().min(1);
const serviceKind = z.enum([SERVICE_KINDS.INDIVIDUAL, SERVICE_KINDS.TURNKEY], {
  error: "Elige una modalidad de contratación válida: individual o llave en mano.",
});
const serviceName = z.string().trim().min(1, "Es obligatorio.").max(150);
const sortOrder = z.number().int().min(0).max(MAX_INTEGER);
const changeNote = z.string().trim().max(255).optional().transform((value) => value || null);

// Descripción breve obligatoria en alta y no vacía cuando se edita (límite de 500 caracteres).
const serviceDescription = z.string({ error: "Es obligatorio." })
  .trim()
  .min(1, "Es obligatorio.")
  .max(SERVICE_DESCRIPTION_MAX_LENGTH, `Admite como máximo ${SERVICE_DESCRIPTION_MAX_LENGTH} caracteres.`);

// Alcance y entregables obligatorios en alta y no vacíos cuando se editan (límite de 2000 caracteres).
const serviceScopeAndDeliverables = z.string({ error: "Es obligatorio." })
  .trim()
  .min(1, "Es obligatorio.")
  .max(SERVICE_SCOPE_MAX_LENGTH, `Admite como máximo ${SERVICE_SCOPE_MAX_LENGTH} caracteres.`);

// Tarifa con la precisión de NUMERIC(14,2), normalizada a texto con dos decimales ("12.00").
const referenceRate = scaledDecimalText(RATE_FORMAT);

// Texto comercial opcional de la unidad («Global por Proyecto»): vacío o null usa la etiqueta
// compuesta. El formulario no lo edita; lo usan el catálogo oficial y el mantenimiento.
const presentationLabel = z.union([z.string(), z.null()]).optional()
  .transform((value) => (value === undefined ? undefined : normalizePresentationLabel(value)))
  .refine((value) => !value || value.length <= PRESENTATION_LABEL_MAX_LENGTH, `Admite como máximo ${PRESENTATION_LABEL_MAX_LENGTH} caracteres.`);

/**
 * Comprueba la fecha de creación y el id del último registro de la página anterior.
 * Permite omitir el cursor en la primera página y rechaza valores malformados antes de consultar PostgreSQL.
 *
 * @param {string|undefined} value - Cursor opaco recibido.
 * @returns {boolean} true si el cursor está ausente o es válido.
 */
function isValidCatalogCursor(value) {
  if (!value) return true;
  const decoded = decodeCursor(value);
  return Boolean(decoded && z.iso.datetime().safeParse(decoded[0]).success && /^\d+$/.test(String(decoded[1])));
}

const serviceIdParams = z.object({ serviceId: positiveId });

export const serviceListSchema = z.object({
  query: z.object({
    cursor: z.string().optional().refine(isValidCatalogCursor, "Cursor inválido."),
    kind: serviceKind.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    measurementUnitId: positiveId.optional(),
    search: z.string().trim().max(100).optional().transform((value) => value || undefined),
    status: z.enum(["active", "inactive"]).optional(),
    unitDenominationId: positiveId.optional(),
  }).passthrough(),
});

export const serviceDetailSchema = z.object({ params: serviceIdParams });

// Alta del tabulador: el código (`SERV-001`) lo genera el sistema y se rechaza con un mensaje
// propio (400 en `body.code`); cualquier otro campo desconocido lo rechaza `.strict()`. La
// modalidad (`kind`) la elige el administrador; omitida es `individual`, como antes de admitirla,
// para no romper clientes existentes. La modalidad no restringe la unidad; su existencia y estado
// los comprueba el servicio, que necesita leer la unidad en la transacción.
/**
 * Campo que gestiona el sistema y que el cliente no puede enviar: ausente es válido y cualquier
 * valor responde 400 en su propia ruta (`body.code`) con un mensaje explicativo.
 *
 * @param {string} message - Mensaje del error de validación.
 * @returns {import("zod").ZodOptional<import("zod").ZodNever>} Esquema del campo.
 */
const systemManaged = (message) => z.never({ error: message }).optional();

export const serviceCreateSchema = z.object({
  body: z.object({
    changeNote,
    code: systemManaged("El código del servicio lo genera el sistema."),
    kind: serviceKind.optional().default(DEFAULT_SERVICE_KIND),
    description: serviceDescription,
    isActive: z.boolean().optional().default(true),
    measurementUnitId: positiveId,
    name: serviceName,
    presentationLabel,
    referenceRate,
    scopeAndDeliverables: serviceScopeAndDeliverables,
    sortOrder: sortOrder.optional().default(0),
    unitDenominationId,
  }).strict(),
});

// El código y la moneda no son editables: `.strict()` rechaza cualquier campo no listado.
export const serviceUpdateSchema = z.object({
  params: serviceIdParams,
  body: z.object({
    changeNote,
    description: serviceDescription.optional(),
    expectedVersion,
    isActive: z.boolean().optional(),
    kind: serviceKind.optional(),
    measurementUnitId: positiveId.optional(),
    name: serviceName.optional(),
    presentationLabel,
    referenceRate: referenceRate.optional(),
    scopeAndDeliverables: serviceScopeAndDeliverables.optional(),
    sortOrder: sortOrder.optional(),
    unitDenominationId,
  }).strict().refine(
    (body) => ["description", "isActive", "kind", "measurementUnitId", "name", "presentationLabel", "referenceRate", "scopeAndDeliverables", "sortOrder", "unitDenominationId"]
      .some((field) => body[field] !== undefined),
    { message: "Indica al menos un campo para modificar.", path: ["request"] },
  ),
});

export const serviceStatusSchema = z.object({
  params: serviceIdParams,
  body: z.object({ changeNote, expectedVersion, isActive: z.boolean() }).strict(),
});
