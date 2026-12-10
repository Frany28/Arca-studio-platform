import { describeClientNameError, normalizeClientName } from "../../../../../../Backend/src/domain/clientName.js";
import { QUOTE_PROJECT_KIND } from "../../../../../../Backend/src/domain/quote.js";
import { describeProjectNameError, normalizeProjectName, projectNameKey } from "../../../../../../Backend/src/domain/projectName.js";
import { parseCoordinates } from "../../../project-configuration/utils/projectConfigurationForm.js";
import { QUOTE_INPUT_FORMATS, parseDecimalInput } from "./quoteAmounts.js";

// Borrador del formulario de cotización (Figma 5771:452483) y su traducción al contrato de la
// API. Funciones puras: no conocen React, HTTP ni el DOM.

export const QUOTE_NOTES_MAX_LENGTH = 2000;
/** Opciones válidas de «Tipo de proyecto» alineadas con `public.project_type` en PostgreSQL. */
export const QUOTE_PROJECT_TYPE_OPTIONS = Object.freeze([
  { id: "residential", label: "Residencial", type: "Text" },
  { id: "commercial", label: "Comercial", type: "Text" },
  { id: "corporate", label: "Corporativo", type: "Text" },
  { id: "advertising_stand", label: "Stand publicitario", type: "Text" },
]);
/** Texto predeterminado precargado en «Observaciones (opcional)» al crear una cotización; el administrador puede editarlo o borrarlo. */
export const DEFAULT_QUOTE_NOTES = "Esta cotización no incluye el costo de materiales y equipos, la mano de obra de ejecución ni la supervisión de obra.";
export const EMPTY_QUOTE_DRAFT = Object.freeze({
  areaUnit: "m²",
  client: null,
  constructionArea: "",
  coordinates: "",
  formattedAddress: null,
  lines: [],
  location: "",
  notes: DEFAULT_QUOTE_NOTES,
  project: null,
  projectType: "",
  providerPlaceId: null,
});

// Proyecto del borrador: uno existente elegido en las sugerencias o, solo en el alta, el nombre de
// uno nuevo que el backend crea como Draft al guardar la cotización.
export const PROJECT_KIND = Object.freeze({ EXISTING: "existing", NEW: "new" });
export const PROJECT_SOURCE = QUOTE_PROJECT_KIND;

// Cliente del borrador: uno existente (opción del selector, con id) o, solo en el alta, el nombre
// de uno nuevo (`{kind: "new", name, acknowledged}`) cuya ficha y cuenta pendiente crea el backend
// al guardar. `acknowledged` guarda las coincidencias que el administrador confirmó como otras personas.
export const CLIENT_KIND = Object.freeze({ NEW: "new" });
export const NO_ACKNOWLEDGED_MATCHES = Object.freeze({ clientIds: [], userIds: [] });

/**
 * Indica si el cliente del borrador es uno nuevo (escrito, todavía sin registrar).
 *
 * @param {Object|null} client - Cliente del borrador.
 * @returns {boolean} true si se creará al guardar.
 */
export function isNewClient(client) {
  return client?.kind === CLIENT_KIND.NEW;
}

/**
 * Coincidencias que el administrador aún no confirmó como personas distintas.
 *
 * @param {Array<{kind: "client"|"user", id: number}>} matches - Coincidencias de la API.
 * @param {{clientIds: Array<number>, userIds: Array<number>}} [acknowledged] - Confirmadas.
 * @returns {Array<Object>} Coincidencias pendientes de decisión.
 */
export function pendingClientMatches(matches, acknowledged = NO_ACKNOWLEDGED_MATCHES) {
  return (matches || []).filter((match) => !(match.kind === "client" ? acknowledged.clientIds : acknowledged.userIds).includes(match.id));
}

/**
 * Confirma que todas las coincidencias mostradas son personas distintas del cliente nuevo.
 *
 * @param {Array<{kind: "client"|"user", id: number}>} matches - Coincidencias revisadas.
 * @returns {{clientIds: Array<number>, userIds: Array<number>}} Confirmaciones para la API.
 */
