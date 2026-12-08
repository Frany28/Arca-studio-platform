import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { backendDirectory } from "./helpers/migrationSchema.js";
import {
  normalizeRegistrationDocumentNumber,
  startRegistrationSchema,
} from "../src/validation/registrationSchemas.js";

const MIGRATION = "20261208120000_registration_document_number";

const validBody = {
  fullName: "Maria Perez",
  email: "maria@example.com",
  phone: "(414) 123-4567",
  documentNumber: "V-26.053.066",
  referralSource: "instagram",
};

test("normaliza C.I./RIF numericos con cualquier separador", () => {
  assert.equal(normalizeRegistrationDocumentNumber("V-26.053.066"), "V-26053066");
  assert.equal(normalizeRegistrationDocumentNumber("v 26053066"), "V-26053066");
  assert.equal(normalizeRegistrationDocumentNumber("J-40123456-7"), "J-401234567");
  assert.equal(normalizeRegistrationDocumentNumber("E81234567"), "E-81234567");
  assert.equal(normalizeRegistrationDocumentNumber("G-20000123-4"), "G-200001234");
});

test("normaliza pasaportes alfanumericos con prefijo P", () => {
  assert.equal(normalizeRegistrationDocumentNumber("p-ab 123456"), "P-AB123456");
  assert.equal(normalizeRegistrationDocumentNumber("P-1234"), "");
});

test("rechaza documentos vacios, cortos, largos, con letras o con prefijo desconocido", () => {
  for (const value of ["", "   ", undefined, null, "V-12345", "V-12345678901", "V-26.053.06A", "X-26053066", "26053066"]) {
    assert.equal(normalizeRegistrationDocumentNumber(value), "", `debe rechazar ${String(value)}`);
  }
});

test("el inicio de registro exige un C.I./RIF y entrega la forma normalizada", () => {
  const parsed = startRegistrationSchema.parse({ body: validBody });
  assert.equal(parsed.body.documentNumber, "V-26053066");

  const missing = startRegistrationSchema.safeParse({ body: { ...validBody, documentNumber: undefined } });
  assert.equal(missing.success, false);
  const invalid = startRegistrationSchema.safeParse({ body: { ...validBody, documentNumber: "V-12" } });
  assert.equal(invalid.success, false);
  assert.equal(invalid.error.issues[0].path.join("."), "body.documentNumber");
});

test("todo documento normalizado cumple el CHECK de la migracion", () => {
  const check = /^[VEJGP]-[A-Z0-9]{5,20}$/;
  for (const value of ["V-26.053.066", "J-40123456-7", "P-ab 123456", "E-81234567", "G-20000123-4"]) {
    assert.match(normalizeRegistrationDocumentNumber(value), check);
  }
});

test("la migracion es aditiva, con limites de bloqueo y coherente con schema.prisma", async () => {
  const sql = (await readFile(path.join(backendDirectory, "prisma", "migrations", MIGRATION, "migration.sql"), "utf8"))
    .replace(/--.*$/gm, "");
  assert.match(sql, /BEGIN;[\s\S]*COMMIT;/);
  assert.match(sql, /SET LOCAL lock_timeout = '3s';/);
  assert.match(sql, /SET LOCAL statement_timeout = '60s';/);
  assert.match(sql, /ALTER TABLE public\.user_registrations ADD COLUMN document_number VARCHAR\(30\);/);
  assert.match(sql, /CONSTRAINT chk_user_registrations_document_number\s+CHECK \(document_number IS NULL OR document_number ~ '\^\[VEJGP\]-\[A-Z0-9\]\{5,20\}\$'\)/);
  assert.doesNotMatch(sql, /\b(DROP|DELETE|TRUNCATE|UPDATE|INSERT)\b/i);
  assert.doesNotMatch(sql, /NOT NULL/i);

  const schema = await readFile(path.join(backendDirectory, "prisma", "schema.prisma"), "utf8");
  const model = schema.match(/model user_registrations \{([\s\S]*?)\n\}/)[1];
  assert.match(model, /document_number\s+String\?\s+@db\.VarChar\(30\)/);
});

test("el repositorio persiste el documento del registro y lo copia al cliente", async () => {
  const source = await readFile(path.join(backendDirectory, "src", "repositories", "registrationRepository.js"), "utf8");
  assert.match(source, /document_number = excluded\.document_number/);
  assert.match(source, /payload\.documentNumber \|\| null/);
  assert.match(source, /insert into public\.clients \(name, company_name, document_number, email, phone, referral_source\)/);
  assert.match(source, /pending\.document_number/);
});
