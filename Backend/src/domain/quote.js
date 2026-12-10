import { formatGeneratedCode } from "./generatedCode.js";
import { QUOTE_DECIMAL_FORMATS } from "./quoteTotals.js";
import { SERVICE_UNIT_POSITION } from "./serviceUnitOptions.js";
import { parseScaledDecimal } from "../utils/scaledDecimal.js";

/*
 * Reglas puras de las cotizaciones. No conocen PostgreSQL ni HTTP.
 *
 * - Código visible generado por el sistema a partir del id (`COT-001`, `COT-1000`).
 * - Moneda única USD, como el tabulador.
 * - Cada servicio aparece una sola vez por cotización: su cantidad expresa todo el alcance.
 * - Cada concepto se cotiza con la única unidad de la versión del servicio; la tarifa de referencia
 *   es la del tabulador y la tarifa aplicada la decide el administrador. Un concepto ya guardado
 *   con la misma versión conserva su unidad copiada (también una alternativa histórica).
 * - Una unidad sin decimales (unidades contables, entregables) solo admite cantidades enteras.
 * - Guardar sin cambios efectivos no crea una versión nueva.
 */

export const QUOTE_CURRENCY = "USD";
export const QUOTE_PROJECT_KIND = Object.freeze({ PROJECT: "project", REQUEST: "request" });
export const QUOTE_NOTES_MAX_LENGTH = 2000;
/** Unidades de superficie arquitectónica admitidas en `projects.area_unit` al cotizar. */
export const QUOTE_CONSTRUCTION_AREA_UNITS = Object.freeze(["m²", "ft²", "ha", "yd²", "km²"]);
/** Conceptos admitidos por cotización: acota el tamaño de la petición y del PDF. */
export const QUOTE_MAX_ITEMS = 100;

/** Órdenes del listado (encabezados N° y Total de Figma 5771:488506). */
export const QUOTE_SORT_FIELDS = Object.freeze({ CODE: "code", CREATED: "createdAt", TOTAL: "total" });
export const QUOTE_SORT_DIRECTIONS = Object.freeze({ ASC: "asc", DESC: "desc" });

const QUOTE_CODE_PREFIX = "COT-";
const { quantity: QUANTITY_FORMAT } = QUOTE_DECIMAL_FORMATS;

/**
 * Compone el código visible de una cotización a partir de su id: `COT-` y el id con al menos
 * tres dígitos. Cumple el CHECK de PostgreSQL (`chk_quotes_code`).
 *
 * @param {number} quoteId - Identificador de la cotización.
 * @returns {string} Código generado (`COT-001`).
 * @throws {TypeError} Si el id no es un entero positivo seguro.
 */
export function formatGeneratedQuoteCode(quoteId) {
  return formatGeneratedCode(QUOTE_CODE_PREFIX, quoteId, "quotes: el id de la cotización");
}

/**
 * Registra en `fields` los conceptos que repiten un servicio ya incluido. Se señala cada
 * repetición (no la primera aparición) para que el formulario marque la fila sobrante.
 *
 * @param {Array<{ serviceId: number }>} items - Conceptos en el orden recibido.
 * @param {Record<string, string>} fields - Errores acumulados por ruta; se modifica.
 * @returns {void}
 */
export function collectDuplicateServiceErrors(items, fields) {
  const seen = new Set();
  items.forEach((item, index) => {
    if (seen.has(item.serviceId)) fields[`items.${index}.serviceId`] = "Este servicio ya está incluido en la cotización.";
    seen.add(item.serviceId);
  });
}

/**
 * Elige la unidad de un concepto entre las copiadas en la versión del servicio cotizada: la del
 * concepto ya guardado con esa misma versión (conserva lo cotizado aunque fuera una alternativa
 * anterior a la unidad única) o, si no, la unidad del servicio (posición 1). Una unidad sin tarifa
 * confirmada no se cotiza: no se sustituye por otra tarifa.
 *
 * @param {object} options - Datos del concepto.
 * @param {Array<{ id: number, position: number, referenceRate: string|null }>} options.unitOptions - Unidades de la versión.
 * @param {number|null} [options.quotedPosition] - Posición del concepto ya guardado con esta versión.
 * @returns {{ option: object }|{ error: string }} Unidad elegida o motivo del rechazo.
 */