export function acknowledgeClientMatches(matches) {
  return {
    clientIds: matches.filter((match) => match.kind === "client").map((match) => match.id),
    userIds: matches.filter((match) => match.kind === "user").map((match) => match.id),
  };
}

/**
 * Busca entre las sugerencias del cliente un proyecto con exactamente el nombre escrito, con la
 * misma clave que la unicidad de PostgreSQL (sin distinguir mayúsculas, con tildes y espacios
 * normalizados). Una coincidencia se pide seleccionar: nunca se crea otro ni se vincula en silencio.
 *
 * @param {Array<{id: number, name: string}>} options - Proyectos sugeridos del cliente.
 * @param {string} name - Nombre escrito.
 * @returns {{id: number, name: string}|null} Proyecto coincidente o null.
 */
export function findExactProjectMatch(options, name) {
  const key = projectNameKey(name);
  return key ? options.find((option) => projectNameKey(option.name) === key) ?? null : null;
}

/**
 * Explica que el nombre escrito ya pertenece a un proyecto del cliente y debe seleccionarse.
 *
 * @param {{name: string}} project - Proyecto existente coincidente.
 * @returns {string} Mensaje para el campo.
 */
export function describeExistingProjectMatch(project) {
  return project.kind === PROJECT_SOURCE.REQUEST
    ? `Ya existe la solicitud «${project.name}» para este cliente. Selecciónala en las sugerencias.`
    : `Ya existe el proyecto «${project.name}» para este cliente. Selecciónalo en las sugerencias.`;
}

/**
 * Quita los ceros decimales sobrantes de un decimal de la API para editarlo (`200.000` → `200`,
 * `12.50` → `12.5`). Un valor no decimal se devuelve tal cual.
 *
 * @param {string|null|undefined} value - Decimal como texto.
 * @returns {string} Valor editable.
 */
