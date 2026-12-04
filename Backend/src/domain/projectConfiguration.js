import { PROJECT_STATUS } from "./projectStatus.js";

// Estados de fase admitidos por el formulario (Figma «Seguimiento»). Comparten el enum
// project_status, pero una fase nunca es draft (chk_project_stages_status_not_draft).
export const PROJECT_STAGE_STATUSES = Object.freeze([
  PROJECT_STATUS.PENDING,
  PROJECT_STATUS.IN_PROCESS,
  PROJECT_STATUS.FINISHED,
]);

export const DEFAULT_IN_PROCESS_STAGE_PROGRESS = 50;
export const STAGE_PROGRESS_ERROR = "Ingresa un porcentaje entero entre 0 y 100.";

export const PROJECT_CONFIGURATION_LIMITS = Object.freeze({
  maxAssignees: 20,
  maxMilestones: 50,
  maxStages: 500,
  maxWarranties: 50,
  textMax: 4000,
});

/**
 * Mapeo explícito solicitud → proyecto que se aplica al aprobar. Solo copia datos equivalentes:
 * nombre, cliente, tipo, descripción, ubicación (texto, dirección formateada, coordenadas y lugar
 * del proveedor) y existencia de planos. No traslada como datos definitivos lo que no lo es:
 * rango de inversión (no es presupuesto), tamaño aproximado (no es un área exacta), plazo esperado
 * (no confirma la fecha de inicio) ni los arquitectos que revisaron la solicitud (no son
 * automáticamente responsables operativos). Esos valores se ofrecen como referencia en la
 * configuración (`buildRequestReference`) y el administrador decide.
 *
 * @param {object} request - Fila de public.project_requests.
 * @returns {object} Columnas del proyecto draft derivadas de la solicitud.
 */
export function mapRequestToDraftProject(request) {
  return {
    clientId: request.client_id,
    description: request.description ?? null,
    formattedAddress: request.formatted_address ?? null,
    hasPlans: request.has_plans ?? null,
    latitude: request.location_latitude ?? null,
    location: request.location ?? null,
    longitude: request.location_longitude ?? null,
    name: request.project_name,
    projectType: request.project_type ?? null,
    providerPlaceId: request.provider_place_id ?? null,
  };
}

/**
 * Datos de la solicitud de origen que la configuración muestra como referencia, sin copiarlos a
 * campos definitivos del proyecto. Los responsables de la revisión se sugieren para precargar el
 * campo «Responsables»; solo se guardan si el administrador guarda la sección.
 *
 * @param {object|null} request - Solicitud de origen con sus responsables.
 * @returns {object|null} Referencia de la solicitud o null si el borrador no proviene de una.
 */
export function buildRequestReference(request) {
  if (!request) return null;
  return {
    capitalAvailability: request.capital_availability ?? null,
    expectedStartTime: request.expected_start_time ?? null,
    firstContactAt: request.first_contact_at ?? null,
    id: Number(request.id),
    investmentRange: request.investment_range ?? null,
    projectSize: request.project_size ?? null,
    suggestedAssigneeIds: Array.isArray(request.assignee_ids) ? request.assignee_ids.map(Number) : [],
  };
}

/**
 * Comprueba que un avance manual se pueda guardar como porcentaje entero de una fase.
 * Un valor ausente se trata por separado como una estimación automática.
 *
 * @param {unknown} value - Porcentaje manual de la fase.
 * @returns {boolean} Si es un entero entre 0 y 100.
 */
export function isProjectStageProgress(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100;
}

/**
 * Promedia el avance de las fases vigentes con el mismo peso para cada una.
 * Estima al 50 % una fase en proceso sin avance manual y reserva el 100 % para todas finalizadas.
 *
 * @param {Array<{status: string, progress?: number|null}>} stages - Fases vigentes del proyecto.
 * @returns {number} Progreso entero de 0 a 100.
 */
export function computeProgressFromStages(stages) {
  const list = Array.isArray(stages) ? stages : [];
  if (!list.length) return 0;
  if (areProjectStagesFinished(list)) return 100;
  let total = 0;
  for (const stage of list) {
    if (stage.status === PROJECT_STATUS.FINISHED) total += 100;
    if (stage.status === PROJECT_STATUS.IN_PROCESS) {
      total += isProjectStageProgress(stage.progress) ? stage.progress : DEFAULT_IN_PROCESS_STAGE_PROGRESS;
    }
  }
  return total === 0 ? 0 : Math.max(1, Math.min(99, Math.round(total / list.length)));
}

/**
 * Determina si todas las fases vigentes han terminado, sin confundir un proyecto
 * sin fases con uno completado. Este indicador es independiente del cierre
 * administrativo del proyecto y no modifica el estado del flujo comercial.
 *
 * @param {Array<{status: string}>} stages - Fases vigentes del proyecto.
 * @returns {boolean} true únicamente si existe al menos una fase y todas terminaron.
 */
export function areProjectStagesFinished(stages) {
  return Array.isArray(stages)
    && stages.length > 0
    && stages.every((stage) => stage.status === PROJECT_STATUS.FINISHED);
}

