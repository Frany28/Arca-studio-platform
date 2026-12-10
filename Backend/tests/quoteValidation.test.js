import assert from "node:assert/strict";
import test from "node:test";

import { encodeCursor } from "../src/utils/pagination.js";
import {
  quoteCreateSchema,
  quoteClientOptionsSchema,
  quoteListSchema,
  quotePdfSchema,
  quoteProjectOptionsSchema,
  quoteUpdateSchema,
} from "../src/validation/quoteSchemas.js";

const VALID_BODY = {
  clientId: 3,
  items: [{ quantity: "200", serviceId: 1, unitRate: "12" }],
  projectId: 9,
};
// El alta añade el identificador de envío (idempotencia); la edición no lo admite.
const VALID_CREATE_BODY = { ...VALID_BODY, submissionId: "6f1d9a52-3c1b-4c55-9d0e-8a7b2f4e1c90" };

/**
 * Valida un esquema y devuelve las rutas de los campos con error.
 *
 * @param {import("zod").ZodType} schema - Esquema de la ruta.
 * @param {object} input - `{ body, params, query }`.
 * @returns {Array<string>} Rutas con error (vacío si es válido).
 */
function errorPaths(schema, input) {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

test("alta: normaliza cantidades y tarifas a la escala de NUMERIC y vacía las observaciones en blanco", () => {
  const { body } = quoteCreateSchema.parse({ body: { ...VALID_CREATE_BODY, notes: "   " } });
  assert.deepEqual(body.items, [{ quantity: "200.000", serviceId: 1, unitRate: "12.00" }]);
  assert.equal(body.notes, null);
  assert.equal(quoteCreateSchema.parse({ body: { ...VALID_CREATE_BODY, notes: "  Visita incluida " } }).body.notes, "Visita incluida");
});

test("alta: rechaza conceptos vacíos, decimales sobrantes, negativos, campos extra y notas largas", () => {
  const cases = [
    [{ ...VALID_CREATE_BODY, items: [] }, "body.items"],
    [{ ...VALID_CREATE_BODY, items: [{ ...VALID_BODY.items[0], quantity: "1.2345" }] }, "body.items.0.quantity"],
    [{ ...VALID_CREATE_BODY, items: [{ ...VALID_BODY.items[0], unitRate: "-1" }] }, "body.items.0.unitRate"],
    [{ ...VALID_CREATE_BODY, items: [{ ...VALID_BODY.items[0], unitRate: 0.1 + 0.2 }] }, "body.items.0.unitRate"],
    [{ ...VALID_CREATE_BODY, items: [{ ...VALID_BODY.items[0], subtotal: "2400" }] }, "body.items.0"],
    [{ ...VALID_CREATE_BODY, items: Array.from({ length: 101 }, (_, index) => ({ quantity: "1", serviceId: index + 1, unitRate: "1" })) }, "body.items"],
    [{ ...VALID_CREATE_BODY, notes: "x".repeat(2001) }, "body.notes"],
    [{ ...VALID_CREATE_BODY, code: "COT-001" }, "body"],
    [{ ...VALID_CREATE_BODY, clientId: "3" }, "body.clientId"],
    [{ ...VALID_CREATE_BODY, projectId: undefined }, "body.projectId"],
  ];
  for (const [body, path] of cases) assert.ok(errorPaths(quoteCreateSchema, { body }).includes(path), `${path} en ${JSON.stringify(errorPaths(quoteCreateSchema, { body }))}`);
});

test("edición: exige expectedVersion y el id numérico de la cotización", () => {
  assert.deepEqual(errorPaths(quoteUpdateSchema, { body: { ...VALID_BODY, expectedVersion: 2 }, params: { quoteId: "5" } }), []);
  assert.ok(errorPaths(quoteUpdateSchema, { body: VALID_BODY, params: { quoteId: "5" } }).includes("body.expectedVersion"));
  assert.ok(errorPaths(quoteUpdateSchema, { body: { ...VALID_BODY, expectedVersion: 1 }, params: { quoteId: "abc" } }).includes("params.quoteId"));
});

test("listado: orden por defecto, intervalo coherente y cursor del mismo orden", () => {
  const parsed = quoteListSchema.parse({ query: {} }).query;
  assert.equal(parsed.sort, "createdAt");
  assert.equal(parsed.direction, "desc");

  const range = { createdBefore: "2026-03-27T04:00:00.000Z", createdFrom: "2026-03-20T04:00:00.000Z" };
  assert.deepEqual(errorPaths(quoteListSchema, { query: range }), []);
  assert.ok(errorPaths(quoteListSchema, { query: { createdBefore: range.createdFrom, createdFrom: range.createdBefore } }).includes("query.createdFrom"));
  assert.ok(errorPaths(quoteListSchema, { query: { createdFrom: "2026-03-20" } }).includes("query.createdFrom"), "Exige zona horaria");

  const createdCursor = encodeCursor(["2026-03-20T04:00:00.000Z", "7"]);
  const codeCursor = encodeCursor(["7", "7"]);
  assert.deepEqual(errorPaths(quoteListSchema, { query: { cursor: createdCursor } }), []);
  assert.deepEqual(errorPaths(quoteListSchema, { query: { cursor: codeCursor, sort: "code" } }), []);
  assert.deepEqual(errorPaths(quoteListSchema, { query: { cursor: encodeCursor(["2400.00", "7"]), sort: "total" } }), []);
  assert.ok(errorPaths(quoteListSchema, { query: { cursor: encodeCursor(["2400.00", "7"]), sort: "code" } }).includes("query.cursor"), "Cursor de total en orden por código");
  assert.ok(errorPaths(quoteListSchema, { query: { cursor: "no-es-un-cursor" } }).includes("query.cursor"));
  assert.ok(errorPaths(quoteListSchema, { query: { sort: "client" } }).includes("query.sort"));
});

test("PDF: la zona horaria es opcional y acotada", () => {
  assert.deepEqual(errorPaths(quotePdfSchema, { params: { quoteId: "1" }, query: { timeZone: "America/Caracas" } }), []);
  assert.ok(errorPaths(quotePdfSchema, { params: { quoteId: "1" }, query: { timeZone: "x".repeat(65) } }).includes("query.timeZone"));
});

test("alta: submissionId es opcional (clientes anteriores) y, si llega, debe ser un UUID", () => {
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: VALID_BODY }), []);
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: VALID_CREATE_BODY }), []);
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: { ...VALID_BODY, submissionId: "123" } }), ["body.submissionId"]);
});

