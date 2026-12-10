import clsx from "clsx";
import { useMemo, useRef, useState } from "react";
import {
  ArrowSwapVertical,
  DocumentForward,
  Edit2,
  Eye,
  Filter,
  FilterRemove,
  GlobalEdit,
  More,
  SearchNormal1,
} from "iconsax-react";

import ActionMenu from "../../../../components/ui/ActionMenu/ActionMenu.jsx";
import Avatar from "../../../../components/ui/Avatar/Avatar.jsx";
import AlertToast from "../../../../components/ui/AlertToast/AlertToast.jsx";
import AssigneeMultiSelect from "../../../../components/ui/AssigneeMultiSelect/AssigneeMultiSelect.jsx";
import Badge from "../../../../components/ui/Badge/Badge.jsx";
import Button from "../../../../components/ui/Button/Button.jsx";
import Checkbox from "../../../../components/ui/Checkbox/Checkbox.jsx";
import DropdownMenu from "../../../../components/ui/DropdownMenu/DropdownMenu.jsx";
import EmptyState from "../../../../components/ui/EmptyState/EmptyState.jsx";
import Input from "../../../../components/ui/Input/Input.jsx";
import Loader from "../../../../components/ui/Loader/Loader.jsx";
import ScrollBar from "../../../../components/ui/ScrollBar/ScrollBar.jsx";
import Tag from "../../../../components/ui/Tag/Tag.jsx";
import useMobileLayout from "../../../../hooks/useMobileLayout.js";
import { isProjectPreparationLocked } from "../../../../utils/projectReadOnly.js";
import { getBulkActionAvailability } from "./utils/adminProjectBulkActions.js";
import { getAdminProjectsPagination } from "./utils/adminProjectPagination.js";
import { getAssignees, getClient, getStatus, MANAGEMENT_STATUS_FILTER_ITEMS } from "./utils/adminProjectPresentation.js";
import { getAdminDashboardPresentation } from "../../utils/adminDashboardMobilePresentation.js";
import { useAdminProjectFilters } from "./hooks/useAdminProjectFilters.js";
import { useAdminProjectSelection } from "./hooks/useAdminProjectSelection.js";
import { useAdminProjectsTableScroll } from "./hooks/useAdminProjectsTableScroll.js";
import AdminTableToolbar from "../../../../components/admin-table/AdminTableToolbar.jsx";
import { ADMIN_PROJECT_COLUMN_WIDTHS, ADMIN_PROJECT_TABLE_MIN_WIDTH } from "../../../../config/adminProjectTable.js";
import "./AdminActiveProjects.css";

const BULK_ACTION_FEEDBACK = {
  archive: {
    successTitle: "Proyectos archivados",
    successMessage: "Los proyectos seleccionados fueron archivados.",
    errorTitle: "No se pudieron archivar los proyectos",
  },
  change_visibility: {
    successTitle: "Visibilidad actualizada",
    successMessage: "La visibilidad de los proyectos fue actualizada.",
    errorTitle: "No se pudo cambiar la visibilidad",
  },
  unarchive: {
    successTitle: "Proyectos desarchivados",
    successMessage: "Los proyectos seleccionados fueron desarchivados.",
    errorTitle: "No se pudieron desarchivar los proyectos",
  },
};

function TableHeaderLabel({ children, filter = false, fixedIcon = false }) {
  const Icon = filter ? Filter : ArrowSwapVertical;
  return (
    <span className="flex items-center gap-[8px] whitespace-nowrap">
      <span>{children}</span>
      <Icon size="16" variant="Linear" color="currentColor" aria-hidden="true" className={fixedIcon ? "shrink-0" : undefined} />
    </span>
  );
}

