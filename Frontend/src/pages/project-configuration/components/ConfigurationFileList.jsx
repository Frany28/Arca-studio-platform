import { useState } from "react";
import { DocumentUpload, Eye } from "iconsax-react";
import { api } from "../../../api/http.js";
import Button from "../../../components/ui/Button/Button.jsx";
import EmptyState from "../../../components/ui/EmptyState/EmptyState.jsx";
import Loader from "../../../components/ui/Loader/Loader.jsx";
import AdminFilesTable from "../../admin-files/components/AdminFilesTable.jsx";
import AdminFilesToolbar from "../../admin-files/components/AdminFilesToolbar.jsx";
import { getUploadDisabledReason } from "../../admin-files/utils/adminFilesPresentation.js";
import { getReplaceAvailability } from "../../admin-files/utils/adminFileReview.js";
import { useAdminFileVersionDownload } from "../../admin-files/hooks/useAdminFileVersionDownload.js";
import { getConfigurationFileRows } from "../utils/configurationFilePresentation.js";

/** Compone la tabla y las acciones del gestor con los archivos de una carpeta del borrador. */
export default function ConfigurationFileList({ disabled, error, files, folder, onError, onReplace, onUpload, project, reload }) {
  const [search, setSearch] = useState("");
  const [extensions, setExtensions] = useState([]);
  const [sort, setSort] = useState({ field: "date", order: "desc" });
  const [selected, setSelected] = useState(() => new Set());
  const [batchDownloading, setBatchDownloading] = useState(false);
  const { download } = useAdminFileVersionDownload({ onError });
  const loading = files === null && !error;
  const items = getConfigurationFileRows(files ?? [], { extensions, folderId: folder?.id ?? null, project, search, sort });
  const uploadReason = disabled || !files ? "La carpeta no está disponible." : getUploadDisabledReason(project, folder);
  const downloadable = items.filter((item) => item.versionId);
  const selectedItems = downloadable.filter((item) => selected.has(item.fileId));
  const hasSelection = selectedItems.length > 0;
  const allSelected = hasSelection && selectedItems.length === downloadable.length;

  function toggle(id) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function downloadSelected() {
    setBatchDownloading(true);
    try {
      for (const file of selectedItems) await download(file);
    } finally {
      setBatchDownloading(false);
    }
  }

  function renderActions(item) {
    const replace = getReplaceAvailability(item, []);
    const contentUrl = api.projects.getFileContentUrl(item);
    return (
      <div className="flex items-center gap-[4px]">
        <a href={contentUrl} target="_blank" rel="noopener noreferrer"
          className="inline-flex size-9 items-center justify-center rounded-[var(--radius-2)] hover:bg-[var(--color-neutral-200)] focus-visible:outline-2"
          aria-label={`Abrir ${item.name} en una pestaña nueva`} title="Abrir archivo">
          <Eye size="20" color="currentColor" aria-hidden="true" />
        </a>
        <Button theme="Primary" type="Ghost" size="S" showText={false} showLeftIcon
          iconLeft={<DocumentUpload size="20" color="currentColor" />} showRightIcon={false}
          disabled={disabled || !replace.allowed} tooltip={replace.reason || "Reemplazar archivo"}
          aria-label={`Reemplazar ${item.name}`} onClick={() => onReplace(item)} />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-[20px]">
      <AdminFilesToolbar scoped loading={!files} query={search} onQueryChange={setSearch}
        newAction={{ disabledReason: uploadReason, onClick: onUpload }} />
      {hasSelection ? (
        <Button type="Outline" size="S" fitContent className="self-start" disabled={batchDownloading}
          onClick={downloadSelected}>Descargar selección ({selectedItems.length})</Button>
      ) : null}
      {loading ? <Loader preset="projectConfigurationFiles" count={4} label="Cargando archivos del proyecto" /> : (
        <AdminFilesTable tab="approved" actionsDisabled={disabled || !files || batchDownloading} items={items} sort={sort}
          extensions={extensions} onExtensionsChange={setExtensions}
          onSort={(field) => setSort((current) => ({
            field, order: current.field === field && current.order === "desc" ? "asc" : "desc",
          }))}
          configuration={{
            checkAll: allSelected ? "Yes" : hasSelection ? "Indeterminate" : "No",
            hasSelectableFiles: downloadable.length > 0, selected, toggle, renderActions,
            toggleAll: () => setSelected(allSelected ? new Set() : new Set(downloadable.map((item) => item.fileId))),
          }}
          bodyFallback={!items.length ? (
            <div className="configuration-file-empty flex items-center justify-center p-[24px]">
              <EmptyState size="M" showFeaturedIcon showActions
                title={error ? "No se pudieron cargar los archivos" : search.trim() || extensions.length ? "No se encontraron archivos" : "No se han subido archivos"}
                description={error || (search.trim() || extensions.length ? "Prueba con otro nombre o tipo de archivo." : "No hay archivos disponibles en este momento.")}
                showSecondaryAction={!uploadReason} secondaryActionLabel="Añadir" onSecondaryAction={onUpload}
                primaryActionLabel="Actualizar" onPrimaryAction={reload} />
            </div>
          ) : null} />
      )}
    </div>
  );
}