test("alta: un proyecto nuevo exige submissionId; un proyecto existente no", () => {
  const { projectId: _projectId, ...withoutProject } = VALID_BODY;
  const newProject = { ...withoutProject, newProjectName: "Casa del Lago" };
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: newProject }), ["body.submissionId"]);
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: { ...newProject, submissionId: VALID_CREATE_BODY.submissionId } }), []);
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: VALID_BODY }), [], "Con projectId sigue siendo opcional");
});

test("alta y edición: una solicitud sustituye al proyecto, nunca se aceptan ambas referencias", () => {
  const { projectId: _projectId, ...withoutProject } = VALID_BODY;
  const request = { ...withoutProject, projectRequestId: 70 };
  assert.deepEqual(errorPaths(quoteCreateSchema, { body: request }), []);
  assert.deepEqual(errorPaths(quoteUpdateSchema, { body: { ...request, expectedVersion: 1 }, params: { quoteId: "5" } }), []);
  assert.ok(errorPaths(quoteCreateSchema, { body: { ...VALID_BODY, projectRequestId: 70 } }).includes("body.newProjectName"));
  assert.ok(errorPaths(quoteUpdateSchema, { body: { ...VALID_BODY, expectedVersion: 1, projectRequestId: 70 }, params: { quoteId: "5" } }).includes("body.projectId"));
});

