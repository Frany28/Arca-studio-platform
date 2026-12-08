import { z } from "zod";

/**
 * Normaliza el valor de registro phone para mantener un formato interno consistente.
 * Se utiliza para normalizar entradas y construir contratos Zod reutilizables.
 *
 * @param {unknown} value - Valor de `value` requerido por esta operación.
 * @returns {unknown} Resultado producido por la operación.
 */
export function normalizeRegistrationPhone(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("58")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits.length === 10 ? `+58${digits}` : "";
}

/**
 * Normaliza el C.I./RIF del registro a la forma `<prefijo>-<valor>` (por ejemplo `V-26053066`).
 * V, E, J y G admiten de 6 a 10 dígitos (se ignoran puntos, guiones y espacios); P (pasaporte)
 * admite de 5 a 20 caracteres alfanuméricos. Debe coincidir con el formulario del frontend y con
 * `chk_user_registrations_document_number`.
 *
 * @param {unknown} value - Documento recibido, con o sin separadores.
 * @returns {string} Documento normalizado o cadena vacía si no es válido.
 */
export function normalizeRegistrationDocumentNumber(value) {
  const match = String(value ?? "").trim().toUpperCase().match(/^([VEJGP])[\s-]*(.+)$/);
  if (!match) return "";
  const [, prefix, rest] = match;
  if (prefix === "P") {
    const cleaned = rest.replace(/[\s.-]/g, "");
    return /^[A-Z0-9]{5,20}$/.test(cleaned) ? `P-${cleaned}` : "";
  }
  if (!/^[\d.\s-]+$/.test(rest)) return "";
  const digits = rest.replace(/\D/g, "");
  return digits.length >= 6 && digits.length <= 10 ? `${prefix}-${digits}` : "";
}

const email = z.string().trim().pipe(z.email("Correo inválido.")).transform((value) => value.toLowerCase());
const fullName = z.string().trim().min(3).max(300).transform((value, context) => {
  const parts = value.split(/\s+/).filter(Boolean);
  if (parts.length < 2) {
    context.addIssue({ code: "custom", message: "Ingresa nombre y apellido." });
    return z.NEVER;
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
});
const phone = z.string().transform((value, context) => {
  const normalized = normalizeRegistrationPhone(value);
  if (!normalized) {
    context.addIssue({ code: "custom", message: "Número de teléfono inválido." });
    return z.NEVER;
  }
  return normalized;
});
const documentNumber = z.string().transform((value, context) => {
  const normalized = normalizeRegistrationDocumentNumber(value);
  if (!normalized) {
    context.addIssue({ code: "custom", message: "C.I./RIF inválido." });
    return z.NEVER;
  }
  return normalized;
});
const verificationChannel = z.enum(["email", "whatsapp"]).optional().default("email");
const verificationCode = z.string().trim().regex(/^\d{6}$/, "Ingresa un código de 6 dígitos.");
const password = z.string().min(8).max(256).refine(
  (value) => /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9]/.test(value),
  "La contraseña debe incluir una mayúscula, un número y un carácter especial.",
);

export const startRegistrationSchema = z.object({
  body: z.object({
    fullName,
    email,
    phone,
    documentNumber,
    company: z.string().trim().max(150).optional().transform((value) => value || null),
    referralSource: z.enum(["instagram", "referred", "whatsapp", "other"]),
    verificationChannel,
  }),
});

export const resendRegistrationSchema = z.object({ body: z.object({ email, verificationChannel }) });
export const verifyRegistrationSchema = z.object({ body: z.object({ token: z.string().trim().min(1).max(2000) }) });
export const verifyRegistrationPhoneSchema = z.object({
  body: z.object({
    email,
    code: verificationCode,
  }),
});
export const completeRegistrationSchema = z.object({
  body: z.object({
    token: z.string().trim().min(1).max(2000),
    password,
    passwordConfirmation: z.string().min(1).max(256),
  }).refine((body) => body.password === body.passwordConfirmation, {
    message: "Las contraseñas no coinciden.",
    path: ["passwordConfirmation"],
  }),
});