export function chooseQuoteUnitOption({ quotedPosition = null, unitOptions }) {
  const position = quotedPosition ?? SERVICE_UNIT_POSITION;
  const option = unitOptions.find((candidate) => candidate.position === position);
  if (!option) return { error: "La versión vigente del servicio no tiene una unidad de medida registrada." };
  if (option.referenceRate === null) return { error: "La tarifa de este servicio no está confirmada; no puede cotizarse." };
  return { option };
}

/**
 * Indica si una cantidad decimal es un número entero (`35`, `35.000`). La cantidad ya llega
 * validada con la escala de NUMERIC(12,3); un valor no interpretable no se considera entero.
 *
 * @param {string} quantity - Cantidad como texto decimal.
 * @returns {boolean} true si no tiene parte fraccionaria.
 */
function isWholeQuantity(quantity) {
  const parsed = parseScaledDecimal(quantity, QUANTITY_FORMAT);
  return !parsed.error && parsed.value % 10n ** BigInt(QUANTITY_FORMAT.scale) === 0n;
}

/**
 * Registra en `fields` las cantidades fraccionarias de conceptos cuya unidad no admite
 * decimales (`allows_decimals` de la unidad base copiado en la versión del servicio).
 *
 * @param {Array<{ quantity: string, unitAllowsDecimals: boolean }>} lines - Conceptos resueltos.
 * @param {Record<string, string>} fields - Errores acumulados por ruta; se modifica.
 * @returns {void}
 */
export function collectWholeQuantityErrors(lines, fields) {
  lines.forEach((line, index) => {
    if (!line.unitAllowsDecimals && !isWholeQuantity(line.quantity)) {
      fields[`items.${index}.quantity`] = "La unidad de este servicio solo admite cantidades enteras.";
    }
  });
}

/**
 * Normaliza una cantidad o tarifa para compararla sin depender de su escritura (`35` y
 * `35.000` son iguales). Un valor no interpretable se compara como texto.
 *
 * @param {string} value - Decimal como texto.
 * @param {{ scale: number, maxIntegerDigits: number }} format - Precisión del campo.
 * @returns {string} Representación comparable.
 */
function comparableDecimal(value, format) {
  const parsed = parseScaledDecimal(value, format);
  return parsed.error ? String(value) : parsed.value.toString();
}

/**
 * Construye la tupla canónica de sobrescrituras exclusivas de una línea de cotización, o null si
 * la línea no personaliza ningún dato del servicio original.
 *
 * @param {object} item - Concepto de cotización.
 * @returns {Array<string|boolean|null>|null} Tupla comparable o null.
 */
function itemOverridesFingerprint(item) {
  const tuple = [
    item.customName ?? null,
    item.customDescription ?? null,
    item.customScopeAndDeliverables ?? null,
    item.customUnitLabel ?? null,
    item.customUnitAllowsDecimals ?? null,
  ];
  return tuple.some((value) => value !== null) ? tuple : null;
}

/**
 * Representa el contenido versionado de una cotización como texto estable, para decidir si un
 * guardado cambia algo: cliente, proyecto, notas, IVA referencial y conceptos con sus
 * sobrescrituras exclusivas de esta cotización (si existen).
 *
 * @param {object} content - Contenido de la cotización.
 * @param {number} content.clientId - Cliente.
 * @param {number} [content.projectId] - Proyecto existente.
 * @param {number} [content.projectRequestId] - Solicitud de proyecto.
 * @param {string|null} content.notes - Observaciones.
 * @param {{ enabled: boolean, rate: string|null }} [content.referenceVat] - IVA referencial aplicado; ausente, sin IVA.
 * @param {Array<{ serviceId: number, serviceVersionId: number, serviceVersionUnitOptionId: number, quantity: string,
 *   unitRate: string, customName?: string|null, customDescription?: string|null, customScopeAndDeliverables?: string|null,
 *   customUnitLabel?: string|null, customUnitAllowsDecimals?: boolean|null }>} content.items - Conceptos.
 * @returns {string} Huella comparable del contenido.
 */
