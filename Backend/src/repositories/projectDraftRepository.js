import { PROJECT_STATUS } from "../domain/projectStatus.js";

/*
 * Escritura de proyectos draft creados desde una cotización. Solo PostgreSQL y siempre con el
 * cliente de la transacción de la cotización: si cualquier paso posterior falla, el proyecto se
 * revierte con ella. Las lecturas de proyectos siguen en projectRepository.
 */

/**
 * Reserva el id del próximo proyecto desde la secuencia de `projects.id`, para componer su
 * identificador público antes de insertar. La reserva no se revierte si la transacción falla.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @returns {Promise<number>} Id reservado.
 */
export async function reserveProjectId(client) {
  const result = await client.query("select nextval(pg_get_serial_sequence('public.projects', 'id')) as id");
  return Number(result.rows[0].id);
}

/**
 * Inserta un proyecto draft con los datos mínimos: nombre, cliente, autor, progreso 0, sin
 * visibilidad pública y fechas de registro del sistema. Tipo, ubicación, fecha de inicio y planos
 * quedan NULL («todavía desconocidos»), como permite chk_projects_draft_requirements solo en draft.
 * La unicidad del nombre por cliente (uq_projects_client_active_name) es la última barrera ante
 * altas simultáneas.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} project - Datos del proyecto.
 * @param {number} project.id - Id reservado.
 * @param {number} project.clientId - Cliente propietario.
 * @param {string} project.name - Nombre normalizado.
 * @param {string|null} [project.projectType=null] - Tipo de proyecto opcional (`residential`, `commercial`, `corporate`, `advertising_stand`).
 * @param {string} project.publicSlug - Identificador público generado.
 * @param {number} project.userId - Administrador que lo crea.
 * @returns {Promise<{ id: number, name: string, projectType: string|null }>} Proyecto creado.
 */
export async function insertDraftProject(client, { clientId, id, name, projectType = null, publicSlug, userId }) {
  const result = await client.query(
    `insert into public.projects (id, client_id, created_by, name, project_type, status, progress, is_public, has_plans, public_slug)
     values ($1, $2, $3, $4, $5::public.project_type, $6::public.project_status, 0, false, null, $7)
     returning id, name, project_type`,
    [id, clientId, userId, name, projectType, PROJECT_STATUS.DRAFT, publicSlug],
  );
  const row = result.rows[0];
  return { id: Number(row.id), name: row.name, projectType: row.project_type ?? null };
}

/**
 * Actualiza el tipo de proyecto de un proyecto existente dentro de la transacción de la cotización.
 * Solo modifica `project_type` y `updated_at` sobre filas activas no eliminadas.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {{ projectId: number, projectType: string }} options - Proyecto y tipo validado.
 * @returns {Promise<void>}
 */
export async function updateProjectType(client, { projectId, projectType }) {
  await client.query(
    `update public.projects
     set project_type = $2::public.project_type, updated_at = now()
     where id = $1 and deleted_at is null`,
    [projectId, projectType],
  );
}