/**
 * Compone la tabla administrativa y coordina filtros, página, selección y feedback.
 * Mantiene aquí las mutaciones y snapshots ligados a los callbacks del consumidor;
 * los hooks locales no conocen la API ni los resets entre responsabilidades.
 * @param {Object} props Proyectos, catálogo de responsables, carga y callbacks existentes.
 * @param {"dashboard"|"management"} [props.variant="dashboard"] Presentación de la sección;
 * management omite el subtítulo, adapta encabezados y bloquea operaciones sin integración.
 * @param {(project: Object) => Object[]} [props.getProjectActions] - Acciones del menú de fila
 * (ActionMenu). Sin este callback se conserva el botón Más opciones informativo.
 * @param {(project: Object, item: Object) => void} [props.onProjectAction] - Acción elegida en la fila.
 * @param {(project: Object) => boolean} [props.canEditProject] - Habilita el lápiz de una fila; por
 * defecto `project.editable`. En management además exige `onEditProject`. Su etiqueta es «Editar
 * solicitud» o «Editar proyecto» según el tipo de fila.
 * @returns {import("react").ReactElement} Tabla y controles con su presentación actual.
 */
function AdminActiveProjects({
  assignees: employeeOptions = [],
  assigneesLoading = false,
  error,
  loading,
  onOpenProject,
  onEditProject,
  canEditProject = (project) => Boolean(project.editable),
  onBulkAction,
  getProjectActions,
  onProjectAction,
  onProjectAssigneesChange,
  onRetry,
  projects,
  statusFilterOptions,
  variant = "dashboard",
  pageSize = variant === "management" ? 10 : undefined,
}) {
  const isManagement = variant === "management";
  const isMobileLayout = useMobileLayout();
  const presentation = getAdminDashboardPresentation(isMobileLayout);
  const {
    query, setQuery, setStatusFilterIds, setPersonFilterIds,
    personnelFilterItems, statusFilterItems, filteredProjects, hasFilters,
  } = useAdminProjectFilters(projects, statusFilterOptions ?? (isManagement ? MANAGEMENT_STATUS_FILTER_ITEMS : undefined));
  const [pageIndex, setPageIndex] = useState(0);
  const [bulkActionPending, setBulkActionPending] = useState("");
  const [bulkActionFeedback, setBulkActionFeedback] = useState(null);
  const [assigneeRemovalFeedback, setAssigneeRemovalFeedback] = useState(null);
  // State controla la UI; estas refs bloquean repeticiones antes del siguiente render.
  const assigneeUndoPendingRef = useRef(false);
  const bulkActionPendingRef = useRef(false);
  const assigneeFeedbackProject = assigneeRemovalFeedback
    ? projects.find(
        (project) => String(project.id) === String(assigneeRemovalFeedback.project.id),
      )
    : null;
  const assigneeUndoUnavailable = Boolean(
    assigneeRemovalFeedback
      && isProjectPreparationLocked(assigneeFeedbackProject),
  );

  const personnelFilterLabel = "Filtrar por personal";

  const pagination = useMemo(
    () => getAdminProjectsPagination(filteredProjects, pageIndex, pageSize),
    [filteredProjects, pageIndex, pageSize],
  );
  const visibleProjects = pagination.pageProjects;

  const selection = useAdminProjectSelection(visibleProjects);
  const {
    selectedProjectIds, setSelectedProjectIds, selectedVisibleProjects,
    selectedVisibleCount, headerChecked,
  } = selection;
  const {
    canArchive,
    canChangeVisibility,
    canUnarchive,
  } = getBulkActionAvailability(selectedVisibleProjects);
  const {
    tableViewportRef, tableFooterRef, scrollToTableEndAfterPreviousRef,
    tableScrollState, syncTableScrollState, handleTableScrollPositionChange,
  } = useAdminProjectsTableScroll({
    visibleProjectCount: visibleProjects.length, pageIndex: pagination.pageIndex,
  });

  /**
   * Restablece todos los filtros junto con página, selección y feedback de acciones.
   * @returns {void}
   */
  const clearFilters = () => {
    setQuery("");
    setStatusFilterIds([]);
    setPersonFilterIds([]);
    setPageIndex(0);
    setSelectedProjectIds(new Set());
    setBulkActionFeedback(null);
  };

  /**
   * Aplica la búsqueda conservando el reset coordinado aunque solo contenga espacios.
   * @param {import("react").ChangeEvent<HTMLInputElement>} event Cambio del input compartido.
   * @returns {void}
   */
  const handleQueryChange = (event) => {
    setQuery(event.target.value);
    setPageIndex(0);
    setSelectedProjectIds(new Set());
    setBulkActionFeedback(null);
  };

  /**
   * Recoge los IDs de personal marcados y reinicia la vista afectada por el filtro.
   * @param {Object[]} nextItems Opciones controladas del menú múltiple, checked Yes/No.
   * @returns {void}
   */
  const handlePersonFilterItemsChange = (nextItems) => {
    setPersonFilterIds(
      nextItems
        .filter((item) => item.checked === "Yes")
        .map((item) => String(item.id)),
    );
    setPageIndex(0);
    setSelectedProjectIds(new Set());
    setBulkActionFeedback(null);
  };

  /**
   * Recoge los estados marcados y reinicia página, selección y feedback conjuntamente.
   * @param {Object[]} nextItems Opciones controladas del menú múltiple, checked Yes/No.
   * @returns {void}
   */
  const handleStatusFilterItemsChange = (nextItems) => {
    setStatusFilterIds(
      nextItems
        .filter((item) => item.checked === "Yes")
        .map((item) => String(item.id)),
    );
    setPageIndex(0);
    setSelectedProjectIds(new Set());
    setBulkActionFeedback(null);
  };

  /**
   * Solicita la página anterior y marca el desplazamiento del footer tras el nuevo layout.
   * Durante una acción masiva conserva página y selección para no cambiar el contexto.
   * @returns {void}
   */
  const goToPreviousPage = () => {
    if (!pagination.canGoPrevious || bulkActionPending) return;
    scrollToTableEndAfterPreviousRef.current = true;
    setPageIndex(pagination.pageIndex - 1);
    setSelectedProjectIds(new Set());
    setBulkActionFeedback(null);
  };

  /**
   * Avanza desde el índice efectivo, limpiando selección y feedback sin desplazar el footer.
   * @returns {void}
   */
  const goToNextPage = () => {
    if (!pagination.canGoNext || bulkActionPending) return;
    setPageIndex(pagination.pageIndex + 1);
    setSelectedProjectIds(new Set());
    setBulkActionFeedback(null);
  };

  const toggleAllVisible = () => {
    setBulkActionFeedback(null);
    selection.toggleAllVisible();
  };

  const toggleProject = (projectId) => {
    setBulkActionFeedback(null);
    selection.toggleProject(projectId);
  };

  /**
   * Ejecuta una acción permitida sobre el snapshot de objetos seleccionados visibles.
   * La ref protege inmediatamente; pending controla botones. Solo el éxito limpia selección,
   * y el rechazo conserva el mensaje original y permite reintentar con la selección actual.
   * @param {"archive"|"change_visibility"|"unarchive"} action Acción del contrato existente.
   * @returns {Promise<void>} Finalización del callback, con errores mostrados en el feedback.
   */
  const handleBulkAction = async (action) => {
    const actionIsAllowed = {
      archive: canArchive,
      change_visibility: canChangeVisibility,
      unarchive: canUnarchive,
    }[action];

    if (!actionIsAllowed || bulkActionPendingRef.current || !onBulkAction) return;

    bulkActionPendingRef.current = true;
    setBulkActionPending(action);
    setBulkActionFeedback(null);

    try {
      await onBulkAction({ action, projects: selectedVisibleProjects });
      const feedback = BULK_ACTION_FEEDBACK[action];
      setSelectedProjectIds(new Set());
      setBulkActionFeedback({
        id: Date.now(),
        message: feedback.successMessage,
        title: feedback.successTitle,
        type: "success",
      });
    } catch (actionError) {
      const feedback = BULK_ACTION_FEEDBACK[action];
      setBulkActionFeedback({
        id: Date.now(),
        message: actionError?.message || "No se pudieron actualizar los proyectos.",
        title: feedback.errorTitle,
        type: "error",
      });
    } finally {
      bulkActionPendingRef.current = false;
      setBulkActionPending("");
    }
  };

  /**
   * Restaura el proyecto y la lista originales capturados al confirmar una baja.
   * Comprueba el estado actual del proyecto y bloquea duplicados mediante una ref inmediata.
   * Conserva el cierre del aviso al finalizar y el canal compartido de errores del consumidor.
   * @returns {Promise<void>} Finalización de la restauración, con error visible si falla.
   */
  const handleUndoAssigneeRemoval = async () => {
    if (assigneeUndoPendingRef.current || assigneeUndoUnavailable) return;

    assigneeUndoPendingRef.current = true;
    try {
      await onProjectAssigneesChange?.(
        assigneeRemovalFeedback.project,
        assigneeRemovalFeedback.previousAssignees,
      );
    } catch (undoError) {
      setBulkActionFeedback({
        id: Date.now(),
        type: "error",
        title: "No se pudo restaurar al encargado",
        message: undoError?.message
          || "Inténtalo nuevamente desde la asignación del proyecto.",
      });
    } finally {
      assigneeUndoPendingRef.current = false;
      setAssigneeRemovalFeedback(null);
    }
  };

  return (
    <section
      className={clsx("admin-active-projects mx-auto flex w-full max-w-[1200px] flex-col px-[16px] pb-[48px] sm:px-[24px] lg:px-[48px]", isManagement ? "gap-[24px] pt-[48px]" : "gap-[16px] pt-[24px]")}
      aria-labelledby={isManagement ? undefined : "admin-active-projects-title"}
      aria-label={isManagement ? "Listado de proyectos" : undefined}
    >
      {!isManagement ? <h2 id="admin-active-projects-title" className="text-body-3 text-[var(--color-text-300)]">
        {/* Figma MOBILE (3727:678728) titula la sección "Proyectos activos". */}
        {isMobileLayout ? "Proyectos activos" : "Proyectos"}
      </h2> : null}

      <AdminTableToolbar
        search={(
          <Input
            type="Default input"
            size="M"
            value={query}
            placeholder="Buscar..."
            showLabel={false}
            showHint={false}
            showLeftIcon
            showRightIcon={false}
            leftIcon={<SearchNormal1 size="20" color="currentColor" />}
            className="w-full max-[767px]:max-w-none"
            aria-label="Buscar proyectos"
            required={false}
            onChange={handleQueryChange}
          />
        )}
        clearFiltersAction={(
          <Button
            theme="Primary"
            type="Solid"
            size="M"
            fitContent
            showLeftIcon
            iconLeft={<FilterRemove size="20" color="currentColor" />}
            showRightIcon={false}
            disabled={!hasFilters}
            className="w-full"
            onClick={clearFilters}
          >
            Quitar filtros
          </Button>
        )}
      >
        <DropdownMenu
          type="Text"
          label={personnelFilterLabel}
          items={personnelFilterItems}
          multiple
          onItemsChange={handlePersonFilterItemsChange}
          className="w-full"
          contentClassName="admin-active-projects__filter-menu"
          rowHeightClassName="h-[35px]"
          triggerWrapperClassName="h-[39px]"
          triggerHeightClassName="h-[37px]"
          triggerPaddingXClassName="px-[16px]"
          aria-label="Filtrar proyectos por personal"
        />
        <DropdownMenu
          type="Text"
          label="Filtrar por status"
          items={statusFilterItems}
          multiple
          onItemsChange={handleStatusFilterItemsChange}
          className="w-full"
          contentClassName="admin-active-projects__filter-menu"
          rowHeightClassName="h-[35px]"
          triggerWrapperClassName="h-[39px]"
          triggerHeightClassName="h-[37px]"
          triggerPaddingXClassName="px-[16px]"
          aria-label="Filtrar proyectos por status"
        />
      </AdminTableToolbar>

      {loading ? (
        <Loader preset="adminProjectTable" variant={isManagement ? "management" : undefined} label="Cargando proyectos" />
      ) : error ? (
        <div className="w-full rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] shadow-[var(--shadow-e1)]">
          <EmptyState
            title="No se pudieron cargar los proyectos"
            description={error}
            size="S"
            showFeaturedIcon={false}
            showActions
            showSecondaryAction={false}
            primaryActionLabel="Reintentar"
            onPrimaryAction={onRetry}
          />
        </div>
      ) : (
        <>
          {filteredProjects.length ? (
            <div className={clsx("w-full overflow-hidden border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)]", isManagement ? "rounded-[var(--radius-3)]" : "rounded-[var(--radius-2)]")}>
            <div
              ref={tableViewportRef}
              className="w-full overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
              onScroll={syncTableScrollState}
            >
              <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: ADMIN_PROJECT_TABLE_MIN_WIDTH }}>
            <colgroup>
              {ADMIN_PROJECT_COLUMN_WIDTHS.map((width, index) => <col key={index} style={{ width }} />)}
            </colgroup>
            <thead className="bg-[var(--color-neutral-200)] text-[var(--color-text-300)]">
              {/* En móvil las celdas usan Headings/h8 (500); el estilo nativo de <th> es negrita. */}
              <tr className={clsx(isMobileLayout || isManagement ? "h-[49px] text-heading-8 [&>th]:font-medium" : "h-[49px] text-body-4", isManagement && "[&>th]:py-[15px]")}>
                <th className="p-[16px]">
                  <Checkbox size="S" checked={headerChecked} interactive aria-label="Seleccionar todos los proyectos visibles" onCheckedChange={toggleAllVisible} />
                </th>
                <th className="px-[24px] py-[16px]"><TableHeaderLabel fixedIcon={isManagement}>Proyecto</TableHeaderLabel></th>
                <th className="px-[24px] py-[16px]"><TableHeaderLabel fixedIcon={isManagement}>Cliente</TableHeaderLabel></th>
                <th className="px-[24px] py-[16px]"><TableHeaderLabel fixedIcon={isManagement} filter>Personal responsable</TableHeaderLabel></th>
                <th className="px-[24px] py-[16px]"><TableHeaderLabel fixedIcon={isManagement} filter>Status</TableHeaderLabel></th>
                <th className="px-[24px] py-[16px]"><TableHeaderLabel fixedIcon={isManagement}>Progreso</TableHeaderLabel></th>
                <th className="px-[24px] py-[16px]">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {visibleProjects.map((project) => {
                const client = getClient(project);
                const status = getStatus(project, variant);
                const assignees = getAssignees(project);
                const progress = Math.min(100, Math.max(0, Number(project.progress) || 0));
                const projectName = project.title || project.name || "Proyecto";
                // Una fila sin acciones (p. ej. una solicitud) muestra el botón «Más opciones» deshabilitado.
                const rowMenuItems = getProjectActions && onProjectAction ? getProjectActions(project) : [];
                const viewLabel = project.kind === "request" ? "Ver solicitud" : "Ver proyecto";
                const editLabel = project.kind === "request" ? "Editar solicitud" : "Editar proyecto";
                const isSelected = selectedProjectIds.has(String(project.id));
                // Un draft admite encargados (el backend lo restringe al administrador).
                const assignmentDisabled = isProjectPreparationLocked(project)
                  || (isManagement && !onProjectAssigneesChange);

                return (
                  <tr
                    key={project.id}
                    className={`h-[68px] transition-colors duration-150 ${
                      isSelected
                        ? "bg-[var(--color-neutral-300)]"
                        : "bg-[var(--color-neutral-100)]"
                    }`}
                    data-selected={isSelected ? "true" : undefined}
                  >
                    <td className="p-[16px]">
                      <Checkbox size="S" checked={isSelected ? "Yes" : "No"} interactive aria-label={`Seleccionar ${projectName}`} onCheckedChange={() => toggleProject(project.id)} />
                    </td>
                    <td className="px-[24px] py-[16px]">
                      <Tag
                        label={projectName}
                        title={projectName}
                        size={isManagement ? "L" : isMobileLayout ? presentation.tagSize : "M"}
                        avatar={false}
                        checkbox={false}
                        closeIcon={false}
                        count={false}
                        // Los nombres largos se truncan dentro de su columna en todos los tamaños;
                        // en móvil el Tag usa Body/b3 (14 px) como en Figma.
                        className={clsx("w-full max-w-[107px]", isMobileLayout && presentation.tagClassName)}
                      />
                    </td>
                    <td className="px-[24px] py-[16px]">
                      <div className="flex min-w-0 items-center gap-[8px]">
                        <Avatar size="S" name={client.name} {...client.avatar} />
                        <span className="text-body-4 min-w-0 truncate text-[var(--color-text-300)]">{client.name}</span>
                      </div>
                    </td>
                    <td className={clsx("px-[24px]", isManagement ? "py-[12px]" : "py-[16px]")}>
                      <AssigneeMultiSelect
                        value={assignees}
                        options={employeeOptions}
                        loading={assigneesLoading}
                        disabled={assignmentDisabled}
                        showDisabledTags={isManagement}
                        showTagAvatars={!isManagement}
                        className="w-[252px]"
                        aria-label={assignmentDisabled
                          ? isManagement
                            ? `Responsables de ${projectName}. Asignación deshabilitada`
                            : `Responsables de ${projectName}. Proyecto cerrado, asignación deshabilitada`
                          : `Responsables de ${projectName}`}
                        confirmRemoval
                        onChange={(nextAssignees) => onProjectAssigneesChange?.(project, nextAssignees)}
                        onRemovalSuccess={(removedAssignees) => {
                          setAssigneeRemovalFeedback({
                            id: Date.now(),
                            names: removedAssignees
                              .map((assignee) => assignee.name)
                              .filter(Boolean),
                            project,
                            projectName,
                            previousAssignees: assignees,
                          });
                        }}
                      />
                    </td>
                    <td className="px-[24px] py-[16px]"><Badge label={status.label} theme={status.theme} variation="Simple" size="S" /></td>
                    <td className="px-[24px] py-[16px]"><Badge label={`${progress}%`} theme="Neutral" variation="Simple" size="S" /></td>
                    <td className="px-[24px] py-[16px]">
                      <div className="flex items-center gap-[8px]">
                        <Button theme="Primary" type="Ghost" size="S" showText={false} showLeftIcon iconLeft={<Eye size="20" color="currentColor" />} showRightIcon={false} tooltip={viewLabel} aria-label={`Ver ${projectName}`} onClick={() => onOpenProject(project)} />
                        <Button theme="Primary" type="Ghost" size="S" showText={false} showLeftIcon iconLeft={<Edit2 size="20" color="currentColor" />} showRightIcon={false} tooltip={editLabel} aria-label={`Editar ${projectName}`} disabled={!canEditProject(project) || (isManagement && !onEditProject)} onClick={() => (onEditProject || onOpenProject)(project)} />
                        {rowMenuItems.length ? (
                          // Figma 3727:686867: el "Dropdown button" de la fila mide 183 px.
                          <ActionMenu
                            items={rowMenuItems}
                            tooltip="Más opciones"
                            triggerLabel={`Más opciones de ${projectName}`}
                            menuLabel={`Acciones de ${projectName}`}
                            menuWidthClassName="w-[183px]"
                            onSelect={(item) => onProjectAction(project, item)}
                          />
                        ) : (
                          <Button theme="Primary" type="Ghost" size="S" showText={false} showLeftIcon iconLeft={<More size="20" color="currentColor" />} showRightIcon={false} tooltip="Más opciones" aria-label={`Más opciones de ${projectName}`} aria-disabled="true" disabled={isManagement} />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
              </table>
            </div>
            {tableScrollState.length < 0.999 && tableScrollState.width > 0 ? (
              <ScrollBar
                orientation="horizontal"
                width={tableScrollState.width}
                length={tableScrollState.length}
                position={tableScrollState.position}
                interactive
                onPositionChange={handleTableScrollPositionChange}
                aria-label="Desplazar tabla de proyectos horizontalmente"
                className="block max-w-full"
              />
            ) : null}
            </div>
          ) : hasFilters ? (
            <div className="w-full rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-100)] shadow-[var(--shadow-e1)]">
              <EmptyState
                title="No hay coincidencias"
                description="No existen proyectos que coincidan con los filtros seleccionados."
                size="S"
                showFeaturedIcon={false}
                showActions={false}
                aria-label="Sin resultados para los filtros seleccionados"
              />
            </div>
          ) : (
            <EmptyState
              title="No hay proyectos"
              description="Los proyectos aparecerán aquí cuando estén disponibles."
              size="S"
              showFeaturedIcon
              showActions={false}
            />
          )}

          <footer
            ref={tableFooterRef}
            className="flex min-h-[42px] w-full flex-wrap items-center justify-between gap-x-[12px] gap-y-[12px] max-[767px]:gap-x-[8px]"
            aria-label="Selección y paginación de proyectos"
            data-selection-footer="true"
          >
            <span
              className="text-heading-8 shrink-0 text-[var(--color-text-300)]"
              aria-live="polite"
            >
              {selectedVisibleCount} de {visibleProjects.length} seleccionados
            </span>

            {selectedVisibleCount > 0 ? (
              <div className="flex flex-wrap items-center gap-[8px]">
                <Button
                  theme="Primary"
                  type="Ghost"
                  size="M"
                  fitContent
                  showLeftIcon
                  iconLeft={<GlobalEdit size="20" color="currentColor" />}
                  showRightIcon={false}
                  disabled={!canChangeVisibility || Boolean(bulkActionPending) || !onBulkAction}
                  aria-busy={bulkActionPending === "change_visibility"}
                  onClick={() => handleBulkAction("change_visibility")}
                >
                  Cambiar visibilidad
                </Button>
                <Button
                  theme="Primary"
                  type="Ghost"
                  size="M"
                  fitContent
                  showLeftIcon
                  iconLeft={<DocumentForward size="20" color="currentColor" />}
                  showRightIcon={false}
                  disabled={!canArchive || Boolean(bulkActionPending) || !onBulkAction}
                  aria-busy={bulkActionPending === "archive"}
                  onClick={() => handleBulkAction("archive")}
                >
                  Archivar
                </Button>
                    <Button
                      theme="Primary"
                      type="Ghost"
                      size="M"
                      fitContent
                      showLeftIcon
                      iconLeft={<DocumentForward size="20" color="currentColor" />}
                      showRightIcon={false}
                      disabled={!canUnarchive || Boolean(bulkActionPending) || !onBulkAction}
                  aria-busy={bulkActionPending === "unarchive"}
                  onClick={() => handleBulkAction("unarchive")}
                >
                  Desarchivar
                </Button>
              </div>
              ) : null}

              <div className="flex items-center gap-[8px]">
                <Button
                  theme="Primary"
                  type="Outline"
                  size="M"
                  fitContent
                  showLeftIcon={false}
                  showRightIcon={false}
                  className={presentation.textButtonClassName}
                  disabled={!pagination.canGoPrevious || Boolean(bulkActionPending)}
                  aria-label="Ir a la página anterior de proyectos"
                  onClick={goToPreviousPage}
                >
                  Anterior
                </Button>
                <Button
                  theme="Primary"
                  type="Solid"
                  size="M"
                  fitContent
                  showLeftIcon={false}
                  showRightIcon={false}
                  className={presentation.textButtonClassName}
                  disabled={!pagination.canGoNext || Boolean(bulkActionPending)}
                  aria-label="Ir a la página siguiente de proyectos"
                  onClick={goToNextPage}
                >
                  Siguiente pág.
                </Button>
              </div>
            </footer>

          {bulkActionFeedback ? (
            <AlertToast
              trigger={bulkActionFeedback?.id}
              theme={bulkActionFeedback.type === "error" ? "Danger" : "Success"}
              title={bulkActionFeedback.title}
              description={bulkActionFeedback.message}
              onDismiss={() => setBulkActionFeedback(null)}
              aria-label={bulkActionFeedback.title}
            />
          ) : null}
          {assigneeRemovalFeedback ? (
            <AlertToast
              trigger={assigneeRemovalFeedback.id}
              theme="Success"
              title={assigneeRemovalFeedback.names.length === 1
                ? "Encargado retirado"
                : "Encargados retirados"}
              description={`Se retiró a ${assigneeRemovalFeedback.names.join(", ") || "el encargado"} de ${assigneeRemovalFeedback.projectName}. Ya no ${assigneeRemovalFeedback.names.length === 1 ? "tendrá" : "tendrán"} acceso a su información ni funciones.`}
              showActions
              secondaryActionLabel="Cerrar"
              primaryActionLabel="Deshacer"
              primaryActionDisabled={assigneeUndoUnavailable}
              onPrimaryAction={handleUndoAssigneeRemoval}
              onDismiss={() => setAssigneeRemovalFeedback(null)}
              aria-label="El encargado fue retirado correctamente"
            />
          ) : null}
        </>
      )}
    </section>
  );
}

export default AdminActiveProjects;
