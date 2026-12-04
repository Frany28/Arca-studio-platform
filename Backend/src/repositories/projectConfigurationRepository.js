import { query } from "../config/db.js";
import { orderFolderTree, resolveFolderDisplayName } from "../domain/projectFolderCatalog.js";
import { PROJECT_STAGE_FOLDER_SCOPE_SQL } from "./projectStageFolderRepository.js";

/**
 * Convierte un identificador o número de PostgreSQL (bigint como texto) a número, conservando
 * los valores ausentes como null para no inventar ceros.
 *
 * @param {unknown} value - Valor de la fila.
 * @returns {number|null} Número o null.
 */
function toNumberOrNull(value) {
  return value === null || value === undefined ? null : Number(value);
}

/**
 * Bloquea FOR UPDATE el proyecto a configurar y devuelve su estado vigente, o null si no existe.
 * Todas las escrituras de la configuración pasan por este bloqueo, de modo que dos guardados o un
 * guardado y la finalización quedan serializados.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {number} projectId - Proyecto.
 * @returns {Promise<{id: number, status: string, clientId: number, progress: number}|null>} Estado bloqueado.
 */
export async function lockProjectForConfiguration(client, projectId) {
  const result = await client.query(
    `select id, status, client_id, progress from public.projects where id = $1 and deleted_at is null for update`,
    [projectId],
  );
  const row = result.rows[0];
  return row ? {
    clientId: Number(row.client_id), id: Number(row.id), progress: Number(row.progress), status: row.status,
  } : null;
}

/**
 * Lee la configuración completa de un proyecto: datos generales, cliente, responsables, fases,
 * hitos, garantías y la solicitud de origen (si el borrador nació de una aprobación) con los
 * responsables que la revisaron. Lee DATE como texto ISO desde SQL para conservar el día civil
 * independientemente de DateStyle y de la zona horaria de Node o PostgreSQL.
 *
 * @param {number} projectId - Proyecto.
 * @param {{query: Function}} [executor] - Pool o cliente de una transacción.
 * @returns {Promise<object|null>} Configuración o null si el proyecto no existe.
 */
export async function findProjectConfiguration(projectId, executor = { query }) {
  const projectResult = await executor.query(
    `
      select p.id, p.name, p.status, p.description, p.project_type, p.location, p.formatted_address,
        p.provider_place_id, p.location_latitude, p.location_longitude, p.has_plans, p.general_area,
        p.construction_area, p.area_unit, p.zoning, p.procedures, p.conditions, p.equipment,
        to_char(p.start_date, 'YYYY-MM-DD') as start_date,
        to_char(p.end_date, 'YYYY-MM-DD') as end_date,
        p.progress, p.client_id, p.updated_at, c.name as client_name
      from public.projects p
      inner join public.clients c on c.id = p.client_id
      where p.id = $1 and p.deleted_at is null
    `,
    [projectId],
  );
  const project = projectResult.rows[0];
  if (!project) return null;

  const [assignees, stages, milestones, warranties, request] = await Promise.all([
    executor.query(
      `
        select u.id, concat_ws(' ', u.first_name, u.last_name) as name, r.code as role_code
        from public.project_assignees a
        inner join public.users u on u.id = a.user_id
        inner join public.roles r on r.id = u.role_id
        where a.project_id = $1 and u.deleted_at is null
        order by u.first_name, u.last_name, u.id
      `,
      [projectId],
    ),
    executor.query(
      `select id, name, status, progress, to_char(start_date, 'YYYY-MM-DD') as start_date,
         to_char(end_date, 'YYYY-MM-DD') as end_date, sort_order from public.project_stages
       where project_id = $1 and deleted_at is null order by sort_order, id`,
      [projectId],
    ),
    executor.query(
      `select id, stage_id, title, to_char(due_date, 'YYYY-MM-DD') as due_date, sort_order
       from public.project_milestones
       where project_id = $1 and deleted_at is null order by sort_order, id`,
      [projectId],
    ),
    executor.query(
      `select id, product, model, code, to_char(start_date, 'YYYY-MM-DD') as start_date,
         to_char(service_date, 'YYYY-MM-DD') as service_date,
         to_char(end_date, 'YYYY-MM-DD') as end_date from public.project_warranties
       where project_id = $1 and deleted_at is null order by sort_order, id`,
      [projectId],
    ),
    executor.query(
      `
        select request.id, request.investment_range, request.project_size, request.capital_availability,
          request.expected_start_time, request.first_contact_at,
          coalesce(array_agg(assignment.user_id order by assignment.created_at, assignment.user_id)
            filter (where assignment.user_id is not null), '{}') as assignee_ids
        from public.project_requests request
        left join public.project_request_assignees assignment on assignment.project_request_id = request.id
        where request.converted_project_id = $1 and request.deleted_at is null
        group by request.id
        limit 1
      `,
      [projectId],
    ),
  ]);

  return {
    assignees: assignees.rows.map((row) => ({ id: Number(row.id), name: row.name || "Usuario", roleCode: row.role_code })),
    milestones: milestones.rows.map((row) => ({
      dueDate: row.due_date,
      id: Number(row.id),
      stageId: toNumberOrNull(row.stage_id),
      title: row.title,
    })),
    project,
    request: request.rows[0] || null,
    stages: stages.rows.map((row) => ({
      endDate: row.end_date,
      id: Number(row.id),
      name: row.name,
      progress: row.progress,
      startDate: row.start_date,
      status: row.status,
    })),
    warranties: warranties.rows.map((row) => ({
      code: row.code,
      endDate: row.end_date,
      id: Number(row.id),
      model: row.model,
      product: row.product,
      serviceDate: row.service_date,
      startDate: row.start_date,
    })),
  };
}

