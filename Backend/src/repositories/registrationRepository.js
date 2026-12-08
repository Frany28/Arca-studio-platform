import { pool, query, withTransaction } from "../config/db.js";

/**
 * Busca el valor de registro usuario conflict y devuelve null cuando no existe un registro accesible.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {object} options - Opciones agrupadas necesarias para ejecutar la operación.
 * @param {string} options.email - Valor de `options.email` requerido por esta operación.
 * @param {unknown} options.phone - Valor de `options.phone` requerido por esta operación.
 * @returns {Promise<unknown>} Resultado producido por la operación.
 */
export async function findRegistrationUserConflict({ email, phone }) {
  const result = await query(
    `
      select
        exists(select 1 from public.users where deleted_at is null and lower(email) = lower($1)) as email_exists,
        exists(select 1 from public.users where deleted_at is null and phone = $2) as phone_exists
    `,
    [email, phone],
  );
  return result.rows[0] || { email_exists: false, phone_exists: false };
}

/**
 * Busca el valor de pending registro by correo y devuelve null cuando no existe un registro accesible.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {string} email - Valor de `email` requerido por esta operación.
 * @returns {Promise<unknown>} Resultado producido por la operación.
 */
export async function findPendingRegistrationByEmail(email) {
  const result = await query(
    `select id, email, phone, verification_channel from public.user_registrations where lower(email) = lower($1) limit 1`,
    [email],
  );
  return result.rows[0] || null;
}

/**
 * Crea o renueva el registro pendiente de un correo y, en la misma transacción, libera el teléfono si lo
 * retiene un pendiente vencido y no completado de OTRO correo (el índice único no distingue vencidos y
 * permitía bloquear un número ajeno indefinidamente). Los registros completados se conservan.
 *
 * @param {object} payload - Datos validados del registro (nombre, correo, teléfono, C.I./RIF normalizado, token y vencimiento).
 * @returns {Promise<{ id: number|string, email: string, expires_at: Date }>} Registro pendiente vigente.
 * @throws {Error} Cuando PostgreSQL falla o el teléfono pertenece a un registro pendiente vigente.
 */
export async function upsertPendingRegistration(payload) {
  return withTransaction(async (client) => {
    await client.query(
      `
        delete from public.user_registrations
        where phone = $1
          and lower(email) <> lower($2)
          and used_at is null
          and expires_at <= now()
      `,
      [payload.phone, payload.email],
    );
    return insertPendingRegistration(client, payload);
  });
}

/**
 * Inserta o actualiza (por correo) el registro pendiente dentro de la transacción indicada.
 * Un correo ya pendiente renueva sus datos, su token y su vencimiento.
 *
 * @param {{ query: Function }} client - Cliente transaccional.
 * @param {object} payload - Datos validados del registro.
 * @returns {Promise<{ id: number|string, email: string, expires_at: Date }>} Registro pendiente vigente.
 */
async function insertPendingRegistration(client, payload) {
  const result = await client.query(
    `
      insert into public.user_registrations (
        first_name, last_name, email, phone, company_name, document_number, referral_source,
        verification_channel, phone_code_hash, phone_code_expires_at, phone_code_attempts,
        phone_verified_at, token_hash, expires_at
      ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 0, null, $11, $12)
      on conflict ((lower(email))) do update set
        first_name = excluded.first_name,
        last_name = excluded.last_name,
        phone = excluded.phone,
        company_name = excluded.company_name,
        document_number = excluded.document_number,
        referral_source = excluded.referral_source,
        verification_channel = excluded.verification_channel,
        phone_code_hash = excluded.phone_code_hash,
        phone_code_expires_at = excluded.phone_code_expires_at,
        phone_code_attempts = 0,
        phone_verified_at = null,
        token_hash = excluded.token_hash,
        expires_at = excluded.expires_at,
        used_at = null,
        updated_at = now()
      returning id, email, expires_at
    `,
    [
      payload.firstName,
      payload.lastName,
      payload.email,
      payload.phone,
      payload.company || null,
      payload.documentNumber || null,
      payload.referralSource,
      payload.verificationChannel || "email",
      payload.phoneCodeHash || null,
      payload.phoneCodeExpiresAt || null,
      payload.tokenHash,
      payload.expiresAt,
    ],
  );
  return result.rows[0];
}

