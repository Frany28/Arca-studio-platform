import assert from "node:assert/strict";
import test from "node:test";

import { calculateQuotePreview } from "../src/pages/admin-services-quotes/quote-editor/utils/quoteAmounts.js";
import {
  DEFAULT_QUOTE_NOTES,
  EMPTY_QUOTE_DRAFT,
  PROJECT_KIND,
  PROJECT_SOURCE,
  addServicesToLines,
  createLineFromService,
  draftFromProject,
  draftFromProjectRequest,
  draftFromQuote,
  findExactProjectMatch,
  isQuoteDraftDirty,
  normalizeServerFields,
  toEditableDecimal,
  toQuotePayload,
  validateQuoteDraft,
} from "../src/pages/admin-services-quotes/quote-editor/utils/quoteDraft.js";
import { describeQuoteSubmitError } from "../src/pages/admin-services-quotes/quote-editor/hooks/useQuoteSubmit.js";

const SERVICE = {
  code: "SERV-001",
  description: "Planos y memoria",
  id: 1,
  measurementUnit: { allowsDecimals: true },
  name: "Anteproyecto arquitectónico",
  referenceRate: "14.00",
  unitLabel: "m² de construcción",
};
const POINT_SERVICE = { ...SERVICE, code: "SERV-002", id: 2, measurementUnit: { allowsDecimals: false }, name: "Puntos eléctricos", referenceRate: "45.50" };

test("decimales editables sin ceros sobrantes y conceptos con la tarifa de referencia", () => {
  assert.equal(toEditableDecimal("200.000"), "200");
  assert.equal(toEditableDecimal("12.50"), "12.5");
  assert.equal(toEditableDecimal("100"), "100");
  assert.equal(toEditableDecimal("abc"), "abc");
  assert.deepEqual(createLineFromService(POINT_SERVICE), {
    key: "service-2", quantity: "1", referenceRate: "45.50", serviceCode: "SERV-002", serviceDescription: "Planos y memoria",
    serviceId: 2, serviceName: "Puntos eléctricos", serviceScopeAndDeliverables: null, unitAllowsDecimals: false, unitLabel: "m² de construcción", unitRate: "45.5",
  });
});

/// Cada forma de cobro es un servicio independiente con una sola unidad (importes ficticios).
const MODELING_BY_PROJECT = { ...SERVICE, code: "SERV-002", id: 4, measurementUnit: { allowsDecimals: false }, name: "Modelado 3D & Renders — Por proyecto", referenceRate: "320.00", unitLabel: "proy." };
const MODELING_BY_SPACE = { ...MODELING_BY_PROJECT, code: "SERV-020", id: 20, name: "Modelado 3D & Renders — Por espacio", unitLabel: "esp." };
const TOUR_BY_MINUTE = { ...SERVICE, code: "SERV-014", id: 14, measurementUnit: { allowsDecimals: false }, name: "Recorrido Virtual / VR — Por minuto", referenceRate: "275.00", unitLabel: "min" };
const TOUR_BY_PROJECT = { ...TOUR_BY_MINUTE, code: "SERV-021", id: 21, name: "Recorrido Virtual / VR — Por proyecto", unitLabel: "proy." };

test("una unidad por servicio: cada variante es un concepto propio con su unidad y tarifa editable", () => {
  const lines = addServicesToLines([], [MODELING_BY_PROJECT, MODELING_BY_SPACE, TOUR_BY_MINUTE, TOUR_BY_PROJECT]);
  assert.deepEqual(lines.map((line) => [line.serviceId, line.unitLabel, line.referenceRate, line.unitRate]), [
    [4, "proy.", "320.00", "320"], [20, "esp.", "320.00", "320"], [14, "min", "275.00", "275"], [21, "proy.", "275.00", "275"],
  ]);
  // La tarifa aplicada se modifica en la cotización; la de referencia sigue siendo la del tabulador.
  const edited = lines.map((line) => ({ ...line, quantity: line.serviceId === 14 ? "3" : "1", unitRate: line.serviceId === 21 ? "250" : line.unitRate }));
  const preview = calculateQuotePreview(edited);
  assert.deepEqual(preview.lines.map((line) => line.subtotal), ["320.00", "320.00", "825.00", "250.00"]);
  const draft = { client: { id: 3 }, lines: edited, notes: "", project: { id: 9 } };
  assert.deepEqual(validateQuoteDraft(draft, preview), {});
  // El cuerpo no elige unidad: cada servicio tiene la suya.
  assert.deepEqual(toQuotePayload(draft).items.at(-1), { quantity: "1", serviceId: 21, unitRate: "250" });
});