/**
 * Guarda la sección «Información general» de un proyecto bloqueado. El cliente no se modifica: lo
 * fijan la solicitud aprobada o la cotización que creó el borrador.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción (proyecto ya bloqueado).
 * @param {number} projectId - Proyecto.
 * @param {object} data - Campos validados de la sección.
 * @returns {Promise<void>} Finaliza al guardar.
 */
export async function updateProjectGeneralConfiguration(client, projectId, data) {
  await client.query(
    `
      update public.projects
      set name = $2, project_type = $3::public.project_type, general_area = $4, construction_area = $5,
        location = $6, formatted_address = $7, provider_place_id = $8, location_latitude = $9,
        location_longitude = $10, zoning = $11, procedures = $12, conditions = $13, equipment = $14,
        has_plans = coalesce($15, has_plans), updated_at = now()
      where id = $1
    `,
    [
      projectId, data.name, data.projectType, data.generalArea, data.constructionArea, data.location,
      data.formattedAddress, data.providerPlaceId, data.latitude, data.longitude, data.zoning,
      data.procedures, data.conditions, data.equipment, data.hasPlans,
    ],
  );
}

/**
 * Sustituye los responsables del proyecto bloqueado por administradores o arquitectos activos,
 * con la misma regla de elegibilidad que la asignación del dashboard. Actualiza
 * `assigned_architect_id` con el primer arquitecto de la lista.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {{assignedBy: number, assigneeIds: number[], projectId: number}} params - Responsables.
 * @returns {Promise<boolean>} false si algún usuario no es elegible (no escribe nada).
 */
export async function replaceConfigurationAssignees(client, { assignedBy, assigneeIds, projectId }) {
  const eligible = await client.query(
    `
      select u.id, r.code as role_code
      from public.users u inner join public.roles r on r.id = u.role_id
      where u.id = any($1::bigint[]) and u.status = 'active' and u.deleted_at is null
        and r.is_active = true and r.code in ('admin', 'architect')
    `,
    [assigneeIds],
  );
  if (eligible.rowCount !== new Set(assigneeIds).size) return false;
  await client.query(
    `delete from public.project_assignees where project_id = $1 and not (user_id = any($2::bigint[]))`,
    [projectId, assigneeIds],
  );
  await client.query(
    `
      insert into public.project_assignees (project_id, user_id, assigned_by)
      select $1, unnest($2::bigint[]), $3
      on conflict (project_id, user_id) do nothing
    `,
    [projectId, assigneeIds, assignedBy],
  );
  const architect = eligible.rows
    .filter((row) => row.role_code === "architect")
    .map((row) => Number(row.id))
    .sort((a, b) => a - b)[0] ?? null;
  await client.query(`update public.projects set assigned_architect_id = $2 where id = $1`, [projectId, architect]);
  return true;
}