test("opciones: el cursor de clientes no se confunde con el cursor compuesto de proyectos y solicitudes", () => {
  const clientCursor = encodeCursor(["Leonel Pérez", "3"]);
  const targetCursor = encodeCursor(["Casa en revisión", "request", "70"]);
  assert.deepEqual(errorPaths(quoteClientOptionsSchema, { query: { cursor: clientCursor } }), []);
  assert.deepEqual(errorPaths(quoteProjectOptionsSchema, { params: { clientId: "3" }, query: { cursor: targetCursor } }), []);
  assert.ok(errorPaths(quoteClientOptionsSchema, { query: { cursor: targetCursor } }).includes("query.cursor"));
  assert.ok(errorPaths(quoteProjectOptionsSchema, { params: { clientId: "3" }, query: { cursor: clientCursor } }).includes("query.cursor"));
});

test("alta y edición: datos generales opcionales del proyecto (área, unidad tal cual, ubicación y coordenadas decimales)", () => {
  const validProjectMeta = {
    areaUnit: "m²",
    constructionArea: 245.5,
    formattedAddress: "  Calle 78A Dr. Portillo, Maracaibo 4002, Zulia, Venezuela  ",
    latitude: 10.665528,
    location: "  Maracaibo, Zulia  ",
    longitude: -71.595861,
    projectType: "residential",
    providerPlaceId: "  place-123  ",
  };
  const created = quoteCreateSchema.parse({ body: { ...VALID_CREATE_BODY, ...validProjectMeta } }).body;
  assert.equal(created.areaUnit, "m²");
  assert.equal(created.constructionArea, 245.5);
  assert.equal(created.formattedAddress, "Calle 78A Dr. Portillo, Maracaibo 4002, Zulia, Venezuela");
  assert.equal(created.location, "Maracaibo, Zulia");
  assert.equal(created.latitude, 10.665528);
  assert.equal(created.longitude, -71.595861);
  assert.equal(created.projectType, "residential");
  assert.equal(created.providerPlaceId, "place-123");

  const updated = quoteUpdateSchema.parse({
    body: { ...VALID_BODY, areaUnit: "ft²", expectedVersion: 1, latitude: null, location: "   ", longitude: null },
    params: { quoteId: "5" },
  }).body;
  assert.equal(updated.areaUnit, "ft²");
  assert.equal(updated.location, null);
  assert.equal(updated.latitude, null);
  assert.equal(updated.longitude, null);

  const invalidCases = [
    [{ ...VALID_CREATE_BODY, constructionArea: 0 }, "body.constructionArea"],
    [{ ...VALID_CREATE_BODY, constructionArea: -12 }, "body.constructionArea"],
    [{ ...VALID_CREATE_BODY, constructionArea: 100000000 }, "body.constructionArea"],
    [{ ...VALID_CREATE_BODY, areaUnit: "mts" }, "body.areaUnit"],
    [{ ...VALID_CREATE_BODY, location: "x".repeat(256) }, "body.location"],
    [{ ...VALID_CREATE_BODY, latitude: 91, longitude: -71 }, "body.latitude"],
    [{ ...VALID_CREATE_BODY, latitude: 10, longitude: -181 }, "body.longitude"],
    [{ ...VALID_CREATE_BODY, latitude: 10.5 }, "body.latitude"],
    [{ ...VALID_CREATE_BODY, longitude: -71.5 }, "body.latitude"],
    [{ ...VALID_CREATE_BODY, latitude: 10.5, longitude: null }, "body.latitude"],
  ];
  for (const [body, path] of invalidCases) {
    assert.ok(errorPaths(quoteCreateSchema, { body }).includes(path), `${path} en ${JSON.stringify(errorPaths(quoteCreateSchema, { body }))}`);
  }
});
