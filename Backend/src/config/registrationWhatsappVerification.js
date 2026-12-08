// Validación temporal de verificación telefónica (WhatsApp) sin proveedor externo conectado
// (fase de desarrollo y staging, AGENTS.md §2 y §15).
//
// Mientras ARCA Studio no conecte un proveedor de WhatsApp, el envío omite la llamada externa y
// responde `mode: "test"`, y la verificación acepta cualquier código numérico de seis dígitos
// manteniendo rate limit, conflictos de identidad, vencimiento, límite de intentos y emisión real
// del token de registro. Activar `REGISTRATION_WHATSAPP_VERIFICATION=enabled` exige proveedor real.

/**
 * Normaliza una variable de entorno para compararla sin mayúsculas ni espacios exteriores.
 * Devuelve cadena vacía cuando el valor no está definido.
 *
 * @param {unknown} value - Valor bruto de la variable de entorno.
 * @returns {string} Cadena normalizada en minúsculas.
 */
function normalizeFlag(value) {
  return String(value ?? "").trim().toLowerCase();
}

/**
 * Indica si la verificación telefónica del registro opera en modo temporal de pruebas.
 * Se consulta en cada petición sin caché para que activar el proveedor surta efecto inmediato.
 *
 * @param {Object<string, string|undefined>} [environment=process.env] - Variables de entorno activas.
 * @returns {boolean} True salvo cuando `REGISTRATION_WHATSAPP_VERIFICATION=enabled`.
 */
export function allowsRegistrationWhatsappTestMode(environment = process.env) {
  return normalizeFlag(environment.REGISTRATION_WHATSAPP_VERIFICATION) !== "enabled";
}
