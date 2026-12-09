import { pool, query } from "../config/db.js";
import { isProjectFileReviewEnabled } from "../config/projectFileReview.js";
import { mapRequestToDraftProject } from "../domain/projectConfiguration.js";
import { pageResult, preciseCursorTimestampSql } from "../utils/pagination.js";
import { requestAttachmentVersionIdSql } from "../utils/projectFileAudienceSql.js";
import { ensureProjectSystemFolders } from "./projectSystemFolderRepository.js";
import { CLIENT_FILES_FOLDER_KEY } from "../domain/documentClassification.js";
import { assignUniqueFileNames } from "../domain/projectFileNames.js";

// Última edición administrativa de cada solicitud que cambió respuestas relevantes para la revisión
// técnica, según la auditoría (`project_request.admin_update` con `reviewRelevantFields` no vacío).
// No usa `updated_at`: también cambia al asignar responsables o decidir. Es un único agregado por
// consulta (una lectura de audit_logs, que no tiene índice por entidad), no una subconsulta por fila.
const ANSWERS_REVISION_SOURCE = `
        select audit.entity_id, max(audit.created_at) as revised_at
        from public.audit_logs audit
        where audit.entity_type = 'project_request'
          and audit.action = 'project_request.admin_update'
          and jsonb_typeof(audit.new_values -> 'reviewRelevantFields') = 'array'
          and jsonb_array_length(audit.new_values -> 'reviewRelevantFields') > 0
        group by audit.entity_id`;

// Columnas y relaciones de una solicitud en el flujo de revisión. Las comparten la cola técnica
// y el detalle administrativo por ID para que ambos devuelvan responsables, revisiones y
// adjuntos con la misma forma y el mismo mapeo (`toWorkflowRequest`).
const WORKFLOW_REQUEST_COLUMNS = `
        request.id,
        request.client_id,
        request_client.name as client_name,
        request.requested_by,
        request.project_name,
        request.project_type,
        request.stand_requirements,
        request.location,
        request.description,
        request.status,
        request.compatibility_score,
        request.compatibility_level,
        request.project_size,
        request.development_mode,
        request.land_status,
        request.legal_documentation_status,
        request.legal_document_types,
        request.has_multiple_owners,
        request.has_plans,
        request.investment_range,
        request.capital_availability,
        request.expected_start_time,
        request.decision_maker,
        request.quality_expectation,
        request.prior_design_experience,
        request.correction_reason,
        request.rejection_reason,
        request.first_contact_at,
        request.created_at,
        request.updated_at,
        answers_revision.revised_at as answers_revised_at,
        latest_quote.quote_id as latest_quote_id,
        coalesce(assignment.assignees, '[]'::json) as assignees,
        coalesce(review.reviews, '[]'::json) as reviews,
        coalesce(attachment.files, '[]'::json) as files`;

/**
 * Relaciones del flujo de trabajo de una solicitud: responsables, revisiones y adjuntos. El nombre de
 * cada adjunto es el de la versión que sirve la ruta de la solicitud: con la revisión activada (B5),
 * la que aportó el cliente aunque el equipo haya incorporado versiones después.
 *
 * @returns {string} Fragmento SQL de uniones laterales.
 */
