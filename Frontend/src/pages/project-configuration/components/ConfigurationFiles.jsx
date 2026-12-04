import { useEffect, useState } from "react";
import { api } from "../../../api/http.js";
import { STAGE_FOLDER_PARENT_KEYS } from "../../../../../Backend/src/domain/projectFolderCatalog.js";
import AdminFilesTree from "../../admin-files/components/AdminFilesTree.jsx";
import AdminFileFolderDialog from "../../admin-files/components/AdminFileFolderDialog.jsx";
import AdminFileUploadDialog from "../../admin-files/components/AdminFileUploadDialog.jsx";
import { findConfigurationFolderHits } from "../utils/configurationFilePresentation.js";
import ConfigurationFileList from "./ConfigurationFileList.jsx";

const EXPANDED_SYSTEM_FOLDERS = new Set(["renders", ...STAGE_FOLDER_PARENT_KEYS]);

/** Lee y prepara únicamente los archivos del proyecto seleccionado en Nuevo Proyecto. */
export default function ConfigurationFiles({ projectId, projectName, disabled }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [folderId, setFolderId] = useState(null);
  const [folderSearch, setFolderSearch] = useState("");
  const [expanded, setExpanded] = useState(null);
  const [dialog, setDialog] = useState(null);
  const reload = () => setRevision((value) => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    api.projectConfiguration.listFiles({ projectId, signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setData(result);
      setError("");
      setExpanded((current) => current ?? new Set(result.folders
        .filter((folder) => EXPANDED_SYSTEM_FOLDERS.has(folder.systemKey))
        .map((folder) => `f:${folder.id}`)));
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [projectId, revision]);

  const folders = data?.folders ?? [];
  const project = { id: projectId, name: projectName, folders, status: "draft" };
  const selected = folders.find((folder) => folder.id === folderId) ?? null;
  const term = folderSearch.trim().toLocaleLowerCase();
  const loading = !data && !error;
  const tree = {
    error, loading, retry: reload,
    getProject: () => data ? project : null,
    projects: data ? [project] : [],
    projectHits: [],
    folderHits: term && data ? findConfigurationFolderHits(project, term) : [],
    search: { query: folderSearch, applied: term, error, setQuery: setFolderSearch },
  };

  async function addFolder(name) {
    try {
      const { folder } = await api.projectConfiguration.createFolder({ projectId, parentId: dialog.parent?.id ?? null, name });
      setData((current) => current && { ...current, folders: [...current.folders, folder] });
      setExpanded((current) => new Set([...current, `f:${dialog.parent?.id}`]));
      setFolderSearch("");
      setFolderId(folder.id);
      setDialog(null);
      reload();
      return { ok: true };
    } catch (failure) {
      return { ok: false, message: failure.message, fieldError: failure.fields?.["body.name"] };
    }
  }

  return (
    <section className="flex min-w-0 flex-col gap-[16px]" aria-label="Gestión de archivos">
      {error && data ? <p role="alert" className="text-body-3 text-[var(--color-danger-100)]">{error} <button type="button" className="underline" onClick={reload}>Actualizar archivos</button></p> : null}
      <div className="project-configuration-files">
        <AdminFilesTree scoped actionsDisabled={disabled || !data} expanded={expanded ?? new Set()}
          selection={{ folderId: selected?.id ?? null, projectId }} tree={tree}
          onCreateFolder={(chosenProject, parent) => setDialog({ mode: "create", project: chosenProject, parent })}
          onSelect={(choice, path) => {
            setFolderId(choice.folderId);
            if (path.length) setExpanded((current) => new Set([...current, ...path.map((id) => `f:${id}`)]));
          }}
          onToggle={(key) => setExpanded((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
          })} />
        <ConfigurationFileList key={selected?.id ?? "root"} disabled={disabled} error={error}
          files={data?.files ?? null} folder={selected} project={project} reload={reload}
          onError={setError} onUpload={() => setDialog({ mode: "configuration", project, folder: selected })}
          onReplace={(file) => setDialog({ mode: "replace", file: { ...file, folderSystemKey: selected?.systemKey ?? null } })} />
      </div>
      {dialog?.mode === "create" ? (
        <AdminFileFolderDialog dialog={dialog} onSubmit={addFolder} onClose={() => setDialog(null)} />
      ) : dialog ? (
        <AdminFileUploadDialog mode={dialog.mode} existingFiles={data?.files} file={dialog.file} target={dialog}
          onClose={() => setDialog(null)} onUploaded={reload} />
      ) : null}
    </section>
  );
}