/**
 * Bloquea y devuelve las fases e hitos vigentes del proyecto para planificar un guardado estable.
 * Incluye `stageId` porque una edición de un hito debe conservar su asociación existente.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {number} projectId - Proyecto ya bloqueado.
 * @returns {Promise<{stages: object[], milestones: object[]}>} Filas activas bloqueadas.
 */
export async function lockActiveTrackingRows(client, projectId) {
  const stages = await client.query(
    `select id, progress, client_key from public.project_stages
     where project_id = $1 and deleted_at is null order by sort_order, id for update`,
    [projectId],
  );
  const milestones = await client.query(
    `select id, stage_id from public.project_milestones
     where project_id = $1 and deleted_at is null order by sort_order, id for update`,
    [projectId],
  );
  return {
    milestones: milestones.rows.map((row) => ({ id: Number(row.id), stageId: toNumberOrNull(row.stage_id) })),
    stages: stages.rows.map((row) => ({ id: Number(row.id), progress: row.progress, clientKey: row.client_key })),
  };
}

/**
 * Actualiza una fase identificada del mismo proyecto con el avance manual ya resuelto.
 * `completed_at` se fija al entrar en finished, se conserva mientras siga finished y se limpia al salir.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{projectId: number, stage: object}} params - Proyecto y fase planificada.
 * @returns {Promise<void>}
 */
export async function updateTrackingStage(client, { projectId, stage }) {
  await client.query(
    `update public.project_stages
     set name = $3, status = $4::public.project_status, sort_order = $5, start_date = $6, end_date = $7,
       progress = $8,
       completed_at = case when $4 = 'finished' then coalesce(completed_at, now()) else null end,
       updated_at = now()
     where id = $1 and project_id = $2 and deleted_at is null`,
    [stage.id, projectId, stage.name, stage.status, stage.sortOrder, stage.startDate, stage.endDate, stage.progress],
  );
}

/**
 * Inserta una fase nueva y su clave opcional de reintento cuando todavía no tenía ID.
 * Conserva el orden y fija la fecha de finalización si se crea como finalizada.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{projectId: number, stage: object}} params - Proyecto y fase nueva.
 * @returns {Promise<void>}
 */
export async function insertTrackingStage(client, { projectId, stage }) {
  await client.query(
    `insert into public.project_stages (project_id, name, status, sort_order, start_date, end_date, progress, client_key, completed_at)
     values ($1, $2, $3::public.project_status, $4, $5, $6, $7, $8, case when $3 = 'finished' then now() else null end)`,
    [projectId, stage.name, stage.status, stage.sortOrder, stage.startDate, stage.endDate, stage.progress ?? null, stage.clientKey ?? null],
  );
}

/**
 * Actualiza un hito identificado sin modificar su `stage_id`, estado ni fecha de finalización.
 * Así una edición de título, fecha u orden no rompe relaciones ajenas a esta pantalla.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{projectId: number, milestone: object}} params - Proyecto e hito planificado.
 * @returns {Promise<void>}
 */
export async function updateTrackingMilestone(client, { milestone, projectId }) {
  await client.query(
    `update public.project_milestones set title = $3, due_date = $4, sort_order = $5, updated_at = now()
     where id = $1 and project_id = $2 and deleted_at is null`,
    [milestone.id, projectId, milestone.title, milestone.dueDate, milestone.sortOrder],
  );
}

/**
 * Inserta un hito nuevo sin inventar una asociación con una fase; el orden sí se persiste.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{projectId: number, milestone: object}} params - Proyecto e hito nuevo.
 * @returns {Promise<void>}
 */
