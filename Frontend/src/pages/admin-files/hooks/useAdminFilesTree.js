import { useEffect, useRef, useState } from "react";

import { api } from "../../../api/http.js";

const SEARCH_DEBOUNCE_MS = 300;
const PAGE_SIZE = 20;
const EMPTY_PAGE = { cursor: null, error: "", key: null, loadingMore: false, rows: [] };
const PROJECTS = { request: api.fileManager.getTree, key: "projects", error: "No se pudieron cargar los proyectos." };
const FOLDERS = { request: api.fileManager.searchFolders, key: "folders", error: "No se pudieron buscar las carpetas." };

/**
 * Lee una colección paginada para una consulta. Las páginas y los errores pertenecen a su
 * consulta y revisión, de modo que una respuesta anterior nunca aparece con un filtro nuevo.
 *
 * @param {Object} source - Endpoint, campo de la colección y mensaje de error.
 * @param {Object} options - Activación, término de búsqueda y revisión de los datos.
 * @returns {Object} Página, estado y acciones.
 */
function useTreePage(source, { enabled, search = "", revision }) {
  const key = `${revision}:${search}`;
  const [state, setState] = useState(EMPTY_PAGE);
  const moreRequest = useRef(null);
  const current = state.key === key ? state : EMPTY_PAGE;

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    const options = { limit: PAGE_SIZE, search: search || undefined, signal };
    source.request(options).then((payload) => {
      if (!signal.aborted) setState({ ...EMPTY_PAGE, key, cursor: payload.nextCursor, rows: payload[source.key] });
    }).catch(() => {
      if (!signal.aborted) setState({ ...EMPTY_PAGE, key, error: source.error });
    });
    return () => {
      controller.abort();
      moreRequest.current?.abort();
      moreRequest.current = null;
    };
  }, [enabled, key, search, source]);

  async function loadMore() {
    if (!enabled || !current.cursor || moreRequest.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    moreRequest.current = controller;
    setState((page) => ({ ...page, error: "", loadingMore: true }));
    try {
      const payload = await source.request({ cursor: current.cursor, limit: PAGE_SIZE, search: search || undefined, signal });
      if (signal.aborted) return;
      setState((page) => {
        if (page.key !== key) return page;
        const ids = new Set(page.rows.map((row) => row.id));
        return {
          ...page,
          cursor: payload.nextCursor,
          loadingMore: false,
          rows: [...page.rows, ...payload[source.key].filter((row) => !ids.has(row.id))],
        };
      });
    } catch {
      if (!signal.aborted) setState((page) => ({ ...page, error: source.error, loadingMore: false }));
    } finally {
      if (moreRequest.current === controller) moreRequest.current = null;
    }
  }

  return {
    ...current,
    loading: enabled && state.key !== key,
    loadMore,
    updateRows: (update) => setState((page) => ({ ...page, rows: update(page.rows) })),
  };
}

/**
 * Recupera las carpetas y metadatos de un proyecto que llegó únicamente en un resultado de
 * carpeta. Puede haber homónimos, por lo que la selección se verifica por el ID del resultado.
 *
 * @param {{id: number, name: string}} project - Proyecto devuelto por la búsqueda.
 * @param {AbortSignal} signal - Cancelación al seleccionar otro proyecto.
 * @returns {Promise<Object|null>} Proyecto completo de la API.
 */
async function loadProject(project, signal) {
  let cursor;
  do {
    const page = await api.fileManager.getTree({ cursor, limit: PAGE_SIZE, search: project.name.slice(0, 100), signal });
    const match = page.projects.find((candidate) => candidate.id === project.id);
    if (match) return match;
    if (page.nextCursor === cursor) return null;
    cursor = page.nextCursor;
  } while (cursor && !signal.aborted);
  return null;
}

/**
 * Conserva el árbol de navegación mientras la búsqueda consulta proyectos y carpetas en la
 * API. Las coincidencias se paginan por separado, con un único estado para el buscador.
 *
 * @param {{ enabled: boolean }} options - Solo lee cuando el administrador está disponible.
 * @returns {Object} Árbol de navegación, resultados, proyecto seleccionado y acciones.
 */
