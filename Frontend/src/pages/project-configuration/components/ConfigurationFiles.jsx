import { useEffect, useState } from "react";
import { Folder2 } from "iconsax-react";
import { api } from "../../../api/http.js";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import Loader from "../../../components/ui/Loader/Loader.jsx";
import { formatStorage } from "../../../utils/fileMetrics.js";
import AdminFileUploadDialog from "../../admin-files/components/AdminFileUploadDialog.jsx";
import { configurationFieldProps } from "../utils/projectConfigurationForm.js";

/** Construye rutas legibles usando la jerarquía que devuelve el proyecto. */
function folderPath(folder, byId) {
  const names = [folder.name];
  const seen = new Set([folder.id]);
  let parent = byId.get(folder.parentId);
  while (parent && !seen.has(parent.id)) {
    names.unshift(parent.name);
    seen.add(parent.id);
    parent = byId.get(parent.parentId);
  }
  return names.join(" / ");
}

/** Gestiona archivos del borrador dentro de su carpeta seleccionada. */
export default function ConfigurationFiles({ projectId, projectName, disabled }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [folderId, setFolderId] = useState(null);
  const [folderSearch, setFolderSearch] = useState("");
  const [search, setSearch] = useState("");
  const [upload, setUpload] = useState(false);
  const [newFolder, setNewFolder] = useState(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const reload = () => setRevision((value) => value + 1);
  useEffect(() => {
    const controller = new AbortController();
    api.projectConfiguration.listFiles({ projectId, signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) {
        setData(result);
        setError("");
      }
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [projectId, revision]);

  const folders = data?.folders ?? [];
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const selected = byId.get(folderId) ?? null;
  const visibleFiles = (data?.files ?? []).filter((file) => (file.folderId ?? null) === (selected?.id ?? null)
    && file.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));

  async function addFolder(event) {
    event.preventDefault();
    if (addingFolder || !newFolder.trim()) return;
    setAddingFolder(true);
    setError("");
    try {
      const { folder } = await api.projectConfiguration.createFolder({ projectId, parentId: selected?.id ?? null, name: newFolder.trim() });
      setFolderId(folder.id);
      setNewFolder(null);
      reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setAddingFolder(false);
    }
  }

  return (
    <section className="flex flex-col gap-[16px]" aria-label="Gestión de archivos">
      {error ? <div role="alert" className="text-body-3 text-[var(--color-danger-100)]">{error} <button type="button" className="underline" onClick={reload}>Actualizar archivos</button></div> : null}
      {data || !error ? (
        <div className="project-configuration-files">
          <aside className="flex min-w-0 flex-col gap-[12px]" aria-label="Carpetas del proyecto">
            <div className="flex items-end gap-[8px]">
              <Input {...configurationFieldProps("Buscar carpeta")} value={folderSearch} disabled={!data}
                onChange={(event) => setFolderSearch(event.target.value)} />
              <Button theme="Primary" type="Outline" size="S" fitContent onClick={() => setNewFolder("")} disabled={disabled || !data}>Nueva carpeta</Button>
            </div>
            {!data ? (
              <Loader preset="adminFilesTree" count={4} label="Cargando carpetas del proyecto" />
            ) : (
              <ul className="max-h-[390px] overflow-y-auto text-body-3">
                {[{ id: null, name: "Raíz del proyecto" }, ...folders].map((folder) => {
                  const label = folder.id ? folderPath(folder, byId) : folder.name;
                  if (!label.toLocaleLowerCase().includes(folderSearch.trim().toLocaleLowerCase())) return null;
                  return <li key={folder.id ?? "root"}><button type="button" aria-pressed={(selected?.id ?? null) === folder.id}
                    className="flex w-full items-start gap-[8px] rounded-[var(--radius-2)] px-[12px] py-[8px] text-left break-words hover:bg-[var(--color-neutral-200)] aria-pressed:bg-[var(--color-neutral-200)]"
                    onClick={() => setFolderId(folder.id)}><Folder2 size="18" color="currentColor" className="shrink-0" aria-hidden="true" /><span className="min-w-0">{label}</span></button></li>;
                })}
              </ul>
            )}
          </aside>
          <div className="flex min-w-0 flex-col gap-[16px]">
            <div className="flex items-end gap-[8px]">
              <Input {...configurationFieldProps("Buscar archivo")} value={search} disabled={!data} onChange={(event) => setSearch(event.target.value)} />
              <Button theme="Primary" type="Solid" size="M" fitContent disabled={disabled || !data} onClick={() => setUpload(true)}>Nuevo</Button>
            </div>
            {!data ? (
              <Loader preset="projectConfigurationFiles" count={4} label="Cargando archivos del proyecto" />
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]" tabIndex={0} role="region" aria-label="Archivos de la carpeta">
                <table className="w-full min-w-[420px] text-left text-body-3">
                  <thead className="bg-[var(--color-neutral-200)]"><tr>
                    {["Nombre", "Versión", "Tipo", "Peso", "Subido por", "Acciones"].map((label) => <th key={label} scope="col" className="p-[12px]">{label}</th>)}
                  </tr></thead>
                  <tbody>
                    {visibleFiles.map((file) => <tr key={file.id} className="border-t border-[var(--color-neutral-200)]">
                      <th scope="row" className="break-all p-[12px] font-normal">{file.name}</th>
                      <td className="p-[12px]">{file.version ? `v${file.version}` : "—"}</td>
                      <td className="p-[12px]">{file.fileType || "—"}</td>
                      <td className="whitespace-nowrap p-[12px]">{file.size == null ? "—" : formatStorage(file.size)}</td>
                      <td className="p-[12px]">{file.uploadedBy || "—"}</td>
                      <td className="p-[12px]">
                        <a className="underline" aria-label={`Abrir ${file.name} en una pestaña nueva`}
                          href={api.projects.getFileContentUrl({ fileId: file.id, projectId, versionId: file.versionId })}
                          target="_blank" rel="noopener noreferrer">Abrir</a>
                      </td>
                    </tr>)}
                    {visibleFiles.length === 0 ? <tr><td colSpan={6} className="p-[16px]">No hay archivos en esta vista.</td></tr> : null}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
      {newFolder !== null ? <form onSubmit={addFolder} className="flex flex-wrap items-end gap-[8px]" aria-label="Nueva carpeta">
        <Input {...configurationFieldProps("Nombre de la carpeta")} required maxLength={120} value={newFolder}
          onChange={(event) => setNewFolder(event.target.value)} />
        <Button type="Outline" size="S" fitContent disabled={addingFolder} onClick={() => setNewFolder(null)}>Cancelar carpeta</Button>
        <Button type="Solid" size="S" fitContent htmlType="submit" disabled={addingFolder || !newFolder.trim()}>Crear carpeta</Button>
      </form> : null}
      {upload ? <AdminFileUploadDialog mode="configuration" existingFiles={data?.files} target={{
        project: { id: projectId, name: projectName, folders },
        folder: selected,
      }} onClose={() => setUpload(false)} onUploaded={reload} /> : null}
    </section>
  );
}
