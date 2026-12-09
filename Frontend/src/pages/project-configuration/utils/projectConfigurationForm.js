import { describeProjectNameError, normalizeProjectName } from "../../../../../Backend/src/domain/projectName.js";
import { computeProgressFromStages, isProjectStageProgress, PROJECT_CONFIGURATION_LIMITS, STAGE_PROGRESS_ERROR } from "../../../../../Backend/src/domain/projectConfiguration.js";
import { PROJECT_STATUS } from "../../../../../Backend/src/domain/projectStatus.js";
import { fromDayKey } from "../../../components/ui/DateRangePicker/dateRangeCalendar.js";

// Pasos del formulario «Nuevo Proyecto» (Figma 3727:618978), en el orden del diseño.
export const CONFIGURATION_STEPS = Object.freeze([
  { id: "general", label: "Información general" },
  { id: "tracking", label: "Seguimiento" },
  { id: "files", label: "Gestión de archivos" },
  { id: "warranties", label: "Garantías" },
]);

// Tipos que admite un proyecto nuevo (el histórico «stands_exhibitions» no se ofrece).
export const PROJECT_TYPE_ITEMS = Object.freeze([
  { id: "residential", label: "Residencial", type: "Text" },
  { id: "commercial", label: "Comercial", type: "Text" },
  { id: "corporate", label: "Corporativo", type: "Text" },
  { id: "advertising_stand", label: "Stand publicitario", type: "Text" },
]);

// Solo unidades métricas de superficie del catálogo base de Servicios.
// El contrato de proyectos persiste áreas numéricas en metros cuadrados (m²).
export const PROJECT_AREA_UNITS = Object.freeze([
  { id: "square_meter", label: "m²", description: "Metro cuadrado", factor: 1 },
  { id: "square_centimeter", label: "cm²", description: "Centímetro cuadrado", factor: 0.0001 },
  { id: "hectare", label: "ha", description: "Hectárea", factor: 10000 },
  { id: "square_kilometer", label: "km²", description: "Kilómetro cuadrado", factor: 1000000 },
]);

/** Convierte a m² sin perder precisión respecto a NUMERIC(..., 2) del proyecto. */
export function parseProjectArea(value, unitCode = "square_meter") {
  const text = String(value ?? "").trim().replace(",", ".");
  if (!text) return null;
  const unit = PROJECT_AREA_UNITS.find((item) => item.id === unitCode);
  if (!unit || !/^\d+(?:\.\d{1,8})?$/.test(text)) return Number.NaN;
  const squareMeters = Number(text) * unit.factor;
  const rounded = Math.round(squareMeters * 100) / 100;
  if (!Number.isFinite(squareMeters) || Math.abs(squareMeters - rounded) > 1e-7) return Number.NaN;
  return rounded;
}

