import { preciseCursorTimestampSql } from "../utils/pagination.js";
import { query } from "../config/db.js";
import { QUOTE_PROJECT_KIND, QUOTE_SORT_DIRECTIONS, QUOTE_SORT_FIELDS } from "../domain/quote.js";
import { formatUnitOptionLabel } from "../domain/serviceUnitOptions.js";
import { toContainsPattern } from "../utils/sqlPatterns.js";

const QUOTE_SUMMARY_COLUMNS = `
  q.id, q.code, q.created_at, q.updated_at,
  v.version_number, v.client_id, v.client_name, v.project_id, v.project_request_id, v.project_name, v.services_total, v.currency_code,
  v.reference_vat_enabled, v.reference_vat_rate, v.reference_vat_amount,
  (v.services_total + v.reference_vat_amount)::numeric(14,2) as estimated_total_with_vat`;

const QUOTE_FROM = `
  from public.quotes q
  inner join public.quote_versions v on v.quote_id = q.id and v.is_current`;

// Fragmentos de orden en lista blanca: la consulta solo interpola estas constantes, nunca la entrada.
// Los valores del cursor ocupan los parámetros $4 (y $5 por fecha o total); el código deriva del id.
const LIST_ORDERS = Object.freeze({
  [QUOTE_SORT_FIELDS.CODE]: Object.freeze({
    [QUOTE_SORT_DIRECTIONS.ASC]: { cursor: "q.id > $4::bigint", order: "q.id asc" },
    [QUOTE_SORT_DIRECTIONS.DESC]: { cursor: "q.id < $4::bigint", order: "q.id desc" },
  }),
  [QUOTE_SORT_FIELDS.CREATED]: Object.freeze({
    [QUOTE_SORT_DIRECTIONS.ASC]: { cursor: "(q.created_at, q.id) > ($4::timestamptz, $5::bigint)", order: "q.created_at asc, q.id asc" },
    [QUOTE_SORT_DIRECTIONS.DESC]: { cursor: "(q.created_at, q.id) < ($4::timestamptz, $5::bigint)", order: "q.created_at desc, q.id desc" },
  }),
  [QUOTE_SORT_FIELDS.TOTAL]: Object.freeze({
    [QUOTE_SORT_DIRECTIONS.ASC]: { cursor: "(v.services_total, q.id) > ($4::numeric, $5::bigint)", order: "v.services_total asc, q.id asc" },
    [QUOTE_SORT_DIRECTIONS.DESC]: { cursor: "(v.services_total, q.id) < ($4::numeric, $5::bigint)", order: "v.services_total desc, q.id desc" },
  }),
});

/**
 * Valores del cursor en el orden de sus parámetros: por código solo el id; por total, el
 * total y el id de desempate. Por fecha lleva el instante y el id.
 *
 * @param {string} sort - Campo de orden.
 * @param {Array<string>|null} cursor - [clave, id] del último registro visto.
 * @returns {Array<string>} Parámetros a partir de $4.
 */
function cursorParameters(sort, cursor) {
  if (!cursor) return [];
  return sort === QUOTE_SORT_FIELDS.CODE ? [cursor[1]] : cursor;
}

/**
 * Compone el nombre visible de un usuario a partir de sus columnas de nombre y apellido.
 * Omite las partes vacías para no dejar espacios sobrantes.
 *
 * @param {string|null} firstName - Nombre.
 * @param {string|null} lastName - Apellido.
 * @returns {string} Nombre completo sin espacios sobrantes.
 */
function toUserName(firstName, lastName) {
  return [firstName, lastName].filter(Boolean).join(" ").trim();
}

/**
 * Describe el origen de una versión creada por una restauración comercial: número de la versión
 * restaurada y motivo del administrador. Un guardado normal no tiene origen.
 *
 * @param {{ restored_from_version_number?: number|null, restore_reason?: string|null }} row - Fila de quote_versions.
 * @returns {{ versionNumber: number, reason: string }|null} Origen o null.
 */
