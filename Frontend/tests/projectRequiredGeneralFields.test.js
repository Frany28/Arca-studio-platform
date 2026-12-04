import assert from "node:assert/strict";
import test from "node:test";

import { toGeneralForm, validateGeneralForm } from "../src/pages/project-configuration/utils/projectConfigurationForm.js";

const makeForm = (overrides = {}) => ({
  ...toGeneralForm(null),
  name: "Proyecto de prueba",
  clientId: 7,
  ...overrides,
});

test("guardar borrador conserva campos complementarios incompletos", () => {
  const form = makeForm();
  assert.deepEqual(validateGeneralForm(form), {});
});

test("Guardar y continuar exige todos los campos marcados con asterisco", () => {
  const errors = validateGeneralForm(makeForm(), { requireCompletion: true });
  assert.deepEqual(Object.keys(errors).sort(), [
    "assigneeIds", "constructionArea", "generalArea", "location", "projectType", "zoning",
  ].sort());
  assert.equal(errors.coordinates, undefined, "las coordenadas son opcionales");
  assert.equal(errors.conditions, undefined);
  assert.equal(errors.procedures, undefined);
  assert.equal(errors.equipment, undefined);
});

test("Guardar y continuar permite datos completos sin coordenadas ni campos opcionales", () => {
  const errors = validateGeneralForm(makeForm({
    assignees: [{ id: 5, name: "Responsable" }],
    projectType: "residential",
    generalArea: "2", generalAreaUnit: "hectare",
    constructionArea: "180", constructionAreaUnit: "square_meter",
    location: "Calle 78, Maracaibo",
    zoning: "Zona residencial",
  }), { requireCompletion: true });
  assert.deepEqual(errors, {});
});

test("las áreas inválidas, la ubicación insuficiente y la zonificación vacía se rechazan al avanzar", () => {
  const errors = validateGeneralForm(makeForm({
    assignees: [{ id: 5, name: "Responsable" }],
    projectType: "residential",
    generalArea: "0", constructionArea: "1", constructionAreaUnit: "square_centimeter",
    location: "  a  ", zoning: "    ", coordinates: "95, 190",
  }), { requireCompletion: true });
  for (const key of ["generalArea", "constructionArea", "location", "zoning", "coordinates"]) {
    assert.ok(errors[key], key);
  }
});
