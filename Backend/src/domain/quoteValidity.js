/*
 * Reglas puras de vigencia comercial de una cotización (sin PostgreSQL ni HTTP).
 * Toda cotización tiene una vigencia predeterminada de 1 semana (7 días calendario) a partir de su
 * fecha de emisión. El cálculo opera en fecha civil (año/mes/día en UTC) para evitar desfases por
 * zona horaria o cambios de horario de verano.
 */

/** Duración estándar de vigencia comercial de una cotización: 1 semana (7 días calendario). */
export const QUOTE_VALIDITY_DAYS = 7;

const DD_MM_YYYY_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Construye una fecha civil UTC si año, mes y día forman un día real del calendario gregoriano.
 * Rechaza fechas inexistentes como `31/02/2026` en lugar de desplazarlas al mes siguiente.
 *
 * @param {number} year - Año de cuatro dígitos.
 * @param {number} month - Mes (1..12).
 * @param {number} day - Día del mes (1..31).
 * @returns {Date|null} Fecha UTC a medianoche o null si es inválida.
 */
function buildCivilUtcDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (
    candidate.getUTCFullYear() !== year
    || candidate.getUTCMonth() !== month - 1
    || candidate.getUTCDate() !== day
  ) {
    return null;
  }
  return candidate;
}

/**
 * Interpreta una fecha de emisión en formato `DD/MM/YYYY`, `YYYY-MM-DD`, instante ISO o `Date`
 * y devuelve su día civil en UTC. Cuando llega un instante ISO o `Date`, usa la zona horaria
 * indicada (por defecto `America/Caracas`) para determinar el día civil local.
 *
 * @param {Date|string|null|undefined} value - Fecha de emisión.
 * @param {string} [timeZone="America/Caracas"] - Zona horaria para instantes completos.
 * @returns {Date|null} Día civil en UTC o null si no es interpretable.
 */
export function parseQuoteCivilDate(value, timeZone = "America/Caracas") {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    const dmy = DD_MM_YYYY_PATTERN.exec(trimmed);
    if (dmy) return buildCivilUtcDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    const ymd = ISO_DATE_PATTERN.exec(trimmed);
    if (ymd) return buildCivilUtcDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  }
  const instant = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(instant.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).formatToParts(instant);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return buildCivilUtcDate(year, month, day);
}

/**
 * Formatea un día civil UTC como `DD/MM/YYYY` (formato oficial del documento PDF de cotización).
 * Devuelve null si la fecha recibida no es válida.
 *
 * @param {Date|null|undefined} date - Día civil en UTC.
 * @returns {string|null} Texto `DD/MM/YYYY` o null.
 */
export function formatQuoteDateDdMmYyyy(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  return `${day}/${month}/${year}`;
}

/**
 * Calcula la fecha de vencimiento sumando `validityDays` (por defecto 7 días = 1 semana) al día
 * civil de emisión. Mantiene intacta la fecha original y resuelve cambios de mes, año y bisiestos.
 *
 * @param {Date|string|null|undefined} issuedAt - Fecha de emisión (`DD/MM/YYYY`, `YYYY-MM-DD`, ISO o `Date`).
 * @param {object} [options] - Parámetros de cálculo.
 * @param {number} [options.validityDays=QUOTE_VALIDITY_DAYS] - Días calendario de vigencia.
 * @param {string} [options.timeZone="America/Caracas"] - Zona horaria para instantes completos.
 * @returns {string|null} Fecha de vencimiento en formato `DD/MM/YYYY` o null si la emisión es inválida.
 */
export function computeQuoteValidUntil(issuedAt, { timeZone = "America/Caracas", validityDays = QUOTE_VALIDITY_DAYS } = {}) {
  const civilIssue = parseQuoteCivilDate(issuedAt, timeZone);
  if (!civilIssue || !Number.isInteger(validityDays) || validityDays < 0) return null;
  const expiry = new Date(Date.UTC(
    civilIssue.getUTCFullYear(),
    civilIssue.getUTCMonth(),
    civilIssue.getUTCDate() + validityDays,
  ));
  return formatQuoteDateDdMmYyyy(expiry);
}

/**
 * Devuelve el par `{ issueDate, validUntil }` formateado como `DD/MM/YYYY` a partir de la fecha
 * de emisión. Cuando la entrada es inválida devuelve ambos campos como null.
 *
 * @param {Date|string|null|undefined} issuedAt - Fecha de emisión.
 * @param {object} [options] - Parámetros de cálculo.
 * @param {number} [options.validityDays=QUOTE_VALIDITY_DAYS] - Días calendario de vigencia.
 * @param {string} [options.timeZone="America/Caracas"] - Zona horaria para instantes completos.
 * @returns {{ issueDate: string|null, validUntil: string|null }} Fechas formateadas.
 */
export function formatQuoteValidityDates(issuedAt, { timeZone = "America/Caracas", validityDays = QUOTE_VALIDITY_DAYS } = {}) {
  const civilIssue = parseQuoteCivilDate(issuedAt, timeZone);
  if (!civilIssue || !Number.isInteger(validityDays) || validityDays < 0) {
    return { issueDate: null, validUntil: null };
  }
  const expiry = new Date(Date.UTC(
    civilIssue.getUTCFullYear(),
    civilIssue.getUTCMonth(),
    civilIssue.getUTCDate() + validityDays,
  ));
  return {
    issueDate: formatQuoteDateDdMmYyyy(civilIssue),
    validUntil: formatQuoteDateDdMmYyyy(expiry),
  };
}

/**
 * Resuelve las fechas de emisión y vencimiento (+7 días) de una cotización a partir de la fecha
 * de su versión emitida (`quote.version.createdAt`), o de `quote.createdAt` si la versión no la
 * informa. Así cada nueva versión editada renueva su fecha de emisión y su semana de vigencia,
 * mientras las versiones históricas conservan sus fechas originales.
 *
 * @param {{ createdAt?: string|Date, version?: { createdAt?: string|Date } }|null|undefined} quote - Cotización.
 * @param {object} [options] - Parámetros de zona horaria y duración.
 * @param {number} [options.validityDays=QUOTE_VALIDITY_DAYS] - Días calendario de vigencia.
 * @param {string} [options.timeZone="America/Caracas"] - Zona horaria IANA.
 * @returns {{ issueDate: string|null, validUntil: string|null }} Fechas formateadas `DD/MM/YYYY`.
 */
export function resolveQuoteVersionValidityDates(quote, options = {}) {
  const emittedAt = quote?.version?.createdAt ?? quote?.createdAt ?? null;
  return formatQuoteValidityDates(emittedAt, options);
}
