import assert from "node:assert/strict";
import test from "node:test";

import {
  getPendingProjectSettingIds,
  getProjectSettings,
  getProjectSettingsAvailability,
  getProjectSettingsOperation,
  PENDING_PROJECT_SETTINGS,
  updateProjectSettingsDraft,
} from "../src/pages/admin-projects/utils/projectSettings.js";
import {
  getProjectActionFeedback,
  getProjectQuoteActionPath,
  getProjectRowActions,
} from "../src/pages/admin-projects/utils/projectRowActions.js";
import { toProjectRequestRow } from "../src/pages/admin-projects/utils/projectRequestRows.js";
import { draftFromProjectRequest } from "../src/pages/admin-services-quotes/quote-editor/utils/quoteDraft.js";
import {
  getQuoteCreatePathForRequest,
  parseQuoteRequestParam,
} from "../src/pages/admin-services-quotes/utils/servicesQuotesTabs.js";

const completedPublic = Object.freeze({ id: 1, name: "Casa Norte", status: "completed", isPublic: true });
const pendingProject = Object.freeze({ id: 19, name: "Casa Este", status: "pending", isPublic: false, quoteId: null });
const pendingQuoted = Object.freeze({ id: 20, name: "Casa Oeste", status: "pending", isPublic: false, quoteId: 66 });
const inProcess = Object.freeze({ id: 2, name: "Torre Sur", status: "in_process", isPublic: false });
const inProcessQuoted = Object.freeze({ id: 21, name: "Torre Sur", status: "in_process", isPublic: false, quoteId: 77 });
const draftProject = Object.freeze({ id: 4, name: "Borrador", status: "draft", isPublic: false, quoteId: null });
const draftQuoted = Object.freeze({ id: 5, name: "Borrador cotizado", status: "draft", isPublic: false, quoteId: 88 });
const archived = Object.freeze({ id: 3, name: "Galpón", status: "archived", isPublic: false });

test("Configuración: inicializa con los valores reales confirmados por el servidor", () => {
  assert.deepEqual(getProjectSettings(completedPublic), { portfolio: true, archived: false });
  assert.deepEqual(getProjectSettings(archived), { portfolio: false, archived: true });
  assert.deepEqual(getProjectSettings({ id: 4, status: "pending" }), { portfolio: false, archived: false });
});

test("Configuración: sin cambios no hay operación ni pendientes", () => {
  const draft = getProjectSettings(completedPublic);
  assert.equal(getProjectSettingsOperation(completedPublic, draft), null);
  assert.equal(getPendingProjectSettingIds(completedPublic, draft).size, 0);
});

test("Configuración: portafolio usa change_visibility con isPublic explícito", () => {
  const draft = updateProjectSettingsDraft(completedPublic, getProjectSettings(completedPublic), "portfolio", false);
  assert.deepEqual(getProjectSettingsOperation(completedPublic, draft), { action: "change_visibility", isPublic: false });
  assert.deepEqual([...getPendingProjectSettingIds(completedPublic, draft)], ["portfolio"]);
});

test("Configuración: archivar apaga el portafolio y revertir restaura el original", () => {
  const original = getProjectSettings(completedPublic);
  const archivedDraft = updateProjectSettingsDraft(completedPublic, original, "archived", true);
  assert.deepEqual(archivedDraft, { archived: true, portfolio: false });
  assert.deepEqual(getProjectSettingsOperation(completedPublic, archivedDraft), { action: "archive" });
  assert.equal(getProjectSettingsAvailability(completedPublic, archivedDraft).portfolio.disabled, true);
  assert.deepEqual(updateProjectSettingsDraft(completedPublic, archivedDraft, "archived", false), original);
  assert.deepEqual(original, { portfolio: true, archived: false }, "el borrador no muta el original");
});

test("Configuración: reglas existentes del backend bloquean visibilidad no permitida", () => {
  const inProcessRules = getProjectSettingsAvailability(inProcess, getProjectSettings(inProcess));
  assert.equal(inProcessRules.portfolio.disabled, true);
  assert.match(inProcessRules.portfolio.reason, /finalizados/);
  assert.equal(inProcessRules.archived.disabled, false);

  const archivedRules = getProjectSettingsAvailability(archived, getProjectSettings(archived));
  assert.equal(archivedRules.portfolio.disabled, true);
  assert.match(archivedRules.portfolio.reason, /Desarchiva/);
  const unarchiveDraft = updateProjectSettingsDraft(archived, getProjectSettings(archived), "archived", false);
  assert.deepEqual(getProjectSettingsOperation(archived, unarchiveDraft), { action: "unarchive" });

  assert.equal(getProjectSettingsAvailability(completedPublic, getProjectSettings(completedPublic)).portfolio.disabled, false);
});

test("Configuración: opciones sin contrato quedan identificadas como pendientes y no generan operación", () => {
  assert.deepEqual(Object.keys(PENDING_PROJECT_SETTINGS).sort(), ["clientAccess", "featured"]);
  const draft = updateProjectSettingsDraft(completedPublic, getProjectSettings(completedPublic), "featured", true);
  assert.equal(getProjectSettingsOperation(completedPublic, draft), null);
});

