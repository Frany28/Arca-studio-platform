/**
 * Utilidades compartidas de formato, normalización y validación de C.I./RIF y pasaporte.
 * Consumidas por el registro de cuenta (`pages/auth`) y el alta/edición de usuarios (`pages/admin-users`).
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
 * Separa un documento guardado (ej. `V-26053066`) en prefijo y número formateado para formularios.
 *
 * @param {string|null|undefined} value - Documento almacenado.
 * @returns {{ prefix: string, number: string }} Prefijo y número listos para editar.
 */
export function splitDocumentNumber(value) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    return { prefix: DEFAULT_DOCUMENT_PREFIX, number: "" };
  }

  const match = raw.toUpperCase().match(/^([VEJGP])[\s-]*(.+)$/);
  if (match) {
    const [, prefix, rest] = match;
    return { prefix, number: formatDocumentInput(prefix, rest) };
  }

  return {
    prefix: DEFAULT_DOCUMENT_PREFIX,
    number: formatDocumentInput(DEFAULT_DOCUMENT_PREFIX, raw),
  };
}

/**
 * Formatea un documento almacenado para presentación en lectura (ej. `V-26053066` → `V 26.053.066`,
 * `J-401234567` → `J 40123456-7`). Devuelve cadena vacía si no hay documento.
 *
 * @param {string|null|undefined} value - Documento almacenado.
 * @returns {string} Documento formateado para lectura o cadena vacía.
 */
export function formatDocumentDisplay(value) {
  const { prefix, number } = splitDocumentNumber(value);
  return number ? `${prefix} ${number}` : "";
}
