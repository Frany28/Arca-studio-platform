import clsx from "clsx";
import { Add, ArrowDown2, Folder2, SearchNormal1 } from "iconsax-react";
import { useMemo, useState } from "react";

import Button from "../../../components/ui/Button/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState/EmptyState.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import Loader from "../../../components/ui/Loader/Loader.jsx";
import ScrollBar from "../../../components/ui/ScrollBar/ScrollBar.jsx";
import { useVerticalScrollBar } from "../../../hooks/useVerticalScrollBar.js";
import { buildFolderTree, buildTreeSearchResults, getFolderCapabilities } from "../utils/adminFilesPresentation.js";

// Figma 3727:683873: superficies de 36 px cada 48 px, margen de 8 px y sangría de 17 px.
const INDENT_PX = 17;

/**
 * Fila del árbol: selecciona el proyecto o la carpeta y despliega sus subcarpetas.
 *
 * @param {Object} props - Nodo, nivel, estado y callbacks.
 * @returns {import("react").ReactElement} Elemento de lista.
 */
function TreeRow({ actionsDisabled, activeBranch = false, children, depth, expanded, hasChildren, label, onSelect, onToggle, selected }) {
  const highlighted = selected || activeBranch;
  return (
    <li className="flex flex-col gap-[12px]">
      <div
        className={clsx(
          "group mr-[8px] flex h-[36px] items-center gap-[4px] rounded-[var(--radius-2)] pr-[4px] transition-colors duration-150 motion-reduce:transition-none",
          highlighted ? "bg-[var(--color-neutral-200)]" : "hover:bg-[var(--color-neutral-200)]",
        )}
        style={{ marginLeft: 8 + depth * INDENT_PX }}
        data-tree-row
      >
        <button
          type="button"
          className={clsx(
            "flex h-full min-w-0 flex-1 items-center gap-[12px] rounded-[var(--radius-2)] pl-[8px] text-left text-heading-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary-300)]",
            highlighted ? "text-[var(--color-text-300)]" : "text-[var(--color-text-200)]",
          )}
          aria-current={selected ? "true" : undefined}
          onClick={onSelect}
        >
          <Folder2 size="20" variant="Linear" color="currentColor" className="shrink-0" aria-hidden="true" />
          <span className="truncate" title={label}>{label}</span>
        </button>
        {hasChildren ? (
          // Chevron sin superficie propia (Figma 3727:682770): el hover lo pinta la fila entera; el
          // Button Ghost añadía su fondo primary-10 encima. El foco usa el mismo anillo que la fila.
          <button
            type="button"
            className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-2)] bg-transparent text-[var(--color-text-200)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-primary-300)] disabled:cursor-not-allowed disabled:text-[var(--color-neutral-500)]"
            disabled={actionsDisabled}
            aria-expanded={expanded}
            aria-label={`${expanded ? "Ocultar" : "Mostrar"} carpetas de ${label}`}
            onClick={onToggle}
          >
            <ArrowDown2 size="20" color="currentColor" aria-hidden="true" className={clsx("transition-transform duration-200 motion-reduce:transition-none", expanded && "rotate-180")} />
          </button>
        ) : <span className="size-9 shrink-0" aria-hidden="true" />}
      </div>
      {hasChildren && expanded ? <ul className="flex flex-col gap-[12px]">{children}</ul> : null}
    </li>
  );
}

/**
 * Carpetas de un proyecto, recursivas.
 *
 * @param {Object} props - Nodos, nivel, proyecto y estado del árbol.
 * @returns {import("react").ReactElement[]} Filas.
 */
function FolderNodes({ ancestors = [], depth, nodes, project, state }) {
  return nodes.map((folder) => {
    const key = `f:${folder.id}`;
    const selected = state.selection.projectId === project.id && state.selection.folderId === folder.id;
    const path = [...ancestors, folder.id];
    return (
      <TreeRow
        key={folder.id}
        depth={depth}
        label={folder.displayName || folder.name}
        selected={selected}
        expanded={state.isExpanded(key)}
        hasChildren={folder.children.length > 0}
        actionsDisabled={state.actionsDisabled}
        onSelect={() => state.onSelect({ folderId: folder.id, projectId: project.id }, state.searching ? path : [], project)}
        onToggle={() => state.onToggle(key)}
      >
        <FolderNodes ancestors={path} depth={depth + 1} nodes={folder.children} project={project} state={state} />
      </TreeRow>
    );
  });
}