export async function insertTrackingMilestone(client, { milestone, projectId }) {
  await client.query(
    `insert into public.project_milestones (project_id, title, due_date, status, sort_order)
     values ($1, $2, $3, 'pending', $4)`,
    [projectId, milestone.title, milestone.dueDate, milestone.sortOrder],
  );
}

/**
 * Retira mediante `deleted_at` las fases o hitos omitidos, sin borrar su historial ni relaciones.
 * Los nombres de tabla son internos y cerrados; ninguna entrada HTTP se concatena en SQL.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{collection: "stages"|"milestones", ids: number[], projectId: number}} params - Filas a retirar.
 * @returns {Promise<void>}
 */
export async function retireTrackingRows(client, { collection, ids, projectId }) {
  if (!ids.length) return;
  const table = collection === "stages" ? "project_stages" : "project_milestones";
  await client.query(
    `update public.${table} set deleted_at = now(), updated_at = now()
     where project_id = $1 and id = any($2::bigint[]) and deleted_at is null`,
    [projectId, ids],
  );
}

/**
 * Guarda entrega y progreso calculado; si el porcentaje cambió, agrega una entrada al historial.
 * El historial nunca confía en un porcentaje del cliente: recibe el cálculo del dominio.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{estimatedDeliveryDate: string|null, previousProgress: number, progress: number,
 *   projectId: number, updatedBy: number}} params - Valores definitivos.
 * @returns {Promise<void>}
 */
export async function updateTrackingSummary(client, {
  estimatedDeliveryDate, previousProgress, progress, projectId, updatedBy,
}) {
  await client.query(
    `update public.projects set end_date = $2, progress = $3, updated_at = now() where id = $1`,
    [projectId, estimatedDeliveryDate, progress],
  );
  if (previousProgress !== progress) {
    await client.query(
      `insert into public.project_progress_updates (project_id, updated_by, progress, note)
       values ($1, $2, $3, 'Progreso recalculado desde las fases del proyecto')`,
      [projectId, updatedBy, progress],
    );
  }
}

/**
 * Confirma la configuración: draft → pending con la fecha de inicio indicada, planos «no» si nunca
 * se informaron (PostgreSQL los exige fuera de draft), historial de estado y auditoría. Si el
 * borrador procede de una solicitud, notifica al cliente que su proyecto ya está disponible.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción (proyecto bloqueado en draft).
 * @param {{changedBy: number, projectId: number, startDate: string}} params - Transición.
 * @returns {Promise<{id: number, name: string, status: string}>} Proyecto actualizado.
 */
export async function finalizeProjectConfiguration(client, { changedBy, projectId, startDate }) {
  const updated = await client.query(
    `
      update public.projects
      set status = 'pending'::public.project_status, start_date = $2, has_plans = coalesce(has_plans, false), updated_at = now()
      where id = $1 and status = 'draft'::public.project_status
      returning id, name, status, client_id
    `,
    [projectId, startDate],
  );
  const project = updated.rows[0];
  await client.query(
    `insert into public.project_status_history (project_id, changed_by, previous_status, new_status, note)
     values ($1, $2, 'draft', 'pending', 'Configuración del proyecto finalizada')`,
    [projectId, changedBy],
  );
  await client.query(
    `
      insert into public.audit_logs (user_id, action, entity_type, entity_id, description, old_values, new_values)
      values ($1, 'project.configuration_finalized', 'project', $2, 'Configuración del proyecto finalizada', $3::jsonb, $4::jsonb)
    `,
    [changedBy, projectId, JSON.stringify({ status: "draft" }), JSON.stringify({ startDate, status: "pending" })],
  );
  await client.query(
    `
      insert into public.notifications (user_id, project_id, created_by, title, message, type, entity_type, entity_id)
      select request.requested_by, $1, $2, 'Proyecto disponible',
        'Tu proyecto ' || $3 || ' ya está disponible.', 'project.configuration_finalized', 'project', $1
      from public.project_requests request
      where request.converted_project_id = $1 and request.deleted_at is null
    `,
    [projectId, changedBy, project.name],
  );
  return { id: Number(project.id), name: project.name, status: project.status };
}