function workflowRequestRelations() {
  const attachmentVersionJoin = isProjectFileReviewEnabled()
    ? `left join public.file_versions version on version.id = ${requestAttachmentVersionIdSql("file")}`
    : `left join public.file_versions version
          on version.file_id = file.id
          and version.version_number = file.current_version
          and version.deleted_at is null`;
  return `
      left join public.clients request_client on request_client.id = request.client_id
      left join (${ANSWERS_REVISION_SOURCE}
      ) answers_revision on answers_revision.entity_id = request.id
      left join lateral (
        select json_agg(
          json_build_object(
            'id', employee.id,
            'name', concat_ws(' ', employee.first_name, employee.last_name),
            'hasProfilePhoto', employee.profile_photo_url is not null,
            'roleCode', role.code
          ) order by employee.first_name, employee.last_name, employee.id
        ) as assignees
        from public.project_request_assignees request_assignment
        inner join public.users employee on employee.id = request_assignment.user_id
        inner join public.roles role on role.id = employee.role_id
        where request_assignment.project_request_id = request.id
          and employee.deleted_at is null
      ) assignment on true
      left join lateral (
        select json_agg(
          json_build_object(
            'note', request_review.note,
            'meetingRecommendation', request_review.meeting_recommendation,
            'recommendation', request_review.recommendation,
            'updatedAt', request_review.updated_at,
            -- Anterior a la última edición relevante: la revisión valoró datos que ya cambiaron.
            -- Se compara en PostgreSQL con precisión de microsegundos; una revisión nueva o
            -- actualizada después de la edición deja de estarlo.
            'outdated', coalesce(request_review.updated_at < answers_revision.revised_at, false),
            'reviewer', json_build_object(
              'id', reviewer.id,
              'name', concat_ws(' ', reviewer.first_name, reviewer.last_name),
              'hasProfilePhoto', reviewer.profile_photo_url is not null,
              'roleCode', reviewer_role.code
            )
          ) order by request_review.updated_at desc
        ) as reviews
        from public.project_request_reviews request_review
        inner join public.users reviewer on reviewer.id = request_review.reviewer_id
        inner join public.roles reviewer_role on reviewer_role.id = reviewer.role_id
        where request_review.project_request_id = request.id
      ) review on true
      left join lateral (
        select json_agg(
          json_build_object(
            'id', file.id,
            'name', coalesce(version.original_name, file.title),
            'fileType', file.file_type
          ) order by file.created_at, file.id
        ) as files
        from public.files file
        ${attachmentVersionJoin}
        -- Tras convertir la solicitud, sus adjuntos pertenecen al proyecto pero siguen listándose aquí
        -- por su origen, para conservar la trazabilidad en el detalle de la solicitud.
        where (file.project_request_id = request.id or file.origin_project_request_id = request.id)
          and file.deleted_at is null
          and file.status <> 'deleted'
      ) attachment on true
      left join lateral (
        select q.id as quote_id
        from public.quote_versions v
        inner join public.quotes q on q.id = v.quote_id
        where v.is_current = true
          and v.project_request_id = request.id
        order by q.updated_at desc, q.id desc
        limit 1
      ) latest_quote on true`;
}

/**
 * Transforma el valor de person a la representación pública esperada.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {unknown} value - Valor de `value` requerido por esta operación.
 * @returns {unknown} Resultado producido por la operación.
 */
function toPerson(value) {
  return value && value.id
    ? {
        hasProfilePhoto: Boolean(value.hasProfilePhoto),
        id: Number(value.id),
        name: value.name || "Usuario",
        roleCode: value.roleCode || null,
      }
    : null;
}

/**
 * Extrae las respuestas del formulario necesarias para las métricas derivadas de la solicitud.
 * Usa los nombres de campo del registro para reutilizar el dominio, incluido el bloque del stand
 * (cuenta en completitud); el servicio las transforma en métricas y no se exponen en bruto.
 *
 * @param {object} row - Fila obtenida desde PostgreSQL.
 * @returns {object} Respuestas de la solicitud con nombres de dominio.
 */
function toWorkflowAnswers(row) {
  return {
    capitalAvailability: row.capital_availability,
    decisionMaker: row.decision_maker,
    description: row.description,
    developmentMode: row.development_mode,
    experience: row.prior_design_experience,
    hasMultipleOwners: row.has_multiple_owners,
    hasPlans: row.has_plans,
    investmentRange: row.investment_range,
    landStatus: row.land_status,
    legalDocumentationStatus: row.legal_documentation_status,
    legalDocumentTypes: Array.isArray(row.legal_document_types) ? row.legal_document_types : [],
    location: row.location,
    projectName: row.project_name,
    projectSize: row.project_size,
    projectType: row.project_type,
    quality: row.quality_expectation,
    standRequirements: row.stand_requirements ?? null,
    startTime: row.expected_start_time,
  };
}

/**
 * Mapea la cola técnica, separando workflow, reunión y requisitos informativos del evento.
 * Conserva las identidades de cliente y solicitante y normaliza bloques ausentes a null.
 * `answers` permanece interno para el cálculo de métricas en el servicio.
 *
 * @param {unknown} row - Fila obtenida desde PostgreSQL.
 * @returns {object} Resultado producido por la operación.
 */
