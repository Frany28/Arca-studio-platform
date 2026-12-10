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
 * visibilidad pública y fechas de registro del sistema. Tipo, área de construcción, ubicación,
 * coordenadas, fecha de inicio y planos quedan NULL cuando no se informan («todavía desconocidos»),
 * como permite chk_projects_draft_requirements solo en draft. La unicidad del nombre por cliente
 * (uq_projects_client_active_name) es la última barrera ante altas simultáneas.
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} project - Datos del proyecto.
 * @param {number} project.id - Id reservado.
 * @param {number} project.clientId - Cliente propietario.
 * @param {string} project.name - Nombre normalizado.
 * @param {string|null} [project.projectType=null] - Tipo de proyecto opcional (`residential`, `commercial`, `corporate`, `advertising_stand`).
 * @param {number|null} [project.constructionArea=null] - Área de construcción opcional.
 * @param {string|null} [project.areaUnit=null] - Unidad de superficie opcional (`m²`, `ft²`, `ha`, `yd²`, `km²`); si es null usa el default `mts`.
 * @param {string|null} [project.location=null] - Ubicación opcional del proyecto.
 * @param {string|null} [project.formattedAddress=null] - Dirección normalizada opcional del proveedor de ubicaciones.
 * @param {string|null} [project.providerPlaceId=null] - Identificador opcional del lugar en el proveedor.
 * @param {number|null} [project.latitude=null] - Latitud decimal opcional del proyecto.
 * @param {number|null} [project.longitude=null] - Longitud decimal opcional del proyecto.
 * @param {string} project.publicSlug - Identificador público generado.
 * @param {number} project.userId - Administrador que lo crea.
 * @returns {Promise<{ id: number, name: string, projectType: string|null, constructionArea: number|null,
 *   areaUnit: string, location: string|null, formattedAddress: string|null, providerPlaceId: string|null,
 *   latitude: number|null, longitude: number|null }>} Proyecto creado.
 */
export async function insertDraftProject(client, {
  areaUnit = null,
  clientId,
  constructionArea = null,
  formattedAddress = null,
  id,
  latitude = null,
  location = null,
  longitude = null,
  name,
  projectType = null,
  providerPlaceId = null,
  publicSlug,
  userId,
}) {
  const result = await client.query(
    `insert into public.projects (
       id, client_id, created_by, name, project_type, construction_area, area_unit,
       location, formatted_address, provider_place_id, location_latitude, location_longitude,
       status, progress, is_public, has_plans, public_slug
     )
     values (
       $1, $2, $3, $4, $5::public.project_type, $6::numeric(10,2), coalesce($7::varchar(20), 'mts'),
       $8::varchar(255), $9::varchar, $10::varchar, $11::numeric(10,7), $12::numeric(10,7),
       $13::public.project_status, 0, false, null, $14
     )
     returning id, name, project_type, construction_area, area_unit, location, formatted_address,
       provider_place_id, location_latitude, location_longitude`,
    [
      id, clientId, userId, name, projectType, constructionArea, areaUnit,
      location, formattedAddress, providerPlaceId, latitude, longitude, PROJECT_STATUS.DRAFT, publicSlug,
    ],
  );
  const row = result.rows[0];
  return {
    areaUnit: row.area_unit ?? "mts",
    constructionArea: row.construction_area == null ? null : Number(row.construction_area),
    formattedAddress: row.formatted_address ?? null,
    id: Number(row.id),
    latitude: row.location_latitude == null ? null : Number(row.location_latitude),
    location: row.location ?? null,
    longitude: row.location_longitude == null ? null : Number(row.location_longitude),
    name: row.name,
    projectType: row.project_type ?? null,
    providerPlaceId: row.provider_place_id ?? null,
  };
}

/**
 * Actualiza los datos generales opcionales recibidos en una cotización sobre un proyecto existente
 * dentro de la transacción en curso. Solo sobrescribe las columnas explícitamente informadas
 * (`!== undefined`) en filas activas no eliminadas y nunca borra `area_unit` (NOT NULL).
 *
 * @param {{ query: Function }} client - Cliente de la transacción en curso.
 * @param {object} options - Proyecto y campos generales validados.
 * @param {number} options.projectId - Identificador del proyecto.
 * @param {string} [options.projectType] - Tipo de proyecto validado.
 * @param {number|null} [options.constructionArea] - Área de construcción o null para limpiar.
 * @param {string} [options.areaUnit] - Unidad de superficie guardada tal cual (`m²`, `ft²`, `ha`, `yd²`, `km²`).
 * @param {string|null} [options.location] - Ubicación o null para limpiar.
 * @param {string|null} [options.formattedAddress] - Dirección normalizada o null para limpiar.
 * @param {string|null} [options.providerPlaceId] - Identificador del lugar o null para limpiar.
 * @param {number|null} [options.latitude] - Latitud decimal o null para limpiar.
 * @param {number|null} [options.longitude] - Longitud decimal o null para limpiar.
 * @returns {Promise<void>}
 */
export async function updateProjectGeneralFields(client, {
  areaUnit,
  constructionArea,
  formattedAddress,
  latitude,
  location,
  longitude,
  projectId,
  projectType,
  providerPlaceId,
}) {
  await client.query(
    `update public.projects
     set project_type = case when $2::boolean then $3::public.project_type else project_type end,
         construction_area = case when $4::boolean then $5::numeric(10,2) else construction_area end,
         area_unit = case when $6::boolean then $7::varchar(20) else area_unit end,
         location = case when $8::boolean then $9::varchar(255) else location end,
         formatted_address = case when $10::boolean then $11::varchar else formatted_address end,
         provider_place_id = case when $12::boolean then $13::varchar else provider_place_id end,
         location_latitude = case when $14::boolean then $15::numeric(10,7) else location_latitude end,
         location_longitude = case when $16::boolean then $17::numeric(10,7) else location_longitude end,
         updated_at = now()
     where id = $1 and deleted_at is null`,
    [
      projectId,
      projectType !== undefined, projectType ?? null,
      constructionArea !== undefined, constructionArea ?? null,
      areaUnit !== undefined && areaUnit !== null, areaUnit ?? null,
      location !== undefined, location ?? null,
      formattedAddress !== undefined, formattedAddress ?? null,
      providerPlaceId !== undefined, providerPlaceId ?? null,
      latitude !== undefined, latitude ?? null,
      longitude !== undefined, longitude ?? null,
    ],
  );
}