/**
 * Registra el primer contacto real con el cliente de una solicitud aprobada. Es idempotente: si ya
 * existe, conserva la fecha y el autor originales. Audita el registro.
 *
 * @param {{projectRequestId: number, userId: number}} params - Solicitud y administrador.
 * @returns {Promise<{outcome: "recorded"|"already_recorded"|"invalid_state"|"not_found", firstContactAt?: string}>} Resultado del registro.
 */
export async function recordProjectRequestFirstContact({ projectRequestId, userId }) {
  const result = await query(
    `
      with target as (
        select id, status, first_contact_at from public.project_requests
        where id = $1 and deleted_at is null for update
      ),
      updated as (
        update public.project_requests request
        set first_contact_at = now(), first_contact_by = $2, updated_at = now()
        from target
        where request.id = target.id and target.status = 'converted' and target.first_contact_at is null
        returning request.first_contact_at
      ),
      audit as (
        insert into public.audit_logs (user_id, action, entity_type, entity_id, description, new_values)
        select $2, 'project_request.first_contact', 'project_request', $1, 'Primer contacto registrado',
          jsonb_build_object('firstContactAt', updated.first_contact_at)
        from updated
        returning id
      )
      select target.status, target.first_contact_at as previous, (select first_contact_at from updated) as recorded
      from target
    `,
    [projectRequestId, userId],
  );
  const row = result.rows[0];
  if (!row) return { outcome: "not_found" };
  if (row.recorded) return { firstContactAt: row.recorded, outcome: "recorded" };
  if (row.previous) return { firstContactAt: row.previous, outcome: "already_recorded" };
  return { outcome: "invalid_state", status: row.status };
}

/**
 * Lista las carpetas vigentes de un proyecto con su clave funcional y su número de archivos.
 * Las devuelve en preorden del árbol: predeterminadas según el catálogo y personalizadas por nombre.
 * Una carpeta predeterminada muestra el nombre vigente del catálogo (p. ej. «Panorámicas» para
 * `renders.models`), aunque el proyecto guardara el anterior; las personalizadas, su nombre guardado.
 *
 * @param {number} projectId - Proyecto.
 * @param {{query: Function}} [executor] - Pool o cliente.
 * @returns {Promise<Array<{id: number, parentId: number|null, name: string, fileCount: number,
 *   systemKey: string|null}>>} Carpetas en orden de presentación.
 */
export async function listProjectFolders(projectId, executor = { query }) {
  const result = await executor.query(
    `
      select folder.id, folder.parent_id, folder.name, folder.system_key, folder.stage_id,
        stage.sort_order as stage_order, nullif(btrim(stage.name), '') as stage_name,
        (select count(*) from public.files file where file.folder_id = folder.id and file.project_id = folder.project_id
          and file.deleted_at is null and file.status <> 'deleted') as file_count
      from public.project_folders folder
      left join public.project_stages stage on stage.project_id = folder.project_id and stage.id = folder.stage_id
      where folder.project_id = $1 and folder.deleted_at is null
      order by folder.id
    `,
    [projectId],
  );
  // Orden de presentación explícito (orderFolderTree): preorden del árbol, predeterminadas según el
  // catálogo y personalizadas por nombre normalizado e id. No depende de la intercalación de PostgreSQL.
  return orderFolderTree(result.rows.map((row) => ({
    fileCount: Number(row.file_count),
    id: Number(row.id),
    name: row.stage_name ?? resolveFolderDisplayName({ name: row.name, systemKey: row.system_key ?? null }),
    parentId: toNumberOrNull(row.parent_id),
    stageId: toNumberOrNull(row.stage_id),
    stageOrder: toNumberOrNull(row.stage_order),
    systemKey: row.system_key ?? null,
  })));
}