function toWorkflowRequest(row) {
  return {
    answers: toWorkflowAnswers(row),
    assignees: Array.isArray(row.assignees)
      ? row.assignees.map(toPerson).filter(Boolean)
      : [],
    clientId: Number(row.client_id),
    clientName: row.client_name || null,
    compatibility: row.compatibility_score == null
      ? null
      : {
          level: row.compatibility_level,
          score: Number(row.compatibility_score),
        },
    correctionReason: row.correction_reason || null,
    createdAt: row.created_at,
    description: row.description || "",
    files: Array.isArray(row.files)
      ? row.files.map((file) => ({
          fileType: file.fileType || null,
          id: Number(file.id),
          name: file.name || "Archivo",
        }))
      : [],
    id: Number(row.id),
    location: row.location,
    projectName: row.project_name,
    projectType: row.project_type,
    quoteId: row.latest_quote_id == null ? null : Number(row.latest_quote_id),
    requestedBy: row.requested_by == null ? null : Number(row.requested_by),
    standRequirements: row.stand_requirements ?? null,
    rejectionReason: row.rejection_reason || null,
    // Fecha de la última edición administrativa que cambió respuestas relevantes para la revisión.
    answersRevisedAt: row.answers_revised_at || null,
    hasOutdatedReviews: Array.isArray(row.reviews) && row.reviews.some((review) => review.outdated === true),
    reviews: Array.isArray(row.reviews)
      ? row.reviews.map((review) => ({
          meetingRecommendation: review.meetingRecommendation ?? null,
          note: review.note,
          outdated: review.outdated === true,
          recommendation: review.recommendation,
          reviewer: toPerson(review.reviewer),
          updatedAt: review.updatedAt,
        }))
      : [],
    status: row.status,
    updatedAt: row.updated_at,
  };
}

/**
 * Busca el valor de proyecto solicitud flujo state y devuelve null cuando no existe un registro accesible.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {string} projectRequestId - Valor de `projectRequestId` requerido por esta operación.
 * @returns {Promise<unknown>} Resultado producido por la operación.
 */
export async function findProjectRequestWorkflowState(projectRequestId) {
  const result = await query(
    `
      select id, status
      from public.project_requests
      where id = $1 and deleted_at is null
      limit 1
    `,
    [projectRequestId],
  );
  return result.rows[0] || null;
}

/**
 * Lista la cola de revisión de solicitudes respetando el alcance y la paginación solicitados.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {object} options - Opciones agrupadas necesarias para ejecutar la operación.
 * @param {string} options.cursor - Valor de `options.cursor` requerido por esta operación.
 * @param {number} options.limit - Valor de `options.limit` requerido por esta operación.
 * @param {unknown} options.user - Valor de `options.user` requerido por esta operación.
 * @returns {Promise<unknown>} Resultado producido por la operación.
 */
export async function listProjectRequestReviewQueue({ cursor, limit, user }) {
  const isAdmin = user.role?.code === "admin";
  const params = [user.id, isAdmin];
  let cursorCondition = "";

  if (cursor) {
    params.push(cursor[0], cursor[1]);
    cursorCondition = "and (request.created_at, request.id) < ($3::timestamptz, $4::bigint)";
  }

  params.push(limit + 1);
  const result = await query(
    `
      select
${WORKFLOW_REQUEST_COLUMNS},
      ${preciseCursorTimestampSql("request.created_at")} as created_at_cursor
      from public.project_requests request
${workflowRequestRelations()}
      where request.deleted_at is null
        and request.status in ('pending_verification', 'pending_review')
        and (
          $2::boolean
          or (
            request.status = 'pending_review'
            and exists (
              select 1
              from public.project_request_assignees own_assignment
              where own_assignment.project_request_id = request.id
                and own_assignment.user_id = $1
            )
          )
        )
        ${cursorCondition}
      order by request.created_at desc, request.id desc
      limit $${params.length}
    `,
    params,
  );

  // Gestión de proyectos muestra el cliente y la cotización de cada solicitud; la cola del arquitecto no los recibe.
  return pageResult(
    result.rows,
    limit,
    (row) => (isAdmin ? toWorkflowRequest(row) : { ...toWorkflowRequest(row), clientName: null, quoteId: null }),
    (row) => [row.created_at_cursor, String(row.id)],
  );
}