export function useAdminFilesTree({ enabled }) {
  const [query, setQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [revision, setRevision] = useState(0);
  const [searchRevision, setSearchRevision] = useState(0);
  const [retained, setRetained] = useState({ project: null, error: "" });
  const lookup = useRef(null);
  const term = query.trim();
  const searching = Boolean(term);
  const searchReady = enabled && searching && term === debouncedSearch;
  const projects = useTreePage(PROJECTS, { enabled, revision });
  const searchKey = `${revision}:${searchRevision}`;
  const projectHits = useTreePage(PROJECTS, { enabled: searchReady, revision: searchKey, search: term });
  const folderHits = useTreePage(FOLDERS, { enabled: searchReady, revision: searchKey, search: term });

  useEffect(() => {
    if (!term) return undefined;
    const timeoutId = window.setTimeout(() => setDebouncedSearch(term), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [term]);

  useEffect(() => () => lookup.current?.controller.abort(), []);

  function getProject(id) {
    return projects.rows.find((project) => project.id === id)
      ?? projectHits.rows.find((project) => project.id === id)
      ?? (retained.project?.id === id ? retained.project : null);
  }

  /**
   * Mantiene disponible la ubicación abierta al cambiar de filtro o buscar un proyecto que
   * todavía no aparece en la página de navegación.
   *
   * @param {{id: number, name: string}|null} project - Proyecto elegido o ámbito vacío.
   * @param {boolean} [refresh=false] - Vuelve a leer los datos, conservando la selección.
   * @returns {void}
   */
  function retainProject(project, refresh = false) {
    if (project && !refresh && (lookup.current?.id === project.id || retained.project?.id === project.id)) return;
    lookup.current?.controller.abort();
    lookup.current = null;
    const known = project ? getProject(project.id) : null;
    setRetained({ project: known, error: "" });
    if (!project || (known && !refresh)) return;

    const controller = new AbortController();
    const { signal } = controller;
    lookup.current = { controller, id: project.id };
    const error = "No se pudo cargar la ubicación seleccionada.";
    loadProject(project, signal).then((loaded) => {
      if (!signal.aborted) setRetained({ project: loaded ?? known, error: loaded ? "" : error });
    }).catch(() => {
      if (!signal.aborted) setRetained({ project: known, error });
    }).finally(() => {
      if (lookup.current?.controller === controller) lookup.current = null;
    });
  }

  /**
   * Aplica la respuesta de una operación de carpeta a los proyectos conocidos y vuelve a
   * consultar las coincidencias de carpeta, cuyos nombres o rutas pueden haber cambiado.
   *
   * @param {number} projectId - Proyecto modificado.
   * @param {Array<Object>} folders - Carpetas del proyecto en preorden.
   * @returns {void}
   */
  function replaceProjectFolders(projectId, folders) {
    const update = (project) => project?.id === projectId ? { ...project, folders } : project;
    projects.updateRows((rows) => rows.map(update));
    projectHits.updateRows((rows) => rows.map(update));
    setRetained((current) => ({ ...current, project: update(current.project) }));
    setSearchRevision((current) => current + 1);
  }

  /** Refresca el catálogo tras un cambio y también la selección si está fuera de la primera página. */
  function reload() {
    setRevision((key) => key + 1);
    const selected = retained.project;
    if (selected && !projects.rows.slice(0, PAGE_SIZE).some((project) => project.id === selected.id)) {
      retainProject(selected, true);
    }
  }

  const browseProjects = retained.project && !projects.rows.some((project) => project.id === retained.project.id)
    ? [...projects.rows, retained.project]
    : projects.rows;
  return {
    error: projects.error,
    folderHits: searchReady ? folderHits.rows : EMPTY_PAGE.rows,
    getProject,
    hasMore: searching ? Boolean(projectHits.cursor || folderHits.cursor) : Boolean(projects.cursor),
    loadMore: searching ? () => { projectHits.loadMore(); folderHits.loadMore(); } : projects.loadMore,
    loading: searching ? !searchReady || projectHits.loading || folderHits.loading : projects.loading,
    loadingMore: searching ? projectHits.loadingMore || folderHits.loadingMore : projects.loadingMore,
    projectHits: searchReady ? projectHits.rows : EMPTY_PAGE.rows,
    projects: browseProjects,
    reload,
    replaceProjectFolders,
    retainProject,
    retry: searching ? () => setSearchRevision((key) => key + 1) : reload,
    selectionError: retained.error,
    search: { applied: term, error: projectHits.error || folderHits.error, query, setQuery },
  };
}
