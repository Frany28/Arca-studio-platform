/**
 * Reglas de validación y opciones del formulario de creación de cuenta.
 * Centraliza los prefijos y la validación de C.I./RIF junto con los demás campos obligatorios.
 */

export const DOCUMENT_PREFIX_OPTIONS = [
  { id: "V", label: "V", description: "Venezolano" },
  { id: "E", label: "E", description: "Extranjero" },
  { id: "J", label: "J", description: "Jurídico" },
  { id: "G", label: "G", description: "Gubernamental" },
  { id: "P", label: "P", description: "Pasaporte" },
];

export const DEFAULT_DOCUMENT_PREFIX = "V";

const VALID_DOCUMENT_PREFIXES = new Set(DOCUMENT_PREFIX_OPTIONS.map((option) => option.id));
const MAX_NUMERIC_DOCUMENT_DIGITS = 10;
const MAX_PASSPORT_LENGTH = 20;
const RIF_PREFIXES = new Set(["J", "G"]);

/**
 * Devuelve el placeholder correspondiente al tipo de documento seleccionado.
 *
 * @param {string} prefix - Prefijo del documento (V, E, J, G o P).
 * @returns {string} Placeholder visual acorde al formato del prefijo.
 */
export function getDocumentPlaceholder(prefix) {
  const normalizedPrefix = String(prefix ?? "").trim().toUpperCase();
  if (RIF_PREFIXES.has(normalizedPrefix)) {
    return "40123456-7";
  }
  if (normalizedPrefix === "P") {
    return "AB123456";
  }
  return "26.053.066";
}

/**
 * Filtra caracteres no permitidos y aplica el formato estándar del documento mientras el usuario escribe:
 * - V/E: solo dígitos (máx. 10) formateados con puntos de miles (`26.053.066`).
 * - J/G: solo dígitos (máx. 10) con guion automático de RIF tras el octavo dígito (`40123456-7`).
 * - P: solo caracteres alfanuméricos en mayúsculas (máx. 20).
 *
 * @param {string} prefix - Prefijo del documento (V, E, J, G o P).
 * @param {string} value - Valor actual o recién ingresado en el campo.
 * @returns {string} Valor saneado y formateado para mostrar en el input.
 */
export function formatDocumentInput(prefix, value) {
  const normalizedPrefix = String(prefix ?? "").trim().toUpperCase();
  const raw = String(value ?? "");

  if (normalizedPrefix === "P") {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, MAX_PASSPORT_LENGTH);
  }

  const digits = raw.replace(/\D/g, "").slice(0, MAX_NUMERIC_DOCUMENT_DIGITS);
  if (!digits) {
    return "";
  }

  if (RIF_PREFIXES.has(normalizedPrefix)) {
    return digits.length > 8 ? `${digits.slice(0, 8)}-${digits.slice(8)}` : digits;
  }

  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Comprueba si el correo tiene una estructura básica válida.
 *
 * @param {string} value - Correo ingresado por el usuario.
 * @returns {boolean} True cuando el formato es válido.
 */
export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? "").trim());
}

/**
 * Comprueba si el número de teléfono venezolano contiene los 10 dígitos requeridos.
 *
 * @param {string} value - Número telefónico ingresado.
 * @returns {boolean} True cuando el número tiene 10 dígitos válidos.
 */
export function hasValidPhone(value) {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.startsWith("58")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.length === 10;
}

/**
 * Normaliza el número de documento (C.I./RIF o pasaporte) combinando el prefijo y el valor limpio.
 * Devuelve cadena vacía si el prefijo o el número no cumplen las reglas del tipo seleccionado.
 *
 * @param {string} prefix - Prefijo del documento (V, E, J, G o P).
 * @param {string} value - Número ingresado por el usuario.
 * @returns {string} Documento normalizado (ej. "V-26053066") o cadena vacía si es inválido.
 */
export function normalizeDocumentNumber(prefix, value) {
  const normalizedPrefix = String(prefix ?? "").trim().toUpperCase();
  if (!VALID_DOCUMENT_PREFIXES.has(normalizedPrefix)) {
    return "";
  }

  const raw = String(value ?? "").trim();
  if (!raw) {
    return "";
  }

  if (normalizedPrefix === "P") {
    const cleaned = raw.replace(/[\s.-]/g, "").toUpperCase();
    return /^[A-Z0-9]{5,20}$/.test(cleaned) ? `${normalizedPrefix}-${cleaned}` : "";
  }

  if (!/^[\d.\-\s]+$/.test(raw)) {
    return "";
  }

  const digits = raw.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 10 ? `${normalizedPrefix}-${digits}` : "";
}

/**
 * Comprueba si el C.I./RIF ingresado es válido para el prefijo seleccionado.
 *
 * @param {string} prefix - Prefijo del documento (V, E, J, G o P).
 * @param {string} value - Número ingresado por el usuario.
 * @returns {boolean} True cuando el documento es válido.
 */
export function hasValidDocumentNumber(prefix, value) {
  return Boolean(normalizeDocumentNumber(prefix, value));
}

/**
 * Valida los campos obligatorios del formulario de creación de cuenta.
 *
 * @param {Object} values - Valores actuales del formulario.
 * @param {string} values.fullName - Nombre y apellido.
 * @param {string} values.email - Correo electrónico.
 * @param {string} values.documentPrefix - Prefijo del C.I./RIF.
 * @param {string} values.documentNumber - Número del C.I./RIF.
 * @param {string} values.phone - Número de teléfono.
 * @returns {Object<string, string>} Mapa de errores por campo.
 */
export function getCreateAccountErrors({
  documentNumber,
  documentPrefix,
  email,
  fullName,
  phone,
}) {
  const errors = {};
  const nameParts = String(fullName ?? "").trim().split(/\s+/).filter(Boolean);

  if (nameParts.length < 2) {
    errors["body.fullName"] = "Ingresa tu nombre y apellido.";
  }
  if (!isValidEmail(email)) {
    errors.email = "Ingresa un correo electrónico válido.";
  }
  if (!hasValidDocumentNumber(documentPrefix, documentNumber)) {
    errors.documentNumber = "Ingresa un C.I./RIF válido.";
  }
  if (!hasValidPhone(phone)) {
    errors.phone = "Ingresa un número de teléfono válido.";
  }

  return errors;
}
