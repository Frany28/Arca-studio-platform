import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";

import { applyMigration, createIsolatedMigrationDatabase } from "./helpers/isolatedMigrationDatabase.js";
import { mockQuotePdfStorage } from "./helpers/quotePdfMock.js";

const migration = "20261202120000_quote_project_requests";
const enabled = process.env.ARCA_SERVICE_CATALOG_DB_TESTS === "1";
const skip = !enabled && "Requiere PostgreSQL local desechable y ARCA_SERVICE_CATALOG_DB_TESTS=1.";

let database;
let db;
let quotes;
let catalog;
let pdf;
let storage;
let ids;
let legacyVersionBefore;

/**
 * Consulta la base aislada con el cliente de preparación.
 *
 * @param {string} sql - Sentencia SQL.
 * @param {Array<unknown>} [values] - Parámetros.
 * @returns {Promise<Array<object>>} Filas devueltas por PostgreSQL.
 */
async function rows(sql, values = []) {
  return (await database.client.query(sql, values)).rows;
}

/**
 * Crea un servicio con una sola unidad de medida usando el servicio real del catálogo.
 *
 * @param {{measurementUnitId:number,name:string,referenceRate:string}} options - Datos del servicio.
 * @returns {Promise<number>} Identificador creado.
 */
async function createService({ measurementUnitId, name, referenceRate }) {
  const result = await catalog.createService({
    payload: { changeNote: null, description: null, isActive: true, measurementUnitId, name, referenceRate, sortOrder: 0 },
    user: { id: ids.admin },
  });
  return result.id;
}

/**
 * Crea el cuerpo de alta validado para un destino existente.
 *
 * @param {Array<object>} items - Conceptos de la cotización.
 * @param {{projectId?:number,projectRequestId?:number}} target - Destino único.
 * @returns {object} Cuerpo de alta.
 */
function createPayload(items, target) {
  return { clientId: ids.client, items, notes: "Cotización de integración", submissionId: randomUUID(), ...target };
}

/**
 * Lee un stream de PDF para comprobar los bytes servidos desde el almacenamiento simulado.
 *
 * @param {import("node:stream").Readable} stream - Stream devuelto por el servicio de PDF.
 * @returns {Promise<Buffer>} Bytes del documento.
 */
