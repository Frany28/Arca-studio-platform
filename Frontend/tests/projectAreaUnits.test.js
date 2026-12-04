import assert from "node:assert/strict";
import test from "node:test";

import {
  PROJECT_AREA_UNITS,
  convertProjectAreaDisplay,
  parseProjectArea,
  toGeneralForm,
  toGeneralPayload,
  validateGeneralForm,
} from "../src/pages/project-configuration/utils/projectConfigurationForm.js";

test("solo se ofrecen unidades métricas de superficie del catálogo de Servicios", () => {
  assert.deepEqual(PROJECT_AREA_UNITS.map(({ id }) => id), [
    "square_meter", "square_centimeter", "hectare", "square_kilometer",
  ]);
  assert.ok(!PROJECT_AREA_UNITS.some(({ id }) => id === "square_foot" || id === "meter"));
});

test("las conversiones preservan la superficie al cambiar de unidad", () => {
  assert.equal(convertProjectAreaDisplay("200", "square_meter", "hectare"), "0.02");
  assert.equal(convertProjectAreaDisplay("200", "square_meter", "square_centimeter"), "2000000");
  assert.equal(convertProjectAreaDisplay("200", "square_meter", "square_kilometer"), "0.0002");
  assert.equal(convertProjectAreaDisplay("200", "square_meter", "square_meter"), "200");
  assert.equal(convertProjectAreaDisplay("", "square_meter", "hectare"), "");
  assert.equal(convertProjectAreaDisplay("texto", "square_meter", "hectare"), "texto");
});

test("los valores se guardan en m² sin cambiar el contrato de configuración", () => {
  assert.equal(parseProjectArea("2000000", "square_centimeter"), 200);
  assert.equal(parseProjectArea("0,02", "hectare"), 200);
  assert.equal(parseProjectArea("0.0002", "square_kilometer"), 200);
  assert.equal(parseProjectArea("0.00000001", "square_kilometer"), 0.01);
  assert.equal(parseProjectArea("200", "square_meter"), 200);
  const form = toGeneralForm({ generalArea: 200, constructionArea: 80 });
  assert.equal(form.generalAreaUnit, "square_meter");
  assert.equal(form.constructionAreaUnit, "square_meter");
  assert.equal(form.generalArea, "200");
  assert.equal(form.constructionArea, "80");
  const payload = toGeneralPayload({
    ...form, generalArea: "0,02", generalAreaUnit: "hectare",
    constructionArea: "800000", constructionAreaUnit: "square_centimeter",
  });
  assert.equal(payload.generalArea, 200);
  assert.equal(payload.constructionArea, 80);
  assert.equal(Object.hasOwn(payload, "generalAreaUnit"), false);
  assert.equal(Object.hasOwn(payload, "constructionAreaUnit"), false);
});

test("bloquea valores no representables con dos decimales en m²", () => {
  assert.ok(Number.isNaN(parseProjectArea("1", "square_centimeter")));
  assert.ok(Number.isNaN(parseProjectArea("0.000000001", "square_kilometer")));
  assert.ok(Number.isNaN(parseProjectArea("1.001", "square_meter")));
  const form = toGeneralForm(null);
  const invalid = validateGeneralForm({
    ...form, name: "Proyecto ejemplo", clientId: 1,
    generalArea: "1", generalAreaUnit: "square_centimeter",
  });
  assert.ok(invalid.generalArea);
  const valid = validateGeneralForm({
    ...form, name: "Proyecto ejemplo", clientId: 1,
    generalArea: "100", generalAreaUnit: "square_centimeter",
  });
  assert.equal(valid.generalArea, undefined);
});