/**
 * Renueva el token y, cuando aplica, el código telefónico de un registro pendiente existente.
 * Reinicia el contador de intentos y la fecha de verificación telefónica en PostgreSQL.
 *
 * @param {object} options - Credenciales temporales actualizadas para el registro.
 * @param {string} options.email - Correo del registro pendiente.
 * @param {string} options.tokenHash - Huella SHA-256 del nuevo token de registro.
 * @param {string|Date} options.expiresAt - Nueva fecha de vencimiento del token.
 * @param {string} [options.verificationChannel="email"] - Canal de verificación elegido.
 * @param {string|null} [options.phoneCodeHash=null] - Huella SHA-256 del nuevo código de 6 dígitos.
 * @param {string|Date|null} [options.phoneCodeExpiresAt=null] - Vencimiento del código telefónico.
 * @returns {Promise<{ id: number|string, email: string, expires_at: Date }|null>} Registro actualizado o null.
 */
export async function refreshPendingRegistration({
  email,
  tokenHash,
  expiresAt,
  verificationChannel = "email",
  phoneCodeHash = null,
  phoneCodeExpiresAt = null,
}) {
  const result = await query(
    `
      update public.user_registrations
      set
        verification_channel = $4,
        phone_code_hash = $5,
        phone_code_expires_at = $6,
        phone_code_attempts = 0,
        phone_verified_at = null,
        token_hash = $2,
        expires_at = $3,
        used_at = null,
        updated_at = now()
      where lower(email) = lower($1)
      returning id, email, expires_at
    `,
    [email, tokenHash, expiresAt, verificationChannel, phoneCodeHash, phoneCodeExpiresAt],
  );
  return result.rows[0] || null;
}

/**
 * Busca un registro pendiente con verificación telefónica activa para el correo indicado.
 * Consulta PostgreSQL filtrando registros ya utilizados o vencidos.
 *
 * @param {string} email - Correo del registro pendiente.
 * @returns {Promise<object|null>} Registro pendiente con huella de código o null.
 */
export async function findPendingPhoneVerificationByEmail(email) {
  const result = await query(
    `
      select id, email, phone, phone_code_hash, phone_code_expires_at, phone_code_attempts, expires_at
      from public.user_registrations
      where lower(email) = lower($1)
        and used_at is null
        and expires_at > now()
        and phone_code_hash is not null
      limit 1
    `,
    [email],
  );
  return result.rows[0] || null;
}

/**
 * Incrementa en PostgreSQL el contador de intentos fallidos del código telefónico pendiente.
 * Se invoca cuando el código recibido no coincide con la huella almacenada.
 *
 * @param {number|string} id - Identificador del registro pendiente.
 * @returns {Promise<void>} Finalización de la actualización.
 */
export async function incrementPendingPhoneCodeAttempts(id) {
  await query(
    `
      update public.user_registrations
      set phone_code_attempts = phone_code_attempts + 1, updated_at = now()
      where id = $1
    `,
    [id],
  );
}

/**
 * Marca el teléfono del registro pendiente como verificado y renueva el token de registro.
 * Limpia la huella del código telefónico en PostgreSQL para impedir su reutilización.
 *
 * @param {object} options - Identificador del registro y nuevo token emitido.
 * @param {number|string} options.id - Identificador del registro pendiente.
 * @param {string} options.tokenHash - Huella SHA-256 del token listo para crear contraseña.
 * @param {string|Date} options.expiresAt - Vencimiento del nuevo token de registro.
 * @returns {Promise<{ id: number|string, email: string }|null>} Registro actualizado o null.
 */