/**
 * Ramas visibles. Los cambios de expansión durante la búsqueda se descartan al cambiar de
 * consulta, para que limpiar el campo devuelva el árbol a su estado de navegación.
 *
 * @param {Object} props - Ramas, expansión inicial, selección y acciones.
 * @returns {import("react").ReactElement} Lista anidada.
 */
function TreeBranches({ actionsDisabled, branches, expanded, onSelect, onToggle, searchExpanded, searching, selection, scoped }) {
  const [overrides, setOverrides] = useState(() => new Map());
  const isExpanded = (key) => overrides.get(key) ?? (expanded.has(key) || searchExpanded.has(key));
  const toggle = (key) => {
    if (searching) setOverrides((current) => new Map(current).set(key, !isExpanded(key)));
    else onToggle(key);
  };
  const state = { actionsDisabled, isExpanded, onSelect, onToggle: toggle, searching, selection };

  if (scoped) {
    return (
      <ul className="flex flex-col gap-[12px] pt-[4px]" aria-label="Carpetas del proyecto">
        {branches.map(({ project, roots }) => <FolderNodes key={project.id} depth={0} nodes={roots} project={project} state={state} />)}
      </ul>
    );
  }

  return (
    <ul className="flex flex-col gap-[12px] pt-[4px]" aria-label="Proyectos y carpetas">
      {branches.map(({ project, roots }) => {
        const key = `p:${project.id}`;
        const selected = selection.projectId === project.id && !selection.folderId;
        return (
          <TreeRow
            key={project.id}
            depth={0}
            label={project.name}
            selected={selected}
            activeBranch={selection.projectId === project.id}
            expanded={isExpanded(key)}
            hasChildren={roots.length > 0}
            actionsDisabled={actionsDisabled}
            onSelect={() => onSelect(selected ? { folderId: null, projectId: null } : { folderId: null, projectId: project.id }, [], selected ? null : project)}
            onToggle={() => toggle(key)}
          >
            <FolderNodes depth={1} nodes={roots} project={project} state={state} />
          </TreeRow>
        );
      })}
    </ul>
  );
}

/**
 * Columna «Proyectos» de la pestaña Aprobados (Figma 3727:683873): búsqueda de carpetas, «+» para
 * crear una subcarpeta en la carpeta seleccionada y el árbol de proyectos con sus carpetas
 * anidadas. Seleccionar un proyecto o una carpeta acota la tabla; volver a pulsar el proyecto
 * seleccionado quita el ámbito. Apilado sobre la tabla (contenedor < 800 px), el árbol muestra
 * cuatro filas como Figma móvil 3727:683883 (184 px) y desplaza el resto con su ScrollBar.
 *
 * @param {Object} props - Árbol (useAdminFilesTree), selección, carpetas expandidas y callbacks.
 * @returns {import("react").ReactElement} Columna del árbol.
 */
