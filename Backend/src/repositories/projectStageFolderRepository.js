import { STAGE_FOLDER_PARENT_KEYS } from "../domain/projectFolderCatalog.js";

// La consulta del listado enlaza este mapa con archivos ya acotados al proyecto y autorizados.
export const PROJECT_STAGE_FOLDER_SCOPE_SQL = `
  with recursive stage_folder_scope(id, stage_id) as (
    select folder.id, folder.stage_id
    from public.project_folders folder
    where folder.project_id = $1 and folder.deleted_at is null and folder.stage_id is not null
    union all
    select child.id, parent.stage_id
    from stage_folder_scope parent
    join public.project_folders child on child.parent_id = parent.id
    where child.project_id = $1 and child.deleted_at is null and child.stage_id is null
  )
`;

/**
 * Localiza una fase cuyo retiro afectaría a una carpeta con archivos históricos o subcarpetas.
 * Se consulta bajo el mismo bloqueo de proyecto que usan las escrituras de archivos y carpetas.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{projectId: number, stageIds: number[]}} input - Fases que se retirarán.
 * @returns {Promise<string|null>} Nombre de la primera fase con dependencias.
 */
export async function findStageWithFolderDependencies(client, { projectId, stageIds }) {
  if (!stageIds.length) return null;
  const result = await client.query(`
    select stage.name
    from public.project_stages stage
    join public.project_folders folder on folder.project_id = stage.project_id and folder.stage_id = stage.id
    where stage.project_id = $1 and stage.id = any($2::bigint[]) and folder.deleted_at is null
      and (
        exists (select 1 from public.files file where file.folder_id = folder.id)
        or exists (select 1 from public.project_folders child where child.parent_id = folder.id)
      )
    order by stage.sort_order, stage.id
    limit 1
  `, [projectId, stageIds]);
  return result.rows[0]?.name ?? null;
}

/**
 * Retira las carpetas de las fases después de comprobar que están vacías.
 * Conserva las filas históricas y la asociación a sus fases.
 *
 * @param {import("pg").PoolClient} client - Cliente transaccional.
 * @param {{projectId: number, stageIds: number[]}} input - Fases retiradas.
 * @returns {Promise<void>}
 */
export async function retireEmptyStageFolders(client, { projectId, stageIds }) {
  if (!stageIds.length) return;
  await client.query(`
    update public.project_folders set deleted_at = now(), updated_at = now()
    where project_id = $1 and stage_id = any($2::bigint[]) and deleted_at is null
  `, [projectId, stageIds]);
}

/**
 * Sincroniza las carpetas de las fases vigentes después de que sus IDs existan en PostgreSQL.
 * El conflicto por fase y categoría conserva el ID, el autor y todo el contenido de la carpeta.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción con el proyecto bloqueado.
 * @param {{projectId: number, createdBy: number}} input - Proyecto y autor de carpetas nuevas.
 * @returns {Promise<boolean>} Si existen todas las categorías requeridas para las fases vigentes.
 */
export async function upsertStageFolders(client, { projectId, createdBy }) {
  const result = await client.query(`
    with parents as (
      select id from public.project_folders
      where project_id = $1 and deleted_at is null and system_key = any($3::text[])
    ), active_stages as (
      select id, name from public.project_stages where project_id = $1 and deleted_at is null
    ), synchronized as (
      insert into public.project_folders as folder (project_id, parent_id, name, stage_id, created_by)
      select $1, parent.id, coalesce(nullif(left(btrim(stage.name), 120), ''), 'Fase ' || stage.id), stage.id, $2
      from active_stages stage cross join parents parent
      on conflict (project_id, stage_id, parent_id) where stage_id is not null
      do update set name = excluded.name, updated_at = now(), deleted_at = null
      where folder.name is distinct from excluded.name or folder.deleted_at is not null
    )
    select not exists (select 1 from active_stages)
      or (select count(*) from parents) = cardinality($3::text[]) as complete
  `, [projectId, createdBy, STAGE_FOLDER_PARENT_KEYS]);
  return result.rows[0].complete;
}
