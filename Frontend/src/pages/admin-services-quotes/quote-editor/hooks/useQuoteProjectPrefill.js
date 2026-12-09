import { useEffect, useState } from "react";

import { api } from "../../../../api/http.js";
import { draftFromProject, draftFromProjectRequest } from "../utils/quoteDraft.js";

const EMPTY = Object.freeze({ draft: null, error: null, targetKey: null });

/**
 * Borrador inicial de «Nueva cotización» para un proyecto existente (`?proyecto=`) o una
 * solicitud abierta (`?solicitud=`): lee el destino vigente y lo traduce a cliente + proyecto
 * del borrador. No crea la cotización ni modifica el origen.
 *
 * Sin caché: cada apertura lee el destino vigente. Cambiar de origen o desmontar aborta la
 * lectura anterior y un resultado de otro origen nunca se devuelve.
 *
 * @param {string|null} projectId - Proyecto a precargar; null si no aplica.
 * @param {string|null} [requestId=null] - Solicitud abierta a precargar; null si no aplica.
 * @returns {{draft: Object|null, loading: boolean, error: {message: string, status?: number}|null,
 *   notFound: boolean, reload: () => void}} Estado de la lectura y borrador resultante.
 */
export function useQuoteProjectPrefill(projectId, requestId = null) {
  const [state, setState] = useState(EMPTY);
  const [requestKey, setRequestKey] = useState(0);
  const targetKey = projectId !== null
    ? `project:${projectId}`
    : requestId !== null
      ? `request:${requestId}`
      : null;

  useEffect(() => {
    if (targetKey === null) return undefined;
    const controller = new AbortController();
    const isRequest = projectId === null && requestId !== null;
    const fetchTarget = isRequest
      ? api.admin.getProjectRequest({ projectRequestId: requestId, signal: controller.signal })
      : api.projects.getById({ filesLimit: 1, projectId, signal: controller.signal });

    fetchTarget
      .then((payload) => {
        if (controller.signal.aborted) return;
        const draft = isRequest
          ? draftFromProjectRequest(payload?.projectRequest)
          : draftFromProject(payload?.project);
        setState(draft
          ? { draft, error: null, targetKey }
          : {
              draft: null,
              error: {
                message: isRequest
                  ? "La solicitud no indica su cliente."
                  : "El proyecto no indica su cliente.",
                status: 404,
              },
              targetKey,
            });
      })
      .catch((error) => {
        if (error?.name === "AbortError" || controller.signal.aborted) return;
        setState({
          draft: null,
          error: {
            message: error?.message || (isRequest ? "No se pudo cargar la solicitud." : "No se pudo cargar el proyecto."),
            status: error?.status,
          },
          targetKey,
        });
      });
    return () => controller.abort();
  }, [projectId, requestId, requestKey, targetKey]);

  const current = state.targetKey === targetKey ? state : EMPTY;
  return {
    draft: current.draft,
    error: current.error,
    loading: targetKey !== null && current.targetKey !== targetKey,
    notFound: current.error?.status === 404,
    reload: () => {
      setState(EMPTY);
      setRequestKey((key) => key + 1);
    },
  };
}