/**
 * Busca una carpeta vigente por proyecto e ID y devuelve las claves del catálogo o de la fase.
 * La identidad de la carpeta determina si su nombre o retiro se gestionan desde otra sección.
 *
 * @param {import("pg").PoolClient|{query: Function}} executor - Cliente o pool.
 * @param {number} projectId - Proyecto.
 * @param {number} folderId - Carpeta.
 * @returns {Promise<{id: number, parentId: number|null, stageId: number|null, systemKey: string|null}|null>} Carpeta o null.
 */
export async function findProjectFolder(executor, projectId, folderId) {
  const result = await executor.query(
    `select id, parent_id, system_key, stage_id from public.project_folders where id = $1 and project_id = $2 and deleted_at is null`,
    [folderId, projectId],
  );
  const row = result.rows[0];
  return row ? { id: Number(row.id), parentId: toNumberOrNull(row.parent_id), stageId: toNumberOrNull(row.stage_id), systemKey: row.system_key ?? null } : null;
}

/**
 * Crea una carpeta en el proyecto bloqueado. El índice único de hermanas rechaza nombres repetidos
 * (23505), que el servicio traduce.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {{createdBy: number, name: string, parentId: number|null, projectId: number}} params - Carpeta.
 * @returns {Promise<{id: number, name: string, parentId: number|null, fileCount: number}>} Carpeta creada.
 */
export async function insertProjectFolder(client, { createdBy, name, parentId, projectId }) {
  const result = await client.query(
    `insert into public.project_folders (project_id, parent_id, name, created_by) values ($1, $2, $3, $4) returning id, parent_id, name`,
    [projectId, parentId, name, createdBy],
  );
  const row = result.rows[0];
  return { fileCount: 0, id: Number(row.id), name: row.name, parentId: toNumberOrNull(row.parent_id), systemKey: null };
}

/**
 * Renombra una carpeta personalizada del proyecto bloqueado.
 * Las carpetas del catálogo y las derivadas de una fase se gestionan en sus respectivos flujos.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {{folderId: number, name: string, projectId: number}} params - Carpeta y nombre.
 * @returns {Promise<"renamed"|"not_found"|"protected">} Resultado.
 */
export async function renameProjectFolder(client, { folderId, name, projectId }) {
  const folder = await findProjectFolder(client, projectId, folderId);
  if (!folder) return "not_found";
  if (folder.systemKey || folder.stageId) return "protected";
  const result = await client.query(
    `update public.project_folders set name = $3, updated_at = now()
     where id = $1 and project_id = $2 and deleted_at is null and system_key is null and stage_id is null`,
    [folderId, projectId, name],
  );
  return result.rowCount > 0 ? "renamed" : "not_found";
}

/**
 * Retira una carpeta personalizada vacía del proyecto bloqueado mediante borrado lógico.
 * Las carpetas del catálogo y de fases requieren la operación correspondiente a su origen.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {{folderId: number, projectId: number}} params - Carpeta.
 * @returns {Promise<"deleted"|"not_found"|"not_empty"|"protected">} Resultado.
 */
export async function deleteEmptyProjectFolder(client, { folderId, projectId }) {
  const folder = await findProjectFolder(client, projectId, folderId);
  if (!folder) return "not_found";
  if (folder.systemKey || folder.stageId) return "protected";
  const usage = await client.query(
    `
      select exists (select 1 from public.project_folders where parent_id = $1 and deleted_at is null) as has_children,
        exists (select 1 from public.files where folder_id = $1 and deleted_at is null and status <> 'deleted') as has_files
    `,
    [folderId],
  );
  if (usage.rows[0].has_children || usage.rows[0].has_files) return "not_empty";
  await client.query(`update public.project_folders set deleted_at = now(), updated_at = now() where id = $1`, [folderId]);
  return "deleted";
}

/**
 * Lista archivos vigentes del proyecto con versión, autor, fase heredada de su carpeta y fecha.
 * La gestión administrativa ve los metadatos de revisión sin alterar la visibilidad al cliente.
 *
 * @param {number} projectId - Proyecto.
 * @returns {Promise<Array<object>>} Archivos.
 */
