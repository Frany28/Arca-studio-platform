export const DEFAULT_QUOTE_OBSERVATIONS =
  "Esta cotización no incluye el costo de materiales y equipos, la mano de obra de ejecución ni la supervisión de obra.";

export const QUOTE_PDF_DRAFT_CONTENT_WIDTH = 720.38;
export const QUOTE_PDF_DRAFT_SECTION_GAP = 8;
// Límite máximo del cuerpo sobre la hoja Carta (y=163 tras cabecera+banda fiscal hasta y=779 antes de Firmas en y=787).
export const QUOTE_PDF_DRAFT_MAX_BODY_HEIGHT = 616;

export const OPTIONAL_GENERAL_DATA_PLACEHOLDERS = Object.freeze({
  clientEmail: "[CORREO]",
  clientPhone: "[TELÉFONO]",
  constructionArea: "[ÁREA DE CONSTRUCCIÓN]",
  projectLocation: "[DIRECCIÓN DEL INMUEBLE]",
  projectType: "[USO DEL ESPACIO]",
});

/**
 * Devuelve el valor recortado de un campo opcional o su marcador entre corchetes si está vacío.
 *
 * @param {string|null|undefined} value - Valor recibido.
 * @param {string} placeholder - Marcador entre corchetes cuando no se dispone del dato.
 * @returns {string} Texto listo para imprimir en el borrador PDF.
 */
export function resolveOptionalGeneralField(value, placeholder) {
  const trimmed = String(value ?? "").trim();
  return trimmed || placeholder;
}

/**
 * Formatea el documento de identidad del cliente para el pie de firma (p. ej. `V 26.263.049` → `C.I. V 26.263.049`).
 * Respeta prefijos existentes (`C.I.`, `RIF`) y documentos jurídicos (`J`, `G`, `C`).
 *
 * @param {string|null|undefined} documentValue - C.I. o RIF del cliente.
 * @returns {string} Documento formateado para la columna de firma del cliente.
 */
export function formatSignatureClientDocument(documentValue) {
  const trimmed = String(documentValue ?? "").trim();
  if (!trimmed) return "";
  if (/^(C\.I\.|CI\b|RIF\b)/i.test(trimmed)) return trimmed;
  if (/^[VE]\b/i.test(trimmed)) return `C.I. ${trimmed}`;
  if (/^[JGC]\b/i.test(trimmed)) return `RIF ${trimmed}`;
  return trimmed;
}