/**
 * Amplía el mapeo de la cola con los datos que solo muestra el detalle administrativo:
 * enlace de referencia, dirección normalizada, fecha de decisión y proyecto creado al convertir.
 * El proyecto se omite si fue eliminado, para no enlazar a un recurso inexistente.
 *
 * @param {object} row - Fila obtenida desde PostgreSQL.
 * @returns {object} Solicitud del flujo con `referenceLink`, `formattedAddress`, `reviewedAt` y `convertedProject` (id, nombre, estado y slug).
 */
function toAdminProjectRequestDetail(row) {
  return {
    ...toWorkflowRequest(row),
    convertedProject: row.converted_project_id == null || row.converted_project_name == null
      ? null
      : {
          id: Number(row.converted_project_id),
          name: row.converted_project_name,
          publicSlug: row.converted_project_public_slug || null,
          status: row.converted_project_status,
        },
    firstContactAt: row.first_contact_at || null,
    formattedAddress: row.formatted_address || null,
    referenceLink: row.reference_link || null,
    reviewedAt: row.reviewed_at || null,
  };
}

/**
 * Busca en PostgreSQL una solicitud enviada por ID para la consulta administrativa, con
 * responsables, revisiones, adjuntos y proyecto convertido. Los borradores pertenecen solo
 * al cliente y se tratan como inexistentes; la autorización de rol se aplica en la ruta.
 *
 * @param {number|string} projectRequestId - Solicitud a consultar.
 * @returns {Promise<object|null>} Solicitud mapeada con sus respuestas internas, o null si no es accesible.
 */
export async function findProjectRequestForAdmin(projectRequestId) {
  const result = await query(
    `
      select
${WORKFLOW_REQUEST_COLUMNS},
        request.reference_link,
        request.formatted_address,
        request.reviewed_at,
        request.converted_project_id,
        converted_project.name as converted_project_name,
        converted_project.status as converted_project_status,
        converted_project.public_slug as converted_project_public_slug
      from public.project_requests request
${workflowRequestRelations()}
      left join public.projects converted_project
        on converted_project.id = request.converted_project_id
        and converted_project.deleted_at is null
      where request.id = $1
        and request.deleted_at is null
        and request.status <> 'draft'
      limit 1
    `,
    [projectRequestId],
  );
  return result.rows[0] ? toAdminProjectRequestDetail(result.rows[0]) : null;
}

/**
 * Guarda atómicamente la revisión y su decisión de reunión, bloqueando la solicitud en PostgreSQL.
 * Mantiene la reunión al omitirla; null explícito la elimina sin alterar la valoración de workflow.
 *
 * @param {object} options - Opciones agrupadas necesarias para ejecutar la operación.
 * @param {string|null} [options.meetingRecommendation] - Decisión de reunión; undefined conserva el valor previo.
 * @param {unknown} options.note - Valor de `options.note` requerido por esta operación.
 * @param {string} options.projectRequestId - Valor de `options.projectRequestId` requerido por esta operación.
 * @param {unknown} options.recommendation - Valor de `options.recommendation` requerido por esta operación.
 * @param {string} options.reviewerId - Valor de `options.reviewerId` requerido por esta operación.
 * @param {string} options.reviewerRole - Valor de `options.reviewerRole` requerido por esta operación.
 * @returns {Promise<object>} Resultado producido por la operación.
 */