test("agregar servicios: cada servicio una sola vez y en el orden elegido", () => {
  const lines = addServicesToLines([], [SERVICE, POINT_SERVICE]);
  assert.deepEqual(lines.map((line) => line.serviceId), [1, 2]);
  assert.deepEqual(addServicesToLines(lines, [POINT_SERVICE, { ...SERVICE, id: 3 }]).map((line) => line.serviceId), [1, 2, 3]);
});

test("payload: ids, observaciones vacías como null y decimales normalizados", () => {
  const draft = {
    client: { id: 3, name: "Leonel" },
    lines: [{ ...createLineFromService(SERVICE), quantity: " 200,5 ", unitRate: "14" }],
    notes: "   ",
    project: { id: 9, name: "Apto. 910" },
  };
  assert.deepEqual(toQuotePayload(draft), { clientId: 3, items: [{ quantity: "200.5", serviceId: 1, unitRate: "14" }], notes: null, projectId: 9 });
  assert.equal(toQuotePayload({ ...draft, notes: " Visita " }).notes, "Visita");
});

test("validación local con las reglas del backend y errores del servidor sin prefijo", () => {
  const empty = validateQuoteDraft(EMPTY_QUOTE_DRAFT, calculateQuotePreview([]));
  assert.equal(EMPTY_QUOTE_DRAFT.notes, DEFAULT_QUOTE_NOTES);
  assert.equal(draftFromProject({ client: { id: 3, name: "Ana" }, id: 9, name: "Casa" }).notes, DEFAULT_QUOTE_NOTES);
  assert.equal(draftFromProjectRequest({ clientId: 3, clientName: "Ana", id: 5, projectName: "Torre" }).notes, DEFAULT_QUOTE_NOTES);
  assert.equal(isQuoteDraftDirty(EMPTY_QUOTE_DRAFT, EMPTY_QUOTE_DRAFT), false);
  assert.equal(isQuoteDraftDirty(EMPTY_QUOTE_DRAFT, { ...EMPTY_QUOTE_DRAFT, notes: "" }), true);
  assert.deepEqual(Object.keys(empty).sort(), ["clientId", "items", "projectId"]);
  assert.equal(empty.projectId, "Selecciona primero el cliente.");

  const lines = [{ ...createLineFromService(POINT_SERVICE), quantity: "2.5" }, { ...createLineFromService(SERVICE), quantity: "1", unitRate: "1.001" }];
  const draft = { client: { id: 3 }, lines, notes: "x".repeat(2001), project: { id: 9 } };
  assert.deepEqual(validateQuoteDraft(draft, calculateQuotePreview(lines)), {
    "items.0.quantity": "La unidad de este servicio solo admite cantidades enteras.",
    "items.1.unitRate": "Admite como máximo 2 decimales.",
    notes: "Admite como máximo 2000 caracteres.",
  });

  assert.deepEqual(normalizeServerFields({ "body.items.0.quantity": "A", clientId: "B" }), { clientId: "B", "items.0.quantity": "A" });
  assert.deepEqual(describeQuoteSubmitError({ fields: { "body.notes": "Larga" }, message: "Datos inválidos", status: 400 }), {
    clientMatches: [], conflict: false, fieldErrors: { notes: "Larga" }, formError: "", notFound: false,
  });
  // Otra persona con el mismo nombre (quizá creada en paralelo): se pide la decisión, no es un error general.
  const matches = [{ exact: true, id: 4, kind: "client", name: "Ana Ruiz" }];
  const duplicate = describeQuoteSubmitError({ code: "CLIENT_NAME_MATCHES", details: { matches }, message: "Hay personas…", status: 409 });
  assert.deepEqual([duplicate.clientMatches, duplicate.formError], [matches, ""]);
  assert.equal(describeQuoteSubmitError({ code: "QUOTE_VERSION_CONFLICT", message: "Otro administrador…", status: 409 }).conflict, true);
  assert.equal(describeQuoteSubmitError({ code: "NETWORK_ERROR", message: "Sin conexión" }).formError, "Sin conexión");
});

