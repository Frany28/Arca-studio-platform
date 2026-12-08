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

/**
 * Enmascara un correo electrónico conservando hasta los dos primeros caracteres y el dominio
 * (por ejemplo `usuario@gmail.com` → `us•••••@gmail.com`).
 *
 * @param {string} value - Correo electrónico ingresado.
 * @returns {string} Correo enmascarado o cadena de respaldo si está vacío.
 */
export function maskEmail(value) {
  const trimmed = String(value ?? "").trim();
  const atIndex = trimmed.indexOf("@");
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return "us•••••@gmail.com";
  }

  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex);
  const visiblePrefix = localPart.slice(0, Math.min(2, localPart.length));
  const hiddenCount = Math.max(5, localPart.length - visiblePrefix.length);
  return `${visiblePrefix}${"•".repeat(hiddenCount)}${domainPart}`;
}

/**
 * Enmascara un número telefónico mostrando el código de país y los últimos cuatro dígitos
 * (por ejemplo `(414) 123-4567` → `+58 ••• ••• 4567`).
 *
 * @param {string} value - Número telefónico ingresado.
 * @param {string} [countryPrefix="+58"] - Código de país visible.
 * @returns {string} Teléfono enmascarado con el formato visual de verificación.
 */
export function maskPhone(value, countryPrefix = "+58") {
  const digits = String(value ?? "").replace(/\D/g, "");
  const lastFour = digits.length >= 4 ? digits.slice(-4) : "0000";
  const prefix = String(countryPrefix || "+58").trim();
  return `${prefix} ••• ••• ${lastFour}`;
}

/**
 * Formatea un número telefónico con su código de país para mostrarlo en la pantalla
 * de verificación por WhatsApp (por ejemplo `+58 414 123 4567`).
 *
 * @param {string} value - Número telefónico ingresado.
 * @param {string} [countryPrefix="+58"] - Código de país visible.
 * @returns {string} Teléfono formateado o valor de respaldo si faltan dígitos.
 */
export function formatDisplayPhone(value, countryPrefix = "+58") {
  const prefix = String(countryPrefix || "+58").trim();
  const prefixDigits = prefix.replace(/\D/g, "");
  let digits = String(value ?? "").replace(/\D/g, "");
  if (prefixDigits && digits.startsWith(prefixDigits) && digits.length > 10) {
    digits = digits.slice(prefixDigits.length);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (!digits) {
    return `${prefix} 000 000 0000`;
  }
  if (digits.length === 10) {
    return `${prefix} ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return `${prefix} ${digits}`;
}
