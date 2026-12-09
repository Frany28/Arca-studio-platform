import { createElement } from "react";
import { DocumentForward, GlobalEdit, Pause, Play, TickCircle } from "iconsax-react";

import {
  DRAFT_PROJECT_STATUS,
  FINISHED_PROJECT_STATUS,
  normalizeProjectStatus,
} from "../../../utils/projectStatus.js";
import { isArchivedProject } from "../../admin-dashboard/components/admin-active-projects/utils/adminProjectBulkActions.js";
import {
  getQuoteCreatePathForProject,
  getQuoteCreatePathForRequest,
  getQuoteEditorPath,
} from "../../admin-services-quotes/utils/servicesQuotesTabs.js";
import { isProjectRequestRow } from "./projectRequestRows.js";

export const PROJECT_ROW_ACTION_IDS = Object.freeze({
  quote: "quote",
  startProject: "start_project",
  pauseProject: "pause_project",
  finishProject: "finish_project",
  settings: "settings",
  archive: "archive",
  unarchive: "unarchive",
});

// Estados de proyecto que admiten crear o editar cotización opcional desde el menú de fila.
const QUOTE_ELIGIBLE_PROJECT_STATUSES = new Set([DRAFT_PROJECT_STATUS, "pending", "in_process"]);

// Mapeo de acciones de transición operativa al estado destino en PostgreSQL.
export const STATUS_ACTION_TARGETS = Object.freeze({
  [PROJECT_ROW_ACTION_IDS.startProject]: "in_process",
  [PROJECT_ROW_ACTION_IDS.pauseProject]: "pending",
  [PROJECT_ROW_ACTION_IDS.finishProject]: FINISHED_PROJECT_STATUS,
});

/**
 * Icono `vuesax/linear/document-normal` de Figma (4260:660922), con la misma firma de props que
 * los iconos de `iconsax-react` para que ActionMenu y los tests en Node lo consuman sin cargador SVG.
 *
 * @param {Object} props - Tamaño y color heredados del menú.
 * @param {number|string} [props.size=20] - Tamaño del icono en píxeles.
 * @param {string} [props.color="currentColor"] - Color del trazo.
 * @returns {import("react").ReactElement} SVG vectorial de 20 px.
 */
function DocumentNormalIcon({ size = "20", color = "currentColor", ...props }) {
  return createElement(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 20 20",
      fill: "none",
      xmlns: "http://www.w3.org/2000/svg",
      className: "shrink-0",
      ...props,
    },
    createElement("path", {
      d: "M8.33333 5H11.6667C13.3333 5 13.3333 4.16667 13.3333 3.33333C13.3333 1.66667 12.5 1.66667 11.6667 1.66667H8.33333C7.5 1.66667 6.66667 1.66667 6.66667 3.33333C6.66667 5 7.5 5 8.33333 5Z",
      stroke: color,
      strokeWidth: "1.5",
      strokeMiterlimit: "10",
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }),
    createElement("path", {
      d: "M13.3333 3.34961C16.1083 3.49961 17.5 4.52461 17.5 8.33294V13.3329C17.5 16.6663 16.6667 18.3329 12.5 18.3329H7.5C3.33333 18.3329 2.5 16.6663 2.5 13.3329V8.33294C2.5 4.53294 3.89167 3.49961 6.66667 3.34961",
      stroke: color,
      strokeWidth: "1.5",
      strokeMiterlimit: "10",
      strokeLinecap: "round",
      strokeLinejoin: "round",
    }),
  );
}

/**
 * Indica si la fila admite la acción opcional de crear o editar cotización:
 * solicitudes abiertas, proyectos draft, en espera (`pending`) y en progreso (`in_process`).
 *
 * @param {Object|null} row - Fila real de la tabla.
 * @returns {boolean} true si debe mostrar la opción de cotización.
 */
export function canManageProjectQuote(row) {
  if (!row) return false;
  if (isProjectRequestRow(row)) return true;
  return QUOTE_ELIGIBLE_PROJECT_STATUSES.has(normalizeProjectStatus(row.status));
}

/**
 * Resuelve la ruta de cotización de una fila: edición si ya tiene cotización vigente,
 * o alta precargada con la solicitud o el proyecto si aún no tiene una.
 *
 * @param {Object|null} row - Fila de la tabla.
 * @returns {string|null} Ruta navegable o null si la fila no identifica un destino válido.
 */
export function getProjectQuoteActionPath(row) {
  if (!row) return null;
  if (row.quoteId) return getQuoteEditorPath(row.quoteId);
  if (isProjectRequestRow(row)) {
    return row.requestId != null ? getQuoteCreatePathForRequest(row.requestId) : null;
  }
  return row.id != null ? getQuoteCreatePathForProject(row.id) : null;
}