export async function upsertProjectRequestReview({
  meetingRecommendation,
  note,
  projectRequestId,
  recommendation,
  reviewerId,
  reviewerRole,
}) {
  const result = await query(
    `
      with target as (
        select request.id, request.status
        from public.project_requests request
        where request.id = $1 and request.deleted_at is null
        for update
      ),
      access as (
        select exists (
          select 1
          from target
          where $5 = 'admin'
            or exists (
              select 1
              from public.project_request_assignees assignment
              where assignment.project_request_id = target.id
                and assignment.user_id = $2
            )
        ) as allowed
      ),
      saved as (
        insert into public.project_request_reviews (
          project_request_id, reviewer_id, recommendation, note, meeting_recommendation
        )
        select target.id, $2, $3::public.project_request_review_recommendation, $4,
          $6::public.project_request_meeting_recommendation
        from target
        where target.status = 'pending_review'
          and (select allowed from access)
        on conflict (project_request_id, reviewer_id) do update
          set recommendation = excluded.recommendation,
              meeting_recommendation = case when $7::boolean
                then excluded.meeting_recommendation
                else project_request_reviews.meeting_recommendation end,
              note = excluded.note,
              updated_at = now()
        returning id, recommendation, note, meeting_recommendation, updated_at
      )
      select
        exists(select 1 from target) as target_exists,
        coalesce((select status::text from target), '') as status,
        (select allowed from access) as allowed,
        (select row_to_json(saved) from saved) as review
    `,
    [projectRequestId, reviewerId, recommendation, note, reviewerRole,
      meetingRecommendation ?? null, meetingRecommendation !== undefined],
  );

  const row = result.rows[0] || {};
  return {
    allowed: Boolean(row.allowed),
    review: row.review
      ? {
          id: Number(row.review.id),
          meetingRecommendation: row.review.meeting_recommendation ?? null,
          note: row.review.note,
          recommendation: row.review.recommendation,
          updatedAt: row.review.updated_at,
        }
      : null,
    status: row.status || null,
    targetExists: Boolean(row.target_exists),
  };
}

/**
 * Cuenta en PostgreSQL las revisiones técnicas de una solicitud registradas antes de su última
 * edición administrativa relevante (ver ANSWERS_REVISION_SOURCE). Se usa dentro de la transacción
 * de la decisión, con la solicitud ya bloqueada.
 *
 * @param {{ query: Function }} executor - Cliente de la transacción.
 * @param {number|string} projectRequestId - Solicitud que se decide.
 * @returns {Promise<number>} Revisiones anteriores a la última edición relevante (0 si no hay edición).
 */
async function countOutdatedReviews(executor, projectRequestId) {
  const result = await executor.query(
    `
      select count(*)::int as outdated
      from public.project_request_reviews review
      inner join (${ANSWERS_REVISION_SOURCE}
      ) answers_revision on answers_revision.entity_id = review.project_request_id
      where review.project_request_id = $1
        and review.updated_at < answers_revision.revised_at
    `,
    [projectRequestId],
  );
  return Number(result.rows[0]?.outdated || 0);
}

/**
 * Incorpora los adjuntos de una solicitud al proyecto creado al aprobarla, en «Archivos del cliente», con
 * las filas bloqueadas: los homónimos reciben un nombre lógico con sufijo (`assignUniqueFileNames`) y no
 * se tocan versiones, nombres originales ni objetos. Idempotente: sin adjuntos pendientes no cambia nada.
 *
 * @param {import("pg").PoolClient} client - Cliente de la transacción de la decisión.
 * @param {{ projectId: number|string, projectRequestId: number|string }} conversion - Proyecto y solicitud.
 * @returns {Promise<Array<{ fileId: number, originalTitle: string, title: string }>>} Adjuntos renombrados.
 */
async function moveRequestAttachmentsToProject(client, { projectId, projectRequestId }) {
  const attachments = (await client.query(
    `
      select id, title, folder_id from public.files
      where project_request_id = $1 and deleted_at is null and status <> 'deleted'
      order by id
      for update
    `,
    [projectRequestId],
  )).rows;
  const unfoldered = attachments.filter((file) => file.folder_id === null);
  const names = assignUniqueFileNames(unfoldered.map((file) => ({ id: file.id, title: file.title })));
  const renamed = unfoldered
    .filter((file) => names.get(Number(file.id)) !== file.title)
    .map((file) => ({ fileId: Number(file.id), originalTitle: file.title, title: names.get(Number(file.id)) }));
  await client.query(
    `
      update public.files
      set project_id = $1,
          origin_project_request_id = project_request_id,
          project_request_id = null,
          folder_id = coalesce(folder_id, (
            select folder.id from public.project_folders folder
            where folder.project_id = $1 and folder.system_key = $3 and folder.deleted_at is null
          )),
          title = coalesce((
            select renamed.title from unnest($4::bigint[], $5::text[]) as renamed(id, title)
            where renamed.id = files.id
          ), title),
          updated_at = now()
      where project_request_id = $2
        and deleted_at is null
        and status <> 'deleted'
    `,
    [projectId, projectRequestId, CLIENT_FILES_FOLDER_KEY, renamed.map((file) => file.fileId), renamed.map((file) => file.title)],
  );
  return renamed;
}