export function toRestoredFrom(row) {
  if (row.restored_from_version_number === null || row.restored_from_version_number === undefined) return null;
  return { reason: row.restore_reason, versionNumber: Number(row.restored_from_version_number) };
}

/**
 * Transforma una fila del listado en la representación pública de una cotización.
 * Los importes se conservan como texto decimal de PostgreSQL para no perder precisión. El IVA
 * referencial es el guardado con la versión (informativo, no fiscal); sin tasa, deshabilitado.
 *
 * @param {object} row - Fila con la cotización y su versión vigente.
 * @returns {object} Resumen de la cotización.
 */
function toQuoteSummary(row) {
  return {
    client: { id: Number(row.client_id), name: row.client_name },
    code: row.code,
    createdAt: new Date(row.created_at).toISOString(),
    currency: row.currency_code,
    currentVersion: Number(row.version_number),
    id: Number(row.id),
    estimatedTotalWithVat: row.estimated_total_with_vat,
    project: row.project_request_id == null
      ? { id: Number(row.project_id), name: row.project_name }
      : { id: Number(row.project_request_id), kind: QUOTE_PROJECT_KIND.REQUEST, name: row.project_name, status: "request" },
    referenceVat: {
      amount: row.reference_vat_amount,
      enabled: row.reference_vat_enabled,
      isReferenceOnly: true,
      rate: row.reference_vat_rate,
    },
    servicesTotal: row.services_total,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

/**
 * Transforma un concepto con la copia de su versión de servicio y de la unidad elegida (etiqueta
 * con texto comercial, decimales y posición). `serviceIsActive` es el estado actual del servicio,
 * para que el formulario de edición sepa si puede volver a ofrecerlo.
 *
 * @param {object} row - Fila de quote_items unida a service_versions, su unidad copiada y services.
 * @returns {object} Concepto público.
 */
function toQuoteItem(row) {
  const hasCustom = row.custom_name != null
    || row.custom_description != null
    || row.custom_scope_and_deliverables != null
    || row.custom_unit_label != null
    || row.custom_unit_allows_decimals != null;
  return {
    ...(hasCustom ? {
      custom: {
        description: row.custom_description ?? null,
        name: row.custom_name ?? null,
        scopeAndDeliverables: row.custom_scope_and_deliverables ?? null,
        unitAllowsDecimals: row.custom_unit_allows_decimals ?? null,
        unitLabel: row.custom_unit_label ?? null,
      },
    } : {}),
    lineNumber: row.line_number,
    quantity: row.quantity,
    referenceRate: row.reference_rate,
    service: {
      code: row.service_code,
      description: row.custom_description ?? row.service_description,
      id: Number(row.service_id),
      isActive: row.service_is_active,
      kind: row.service_kind,
      name: row.custom_name ?? row.service_name,
      scopeAndDeliverables: row.custom_scope_and_deliverables ?? row.service_scope_and_deliverables ?? null,
      versionId: Number(row.service_version_id),
    },
    subtotal: row.subtotal,
    unit: {
      allowsDecimals: row.custom_unit_allows_decimals ?? row.unit_allows_decimals,
      label: row.custom_unit_label ?? formatUnitOptionLabel({ denomination: row.unit_denomination, presentationLabel: row.unit_presentation_label, symbol: row.unit_symbol }),
      optionId: Number(row.service_version_unit_option_id),
      position: row.unit_position,
    },
    unitRate: row.unit_rate,
  };
}

/**
 * Lista cotizaciones con su versión vigente, búsqueda, intervalo de fechas y cursor estable.
 * Pide un elemento adicional para que el servicio determine si existe otra página. Busca en el
 * código y en los nombres copiados del cliente y del proyecto.
 *
 * @param {object} options - Filtros, orden y paginación ya validados.
 * @param {string} [options.search] - Texto a buscar.
 * @param {string} [options.createdFrom] - Instante inicial incluido (ISO 8601).
 * @param {string} [options.createdBefore] - Instante final excluido (ISO 8601).
 * @param {string} options.sort - Campo de orden (QUOTE_SORT_FIELDS).
 * @param {string} options.direction - Dirección (QUOTE_SORT_DIRECTIONS).
 * @param {Array<string>|null} options.cursor - [clave, id] del último registro visto.
 * @param {number} options.limit - Tamaño de página.
 * @returns {Promise<Array<object>>} Hasta limit + 1 cotizaciones.
 */
export async function listQuotes({ createdBefore, createdFrom, cursor, direction, limit, search, sort }) {
  const order = LIST_ORDERS[sort][direction];
  const cursorValues = cursorParameters(sort, cursor);
  const result = await query(
    `select ${QUOTE_SUMMARY_COLUMNS}, ${preciseCursorTimestampSql("q.created_at")} as created_at_cursor
     ${QUOTE_FROM}
     where ($1::text is null or q.code ilike $1 escape '\\' or v.client_name ilike $1 escape '\\' or v.project_name ilike $1 escape '\\')
       and ($2::timestamptz is null or q.created_at >= $2)
       and ($3::timestamptz is null or q.created_at < $3)
       and ${cursorValues.length ? order.cursor : "true"}
     order by ${order.order}
     limit $${4 + cursorValues.length}`,
    [search ? toContainsPattern(search) : null, createdFrom ?? null, createdBefore ?? null, ...cursorValues, limit + 1],
  );
  return result.rows.map((row) => ({ ...toQuoteSummary(row), cursorCreatedAt: row.created_at_cursor }));
}

/**
 * Cuenta las cotizaciones registradas, para el indicador «Cotizaciones totales».
 *
 * @returns {Promise<number>} Total de cotizaciones.
 */
export async function countQuotes() {
  const result = await query("select count(*)::bigint as total from public.quotes");
  return Number(result.rows[0].total);
}

/**
 * Lee los conceptos de una versión con la copia de la versión del servicio cotizada, la de la
 * unidad elegida y el estado actual del servicio en el tabulador, en el orden del documento.
 *
 * @param {number} quoteVersionId - Versión de la cotización.
 * @param {{ query: Function }} executor - Pool o cliente de una transacción.
 * @returns {Promise<Array<object>>} Conceptos en su orden.
 */
async function listQuoteItems(quoteVersionId, executor) {
  const result = await executor.query(
    `select i.line_number, i.service_id, i.service_version_id, i.service_version_unit_option_id, i.quantity, i.unit_rate,
       i.reference_rate, i.subtotal, i.custom_name, i.custom_description, i.custom_scope_and_deliverables,
       i.custom_unit_label, i.custom_unit_allows_decimals,
       sv.code as service_code, sv.name as service_name, sv.description as service_description,
       sv.scope_and_deliverables as service_scope_and_deliverables, sv.kind as service_kind,
       uo.unit_symbol, uo.unit_denomination, uo.unit_allows_decimals, uo.presentation_label as unit_presentation_label,
       uo.position as unit_position, s.is_active as service_is_active
     from public.quote_items i
     inner join public.service_versions sv on sv.id = i.service_version_id
     inner join public.service_version_unit_options uo on uo.id = i.service_version_unit_option_id
     inner join public.services s on s.id = i.service_id
     where i.quote_version_id = $1
     order by i.line_number`,
    [quoteVersionId],
  );
  return result.rows.map(toQuoteItem);
}

/**
 * Busca una cotización con su versión vigente, sus conceptos, su autor y el autor de la versión.
 * Dentro de una transacción ve los cambios no confirmados de esa misma transacción.
 *
 * @param {number} quoteId - Identificador de la cotización.
 * @param {{ query: Function }} [executor] - Cliente de una transacción; por defecto el pool.
 * @param {number} [versionNumber] - Versión histórica; por defecto la vigente.
 * @returns {Promise<object|null>} Cotización completa o null si no existe.
 */
export async function findQuoteById(quoteId, executor = { query }, versionNumber) {
  const result = await executor.query(
    `select ${QUOTE_SUMMARY_COLUMNS},
       v.id as version_id, v.notes, v.created_at as version_created_at,
       v.restored_from_version_number, v.restore_reason,
       author.id as author_id, author.first_name as author_first_name, author.last_name as author_last_name,
       editor.id as editor_id, editor.first_name as editor_first_name, editor.last_name as editor_last_name,
       (editor.profile_photo_url is not null and btrim(editor.profile_photo_url) <> '') as editor_has_profile_photo
     from public.quotes q
     inner join public.quote_versions v on v.quote_id = q.id
       and (($2::integer is null and v.is_current) or v.version_number = $2)
     inner join public.users author on author.id = q.created_by
     inner join public.users editor on editor.id = v.created_by
     where q.id = $1`,
    [quoteId, versionNumber ?? null],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    ...toQuoteSummary(row),
    createdBy: { id: Number(row.author_id), name: toUserName(row.author_first_name, row.author_last_name) },
    items: await listQuoteItems(row.version_id, executor),
    notes: row.notes,
    version: {
      createdAt: new Date(row.version_created_at).toISOString(),
      createdBy: {
        hasProfilePhoto: row.editor_has_profile_photo,
        id: Number(row.editor_id),
        name: toUserName(row.editor_first_name, row.editor_last_name),
      },
      id: Number(row.version_id),
      restoredFrom: toRestoredFrom(row),
    },
  };
}

/**
 * Bloquea la fila de la cotización (FOR UPDATE) y devuelve su estado vigente. La versión se lee
 * en una sentencia posterior al bloqueo: en READ COMMITTED cada sentencia toma una instantánea
 * nueva, así que tras esperar a otra edición se obtiene la versión que esta acaba de confirmar.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} quoteId - Identificador de la cotización.
 * @returns {Promise<object|null>} Cotización bloqueada o null si no existe.
 */
export async function lockQuoteForUpdate(client, quoteId) {
  const locked = await client.query("select id from public.quotes where id = $1 for update", [quoteId]);
  if (!locked.rows[0]) return null;
  return findQuoteById(quoteId, client);
}

/**
 * Busca la versión creada por una restauración anterior con el mismo identificador de envío en la
 * cotización. Debe ejecutarse con la cotización bloqueada FOR UPDATE: en READ COMMITTED la sentencia
 * ve la restauración que confirmó la transacción que tenía el bloqueo.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} quoteId - Cotización.
 * @param {string} requestId - UUID del envío de la restauración.
 * @returns {Promise<{ versionNumber: number, restoredFrom: { versionNumber: number, reason: string } }|null>}
 *   Versión ya creada o null si el envío es nuevo.
 */
export async function findQuoteRestoreRequest(client, quoteId, requestId) {
  const result = await client.query(
    `select version_number, restored_from_version_number, restore_reason
     from public.quote_versions where quote_id = $1 and restore_request_id = $2::uuid`,
    [quoteId, requestId],
  );
  const row = result.rows[0];
  return row ? { restoredFrom: toRestoredFrom(row), versionNumber: Number(row.version_number) } : null;
}

/**
 * Reserva el id de la próxima cotización desde la secuencia de `quotes.id`, para componer el
 * código `COT-001` antes de insertar. La reserva no se revierte si la transacción falla.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @returns {Promise<number>} Id reservado.
 */
export async function reserveQuoteId(client) {
  const result = await client.query("select nextval(pg_get_serial_sequence('public.quotes', 'id')) as id");
  return Number(result.rows[0].id);
}

/**
 * Serializa hasta el COMMIT las altas con el mismo identificador de envío del mismo autor, con un
 * bloqueo consultivo de transacción tomado antes de cualquier comprobación. Así un reintento
 * simultáneo espera al primero y después lo encuentra registrado, en lugar de chocar con las
 * comprobaciones de nombre del proyecto que el primero acaba de crear.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} userId - Administrador que envía el alta.
 * @param {string} submissionId - UUID del alta.
 * @returns {Promise<void>}
 */
export async function lockQuoteSubmission(client, userId, submissionId) {
  await client.query("select pg_advisory_xact_lock(hashtextextended($1, 0))", [`quote-submission:${userId}:${submissionId}`]);
}

/**
 * Busca la cotización registrada por un alta anterior del mismo autor con ese identificador.
 * Debe ejecutarse después de lockQuoteSubmission: en READ COMMITTED la sentencia ve lo que
 * confirmó el alta que tenía el bloqueo.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} userId - Administrador que envía el alta.
 * @param {string} submissionId - UUID del alta.
 * @returns {Promise<{ id: number, fingerprint: string }|null>} Cotización y huella de su contenido.
 */
export async function findQuoteSubmission(client, userId, submissionId) {
  const result = await client.query(
    "select id, submission_fingerprint from public.quotes where created_by = $1 and submission_id = $2",
    [userId, submissionId],
  );
  const row = result.rows[0];
  return row ? { fingerprint: row.submission_fingerprint, id: Number(row.id) } : null;
}

/**
 * Inserta la identidad de una cotización nueva con el id reservado, su código generado y, en un
 * alta idempotente, el identificador de envío y la huella de su contenido.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {{ id: number, code: string, userId: number, submissionId?: string|null,
 *   submissionFingerprint?: string|null }} quote - Datos de la cotización.
 * @returns {Promise<void>}
 */
export async function insertQuoteRecord(client, { code, id, submissionFingerprint = null, submissionId = null, userId }) {
  await client.query(
    `insert into public.quotes (id, code, created_by, updated_by, submission_id, submission_fingerprint)
     values ($1, $2, $3, $3, $4, $5)`,
    [id, code, userId, submissionId, submissionFingerprint],
  );
}

/**
 * Registra el responsable y la fecha de la última modificación de una cotización.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} quoteId - Cotización modificada.
 * @param {number} userId - Administrador responsable.
 * @returns {Promise<void>}
 * @throws {Error} Si la fila no existe (no debería ocurrir tras el bloqueo).
 */
export async function touchQuoteRecord(client, quoteId, userId) {
  const result = await client.query(
    "update public.quotes set updated_by = $2, updated_at = now() where id = $1",
    [quoteId, userId],
  );
  if (result.rowCount !== 1) throw new Error("quotes: la cotización bloqueada no se pudo actualizar.");
}

/**
 * Retira la vigencia de la versión actual (único cambio que permite el trigger de inmutabilidad).
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} quoteId - Cotización.
 * @returns {Promise<void>}
 * @throws {Error} Si no había exactamente una versión vigente.
 */
export async function retireCurrentQuoteVersion(client, quoteId) {
  const result = await client.query(
    "update public.quote_versions set is_current = false where quote_id = $1 and is_current",
    [quoteId],
  );
  if (result.rowCount !== 1) throw new Error("quotes: la cotización no tenía exactamente una versión vigente.");
}

/**
 * Inserta una versión vigente con el contenido completo de la cotización y devuelve su id.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} version - Contenido de la versión.
 * @param {number} version.quoteId - Cotización.
 * @param {number} version.versionNumber - Número de la versión.
 * @param {{ id: number, name: string }} version.client - Cliente y su nombre copiado.
 * @param {{ id: number, kind?: "project"|"request", name: string }} version.project - Proyecto o solicitud y su nombre copiado.
 * @param {string|null} version.notes - Observaciones.
 * @param {string} version.servicesTotal - Total calculado por el motor.
 * @param {{ enabled: boolean, rate: string|null, amount: string }} version.referenceVat - IVA
 *   referencial calculado por el motor.
 * @param {string} version.currency - Moneda (USD).
 * @param {number} version.userId - Administrador responsable.
 * @param {{ fromVersionNumber: number, reason: string, requestId: string }|null} [version.restoration] -
 *   Origen de una restauración comercial; ausente o null en un guardado normal.
 * @returns {Promise<number>} Id de la versión.
 */
export async function insertQuoteVersion(client, version) {
  const restoration = version.restoration ?? null;
  const isRequest = version.project.kind === QUOTE_PROJECT_KIND.REQUEST;
  const result = await client.query(
    `insert into public.quote_versions (
       quote_id, version_number, client_id, client_name, project_id, project_request_id, project_name, notes, services_total, currency_code, created_by,
       reference_vat_enabled, reference_vat_rate, reference_vat_amount,
       restored_from_version_number, restore_reason, restore_request_id
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9::numeric, $10, $11, $12, $13::numeric, $14::numeric, $15, $16, $17::uuid)
     returning id`,
    [version.quoteId, version.versionNumber, version.client.id, version.client.name,
      isRequest ? null : version.project.id, isRequest ? version.project.id : null,
      version.project.name, version.notes, version.servicesTotal, version.currency, version.userId,
      version.referenceVat.enabled, version.referenceVat.rate, version.referenceVat.amount,
      restoration?.fromVersionNumber ?? null, restoration?.reason ?? null, restoration?.requestId ?? null],
  );
  return Number(result.rows[0].id);
}

/**
 * Inserta en una sola sentencia todos los conceptos de una versión, numerados desde 1 en el
 * orden recibido. Los importes ya vienen calculados por el motor; el CHECK de PostgreSQL
 * vuelve a comprobar cada subtotal.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} quoteVersionId - Versión a la que pertenecen.
 * @param {Array<{ serviceId: number, serviceVersionId: number, serviceVersionUnitOptionId: number, quantity: string,
 *   unitRate: string, referenceRate: string, subtotal: string }>} lines - Conceptos.
 * @returns {Promise<void>}
 * @throws {Error} Si no se insertaron todos los conceptos.
 */
export async function insertQuoteItems(client, quoteVersionId, lines) {
  const result = await client.query(
    `insert into public.quote_items (
       quote_version_id, line_number, service_id, service_version_id, service_version_unit_option_id, quantity, unit_rate,
       reference_rate, subtotal, custom_name, custom_description, custom_scope_and_deliverables,
       custom_unit_label, custom_unit_allows_decimals
     )
     select $1, line.line_number, line.service_id, line.service_version_id, line.service_version_unit_option_id, line.quantity,
       line.unit_rate, line.reference_rate, line.subtotal, line.custom_name, line.custom_description,
       line.custom_scope_and_deliverables, line.custom_unit_label, line.custom_unit_allows_decimals
     from unnest(
       $2::integer[], $3::bigint[], $4::bigint[], $9::bigint[], $5::numeric[], $6::numeric[], $7::numeric[], $8::numeric[],
       $10::varchar[], $11::text[], $12::text[], $13::varchar[], $14::boolean[]
     ) as line(
       line_number, service_id, service_version_id, service_version_unit_option_id, quantity, unit_rate, reference_rate, subtotal,
       custom_name, custom_description, custom_scope_and_deliverables, custom_unit_label, custom_unit_allows_decimals
     )`,
    [
      quoteVersionId,
      lines.map((_line, index) => index + 1),
      lines.map((line) => line.serviceId),
      lines.map((line) => line.serviceVersionId),
      lines.map((line) => line.quantity),
      lines.map((line) => line.unitRate),
      lines.map((line) => line.referenceRate),
      lines.map((line) => line.subtotal),
      lines.map((line) => line.serviceVersionUnitOptionId),
      lines.map((line) => line.customName ?? null),
      lines.map((line) => line.customDescription ?? null),
      lines.map((line) => line.customScopeAndDeliverables ?? null),
      lines.map((line) => line.customUnitLabel ?? null),
      lines.map((line) => line.customUnitAllowsDecimals ?? null),
    ],
  );
  if (result.rowCount !== lines.length) throw new Error("quotes: no se registraron todos los conceptos de la versión.");
}

/**
 * Indica si algún concepto de cualquier cotización (de cualquier versión o estado) usa el
 * servicio. Se ejecuta con el cliente de la transacción que tiene el servicio bloqueado FOR
 * UPDATE, de modo que un alta concurrente de un concepto (que lo bloquea FOR SHARE) ya
 * confirmada sea visible en esta sentencia.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {number} serviceId - Servicio.
 * @returns {Promise<boolean>} true si el servicio está incluido en alguna cotización.
 */
export async function serviceHasQuoteReferences(client, serviceId) {
  const result = await client.query("select exists (select 1 from public.quote_items where service_id = $1) as used", [serviceId]);
  return result.rows[0].used;
}