/** Cambia la unidad visible manteniendo la superficie representada. */
export function convertProjectAreaDisplay(value, from, to) {
  const text = String(value ?? "");
  if (!text.trim()) return text;
  const meters = parseProjectArea(text, from);
  const target = PROJECT_AREA_UNITS.find((unit) => unit.id === to);
  if (!Number.isFinite(meters) || !target) return text;
  return (meters / target.factor).toFixed(8).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

export const STAGE_STATUS_ITEMS = Object.freeze([
  { id: "pending", label: "Pendiente", type: "Text" },
  { id: "in_process", label: "En proceso", type: "Text" },
  { id: "finished", label: "Finalizado", type: "Text" },
]);

/** Adapta un error de la API al contrato accesible de los inputs compartidos. */
export function configurationFieldProps(label, error) {
  return {
    label, hintText: error, required: false, showLabelInfo: false, showLeftIcon: false,
    showRightIcon: false, showHint: Boolean(error), state: error ? "Error" : "Default",
    className: "w-full max-w-none",
  };
}

// Requisito pendiente devuelto por la API → paso que lo resuelve y mensaje visible.
const REQUIREMENT_STEPS = Object.freeze({
  assigneeIds: "general",
  clientId: "general",
  constructionArea: "general",
  estimatedDeliveryDate: "tracking",
  "estimatedDeliveryDate.beforeStart": "tracking",
  generalArea: "general",
  location: "general",
  name: "general",
  projectType: "general",
  stages: "tracking",
  "stages.incomplete": "tracking",
  zoning: "general",
});

/**
 * Valores editables de «Información general» a partir de la configuración de la API. Los números
 * se muestran como texto para no inventar ceros en campos vacíos.
 *
 * @param {Object|null} configuration - Configuración de la API (null en modo creación).
 * @returns {Object} Estado del formulario.
 */
export function toGeneralForm(configuration) {
  const text = (value) => (value === null || value === undefined ? "" : String(value));
  return {
    assignees: configuration?.assignees || [],
    clientId: configuration?.clientId ?? null,
    clientName: configuration?.client?.name || "",
    conditions: text(configuration?.conditions),
    constructionArea: text(configuration?.constructionArea),
    constructionAreaUnit: "square_meter",
    equipment: text(configuration?.equipment),
    formattedAddress: configuration?.formattedAddress ?? null,
    generalArea: text(configuration?.generalArea),
    generalAreaUnit: "square_meter",
    coordinates: configuration?.latitude != null && configuration?.longitude != null
      ? `${configuration.latitude}, ${configuration.longitude}` : "",
    location: text(configuration?.location),
    name: text(configuration?.name),
    procedures: text(configuration?.procedures),
    projectType: configuration?.projectType || null,
    providerPlaceId: configuration?.providerPlaceId ?? null,
    zoning: text(configuration?.zoning),
  };
}

/**
 * Convierte un área escrita (admite coma decimal) en número positivo o null si está vacía.
 *
 * @param {string} value - Texto del campo.
 * @returns {number|null} Área o null.
 */
export function parseArea(value) {
  const normalized = String(value ?? "").trim().replace(",", ".");
  if (!normalized) return null;
  return /^\d+(?:\.\d{1,2})?$/.test(normalized) ? Number(normalized) : Number.NaN;
}

/** Lee el par decimal en el mismo orden que devuelve la búsqueda de dirección. */
export function parseCoordinates(value) {
  if (!value.trim()) return { latitude: null, longitude: null };
  const parts = value.trim().match(/^(-?\d+(?:\.\d{1,7})?)\s*,\s*(-?\d+(?:\.\d{1,7})?)$/);
  if (!parts || Math.abs(Number(parts[1])) > 90 || Math.abs(Number(parts[2])) > 180) return null;
  return { latitude: Number(parts[1]), longitude: Number(parts[2]) };
}

/**
 * Valida los datos del borrador y, al avanzar, exige los campos señalados con asterisco.
 * La creación/guardado de borradores mantiene su contrato flexible: nombre y cliente
 * son necesarios para identificar el proyecto; los demás se exigen al continuar.
 *
 * @param {Object} form Datos de Información general.
 * @param {{ requireCompletion?: boolean }} [options] Exige los campos marcados con *.
 * @returns {Record<string, string>} Errores por campo.
 */
export function validateGeneralForm(form, { requireCompletion = false } = {}) {
  const errors = {};
  const nameError = describeProjectNameError(form.name);
  if (nameError) errors.name = nameError;
  if (!form.clientId) errors.clientId = "Selecciona un cliente existente.";
  if (form.assignees.length > 20) errors.assigneeIds = "Selecciona hasta 20 responsables.";
  else if (requireCompletion && !form.assignees.length) errors.assigneeIds = "Asigna al menos un responsable.";
  if (requireCompletion && !form.projectType) errors.projectType = "Selecciona el tipo de proyecto.";
  for (const key of ["generalArea", "constructionArea"]) {
    const value = parseProjectArea(form[key], form[`${key}Unit`]);
    if (requireCompletion && value === null) {
      errors[key] = key === "generalArea" ? "Indica el área general." : "Indica el área de construcción.";
    } else if (value !== null && !(value > 0 && value <= 99999999.99)) {
      errors[key] = "Ingresa una superficie positiva cuya conversión a m² tenga como máximo dos decimales (máximo 99.999.999,99 m²).";
    }
  }
  if (!parseCoordinates(form.coordinates)) errors.coordinates = "Escribe latitud y longitud decimales, separadas por una coma (hasta 7 decimales).";
  if (requireCompletion && String(form.location ?? "").trim().length < 5) {
    errors.location = "Indica una ubicación de al menos 5 caracteres.";
  }
  if (requireCompletion && !String(form.zoning ?? "").trim()) errors.zoning = "Describe la zonificación.";
  return errors;
}

/**
 * Cuerpo de `PUT …/configuration/general`. Los textos vacíos viajan como null para que un
 * borrador se guarde incompleto; la API exige los obligatorios solo al finalizar.
 *
 * @param {Object} form - Estado de «Información general».
 * @returns {Object} Payload de la API.
 */
export function toGeneralPayload(form) {
  const optional = (value) => (String(value ?? "").trim() ? String(value).trim() : null);
  return {
    assigneeIds: form.assignees.map((assignee) => Number(assignee.id)),
    conditions: optional(form.conditions),
    constructionArea: parseProjectArea(form.constructionArea, form.constructionAreaUnit),
    equipment: optional(form.equipment),
    formattedAddress: form.formattedAddress ?? null,
    generalArea: parseProjectArea(form.generalArea, form.generalAreaUnit),
    ...parseCoordinates(form.coordinates),
    location: optional(form.location),
    name: normalizeProjectName(form.name),
    procedures: optional(form.procedures),
    projectType: form.projectType || null,
    providerPlaceId: form.providerPlaceId ?? null,
    zoning: optional(form.zoning),
  };
}

/**
 * Actualiza una propiedad de una fila concreta dentro de una lista de seguimiento o garantías.
 *
 * @param {Object[]} rows - Lista actual de filas.
 * @param {number} index - Índice de la fila a modificar.
 * @param {string} key - Clave de la propiedad.
 * @param {unknown} value - Nuevo valor.
 * @returns {Object[]} Nueva lista con la fila actualizada.
 */
export function updateScheduleRow(rows, index, key, value) {
  return rows.map((row, current) => (current === index ? { ...row, [key]: value } : row));
}

/**
 * Valores editables de «Seguimiento». Cada fila conserva una clave local estable para React.
 *
 * @param {Object|null} configuration - Configuración de la API.
 * @returns {{estimatedDeliveryDate: string|null, stages: Object[], milestones: Object[]}} Estado.
 */
export function toTrackingForm(configuration) {
  return {
    estimatedDeliveryDate: configuration?.estimatedDeliveryDate ?? null,
    milestones: (configuration?.milestones || []).map((milestone) => ({
      dueDate: milestone.dueDate,
      id: milestone.id,
      key: `m-${milestone.id}`,
      stageId: milestone.stageId ?? null,
      title: milestone.title,
    })),
    stages: (configuration?.stages || []).map((stage) => ({
      endDate: stage.endDate,
      id: stage.id,
      key: `s-${stage.id}`,
      name: stage.name,
      progress: stage.progress ?? "",
      startDate: stage.startDate,
      status: stage.status,
    })),
  };
}

/** Convierte el campo del formulario a porcentaje manual o a null si se dejó vacío. */
function parseStageProgress(value) {
  return value == null || value === "" ? null : Number(value);
}

/**
 * Cuerpo de `PUT …/configuration/tracking`. Omite las filas totalmente vacías (añadidas y sin
 * completar) para no enviar fases o hitos fantasma.
 *
 * @param {Object} form - Estado de «Seguimiento».
 * @returns {Object} Payload de la API.
 */
export function toTrackingPayload(form) {
  return {
    estimatedDeliveryDate: form.estimatedDeliveryDate || null,
    milestones: form.milestones
      .filter((milestone) => milestone.title.trim() || milestone.dueDate)
      .map((milestone) => ({
        ...(Number.isInteger(Number(milestone.id)) && Number(milestone.id) > 0 ? { id: Number(milestone.id) } : {}),
        dueDate: milestone.dueDate,
        title: milestone.title.trim(),
      })),
    stages: form.stages
      .filter((stage) => stage.name.trim() || stage.startDate || stage.endDate
        || (stage.status === PROJECT_STATUS.IN_PROCESS && parseStageProgress(stage.progress) !== null))
      .map((stage) => ({
        ...(Number.isInteger(Number(stage.id)) && Number(stage.id) > 0 ? { id: Number(stage.id) } : {}),
        ...(!stage.id && stage.clientKey ? { clientKey: stage.clientKey } : {}),
        endDate: stage.endDate || null,
        name: stage.name.trim(),
        ...(stage.status === PROJECT_STATUS.IN_PROCESS ? { progress: parseStageProgress(stage.progress) } : {}),
        startDate: stage.startDate || null,
        status: stage.status,
      })),
  };
}

/**
 * Valida el paso Seguimiento antes de avanzar. La API permite guardar borradores incompletos,
 * pero el botón «Guardar y continuar» exige completar los campos marcados con asterisco.
 * Todas las fechas son días civiles YYYY-MM-DD, no instantes sujetos a husos horarios.
 *
 * @param {Object} form - Etapa Seguimiento.
 * @returns {Record<string,string>} Errores por campo y colección.
 */
export function validateTrackingForm(form) {
  const errors = {};
  const stages = form?.stages ?? [];
  const milestones = form?.milestones ?? [];
  const isValidDay = (day) => Boolean(fromDayKey(day));
  const estimatedDeliveryDate = form?.estimatedDeliveryDate;
  if (estimatedDeliveryDate && !isValidDay(estimatedDeliveryDate)) {
    errors.estimatedDeliveryDate = "Selecciona una fecha de entrega válida.";
  }
  if (!stages.length) errors.stages = "Agrega al menos una fase al proyecto.";
  if (stages.length > PROJECT_CONFIGURATION_LIMITS.maxStages) {
    errors.stages = `Puedes registrar hasta ${PROJECT_CONFIGURATION_LIMITS.maxStages} fases.`;
  }
  const fingerprints = new Set();
  stages.forEach((stage, index) => {
    const prefix = `stages.${index}`;
    const name = String(stage.name ?? "").trim();
    if (!name) errors[`${prefix}.name`] = "Indica el nombre de la fase.";
    else if (name.length > 150) errors[`${prefix}.name`] = "Máximo 150 caracteres.";
    if (!STAGE_STATUS_ITEMS.some((item) => item.id === stage.status)) {
      errors[`${prefix}.status`] = "Selecciona un estado válido.";
    }
    const progress = parseStageProgress(stage.progress);
    if (stage.status === PROJECT_STATUS.IN_PROCESS && progress !== null && !isProjectStageProgress(progress)) {
      errors[`${prefix}.progress`] = STAGE_PROGRESS_ERROR;
    }
    for (const field of ["startDate", "endDate"]) {
      if (!isValidDay(stage[field])) errors[`${prefix}.${field}`] = "Selecciona una fecha válida.";
    }
    if (isValidDay(stage.startDate) && isValidDay(stage.endDate) && stage.endDate < stage.startDate) {
      errors[`${prefix}.endDate`] = "La fecha final no puede ser anterior al inicio.";
    }
    const fingerprint = JSON.stringify([name.toLocaleLowerCase(),stage.status,stage.startDate,stage.endDate]);
    if (name && fingerprints.has(fingerprint)) errors[`${prefix}.name`] = "Esta fase está repetida.";
    fingerprints.add(fingerprint);
  });
  if (estimatedDeliveryDate && isValidDay(estimatedDeliveryDate)) {
    const starts = stages.map((stage) => stage.startDate).filter(isValidDay);
    if (starts.length && estimatedDeliveryDate < starts.sort()[0]) {
      errors["estimatedDeliveryDate.beforeStart"] = "La entrega no puede ser anterior al inicio de la primera fase.";
    }
  }
  if (milestones.length > PROJECT_CONFIGURATION_LIMITS.maxMilestones) {
    errors.milestones = `Puedes registrar hasta ${PROJECT_CONFIGURATION_LIMITS.maxMilestones} hitos.`;
  }
  milestones.forEach((milestone, index) => {
    const prefix = `milestones.${index}`;
    const title = String(milestone.title ?? "").trim();
    if (!title) errors[`${prefix}.title`] = "Indica el nombre del hito.";
    else if (title.length > 150) errors[`${prefix}.title`] = "Máximo 150 caracteres.";
    if (!isValidDay(milestone.dueDate)) errors[`${prefix}.dueDate`] = "Selecciona una fecha válida.";
  });
  return errors;
}

/**
 * Muestra el promedio de avance de las fases con nombre usando la misma regla que el servidor.
 * Las filas sin nombre todavía no forman parte del plan de trabajo.
 *
 * @param {Array<{name: string, status: string, progress?: string|number}>} stages - Fases del formulario.
 * @returns {number} Progreso 0–100.
 */
export function previewProgress(stages) {
  return computeProgressFromStages((stages || [])
    .filter((stage) => stage.name?.trim())
    .map((stage) => ({ ...stage, progress: parseStageProgress(stage.progress) })));
}

/**
 * Valores editables de «Garantías».
 *
 * @param {Object|null} configuration - Configuración de la API.
 * @returns {Object[]} Garantías con clave local.
 */
export function toWarrantiesForm(configuration) {
  return (configuration?.warranties || []).map((warranty) => ({ ...warranty, key: `w-${warranty.id}` }));
}

/**
 * Cuerpo de `PUT …/configuration/warranties`. Cada garantía agregada se envía completa: la API
 * exige todos sus campos (son opcionales como conjunto, no por campo). Las existentes llevan su `id`
 * (Fase 1.2, B8): la API las actualiza conservándolo, crea las que no lo tienen y retira las omitidas.
 * La clave local (`key`) nunca se envía.
 *
 * @param {Object[]} warranties - Estado de «Garantías».
 * @returns {{warranties: Object[]}} Payload de la API.
 */
export function toWarrantiesPayload(warranties) {
  return {
    warranties: warranties.map((warranty) => ({
      ...(Number.isInteger(Number(warranty.id)) && Number(warranty.id) > 0 ? { id: Number(warranty.id) } : {}),
      code: String(warranty.code ?? "").trim(),
      endDate: warranty.endDate || null,
      model: String(warranty.model ?? "").trim(),
      product: String(warranty.product ?? "").trim(),
      serviceDate: warranty.serviceDate || null,
      startDate: warranty.startDate || null,
    })),
  };
}

/**
 * Agrupa los requisitos pendientes de la API por paso, con su mensaje, para llevar al
 * administrador a la primera sección incompleta al intentar finalizar.
 *
 * @param {Record<string, string>|null} fields - `fields` del 400 de la finalización.
 * @returns {{firstStep: string|null, messages: string[]}} Paso inicial y mensajes.
 */
export function describeMissingRequirements(fields) {
  const entries = Object.entries(fields || {});
  const order = CONFIGURATION_STEPS.map((step) => step.id);
  const steps = entries.map(([code]) => REQUIREMENT_STEPS[code] || (code.startsWith("stages.") ? "tracking" : "general"));
  const firstStep = steps.sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] || null;
  return { firstStep, messages: entries.map(([, message]) => message) };
}

/**
 * Convierte el mapa `fields` de un 400 de guardado en errores por campo del formulario
 * (`body.name` → `name`).
 *
 * @param {Record<string, string>|null} fields - Errores de la API.
 * @returns {Record<string, string>} Errores por campo.
 */
export function toFieldErrors(fields) {
  return Object.fromEntries(Object.entries(fields || {}).map(([key, message]) => {
    const field = key.replace(/^body\.(?:general\.)?/, "");
    return [field === "latitude" || field === "longitude" ? "coordinates" : field, message];
  }));
}