export async function listProjectConfigurationFiles(projectId) {
  const result = await query(
    `
      ${PROJECT_STAGE_FOLDER_SCOPE_SQL}
      select file.id, file.title, coalesce(version.content_type, file.file_type) as file_type,
        file.folder_id, file.origin_project_request_id,
        coalesce(version.version_number, file.current_version) as current_version, scope.stage_id,
        coalesce(version.created_at, file.created_at) as created_at, version.id as version_id,
        version.file_size, version.original_name, version.file_extension, version.review_status,
        exists (select 1 from public.file_versions pending
          where pending.file_id = file.id and pending.deleted_at is null and pending.review_status = 'pending') as has_pending_version,
        concat_ws(' ', uploader.first_name, uploader.last_name) as uploaded_by_name
      from public.files file
      left join stage_folder_scope scope on scope.id = file.folder_id
      left join lateral (
        select candidate.*
        from public.file_versions candidate
        where candidate.file_id = file.id and candidate.deleted_at is null
          and (file.current_version is null or candidate.version_number = file.current_version)
        order by candidate.version_number desc
        limit 1
      ) version on true
      left join public.users uploader on uploader.id = coalesce(version.uploaded_by, file.uploaded_by)
      where file.project_id = $1 and file.deleted_at is null and file.status <> 'deleted'
      order by file.created_at desc, file.id desc
    `,
    [projectId],
  );
  return result.rows.map((row) => ({
    createdAt: row.created_at,
    extension: row.file_extension ?? null,
    fileType: row.file_type,
    folderId: toNumberOrNull(row.folder_id),
    fromClientRequest: row.origin_project_request_id !== null,
    hasPendingVersion: Boolean(row.has_pending_version),
    id: Number(row.id),
    // La v1 (o un archivo sin versión vigente) se muestra con su nombre lógico, único en la carpeta;
    // una versión posterior, con el nombre con el que se subió (utils/projectFileNameSql.js).
    name: Number(row.current_version) > 1 ? row.original_name || row.title : row.title,
    reviewStatus: row.review_status ?? "legacy",
    size: toNumberOrNull(row.file_size),
    stageId: toNumberOrNull(row.stage_id),
    uploadedBy: row.uploaded_by_name || null,
    version: toNumberOrNull(row.current_version),
    versionId: toNumberOrNull(row.version_id),
  }));
}

/**
 * Mueve un archivo del proyecto bloqueado a una carpeta (o a la raíz con null).
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción.
 * @param {{fileId: number, folderId: number|null, projectId: number}} params - Archivo y destino.
 * @returns {Promise<boolean>} false si el archivo no pertenece al proyecto.
 */
export async function moveProjectFileToFolder(client, { fileId, folderId, projectId }) {
  const result = await client.query(
    `update public.files set folder_id = $3, updated_at = now() where id = $1 and project_id = $2 and deleted_at is null and status <> 'deleted'`,
    [fileId, projectId, folderId],
  );
  return result.rowCount > 0;
}

/**
 * Profundidad de una carpeta del proyecto: 1 para las de la raíz y +1 por cada ancestro. La cadena
 * se recorre con un tope, de modo que un ciclo heredado no bloquea la consulta.
 *
 * @param {{ query: Function }} executor - Cliente o pool.
 * @param {number} folderId - Carpeta.
 * @returns {Promise<number>} Profundidad (0 si no existe).
 */
export async function findProjectFolderDepth(executor, folderId) {
  const result = await executor.query(
    `with recursive chain as (
       select id, parent_id, 1 as depth from public.project_folders where id = $1 and deleted_at is null
       union all
       select parent.id, parent.parent_id, chain.depth + 1
       from public.project_folders parent inner join chain on parent.id = chain.parent_id
       where chain.depth < 64
     )
     select coalesce(max(depth), 0)::int as depth from chain`,
    [folderId],
  );
  return Number(result.rows[0]?.depth ?? 0);
}
