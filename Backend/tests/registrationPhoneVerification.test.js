import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { backendDirectory } from "./helpers/migrationSchema.js";
import { allowsRegistrationWhatsappTestMode } from "../src/config/registrationWhatsappVerification.js";
import {
  createRegistrationPhoneCodePayload,
  hashRegistrationPhoneCode,
  matchesRegistrationPhoneCode,
  sendRegistrationWhatsappCode,
} from "../src/services/registrationWhatsappService.js";
import {
  resendRegistrationSchema,
  startRegistrationSchema,
  verifyRegistrationPhoneSchema,
} from "../src/validation/registrationSchemas.js";

const MIGRATION = "20261208180000_registration_phone_verification";

const validStartBody = {
  fullName: "Maria Perez",
  email: "maria@example.com",
  phone: "(414) 123-4567",
  documentNumber: "V-26.053.066",
  referralSource: "instagram",
};

test("startRegistrationSchema y resendRegistrationSchema soportan verificationChannel con email por defecto", () => {
  const defaultParsed = startRegistrationSchema.parse({ body: validStartBody });
  assert.equal(defaultParsed.body.verificationChannel, "email");

  const whatsappParsed = startRegistrationSchema.parse({
    body: { ...validStartBody, verificationChannel: "whatsapp" },
  });
  assert.equal(whatsappParsed.body.verificationChannel, "whatsapp");

  const invalidChannel = startRegistrationSchema.safeParse({
    body: { ...validStartBody, verificationChannel: "sms" },
  });
  assert.equal(invalidChannel.success, false);

  const resendDefault = resendRegistrationSchema.parse({ body: { email: "MARIA@EXAMPLE.COM" } });
  assert.equal(resendDefault.body.verificationChannel, "email");

  const resendWhatsapp = resendRegistrationSchema.parse({
    body: { email: "MARIA@EXAMPLE.COM", verificationChannel: "whatsapp" },
  });
  assert.equal(resendWhatsapp.body.verificationChannel, "whatsapp");
});

test("verifyRegistrationPhoneSchema exige correo válido y código numérico de seis dígitos", () => {
  const valid = verifyRegistrationPhoneSchema.parse({
    body: { email: " MARIA@EXAMPLE.COM ", code: " 123456 " },
  });
  assert.deepEqual(valid.body, { email: "maria@example.com", code: "123456" });

  for (const code of ["", "12345", "1234567", "12345a", "abcdef"]) {
    assert.equal(
      verifyRegistrationPhoneSchema.safeParse({ body: { email: "maria@example.com", code } }).success,
      false,
      `debe rechazar código ${code}`,
    );
  }
  assert.equal(
    verifyRegistrationPhoneSchema.safeParse({ body: { email: "invalido", code: "123456" } }).success,
    false,
  );
});

test("generación, hash y comparación en tiempo constante de códigos telefónicos", () => {
  const payload = createRegistrationPhoneCodePayload();
  assert.match(payload.code, /^\d{6}$/);
  assert.match(payload.codeHash, /^[a-f0-9]{64}$/);
  assert.equal(payload.codeHash, hashRegistrationPhoneCode(payload.code));
  assert.equal(matchesRegistrationPhoneCode(payload.code, payload.codeHash), true);
  assert.equal(matchesRegistrationPhoneCode("000000", hashRegistrationPhoneCode("999999")), false);
  assert.equal(matchesRegistrationPhoneCode("123456", null), false);
  assert.equal(matchesRegistrationPhoneCode("123456", "short"), false);
});

test("modo temporal de WhatsApp responde test por defecto y 503 cuando se activa el modo real sin proveedor", async () => {
  assert.equal(allowsRegistrationWhatsappTestMode({}), true);
  assert.equal(allowsRegistrationWhatsappTestMode({ REGISTRATION_WHATSAPP_VERIFICATION: "enabled" }), false);

  const testResult = await sendRegistrationWhatsappCode({
    phone: "+584141234567",
    code: "123456",
    environment: {},
  });
  assert.deepEqual(testResult, { mode: "test" });

  await assert.rejects(
    sendRegistrationWhatsappCode({
      phone: "+584141234567",
      code: "123456",
      environment: { REGISTRATION_WHATSAPP_VERIFICATION: "enabled" },
    }),
    { code: "WHATSAPP_SERVICE_NOT_CONFIGURED", status: 503 },
  );
});

test("la migración de verificación telefónica es aditiva y coherente con schema.prisma y rutas", async () => {
  const sql = (await readFile(path.join(backendDirectory, "prisma", "migrations", MIGRATION, "migration.sql"), "utf8"))
    .replace(/--.*$/gm, "");
  assert.match(sql, /BEGIN;[\s\S]*COMMIT;/);
  assert.match(sql, /SET LOCAL lock_timeout = '3s';/);
  assert.match(sql, /SET LOCAL statement_timeout = '60s';/);
  assert.match(sql, /ADD COLUMN verification_channel VARCHAR\(20\) NOT NULL DEFAULT 'email'/);
  assert.match(sql, /ADD COLUMN phone_code_hash VARCHAR\(64\)/);
  assert.match(sql, /ADD COLUMN phone_code_expires_at TIMESTAMPTZ\(6\)/);
  assert.match(sql, /ADD COLUMN phone_code_attempts INTEGER NOT NULL DEFAULT 0/);
  assert.match(sql, /ADD COLUMN phone_verified_at TIMESTAMPTZ\(6\)/);
  assert.match(sql, /chk_user_registrations_verification_channel/);
  assert.match(sql, /chk_user_registrations_phone_code_attempts/);
  assert.doesNotMatch(sql, /\b(DROP|DELETE|TRUNCATE|UPDATE|INSERT)\b/i);

  const schema = await readFile(path.join(backendDirectory, "prisma", "schema.prisma"), "utf8");
  const model = schema.match(/model user_registrations \{([\s\S]*?)\n\}/)[1];
  assert.match(model, /verification_channel\s+String\s+@default\("email"\)\s+@db\.VarChar\(20\)/);
  assert.match(model, /phone_code_hash\s+String\?\s+@db\.VarChar\(64\)/);
  assert.match(model, /phone_code_expires_at\s+DateTime\?\s+@db\.Timestamptz\(6\)/);
  assert.match(model, /phone_code_attempts\s+Int\s+@default\(0\)/);
  assert.match(model, /phone_verified_at\s+DateTime\?\s+@db\.Timestamptz\(6\)/);

  const authRoutes = await readFile(path.join(backendDirectory, "src", "routes", "auth.js"), "utf8");
  assert.match(authRoutes, /router\.post\("\/registration\/verify-phone",\s*authRateLimits\.registration,\s*validate\(verifyRegistrationPhoneSchema\),\s*verifyRegistrationPhone\)/);
});