function AdminFilesTree({ actionsDisabled, expanded, onCreateFolder, onSelect, onToggle, selection, tree, scoped = false }) {
  const { viewportRef, scrollState, hasOverflow, syncScrollState, handlePositionChange } = useVerticalScrollBar();
  const project = tree.getProject(selection.projectId);
  const selectedFolder = project?.folders.find((folder) => folder.id === selection.folderId) || null;
  // Con un proyecto seleccionado sin carpeta, la carpeta nueva va a su raíz (D7 resuelta).
  const { canCreateChild, createReason } = getFolderCapabilities(selectedFolder, { project: selection.folderId && !selectedFolder ? null : project });
  const createTargetName = selectedFolder?.name ?? project?.name ?? "";
  const searching = Boolean(tree.search.applied);
  const { branches, expanded: searchExpanded } = useMemo(
    () => searching ? buildTreeSearchResults(tree.projectHits, tree.folderHits) : {
      branches: tree.projects.map((candidate) => ({ project: candidate, roots: buildFolderTree(candidate.folders) })),
      expanded: new Set(),
    },
    [searching, tree.folderHits, tree.projectHits, tree.projects],
  );
  const error = searching ? tree.search.error : tree.error;
  const hasBranches = scoped ? branches.some(({ roots }) => roots.length > 0) : branches.length > 0;
  const emptyMessage = !tree.loading && !error && !hasBranches
    ? searching ? (scoped ? "Ninguna carpeta coincide con la búsqueda." : "Ningún proyecto ni carpeta coincide con la búsqueda.")
      : (scoped ? "Este proyecto aún no tiene carpetas." : "Aún no hay proyectos con carpetas.")
    : "";

  let content;
  if (hasBranches) {
    content = <TreeBranches key={tree.search.applied} branches={branches} searchExpanded={searchExpanded} searching={searching} {...{ actionsDisabled, expanded, onSelect, onToggle, selection, scoped }} />;
  } else if (tree.loading) {
    content = <Loader preset="adminFilesTree" count={8} label={searching ? "Buscando proyectos y carpetas" : "Cargando proyectos"} />;
  } else if (error) {
    content = (
      <EmptyState
        title={searching ? "No se pudo completar la búsqueda" : "No se pudo cargar el árbol"}
        description={error}
        size="S"
        showFeaturedIcon={false}
        showActions
        showSecondaryAction={false}
        primaryActionLabel="Reintentar"
        onPrimaryAction={tree.retry}
      />
    );
  }

  return (
    <aside className={clsx("flex min-w-0 flex-col", scoped ? "gap-[20px]" : "gap-[24px]")} aria-labelledby="admin-files-tree-title">
      <div className="flex items-center gap-[8px]">
        <h2 id="admin-files-tree-title" className="text-heading-7 m-0 mr-auto shrink-0 pr-[8px] text-[var(--color-text-200)]">
          {scoped ? (
            <button type="button" title="Raíz del proyecto" aria-label="Archivos de la raíz del proyecto"
              aria-current={project && !selection.folderId ? "true" : undefined} disabled={!project}
              className="rounded-[var(--radius-2)] focus-visible:outline-2"
              onClick={() => onSelect({ folderId: null, projectId: project.id }, [], project)}>Archivos</button>
          ) : "Proyectos"}
        </h2>
        <div className="min-w-0 flex-1 basis-[182px]">
          <Input
            type="Default input"
            size="M"
            value={tree.search.query}
            placeholder={scoped ? "Buscar carpeta..." : "Buscar..."}
            maxLength={100}
            showLabel={false}
            showHint={false}
            showLeftIcon
            showRightIcon={false}
            required={false}
            leftIcon={<SearchNormal1 size="20" color="currentColor" />}
            className="w-full max-w-none"
            aria-label={scoped ? "Buscar carpeta" : "Buscar carpetas y proyectos"}
            disabled={scoped && tree.loading}
            onChange={(event) => tree.search.setQuery(event.target.value)}
          />
        </div>
        <Button
          theme="Primary"
          type="Solid"
          size="M"
          showText={false}
          showLeftIcon
          iconLeft={<Add size="20" color="currentColor" />}
          showRightIcon={false}
          disabled={actionsDisabled || !canCreateChild}
          tooltip={canCreateChild ? `Nueva carpeta en ${createTargetName}` : createReason}
          aria-label={scoped ? "Nueva carpeta" : canCreateChild ? `Nueva carpeta en ${createTargetName}` : `Nueva carpeta. ${createReason}`}
          onClick={() => onCreateFolder(project, selectedFolder)}
        />
      </div>

      <div className="relative min-h-0">
        <div
          ref={viewportRef}
          className={clsx("max-h-[184px] overflow-y-auto overscroll-contain pr-[16px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", scoped ? "configuration-folder-viewport" : "@min-[800px]:max-h-[720px]")}
          onScroll={syncScrollState}
          data-admin-files-tree-viewport
        >
          <div className="flex min-w-0 flex-col gap-[16px]">
            <p className={clsx("text-body-3 m-0 px-[8px] text-[var(--color-text-200)] dark:text-[var(--color-neutral-600)]", !emptyMessage && "sr-only")} role="status">{emptyMessage}</p>
            {content}
            {error && branches.length ? <p className="text-body-3 m-0 px-[8px] text-[var(--color-danger-100)]" role="alert">{error}</p> : null}
            {tree.selectionError ? <p className="text-body-3 m-0 px-[8px] text-[var(--color-danger-100)]" role="alert">{tree.selectionError}</p> : null}
            {tree.hasMore && !tree.loading ? (
              <Button theme="Primary" type="Link" size="S" fitContent showLeftIcon={false} showRightIcon={false} disabled={tree.loadingMore} className="self-start" onClick={tree.loadMore}>
                {tree.loadingMore ? "Cargando..." : searching ? "Cargar más resultados" : "Cargar más proyectos"}
              </Button>
            ) : null}
          </div>
        </div>
        {hasOverflow ? (
          <ScrollBar
            height={scrollState.height}
            length={scrollState.length}
            position={scrollState.position}
            interactive
            onPositionChange={handlePositionChange}
            aria-label="Desplazamiento de proyectos y carpetas"
            className="absolute right-0 top-0"
            trackContainerClassName="bg-transparent"
          />
        ) : null}
      </div>
    </aside>
  );
}

export default AdminFilesTree;