/**
 * Indica si un texto tiene contenido además de espacios. Un borrador guarda los textos vacíos como
 * null, pero la regla se aplica igual a valores recibidos del formulario.
 *
 * @param {unknown} value - Valor a comprobar.
 * @returns {boolean} true si es un texto no vacío.
 */
function hasText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Indica si un área está informada y es mayor que cero; null o cero cuentan como pendientes.
 * Acepta números o textos numéricos de PostgreSQL.
 *
 * @param {unknown} value - Área a comprobar.
 * @returns {boolean} true si es positiva.
 */
function isPositive(value) {
  return value !== null && value !== undefined && Number(value) > 0;
}

/**
 * Requisitos para confirmar «Finalizar configuración» (draft → pending), los campos marcados como
 * obligatorios en Figma: nombre, cliente, al menos un responsable, tipo, área general, área de
 * construcción, ubicación, zonificación y al menos una fase con nombre, estado y fechas. Garantías,
 * hitos, coordenadas y los demás textos son opcionales. Incluye las incoherencias de seguimiento.
 *
 * @param {object} configuration - Configuración actual del borrador.
 * @returns {string[]} Códigos de los requisitos que faltan (vacío si está completo).
 */
export function findMissingConfigurationRequirements(configuration) {
  const missing = [];
  if (!hasText(configuration.name)) missing.push("name");
  if (!configuration.clientId) missing.push("clientId");
  if (!configuration.assigneeIds?.length) missing.push("assigneeIds");
  if (!configuration.projectType) missing.push("projectType");
  if (!isPositive(configuration.generalArea)) missing.push("generalArea");
  if (!isPositive(configuration.constructionArea)) missing.push("constructionArea");
  if (!hasText(configuration.location) || configuration.location.trim().length < 5) missing.push("location");
  if (!hasText(configuration.zoning)) missing.push("zoning");
  const stages = configuration.stages || [];
  if (!stages.length) missing.push("stages");
  else if (stages.some((stage) => !hasText(stage.name) || !stage.status || !stage.startDate || !stage.endDate)) {
    missing.push("stages.incomplete");
  }
  return [...missing, ...Object.keys(findTrackingDateErrors(configuration))];
}

/**
 * Comprueba una fecha civil real del calendario gregoriano, entre los años 0001 y 9999.
 * Trabaja con sus componentes numéricos para evitar normalizaciones y zonas horarias de Date.
 *
 * @param {unknown} value - Fecha con formato AAAA-MM-DD.
 * @returns {boolean} true si el día existe en el calendario.
 */
export function isConfigurationDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth[month - 1];
}

/**
 * Revisa las fechas informadas de seguimiento y la entrega respecto al inicio más temprano.
 * Permite borradores incompletos y devuelve errores de campo reutilizables al guardar y finalizar.
 *
 * @param {object} configuration - Seguimiento recibido o leído de PostgreSQL bajo bloqueo.
 * @param {string|null} [configuration.estimatedDeliveryDate] - Entrega opcional.
 * @param {object[]} [configuration.stages] - Fases vigentes con fechas opcionales.
 * @param {object[]} [configuration.milestones] - Hitos con fecha.
 * @returns {Record<string, string>} Campos incoherentes y sus mensajes públicos.
 */
export function findTrackingDateErrors({ estimatedDeliveryDate, stages = [], milestones = [] }) {
  const errors = {};
  if (estimatedDeliveryDate != null && !isConfigurationDate(estimatedDeliveryDate)) {
    errors.estimatedDeliveryDate = "Usa una fecha válida (AAAA-MM-DD).";
  }
  for (const [index, stage] of stages.entries()) {
    for (const field of ["startDate", "endDate"]) {
      if (stage[field] != null && !isConfigurationDate(stage[field])) {
        errors[`stages.${index}.${field}`] = "Usa una fecha válida (AAAA-MM-DD).";
      }
    }
    if (isConfigurationDate(stage.startDate) && isConfigurationDate(stage.endDate) && stage.endDate < stage.startDate) {
      errors[`stages.${index}.endDate`] = "La fecha final no puede ser anterior a la inicial.";
    }
  }
  for (const [index, milestone] of milestones.entries()) {
    if (!isConfigurationDate(milestone.dueDate)) {
      errors[`milestones.${index}.dueDate`] = "Usa una fecha válida (AAAA-MM-DD).";
    }
  }
  const startDate = earliestStageStartDate(stages.filter((stage) => isConfigurationDate(stage.startDate)));
  if (isConfigurationDate(estimatedDeliveryDate) && startDate && estimatedDeliveryDate < startDate) {
    errors["estimatedDeliveryDate.beforeStart"] = "La entrega estimada no puede ser anterior al inicio de la primera fase.";
  }
  return errors;
}

/**
 * Fecha de inicio que adopta el proyecto al finalizar la configuración: el inicio más temprano de
 * sus fases. PostgreSQL exige start_date fuera de draft; no se inventa una fecha si no hay fases
 * (la finalización ya las exige).
 *
 * @param {Array<{startDate: string|null}>} stages - Fases del borrador.
 * @returns {string|null} Fecha ISO (YYYY-MM-DD) o null.
 */
export function earliestStageStartDate(stages) {
  const dates = (stages || []).map((stage) => stage.startDate).filter(Boolean).sort();
  return dates[0] || null;
}