test("Menú de fila: refleja el flujo de 6 estados con cotización opcional y transiciones operativas", () => {
  const requestRow = toProjectRequestRow({ id: 14, projectName: "Casa Sol", clientId: 7, clientName: "Ana", status: "pending_review", quoteId: null });
  const quotedRequestRow = toProjectRequestRow({ id: 15, projectName: "Casa Luna", clientId: 7, clientName: "Ana", status: "pending_review", quoteId: 91 });

  assert.deepEqual(getProjectRowActions(requestRow).map(({ id, label }) => [id, label]), [["quote", "Crear cotización"]]);
  assert.deepEqual(getProjectRowActions(quotedRequestRow).map(({ id, label }) => [id, label]), [["quote", "Editar cotización"]]);
  assert.deepEqual(getProjectRowActions(draftProject).map(({ id, label }) => [id, label]), [["quote", "Crear cotización"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(draftQuoted).map(({ id, label }) => [id, label]), [["quote", "Editar cotización"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(pendingProject).map(({ id, label }) => [id, label]), [["quote", "Crear cotización"], ["start_project", "Iniciar proyecto"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(pendingQuoted).map(({ id, label }) => [id, label]), [["quote", "Editar cotización"], ["start_project", "Iniciar proyecto"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(inProcess).map(({ id, label }) => [id, label]), [["quote", "Crear cotización"], ["pause_project", "Poner en espera"], ["finish_project", "Finalizar proyecto"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(inProcessQuoted).map(({ id, label }) => [id, label]), [["quote", "Editar cotización"], ["pause_project", "Poner en espera"], ["finish_project", "Finalizar proyecto"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(completedPublic).map(({ id, label }) => [id, label]), [["settings", "Cambiar visibilidad"], ["archive", "Archivar"]]);
  assert.deepEqual(getProjectRowActions(archived).map(({ id, label }) => [id, label]), [["unarchive", "Desarchivar"]]);
  assert.ok(getProjectRowActions(inProcess).every((item) => typeof item.icon === "function" || typeof item.icon === "object"));

  assert.equal(getProjectQuoteActionPath(requestRow), "/servicios-cotizaciones/cotizaciones/nueva?solicitud=14");
  assert.equal(getProjectQuoteActionPath(quotedRequestRow), "/servicios-cotizaciones/cotizaciones/91/editar");
  assert.equal(getProjectQuoteActionPath(draftProject), "/servicios-cotizaciones/cotizaciones/nueva?proyecto=4");
  assert.equal(getProjectQuoteActionPath(pendingProject), "/servicios-cotizaciones/cotizaciones/nueva?proyecto=19");
  assert.equal(getProjectQuoteActionPath(inProcessQuoted), "/servicios-cotizaciones/cotizaciones/77/editar");
  assert.equal(getProjectActionFeedback({ action: "change_status", status: "in_process" }, pendingProject).title, "Proyecto iniciado");
  assert.equal(getProjectActionFeedback({ action: "change_status", status: "pending" }, inProcess).title, "Proyecto en espera");
  assert.equal(getProjectActionFeedback({ action: "change_status", status: "finished" }, inProcess).title, "Proyecto finalizado");
});

test("Cotización desde solicitud: ruta, parámetro y borrador inicial", () => {
  assert.equal(getQuoteCreatePathForRequest(14), "/servicios-cotizaciones/cotizaciones/nueva?solicitud=14");
  assert.equal(parseQuoteRequestParam(new URLSearchParams("solicitud=14")), "14");
  assert.equal(parseQuoteRequestParam(new URLSearchParams("solicitud=0")), null);
  assert.equal(parseQuoteRequestParam(new URLSearchParams("solicitud=abc")), null);
  assert.deepEqual(
    draftFromProjectRequest({ id: 14, projectName: "Casa Sol", clientId: 7, clientName: "Ana" }),
    {
      client: { id: 7, name: "Ana", profilePhotoUrl: "" },
      lines: [],
      notes: "",
      project: { id: 14, kind: "existing", name: "Casa Sol", source: "request", status: "request" },
    },
  );
  assert.equal(draftFromProjectRequest({ id: 14, projectName: "Sin cliente" }), null);
});

test("Feedback: éxito solo describe el resultado y el error conserva el mensaje del servidor", () => {
  assert.equal(getProjectActionFeedback({ action: "archive" }, inProcess).theme, "Success");
  assert.match(getProjectActionFeedback({ action: "change_visibility", isPublic: true }, completedPublic).description, /ahora se muestra/);
  const failure = getProjectActionFeedback({ action: "archive" }, inProcess, new Error("Proyecto no encontrado."));
  assert.deepEqual(failure, { theme: "Danger", title: "No se pudo archivar el proyecto", description: "Proyecto no encontrado." });
});