export function toEditableDecimal(value) {
  const text = String(value ?? "");
  if (!/^\d+(\.\d+)?$/.test(text)) return text;
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/**
 * Crea un concepto a partir de un servicio activo del tabulador. La cantidad empieza en 1 y el
 * administrador la ajusta; la tarifa aplicada empieza en la tarifa de referencia.
 *
 * @param {Object} service - Servicio de `GET /admin/services`.
 * @returns {Object} Concepto del borrador.
 */
export function createLineFromService(service) {
  return {
    key: `service-${service.id}`,
    quantity: "1",
    referenceRate: service.referenceRate,
    serviceCode: service.code,
    serviceDescription: service.description ?? null,
    serviceId: service.id,
    serviceName: service.name,
    serviceScopeAndDeliverables: service.scopeAndDeliverables ?? null,
    unitAllowsDecimals: service.measurementUnit?.allowsDecimals !== false,
    unitLabel: service.unitLabel,
    unitRate: toEditableDecimal(service.referenceRate),
  };
}

/**
 * Añade al final los servicios elegidos que todavía no están incluidos: cada servicio aparece
 * una sola vez por cotización, igual que exige el backend.
 *
 * @param {Array<Object>} lines - Conceptos actuales.
 * @param {Array<Object>} services - Servicios elegidos en el selector.
 * @returns {Array<Object>} Conceptos resultantes.
 */
export function addServicesToLines(lines, services) {
  const included = new Set(lines.map((line) => line.serviceId));
  return [...lines, ...services.filter((service) => !included.has(service.id)).map(createLineFromService)];
}

/**
 * Cambia el servicio de un concepto desde el desplegable de su fila (Figma 5771:367425): toma
 * la unidad, el nombre y la tarifa de referencia del servicio nuevo, conserva la posición y la
 * cantidad escrita, y no admite un servicio que ya está en otra fila (uno por cotización).
 *
 * @param {Array<Object>} lines - Conceptos actuales.
 * @param {string} key - Concepto que cambia.
 * @param {Object} service - Servicio activo elegido.
 * @returns {Array<Object>} Conceptos resultantes (los mismos si el cambio no procede).
 */
export function replaceLineService(lines, key, service) {
  if (lines.some((line) => line.serviceId === service.id)) return lines;
  return lines.map((line) => (line.key === key ? { ...createLineFromService(service), quantity: line.quantity } : line));
}

/**
 * Construye el borrador de edición a partir de una cotización guardada, con los nombres y
 * unidades de la versión de servicio cotizada (lo que muestra el documento).
 *
 * @param {Object} quote - Cotización de `GET /admin/quotes/:id`.
 * @returns {Object} Borrador.
 */
export function draftFromQuote(quote) {
  return {
    areaUnit: quote.project?.areaUnit || "m²",
    client: { id: quote.client.id, name: quote.client.name, profilePhotoUrl: "" },
    constructionArea: quote.project?.constructionArea != null ? String(quote.project.constructionArea) : "",
    coordinates: quote.project?.latitude != null && quote.project?.longitude != null
      ? `${quote.project.latitude}, ${quote.project.longitude}`
      : "",
    formattedAddress: quote.project?.formattedAddress ?? null,
    lines: quote.items.map((item) => ({
      ...(item.custom ? {
        customDescription: item.custom.description ?? null,
        customName: item.custom.name ?? null,
        customScopeAndDeliverables: item.custom.scopeAndDeliverables ?? null,
        customUnitAllowsDecimals: item.custom.unitAllowsDecimals ?? null,
        customUnitLabel: item.custom.unitLabel ?? null,
      } : {}),
      key: `service-${item.service.id}`,
      quantity: toEditableDecimal(item.quantity),
      referenceRate: item.referenceRate,
      serviceCode: item.service.code,
      serviceDescription: item.service.description ?? null,
      serviceId: item.service.id,
      serviceIsActive: item.service.isActive,
      serviceName: item.service.name,
      serviceScopeAndDeliverables: item.service.scopeAndDeliverables ?? null,
      unitAllowsDecimals: item.unit.allowsDecimals,
      unitLabel: item.unit.label,
      unitRate: toEditableDecimal(item.unitRate),
    })),
    location: quote.project?.location ?? "",
    notes: quote.notes ?? "",
    project: {
      id: quote.project.id,
      kind: PROJECT_KIND.EXISTING,
      name: quote.project.name,
      source: quote.project.kind ?? PROJECT_SOURCE.PROJECT,
      status: quote.project.status ?? null,
    },
    projectType: quote.project?.projectType ?? "",
    providerPlaceId: quote.project?.providerPlaceId ?? null,
  };
}

/**
 * Borrador de una cotización nueva para un proyecto existente: su cliente, el propio proyecto y
 * las observaciones predeterminadas, sin conceptos. Usa solo los datos que devuelve
 * `GET /projects/:id`; el backend vuelve a validar cliente y proyecto al guardar.
 *
 * @param {{id: number, name: string, client?: {id: number, name: string}}} project - Proyecto leído.
 * @returns {Object|null} Borrador, o null si el proyecto no identifica a su cliente.
 */
export function draftFromProject(project) {
  if (project?.id == null || project.client?.id == null) return null;
  return {
    ...EMPTY_QUOTE_DRAFT,
    client: { id: project.client.id, name: project.client.name || "", profilePhotoUrl: "" },
    lines: [],
    project: { id: project.id, kind: PROJECT_KIND.EXISTING, name: project.name, source: PROJECT_SOURCE.PROJECT, status: project.status ?? null },
    projectType: project.projectType ?? "",
  };
}

/**
 * Borrador de una cotización nueva para una solicitud abierta: su cliente, la propia solicitud y
 * las observaciones predeterminadas, sin conceptos. Usa solo los datos que devuelve
 * `GET /admin/project-requests/:id`; el backend vuelve a validar cliente y solicitud al guardar.
 *
 * @param {{id: number, projectName: string, clientId?: number, clientName?: string|null}} request - Solicitud leída.
 * @returns {Object|null} Borrador, o null si la solicitud no identifica a su cliente.
 */
export function draftFromProjectRequest(request) {
  if (request?.id == null || request.clientId == null) return null;
  return {
    ...EMPTY_QUOTE_DRAFT,
    client: { id: request.clientId, name: request.clientName || "", profilePhotoUrl: "" },
    lines: [],
    project: {
      id: request.id,
      kind: PROJECT_KIND.EXISTING,
      name: request.projectName || "",
      source: PROJECT_SOURCE.REQUEST,
      status: "request",
    },
    projectType: request.projectType ?? "",
  };
}

/**
 * Normaliza un decimal escrito para enviarlo a la API (coma decimal a punto, sin espacios). Un
 * valor inválido se envía tal cual: el servidor responde con el error en su campo.
 *
 * @param {string} value - Valor escrito.
 * @param {{scale: number, maxIntegerDigits: number}} format - Precisión.
 * @returns {string} Texto decimal.
 */
function toPayloadDecimal(value, format) {
  const parsed = parseDecimalInput(value, format);
  return parsed.error ? String(value ?? "").trim() : parsed.normalized;
}

/**
 * Traduce el borrador al cuerpo de `POST/PATCH /admin/quotes`: id del cliente o, solo en el alta,
 * `newClient` con el nombre normalizado y las coincidencias confirmadas; id del proyecto existente,
 * id de la solicitud abierta o nombre del proyecto nuevo (`newProjectName`), observaciones y conceptos.
 *
 * @param {Object} draft - Borrador.
 * @returns {{clientId?: number|null, newClient?: Object, projectId?: number|null, projectRequestId?: number|null, newProjectName?: string,
 *   notes: string|null, items: Array<Object>}} Cuerpo.
 */
export function toQuotePayload(draft) {
  const project = draft.project?.kind === PROJECT_KIND.NEW
    ? { newProjectName: normalizeProjectName(draft.project.name) }
    : draft.project?.source === PROJECT_SOURCE.REQUEST
      ? { projectRequestId: draft.project?.id ?? null }
      : { projectId: draft.project?.id ?? null };
  const acknowledged = draft.client?.acknowledged ?? NO_ACKNOWLEDGED_MATCHES;
  const client = isNewClient(draft.client)
    ? { newClient: { acknowledgedClientIds: acknowledged.clientIds, acknowledgedUserIds: acknowledged.userIds, name: normalizeClientName(draft.client.name) } }
    : { clientId: draft.client?.id ?? null };
  const rawArea = String(draft.constructionArea ?? "").trim().replace(",", ".");
  const parsedArea = rawArea ? Number(rawArea) : null;
  const locationText = String(draft.location ?? "").trim();
  const parsedCoords = parseCoordinates(String(draft.coordinates ?? ""));
  const hasCoordinates = Boolean(parsedCoords && parsedCoords.latitude !== null && parsedCoords.longitude !== null);

  return {
    ...client,
    items: draft.lines.map((line) => ({
      ...(line.customName !== undefined ? { customName: line.customName } : {}),
      ...(line.customDescription !== undefined ? { customDescription: line.customDescription } : {}),
      ...(line.customScopeAndDeliverables !== undefined ? { customScopeAndDeliverables: line.customScopeAndDeliverables } : {}),
      ...(line.customUnitLabel !== undefined ? { customUnitLabel: line.customUnitLabel } : {}),
      ...(line.customUnitAllowsDecimals !== undefined ? { customUnitAllowsDecimals: line.customUnitAllowsDecimals } : {}),
      quantity: toPayloadDecimal(line.quantity, QUOTE_INPUT_FORMATS.quantity),
      serviceId: line.serviceId,
      unitRate: toPayloadDecimal(line.unitRate, QUOTE_INPUT_FORMATS.unitRate),
    })),
    notes: draft.notes.trim() || null,
    ...project,
    ...(draft.projectType ? { projectType: draft.projectType } : {}),
    ...(rawArea && Number.isFinite(parsedArea) ? { areaUnit: draft.areaUnit || "m²", constructionArea: parsedArea } : {}),
    ...(locationText ? { location: locationText } : {}),
    ...(draft.formattedAddress ? { formattedAddress: draft.formattedAddress } : {}),
    ...(draft.providerPlaceId ? { providerPlaceId: draft.providerPlaceId } : {}),
    ...(hasCoordinates ? { latitude: parsedCoords.latitude, longitude: parsedCoords.longitude } : {}),
  };
}

/**
 * Valida el borrador antes de enviarlo con las mismas reglas que el backend, para señalar los
 * campos sin una petición. Devuelve los errores por ruta (`clientId`, `newClient.name`,
 * `newProjectName`, `items.0.quantity`...). Un proyecto nuevo con el nombre exacto de uno existente se rechaza para
 * que se seleccione el existente.
 *
 * @param {Object} draft - Borrador.
 * @param {{lines: Array<{errors: Object}>}} preview - Resultado de calculateQuotePreview.
 * @param {{existingProjectMatch?: {name: string}|null}} [context] - Coincidencia exacta del nombre nuevo.
 * @returns {Record<string, string>} Errores; vacío si es válido.
 */
export function validateQuoteDraft(draft, preview, { existingProjectMatch = null } = {}) {
  const fields = {};
  if (!draft.client) fields.clientId = "Selecciona el cliente de la cotización.";
  else if (isNewClient(draft.client)) {
    const clientError = describeClientNameError(draft.client.name);
    if (clientError) fields["newClient.name"] = clientError;
  }
  if (!draft.project) {
    fields.projectId = draft.client ? "Selecciona o escribe el proyecto del cliente." : "Selecciona primero el cliente.";
  } else if (draft.project.kind === PROJECT_KIND.NEW) {
    const nameError = describeProjectNameError(draft.project.name)
      || (existingProjectMatch ? describeExistingProjectMatch(existingProjectMatch) : null);
    if (nameError) fields.newProjectName = nameError;
  }
  if (draft.lines.length === 0) fields.items = "Añade al menos un servicio a la cotización.";
  if (draft.notes.trim().length > QUOTE_NOTES_MAX_LENGTH) fields.notes = `Admite como máximo ${QUOTE_NOTES_MAX_LENGTH} caracteres.`;
  if (String(draft.coordinates ?? "").trim() && !parseCoordinates(String(draft.coordinates))) {
    fields.coordinates = "Escribe latitud y longitud decimales, separadas por una coma (hasta 7 decimales).";
  }
  preview.lines.forEach((line, index) => {
    for (const [field, message] of Object.entries(line.errors)) fields[`items.${index}.${field === "subtotal" ? "quantity" : field}`] = message;
  });
  return fields;
}

/**
 * Lleva los errores de la API a las rutas del formulario: Zod los envía con prefijo (`body.notes`)
 * y el servicio sin él (`clientId`, `items.0.serviceId`).
 *
 * @param {Record<string, string>|null|undefined} fields - `fields` de la respuesta 400.
 * @returns {Record<string, string>} Errores por ruta del formulario.
 */
export function normalizeServerFields(fields) {
  return Object.fromEntries(Object.entries(fields || {}).map(([path, message]) => [path.replace(/^body\./, ""), message]));
}

/**
 * Indica si el borrador cambió respecto al contenido inicial, para pedir confirmación antes de
 * descartarlo. Compara el cuerpo que se enviaría, no la presentación.
 *
 * @param {Object} initial - Borrador inicial.
 * @param {Object} draft - Borrador actual.
 * @returns {boolean} true si hay cambios sin guardar.
 */
export function isQuoteDraftDirty(initial, draft) {
  return JSON.stringify(toQuotePayload(initial)) !== JSON.stringify(toQuotePayload(draft));
}