test("edición: borrador desde la cotización guardada y detección de cambios sin guardar", () => {
  const quote = {
    client: { id: 3, name: "Leonel Pérez" },
    items: [{
      quantity: "200.000", referenceRate: "14.00", subtotal: "2800.00", unitRate: "14.00",
      service: { code: "SERV-001", description: null, id: 1, isActive: false, kind: "individual", name: "Anteproyecto", versionId: 10 },
      unit: { allowsDecimals: true, label: "m² de construcción" },
    }],
    notes: null,
    project: { id: 9, name: "Apto. 910" },
  };
  const draft = draftFromQuote(quote);
  assert.equal(draft.lines[0].quantity, "200");
  assert.equal(draft.lines[0].serviceIsActive, false);
  assert.equal(draft.notes, "");
  assert.equal(isQuoteDraftDirty(draft, { ...draft }), false);
  assert.equal(isQuoteDraftDirty(draft, { ...draft, lines: [{ ...draft.lines[0], quantity: "200.0" }] }), false, "200 y 200.0 son el mismo valor");
  assert.equal(isQuoteDraftDirty(draft, { ...draft, notes: "Nota" }), true);
});

test("proyecto nuevo: el payload lleva el nombre normalizado en lugar de projectId y solo el alta lo admite", () => {
  const lines = [createLineFromService(SERVICE)];
  const draft = { client: { id: 3, name: "Leonel" }, lines, notes: "", project: { kind: PROJECT_KIND.NEW, name: "  Casa   del Lago " } };
  assert.deepEqual(toQuotePayload(draft), { clientId: 3, items: [{ quantity: "1", serviceId: 1, unitRate: "14" }], newProjectName: "Casa del Lago", notes: null });
  const existing = { ...draft, project: { id: 9, kind: PROJECT_KIND.EXISTING, name: "Apto. 910" } };
  assert.deepEqual(Object.keys(toQuotePayload(existing)).sort(), ["clientId", "items", "notes", "projectId"]);
  assert.equal(draftFromQuote({ client: { id: 3, name: "L" }, items: [], notes: null, project: { id: 9, name: "Apto. 910" } }).project.kind, PROJECT_KIND.EXISTING);
});

test("solicitud existente: el payload conserva su tipo y no la confunde con un projectId igual", () => {
  const draft = {
    client: { id: 3, name: "Leonel" },
    lines: [createLineFromService(SERVICE)],
    notes: "",
    project: { id: 9, kind: PROJECT_KIND.EXISTING, name: "Casa en revisión", source: PROJECT_SOURCE.REQUEST, status: "request" },
  };
  assert.deepEqual(toQuotePayload(draft), {
    clientId: 3,
    items: [{ quantity: "1", serviceId: 1, unitRate: "14" }],
    notes: null,
    projectRequestId: 9,
  });
  assert.equal(draftFromQuote({ client: draft.client, items: [], notes: null, project: { id: 9, kind: "request", name: "Casa en revisión" } }).project.source, PROJECT_SOURCE.REQUEST);
});

test("proyecto nuevo: longitud de las solicitudes y coincidencia exacta con un proyecto del cliente", () => {
  const lines = [createLineFromService(SERVICE)];
  const preview = calculateQuotePreview(lines);
  const withName = (name) => ({ client: { id: 3 }, lines, notes: "", project: { kind: PROJECT_KIND.NEW, name } });
  assert.deepEqual(validateQuoteDraft(withName("Casa del Lago"), preview), {});
  assert.match(validateQuoteDraft(withName(" ab "), preview).newProjectName, /al menos 3/);
  assert.match(validateQuoteDraft(withName("x".repeat(151)), preview).newProjectName, /como máximo 150/);

  const options = [{ id: 9, name: "Apto. 910" }, { id: 10, name: "Apartamento JC" }];
  // Misma clave que la unicidad de PostgreSQL: sin distinguir mayúsculas, con espacios normalizados y tildes.
  assert.deepEqual(findExactProjectMatch(options, "  APTO.   910 "), options[0]);
  assert.equal(findExactProjectMatch(options, "Apto"), null, "Una coincidencia parcial no es exacta");
  assert.equal(findExactProjectMatch([{ id: 11, name: "Casa Ñandú" }], "casa nandu"), null, "Las tildes distinguen");
  assert.equal(
    validateQuoteDraft(withName("apto. 910"), preview, { existingProjectMatch: options[0] }).newProjectName,
    "Ya existe el proyecto «Apto. 910» para este cliente. Selecciónalo en las sugerencias.",
  );
  assert.deepEqual(normalizeServerFields({ newProjectName: "Ocupado" }), { newProjectName: "Ocupado" });
});