/**
 * Procesa el valor de decide proyecto solicitud para completar la responsabilidad asignada al módulo.
 * Consulta o modifica PostgreSQL mediante parámetros y devuelve una representación estable.
 *
 * @param {object} options - Opciones agrupadas necesarias para ejecutar la operación.
 * @param {unknown} options.action - Valor de `options.action` requerido por esta operación.
 * @param {unknown} options.internalNotes - Valor de `options.internalNotes` requerido por esta operación.
 * @param {{justification: string}|null} [options.outdatedReviewsOverride=null] - Excepción explícita para aprobar con
 *   revisiones anteriores a la última edición relevante; sin ella la aprobación responde `outdated_reviews`.
 * @param {string} options.projectRequestId - Valor de `options.projectRequestId` requerido por esta operación.
 * @param {unknown} options.reason - Valor de `options.reason` requerido por esta operación.
 * @param {unknown} options.reviewedBy - Valor de `options.reviewedBy` requerido por esta operación.
 * @returns {Promise<object>} Resultado producido por la operación.
 * @throws {Error} Cuando una validación o dependencia impide completar la operación.
 */
export async function decideProjectRequest({
  action,
  internalNotes,
  outdatedReviewsOverride = null,
  projectRequestId,
  reason,
  reviewedBy,
}) {
  const client = await pool.connect();

  try {
    await client.query("begin");
    const requestResult = await client.query(
      `
        select *
        from public.project_requests
        where id = $1 and deleted_at is null
        for update
      `,
      [projectRequestId],
    );
    const request = requestResult.rows[0];

    if (!request) {
      await client.query("rollback");
      return { outcome: "not_found" };
    }
    if (!["pending_verification", "pending_review"].includes(request.status)) {
      await client.query("rollback");
      return { outcome: "invalid_state", status: request.status };
    }

    // Aprobar con revisiones técnicas anteriores a la última edición relevante exige una excepción
    // explícita (confirmación y justificación), que queda auditada con la decisión. La fila está
    // bloqueada: una edición o revisión simultánea no puede cambiar el resultado de esta comprobación.
    let outdatedReviews = 0;
    if (action === "approve") {
      outdatedReviews = await countOutdatedReviews(client, projectRequestId);
      if (outdatedReviews > 0 && !outdatedReviewsOverride) {
        await client.query("rollback");
        return { outcome: "outdated_reviews", outdatedReviews };
      }
    }

    // La revisión técnica es opcional: el administrador puede decidir sin asignaciones.
    // El bloqueo FOR UPDATE de la solicitud impide decisiones/conversiones simultáneas.
    let project = null;
    let nextStatus;
    let renamedAttachments = [];
    if (action === "request_changes") {
      nextStatus = "changes_requested";
    } else if (action === "reject") {
      nextStatus = "rejected";
    } else {
      // Aprobar crea un borrador interno (draft) que el administrador configura y confirma
      // después («Finalizar configuración», draft → pending). Solo se copian los datos equivalentes
      // (mapRequestToDraftProject); fechas, áreas y responsables se completan en la configuración:
      // quienes revisaron la solicitud no pasan a ser responsables operativos automáticamente.
      const draft = mapRequestToDraftProject(request);
      const projectResult = await client.query(
        `
          insert into public.projects (
            client_id, created_by, name, description, status, progress, project_type, location,
            has_plans, is_public, location_latitude, location_longitude, provider_place_id,
            formatted_address, public_slug
          ) values (
            $1, $2, $3, $4, 'draft', 0, $5, $6,
            $7, false, $8, $9, $10,
            $11, $12
          )
          returning id, name, status
        `,
        [
          draft.clientId,
          reviewedBy,
          draft.name,
          draft.description,
          draft.projectType,
          draft.location,
          draft.hasPlans,
          draft.latitude,
          draft.longitude,
          draft.providerPlaceId,
          draft.formattedAddress,
          `solicitud-${request.id}`,
        ],
      );
      project = projectResult.rows[0];
      // Árbol predeterminado del catálogo en la misma transacción que la aprobación: un fallo posterior
      // revierte solicitud, proyecto y carpetas juntos.
      await ensureProjectSystemFolders(client, { createdBy: reviewedBy, projectId: project.id });
      // Los adjuntos pasan al proyecto en la misma transacción. chk_files_owner exige un único dueño:
      // se libera project_request_id y origin_project_request_id conserva la trazabilidad. Es la misma
      // fila (mismas versiones, objetos y comentarios); no se copia nada en el almacenamiento.
      // Clasificación documental (domain/documentClassification.js): un adjunto de la solicitud de
      // origen se ubica en «Archivos del cliente»; solo cambia su carpeta lógica, nunca el objeto.
      // Todos los adjuntos van a «Archivos del cliente». El nombre lógico es único por carpeta
      // (uq_files_project_folder_title), pero la solicitud solo lo exige por autor
      // (uq_files_project_request_user_title): los homónimos reciben un sufijo determinista
      // «nombre (2).ext» por orden de id (domain/projectFileNames.js). Solo cambia `files.title`; el
      // nombre original sigue en sus versiones (`original_name`) y el objeto no se toca. La carpeta del
      // proyecto recién creado está vacía, así que solo compiten entre sí.
      renamedAttachments = await moveRequestAttachmentsToProject(client, { projectId: project.id, projectRequestId });
      nextStatus = "converted";
    }

    const updatedResult = await client.query(
      `
        update public.project_requests
        set status = $2::public.project_request_status,
            reviewed_by = $3,
            reviewed_at = now(),
            rejection_reason = case when $2 = 'rejected' then $4 else null end,
            correction_reason = case when $2 = 'changes_requested' then $4 else correction_reason end,
            internal_review_notes = $5,
            converted_project_id = $6,
            updated_at = now()
        where id = $1
        returning id, status, reviewed_at, rejection_reason, correction_reason,
          converted_project_id
      `,
      [projectRequestId, nextStatus, reviewedBy, reason, internalNotes, project?.id || null],
    );

    await client.query(
      `
        insert into public.audit_logs (
          user_id, action, entity_type, entity_id, description, old_values, new_values
        ) values ($1, $2, 'project_request', $3, $4, $5::jsonb, $6::jsonb)
      `,
      [
        reviewedBy,
        `project_request.${action}`,
        projectRequestId,
        `Decision administrativa sobre solicitud: ${action}`,
        JSON.stringify({ status: request.status }),
        JSON.stringify({
          convertedProjectId: project ? Number(project.id) : null,
          // Nombre original → nombre lógico de los adjuntos homónimos incorporados con sufijo.
          ...(renamedAttachments.length ? { renamedAttachments } : {}),
          status: nextStatus,
          ...(outdatedReviews > 0 && outdatedReviewsOverride
            ? { outdatedReviewsOverride: { justification: outdatedReviewsOverride.justification, outdatedReviews } }
            : {}),
        }),
      ],
    );

    const updated = updatedResult.rows[0];

    const notificationTitle = nextStatus === "converted"
      ? "Solicitud aprobada"
      : nextStatus === "rejected"
        ? "Solicitud rechazada"
        : "Correcciones solicitadas";
    // El proyecto aprobado es un draft que el cliente aún no puede abrir: la notificación no se
    // enlaza a él y solo anuncia que el equipo contactará al cliente, sin afirmar que el proyecto esté disponible.
    const notificationMessage = nextStatus === "converted"
      ? "Tu solicitud ha sido aprobada. Nuestro equipo se pondrá en contacto contigo para continuar con los siguientes pasos."
      : reason;
    await client.query(
      `
        insert into public.notifications (
          user_id, project_id, created_by, title, message, type, entity_type, entity_id
        ) values ($1, $2, $3, $4, $5, $6, 'project_request', $7)
      `,
      [
        request.requested_by,
        null,
        reviewedBy,
        notificationTitle,
        notificationMessage,
        `project_request.${nextStatus}`,
        projectRequestId,
      ],
    );

    await client.query("commit");

    return {
      outcome: "updated",
      project: project
        ? { id: Number(project.id), name: project.name, status: project.status }
        : null,
      projectRequest: {
        correctionReason: updated.correction_reason || null,
        convertedProjectId: updated.converted_project_id == null
          ? null
          : Number(updated.converted_project_id),
        id: Number(updated.id),
        rejectionReason: updated.rejection_reason || null,
        reviewedAt: updated.reviewed_at,
        status: updated.status,
      },
    };
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