export async function markPendingPhoneVerified({ id, tokenHash, expiresAt }) {
  const result = await query(
    `
      update public.user_registrations
      set
        token_hash = $2,
        expires_at = $3,
        phone_verified_at = now(),
        phone_code_hash = null,
        phone_code_expires_at = null,
        updated_at = now()
      where id = $1
        and used_at is null
      returning id, email
    `,
    [id, tokenHash, expiresAt],
  );
  return result.rows[0] || null;
}

/**
 * Busca el valor de valid pending registro y devuelve null cuando no existe un registro accesible.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {object} options - Opciones agrupadas necesarias para ejecutar la operación.
 * @param {string} options.email - Valor de `options.email` requerido por esta operación.
 * @param {string} options.tokenHash - Valor de `options.tokenHash` requerido por esta operación.
 * @returns {Promise<unknown>} Resultado producido por la operación.
 */
export async function findValidPendingRegistration({ email, tokenHash }) {
  const result = await query(
    `
      select id, email
      from public.user_registrations
      where lower(email) = lower($1)
        and token_hash = $2
        and used_at is null
        and expires_at > now()
      limit 1
    `,
    [email, tokenHash],
  );
  return result.rows[0] || null;
}

/**
 * Procesa el valor de complete pending registro para completar la responsabilidad asignada al módulo.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {object} options - Opciones agrupadas necesarias para ejecutar la operación.
 * @param {string} options.email - Valor de `options.email` requerido por esta operación.
 * @param {string} options.tokenHash - Valor de `options.tokenHash` requerido por esta operación.
 * @param {string} options.passwordHash - Valor de `options.passwordHash` requerido por esta operación.
 * @returns {Promise<object>} Resultado producido por la operación.
 * @throws {Error} Cuando una validación o dependencia impide completar la operación.
 */
export async function completePendingRegistration({ email, tokenHash, passwordHash }) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const pendingResult = await client.query(
      `
        select * from public.user_registrations
        where lower(email) = lower($1)
          and token_hash = $2
          and used_at is null
          and expires_at > now()
        for update
      `,
      [email, tokenHash],
    );
    const pending = pendingResult.rows[0];
    if (!pending) {
      await client.query("rollback");
      return null;
    }

    const conflictResult = await client.query(
      `select email, phone from public.users where deleted_at is null and (lower(email) = lower($1) or phone = $2) limit 1`,
      [pending.email, pending.phone],
    );
    if (conflictResult.rows[0]) {
      const error = new Error("Registration identity already exists");
      error.code = conflictResult.rows[0].email?.toLowerCase() === pending.email.toLowerCase()
        ? "EMAIL_ALREADY_EXISTS"
        : "PHONE_ALREADY_EXISTS";
      throw error;
    }

    const roleResult = await client.query(
      `select id from public.roles where code = 'client' and is_active = true limit 1`,
    );
    if (!roleResult.rows[0]) throw Object.assign(new Error("Client role is not configured"), { code: "CLIENT_ROLE_NOT_CONFIGURED" });

    const clientResult = await client.query(
      `
        insert into public.clients (name, company_name, document_number, email, phone, referral_source)
        values ($1, $2, $3, $4, $5, $6)
        returning id
      `,
      [
        `${pending.first_name} ${pending.last_name}`,
        pending.company_name,
        pending.document_number,
        pending.email,
        pending.phone,
        pending.referral_source,
      ],
    );
    const userResult = await client.query(
      `
        insert into public.users (client_id, role_id, email, first_name, last_name, password_hash, phone, document_number)
        values ($1, $2, $3, $4, $5, $6, $7, $8)
        returning id
      `,
      [
        clientResult.rows[0].id,
        roleResult.rows[0].id,
        pending.email,
        pending.first_name,
        pending.last_name,
        passwordHash,
        pending.phone,
        pending.document_number,
      ],
    );
    await client.query(`update public.user_registrations set used_at = now(), updated_at = now() where id = $1`, [pending.id]);
    await client.query("commit");
    return { userId: Number(userResult.rows[0].id) };
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
