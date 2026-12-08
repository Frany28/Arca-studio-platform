import crypto from "node:crypto";

import { allowsRegistrationWhatsappTestMode } from "../config/registrationWhatsappVerification.js";

const CODE_EXPIRES_IN_SECONDS = 15 * 60;
export const MAX_PHONE_VERIFICATION_ATTEMPTS = 5;

/**
 * Construye un error operativo del servicio de WhatsApp preservando código y estado HTTP.
 * Expone un mensaje público seguro sin filtrar detalles internos del proveedor.
 *
 * @param {string} message - Descripción técnica interna del fallo.
 * @param {string} code - Código estable de error de aplicación.
 * @param {number} [status=503] - Código HTTP asociado al fallo.
 * @returns {Error} Instancia de error lista para el middleware global.
 */
function whatsappError(message, code, status = 503) {
  return Object.assign(new Error(message), {
    code,
    publicMessage: "El servicio de verificación por WhatsApp no está disponible en este momento.",
    status,
  });
}

/**
 * Calcula la huella SHA-256 de un código de verificación telefónico de seis dígitos.
 * Permite verificar el código sin almacenar su valor en texto plano en PostgreSQL.
 *
 * @param {string} code - Código numérico de seis dígitos.
 * @returns {string} Huella hexadecimal de 64 caracteres.
 */
export function hashRegistrationPhoneCode(code) {
  return crypto.createHash("sha256").update(String(code)).digest("hex");
}

/**
 * Genera un código numérico criptográficamente aleatorio de seis dígitos junto con su hash y
 * vencimiento para persistirlo en el registro pendiente.
 *
 * @returns {{ code: string, codeHash: string, expiresAt: string }} Credenciales temporales del código.
 */
export function createRegistrationPhoneCodePayload() {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  return {
    code,
    codeHash: hashRegistrationPhoneCode(code),
    expiresAt: new Date(Date.now() + CODE_EXPIRES_IN_SECONDS * 1000).toISOString(),
  };
}

/**
 * Compara en tiempo constante el código ingresado contra la huella almacenada en PostgreSQL.
 * Evita filtraciones por tiempo de respuesta y rechaza huellas de longitud inesperada.
 *
 * @param {string} code - Código de seis dígitos recibido del cliente.
 * @param {string|null|undefined} expectedHash - Huella SHA-256 persistida en el registro pendiente.
 * @returns {boolean} True cuando el código coincide exactamente con la huella.
 */
export function matchesRegistrationPhoneCode(code, expectedHash) {
  if (!expectedHash) return false;
  const actual = Buffer.from(hashRegistrationPhoneCode(code), "utf8");
  const expected = Buffer.from(String(expectedHash), "utf8");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

/**
 * Envía el código de verificación por WhatsApp o confirma el modo temporal de pruebas.
 * Cuando `REGISTRATION_WHATSAPP_VERIFICATION=enabled`, exige el proveedor externo configurado.
 *
 * @param {object} options - Datos de envío del código telefónico.
 * @param {string} options.phone - Número telefónico normalizado del destinatario.
 * @param {string} options.code - Código de seis dígitos generado para la verificación.
 * @param {Object<string, string|undefined>} [options.environment=process.env] - Variables de entorno.
 * @returns {Promise<{ mode: "test" | "whatsapp" }>} Modo efectivo con el que se procesó el envío.
 * @throws {Error} WHATSAPP_SERVICE_NOT_CONFIGURED (503) cuando el modo real no tiene proveedor.
 */
export async function sendRegistrationWhatsappCode({ phone, code, environment = process.env }) {
  void phone;
  void code;
  if (allowsRegistrationWhatsappTestMode(environment)) {
    return { mode: "test" };
  }
  throw whatsappError(
    "WhatsApp verification provider is not configured",
    "WHATSAPP_SERVICE_NOT_CONFIGURED",
    503,
  );
}