/**
 * Construye las acciones del menú de fila según el flujo estandarizado de 6 estados:
 * - Solicitud: Crear/Editar cotización.
 * - Drafts: Crear/Editar cotización y Archivar.
 * - En espera (`pending`): Crear/Editar cotización, Iniciar proyecto y Archivar.
 * - En progreso (`in_process`): Crear/Editar cotización, Poner en espera, Finalizar proyecto y Archivar.
 * - Finalizado (`finished`): Cambiar visibilidad y Archivar.
 * - Archivado (`archived`): Desarchivar.
 *
 * @param {Object} row - Fila real de la tabla.
 * @returns {import("../../../components/ui/ActionMenu/ActionMenu.jsx").ActionMenuItem[]} Acciones.
 */
export function getProjectRowActions(row) {
  const quoteAction = canManageProjectQuote(row)
    ? {
        id: PROJECT_ROW_ACTION_IDS.quote,
        label: row?.quoteId ? "Editar cotización" : "Crear cotización",
        icon: DocumentNormalIcon,
      }
    : null;

  if (isProjectRequestRow(row)) {
    return quoteAction ? [quoteAction] : [];
  }

  if (isArchivedProject(row)) {
    return [{ id: PROJECT_ROW_ACTION_IDS.unarchive, label: "Desarchivar", icon: DocumentForward }];
  }

  const archiveAction = { id: PROJECT_ROW_ACTION_IDS.archive, label: "Archivar", icon: DocumentForward };
  const status = normalizeProjectStatus(row?.status);

  if (status === FINISHED_PROJECT_STATUS) {
    return [
      { id: PROJECT_ROW_ACTION_IDS.settings, label: "Cambiar visibilidad", icon: GlobalEdit },
      archiveAction,
    ];
  }

  const actions = [];
  if (quoteAction) actions.push(quoteAction);
  if (status === "pending") {
    actions.push({ id: PROJECT_ROW_ACTION_IDS.startProject, label: "Iniciar proyecto", icon: Play });
  } else if (status === "in_process") {
    actions.push({ id: PROJECT_ROW_ACTION_IDS.pauseProject, label: "Poner en espera", icon: Pause });
    actions.push({ id: PROJECT_ROW_ACTION_IDS.finishProject, label: "Finalizar proyecto", icon: TickCircle });
  }
  actions.push(archiveAction);
  return actions;
}

/**
 * Obtiene el nombre visible del proyecto con el mismo respaldo que la tabla.
 * @param {Object} project - Proyecto de la fila.
 * @returns {string} Nombre para textos y etiquetas accesibles.
 */
export function getProjectDisplayName(project) {
  return project?.title || project?.name || "Proyecto";
}

/**
 * Redacta el aviso compartido (AlertToast) tras confirmar o rechazar una operación.
 * @param {{action: string, isPublic?: boolean, status?: string}} operation - Operación del contrato bulk-action.
 * @param {Object} project - Proyecto afectado.
 * @param {Error|null} [error=null] - Error de la API; null indica éxito confirmado.
 * @returns {{theme: "Success"|"Danger", title: string, description: string}} Contenido del aviso.
 */
export function getProjectActionFeedback(operation, project, error = null) {
  const name = getProjectDisplayName(project);
  const statusCopy = {
    in_process: {
      success: "Proyecto iniciado",
      description: `${name} pasó a estado En progreso.`,
      error: "No se pudo iniciar el proyecto",
    },
    pending: {
      success: "Proyecto en espera",
      description: `${name} pasó a estado En espera.`,
      error: "No se pudo poner en espera el proyecto",
    },
    finished: {
      success: "Proyecto finalizado",
      description: `${name} fue marcado como Finalizado.`,
      error: "No se pudo finalizar el proyecto",
    },
  };
  const copy = operation.action === "change_status"
    ? statusCopy[operation.status] || {
        success: "Estado actualizado",
        description: `Se actualizó el estado de ${name}.`,
        error: "No se pudo actualizar el estado",
      }
    : {
        archive: {
          success: "Proyecto archivado",
          description: `${name} se ocultó de las listas principales. Puedes desarchivarlo cuando lo necesites.`,
          error: "No se pudo archivar el proyecto",
        },
        unarchive: {
          success: "Proyecto desarchivado",
          description: `${name} volvió a las listas principales con su estado anterior.`,
          error: "No se pudo desarchivar el proyecto",
        },
        change_visibility: {
          success: "Visibilidad actualizada",
          description: operation.isPublic
            ? `${name} ahora se muestra en el portafolio público.`
            : `${name} ya no se muestra en el portafolio público.`,
          error: "No se pudo cambiar la visibilidad",
        },
      }[operation.action];

  if (error) {
    return {
      theme: "Danger",
      title: copy.error,
      description: error.message || "No se pudo actualizar el proyecto.",
    };
  }

  return { theme: "Success", title: copy.success, description: copy.description };
}