async function readStream(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

before(async () => {
  if (!enabled) return;
  database = await createIsolatedMigrationDatabase({
    baseUrl: process.env.ARCA_SERVICE_CATALOG_TEST_DATABASE_URL,
    prefix: "arca_quote_request_migration",
    stopBefore: migration,
  });

  const [role] = await rows("insert into public.roles (code, name) values ('admin', 'Administrador') returning id");
  const [admin] = await rows(`insert into public.users (role_id, email, first_name, last_name, password_hash)
    values ($1, 'quote-request-migration@arca.test', 'Admin', 'Cotizaciones', '!integration-login-disabled!') returning id::int`, [role.id]);
  const [client] = await rows("insert into public.clients (name, email) values ('Cliente de prueba', 'quote-request@arca.test') returning id::int");
  const [project] = await rows(`insert into public.projects
    (client_id, created_by, name, start_date, project_type, location, public_slug)
    values ($1, $2, 'Proyecto histórico', current_date,
      (select enum_range(null::public.project_type))[1], 'Caracas', 'quote-request-migration-project')
    returning id::int`, [client.id, admin.id]);
  ids = { admin: admin.id, client: client.id, project: project.id };

  Object.assign(process.env, { DATABASE_URL: database.databaseUrl, DATABASE_POOL_MAX: "5", NODE_ENV: "test" });
  db = await import("../src/config/db.js");
  catalog = await import("../src/services/serviceCatalogService.js");

  const [squareMeter] = await rows("select id::int from public.measurement_units where code = 'square_meter'");
  const legacyService = await createService({
    measurementUnitId: squareMeter.id,
    name: "Servicio histórico",
    referenceRate: "14.00",
  });
  ids.legacyService = legacyService;
  const [serviceVersion] = await rows("select id from public.service_versions where service_id = $1", [legacyService]);
  const [unitOption] = await rows(`select id from public.service_version_unit_options
    where service_version_id = $1 and position = 1`, [serviceVersion.id]);

  const [reserved] = await rows("select nextval(pg_get_serial_sequence('public.quotes', 'id'))::int as id");
  const [legacyQuote] = await rows(`insert into public.quotes (id, code, created_by, updated_by)
    values ($1, $2, $3, $3) returning id::int`, [reserved.id, `COT-${String(reserved.id).padStart(3, "0")}`, admin.id]);
  const [legacyVersion] = await rows(`insert into public.quote_versions
    (quote_id, version_number, client_id, client_name, project_id, project_name, notes,
     services_total, created_by, reference_vat_enabled, reference_vat_rate, reference_vat_amount)
    values ($1, 1, $2, 'Cliente de prueba', $3, 'Proyecto histórico', 'Versión anterior',
      28.00, $4, false, null, 0) returning id`, [legacyQuote.id, client.id, project.id, admin.id]);
  await rows(`insert into public.quote_items
    (quote_version_id, line_number, service_id, service_version_id, service_version_unit_option_id,
     quantity, unit_rate, reference_rate, subtotal)
    values ($1, 1, $2, $3, $4, 2.000, 14.00, 14.00, 28.00)`,
  [legacyVersion.id, legacyService, serviceVersion.id, unitOption.id]);
  ids.legacyQuote = legacyQuote.id;
  legacyVersionBefore = (await rows("select to_jsonb(v) as snapshot from public.quote_versions v where id = $1", [legacyVersion.id]))[0].snapshot;

  await applyMigration(database.client, migration);
  const legacyVersionAfter = (await rows(
    "select to_jsonb(v) - 'project_request_id' as snapshot from public.quote_versions v where id = $1",
    [legacyVersion.id],
  ))[0].snapshot;
  assert.deepEqual(legacyVersionAfter, legacyVersionBefore, "La migración conserva la versión histórica completa.");

  await database.client.query("create schema storage; create table storage.buckets (id text primary key, public boolean not null)");
  await database.client.query("insert into storage.buckets values ('quotes-private-test', false)");
  Object.assign(process.env, {
    SUPABASE_QUOTE_PDF_BUCKET: "quotes-private-test",
    SUPABASE_STORAGE_BUCKET: "general-test",
  });
  quotes = await import("../src/services/quoteService.js");
  pdf = await import("../src/services/quotePdfService.js");
  storage = (await import("../src/services/objectStorage.js")).objectStorage;
});

after(async () => {
  try {
    await db?.pool.end();
  } finally {
    await database?.drop();
  }
});

test("PostgreSQL: migra historial de proyectos y soporta solicitudes, versiones, unidades, IVA, PDF y restricciones", { skip }, async (context) => {
  const s3 = mockQuotePdfStorage(context, storage);
  const legacy = await quotes.getQuote(ids.legacyQuote);
  assert.deepEqual([legacy.project.id, legacy.project.name, legacy.currentVersion], [
    ids.project, "Proyecto histórico", 1,
  ]);
  assert.deepEqual(legacy.items.map(({ quantity, unit }) => [quantity, unit.allowsDecimals]), [["2.000", true]]);

  const legacyEdit = await quotes.updateQuote({
    quoteId: ids.legacyQuote,
    user: { id: ids.admin },
    payload: {
      clientId: ids.client,
      expectedVersion: 1,
      items: [{ quantity: "2.000", serviceId: ids.legacyService, unitRate: "14.00" }],
      notes: "Editada después de la migración",
      projectId: ids.project,
    },
  });
  assert.equal(legacyEdit.quote.currentVersion, 2);
  const legacyPdfObjectCount = s3.objects.size;
  const legacyVersions = await rows(`select project_id::int, project_request_id, project_name, version_number
    from public.quote_versions where quote_id = $1 order by version_number`, [ids.legacyQuote]);
  assert.deepEqual(legacyVersions, [
    { project_id: ids.project, project_request_id: null, project_name: "Proyecto histórico", version_number: 1 },
    { project_id: ids.project, project_request_id: null, project_name: "Proyecto histórico", version_number: 2 },
  ]);

  const [point] = await rows("select id::int from public.measurement_units where code = 'point'");
  const pointService = await createService({ measurementUnitId: point.id, name: "Puntos eléctricos", referenceRate: "47.00" });
  const [request] = await rows(`insert into public.project_requests
    (client_id, requested_by, project_name, project_type, location, status)
    values ($1, $2, 'Casa en revisión', 'residential', 'Caracas', 'pending_review') returning id::int`, [ids.client, ids.admin]);
  const items = [
    { quantity: "2.500", serviceId: ids.legacyService, unitRate: "14.00" },
    { quantity: "2", serviceId: pointService, unitRate: "47.00" },
  ];

  await assert.rejects(
    quotes.createQuote({ payload: createPayload(items, { projectRequestId: 999999999 }), user: { id: ids.admin } }),
    (error) => error.code === "VALIDATION_ERROR" && Boolean(error.fields.projectRequestId),
  );
  s3.setFailPut(true);
  const created = await quotes.createQuote({
    payload: createPayload(items, { projectRequestId: request.id }),
    user: { id: ids.admin },
  });
  assert.equal(created.quote.pdf.errorCode, "QUOTE_PDF_STORAGE_ERROR");
  assert.deepEqual(
    [created.quote.project.id, created.quote.project.kind, created.quote.project.name, created.quote.pdf.status],
    [request.id, "request", "Casa en revisión", "error"],
  );
  assert.deepEqual(
    [created.quote.servicesTotal, created.quote.referenceVat.amount, created.quote.estimatedTotalWithVat],
    ["129.00", "20.64", "149.64"],
  );
  assert.deepEqual(created.quote.items.map(({ unit }) => unit.allowsDecimals), [true, false]);

  s3.setFailPut(false);
  const requestEdit = await quotes.updateQuote({
    quoteId: created.quote.id,
    user: { id: ids.admin },
    payload: {
      clientId: ids.client,
      expectedVersion: 1,
      items: [{ ...items[0], quantity: "3.000" }, items[1]],
      notes: "Cotización de integración",
      projectRequestId: request.id,
    },
  });
  assert.equal(requestEdit.quote.currentVersion, 2);
  assert.deepEqual(
    [requestEdit.quote.project.id, requestEdit.quote.project.kind, requestEdit.quote.servicesTotal,
      requestEdit.quote.referenceVat.amount, requestEdit.quote.estimatedTotalWithVat, requestEdit.quote.pdf.status],
    [request.id, "request", "136.00", "21.76", "157.76", "available"],
  );

  const versions = await rows(`select version_number, is_current, project_id::int, project_request_id::int,
      project_name, services_total::text, reference_vat_amount::text
    from public.quote_versions where quote_id = $1 order by version_number`, [created.quote.id]);
  assert.deepEqual(versions, [
    { is_current: false, project_id: null, project_name: "Casa en revisión", project_request_id: request.id, reference_vat_amount: "20.64", services_total: "129.00", version_number: 1 },
    { is_current: true, project_id: null, project_name: "Casa en revisión", project_request_id: request.id, reference_vat_amount: "21.76", services_total: "136.00", version_number: 2 },
  ]);
  const itemHistory = await rows(`select v.version_number, i.quantity::text, i.unit_rate::text, i.subtotal::text,
      option.unit_code, option.unit_allows_decimals
    from public.quote_items i
    join public.quote_versions v on v.id = i.quote_version_id
    join public.service_version_unit_options option
      on option.id = i.service_version_unit_option_id and option.service_version_id = i.service_version_id
    where v.quote_id = $1 order by v.version_number, i.line_number`, [created.quote.id]);
  assert.deepEqual(itemHistory.map(({ version_number, quantity, subtotal, unit_code, unit_allows_decimals }) => [
    version_number, quantity, subtotal, unit_code, unit_allows_decimals,
  ]), [
    [1, "2.500", "35.00", "square_meter", true],
    [1, "2.000", "94.00", "point", false],
    [2, "3.000", "42.00", "square_meter", true],
    [2, "2.000", "94.00", "point", false],
  ]);

  assert.equal((await pdf.retryQuotePdf({ quoteId: created.quote.id, versionNumber: 1 })).status, "available");
  const previousPdf = await pdf.getQuotePdf({ quoteId: created.quote.id, versionNumber: 1 });
  const previousPdfBytes = await readStream(previousPdf.stream);
  assert.equal(previousPdf.fileName, `${created.quote.code}-v1.pdf`);
  assert.equal(previousPdfBytes.subarray(0, 5).toString(), "%PDF-");
  const currentPdf = await pdf.getQuotePdf({ quoteId: created.quote.id, versionNumber: 2 });
  const currentPdfBytes = await readStream(currentPdf.stream);
  assert.equal(currentPdf.fileName, `${created.quote.code}-v2.pdf`);
  assert.equal(currentPdfBytes.subarray(0, 5).toString(), "%PDF-");
  const pdfRows = await rows(`select v.version_number, document.status, document.file_name
    from public.quote_pdf_documents document
    join public.quote_versions v on v.id = document.quote_version_id
    where v.quote_id = $1 order by v.version_number`, [created.quote.id]);
  assert.deepEqual(pdfRows, [
    { file_name: `${created.quote.code}-v1.pdf`, status: "available", version_number: 1 },
    { file_name: `${created.quote.code}-v2.pdf`, status: "available", version_number: 2 },
  ]);
  assert.equal(s3.objects.size, legacyPdfObjectCount + 2);

  const insertInvalidVersion = (versionNumber, projectId, projectRequestId) => database.client.query(`insert into public.quote_versions
    (quote_id, version_number, client_id, client_name, project_id, project_request_id, project_name,
     services_total, created_by, is_current)
    values ($1, $2, $3, 'Cliente de prueba', $4, $5, 'Destino inválido', 0, $6, false)`,
  [created.quote.id, versionNumber, ids.client, projectId, projectRequestId, ids.admin]);
  await assert.rejects(insertInvalidVersion(90, null, null), {
    code: "23514", constraint: "chk_quote_versions_project_target",
  });
  await assert.rejects(insertInvalidVersion(91, ids.project, request.id), {
    code: "23514", constraint: "chk_quote_versions_project_target",
  });
  await assert.rejects(insertInvalidVersion(92, null, 999999999), {
    code: "23503", constraint: "fk_quote_versions_project_request",
  });
  await assert.rejects(database.client.query("delete from public.project_requests where id = $1", [request.id]), {
    code: "23503", constraint: "fk_quote_versions_project_request",
  });
});
