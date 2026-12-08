import assert from "node:assert/strict";
import test from "node:test";

import {
  DEFAULT_DOCUMENT_PREFIX,
  DOCUMENT_PREFIX_OPTIONS,
  formatDisplayPhone,
  formatDocumentInput,
  getCreateAccountErrors,
  getDocumentPlaceholder,
  hasValidDocumentNumber,
  maskEmail,
  maskPhone,
  normalizeDocumentNumber,
} from "../src/pages/auth/utils/createAccountValidation.js";
import { formatDocumentDisplay, splitDocumentNumber } from "../src/utils/documentNumber.js";

test("expone los prefijos de documento estándar con V por defecto", () => {
  assert.equal(DEFAULT_DOCUMENT_PREFIX, "V");
  assert.deepEqual(
    DOCUMENT_PREFIX_OPTIONS.map((option) => option.id),
    ["V", "E", "J", "G", "P"],
  );
});

test("normaliza cédulas y RIF numéricos con puntos o guiones", () => {
  assert.equal(normalizeDocumentNumber("V", "26.053.066"), "V-26053066");
  assert.equal(normalizeDocumentNumber("E", "81234567"), "E-81234567");
  assert.equal(normalizeDocumentNumber("J", "40123456-7"), "J-401234567");
  assert.equal(normalizeDocumentNumber("G", "20000123-4"), "G-200001234");
});

test("rechaza documentos numéricos inválidos o con prefijo desconocido", () => {
  assert.equal(normalizeDocumentNumber("V", ""), "");
  assert.equal(normalizeDocumentNumber("V", "12345"), "");
  assert.equal(normalizeDocumentNumber("V", "12345678901"), "");
  assert.equal(normalizeDocumentNumber("V", "26.053.06A"), "");
  assert.equal(normalizeDocumentNumber("X", "26053066"), "");
  assert.equal(hasValidDocumentNumber("V", "26.053.066"), true);
  assert.equal(hasValidDocumentNumber("V", "abc"), false);
});

test("acepta pasaportes alfanuméricos con prefijo P", () => {
  assert.equal(normalizeDocumentNumber("P", "ab-123456"), "P-AB123456");
  assert.equal(normalizeDocumentNumber("P", "1234"), "");
});

test("formatDocumentInput filtra caracteres inválidos y aplica el formato según el prefijo", () => {
  assert.equal(formatDocumentInput("V", "26a053b066"), "26.053.066");
  assert.equal(formatDocumentInput("E", "1234567"), "1.234.567");
  assert.equal(formatDocumentInput("V", "1234567890123"), "1.234.567.890");
  assert.equal(formatDocumentInput("J", "401234567"), "40123456-7");
  assert.equal(formatDocumentInput("G", "20.000.123-4"), "20000123-4");
  assert.equal(formatDocumentInput("J", "40123456"), "40123456");
  assert.equal(formatDocumentInput("P", "ab-123.456!"), "AB123456");
  assert.equal(getDocumentPlaceholder("V"), "26.053.066");
  assert.equal(getDocumentPlaceholder("J"), "40123456-7");
  assert.equal(getDocumentPlaceholder("P"), "AB123456");
});

test("getCreateAccountErrors exige un C.I./RIF válido junto al resto de campos obligatorios", () => {
  const validErrors = getCreateAccountErrors({
    fullName: "Ana Pérez",
    email: "ana@ejemplo.com",
    documentPrefix: "V",
    documentNumber: "26.053.066",
    phone: "(414) 123-4567",
  });
  assert.deepEqual(validErrors, {});

  const missingDocumentErrors = getCreateAccountErrors({
    fullName: "Ana Pérez",
    email: "ana@ejemplo.com",
    documentPrefix: "V",
    documentNumber: "",
    phone: "(414) 123-4567",
  });
  assert.deepEqual(missingDocumentErrors, {
    documentNumber: "Ingresa un C.I./RIF válido.",
  });
});

test("maskEmail, maskPhone y formatDisplayPhone formatean los métodos de contacto", () => {
  assert.equal(maskEmail("usuario@gmail.com"), "us•••••@gmail.com");
  assert.equal(maskEmail("a@b.co"), "a•••••@b.co");
  assert.equal(maskEmail(""), "us•••••@gmail.com");
  assert.equal(maskPhone("(414) 123-4567", "+58"), "+58 ••• ••• 4567");
  assert.equal(maskPhone("", "+58"), "+58 ••• ••• 0000");
  assert.equal(formatDisplayPhone("(414) 123-4567", "+58"), "+58 414 123 4567");
  assert.equal(formatDisplayPhone("", "+58"), "+58 000 000 0000");
});

test("splitDocumentNumber y formatDocumentDisplay preparan documentos para edición y lectura", () => {
  assert.deepEqual(splitDocumentNumber("V-26053066"), { prefix: "V", number: "26.053.066" });
  assert.deepEqual(splitDocumentNumber("J-401234567"), { prefix: "J", number: "40123456-7" });
  assert.deepEqual(splitDocumentNumber("P-ab123456"), { prefix: "P", number: "AB123456" });
  assert.deepEqual(splitDocumentNumber(""), { prefix: "V", number: "" });
  assert.equal(formatDocumentDisplay("V-26025026"), "V 26.025.026");
  assert.equal(formatDocumentDisplay("J-401234567"), "J 40123456-7");
  assert.equal(formatDocumentDisplay(""), "");
});