function quoteContentFingerprint({ clientId, items, notes, projectId, projectRequestId, referenceVat }) {
  return JSON.stringify([
    Number(clientId),
    projectRequestId == null
      ? [QUOTE_PROJECT_KIND.PROJECT, Number(projectId)]
      : [QUOTE_PROJECT_KIND.REQUEST, Number(projectRequestId)],
    notes ?? null,
    referenceVat?.enabled ? comparableDecimal(referenceVat.rate, QUOTE_DECIMAL_FORMATS.vatRate) : null,
    items.map((item) => {
      const overrides = itemOverridesFingerprint(item);
      const entry = [
        Number(item.serviceId),
        Number(item.serviceVersionId),
        Number(item.serviceVersionUnitOptionId),
        comparableDecimal(item.quantity, QUANTITY_FORMAT),
        comparableDecimal(item.unitRate, QUOTE_DECIMAL_FORMATS.unitRate),
      ];
      if (overrides) entry.push(overrides);
      return entry;
    }),
  ]);
}

/**
 * Indica si el contenido resultante difiere del de la versión vigente. Reordenar conceptos sí
 * es un cambio: el orden forma parte del documento entregado al cliente.
 *
 * @param {object} current - Contenido de la versión vigente.
 * @param {object} next - Contenido que se pretende guardar.
 * @returns {boolean} true si hay un cambio efectivo.
 */
export function hasQuoteContentChanged(current, next) {
  return quoteContentFingerprint(current) !== quoteContentFingerprint(next);
}

/**
 * Representa el contenido enviado en un alta como texto estable, para comprobar que un reintento
 * con el mismo `submissionId` es la misma operación: cliente (o nombre del cliente nuevo), proyecto
 * elegido o nombre del proyecto nuevo, observaciones y cada concepto con cantidad y tarifa comparadas
 * por valor. Con un cliente existente el texto no cambia respecto a versiones anteriores.
 *
 * @param {object} payload - Cuerpo validado por quoteCreateSchema.
 * @param {number} [payload.clientId] - Cliente existente.
 * @param {{ name: string }} [payload.newClient] - Cliente nuevo; las coincidencias confirmadas no forman parte de la huella.
 * @param {number} [payload.projectId] - Proyecto existente.
 * @param {number} [payload.projectRequestId] - Solicitud de proyecto abierta.
 * @param {string} [payload.newProjectName] - Nombre normalizado del proyecto nuevo.
 * @param {string} [payload.projectType] - Tipo de proyecto opcional.
 * @param {number|null} [payload.constructionArea] - Área de construcción opcional.
 * @param {string} [payload.areaUnit] - Unidad de superficie opcional (`m²`, `ft²`, `ha`, `yd²`, `km²`).
 * @param {string|null} [payload.location] - Ubicación opcional del proyecto.
 * @param {string|null} [payload.formattedAddress] - Dirección normalizada opcional del proveedor de ubicaciones.
 * @param {string|null} [payload.providerPlaceId] - Identificador opcional del lugar en el proveedor de ubicaciones.
 * @param {number|null} [payload.latitude] - Latitud decimal opcional del proyecto.
 * @param {number|null} [payload.longitude] - Longitud decimal opcional del proyecto.
 * @param {string|null} payload.notes - Observaciones.
 * @param {Array<{ serviceId: number, quantity: string, unitRate: string }>} payload.items - Conceptos.
 * @returns {string} Contenido canónico del alta.
 */
export function buildQuoteSubmissionContent({
  areaUnit,
  clientId,
  constructionArea,
  formattedAddress,
  items,
  latitude,
  location,
  longitude,
  newClient,
  newProjectName,
  notes,
  projectId,
  projectRequestId,
  projectType,
  providerPlaceId,
}) {
  const base = [
    newClient ? ["newClient", newClient.name] : Number(clientId),
    projectId
      ? [QUOTE_PROJECT_KIND.PROJECT, Number(projectId)]
      : projectRequestId
        ? [QUOTE_PROJECT_KIND.REQUEST, Number(projectRequestId)]
        : ["newProject", newProjectName],
    notes ?? null,
    items.map((item) => {
      const overrides = itemOverridesFingerprint(item);
      const entry = [
        Number(item.serviceId),
        comparableDecimal(item.quantity, QUANTITY_FORMAT),
        comparableDecimal(item.unitRate, QUOTE_DECIMAL_FORMATS.unitRate),
      ];
      if (overrides) entry.push(overrides);
      return entry;
    }),
  ];
  for (const [key, value] of [
    ["projectType", projectType],
    ["constructionArea", constructionArea],
    ["areaUnit", areaUnit],
    ["location", location],
    ["formattedAddress", formattedAddress],
    ["providerPlaceId", providerPlaceId],
    ["latitude", latitude],
    ["longitude", longitude],
  ]) {
    if (value !== undefined) base.push([key, value]);
  }
  return JSON.stringify(base);
}
