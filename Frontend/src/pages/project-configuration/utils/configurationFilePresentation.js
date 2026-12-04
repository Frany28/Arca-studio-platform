/** Limita la búsqueda del árbol a las carpetas recibidas y conserva los caminos a las coincidencias. */
export function findConfigurationFolderHits(project, query) {
  const byId = new Map(project.folders.map((folder) => [folder.id, folder]));
  return project.folders.filter((folder) => folder.name.toLocaleLowerCase().includes(query)).map((folder) => {
    const path = [];
    const seen = new Set();
    for (let current = folder; current && !seen.has(current.id); current = byId.get(current.parentId)) {
      path.unshift(current);
      seen.add(current.id);
    }
    return { ...folder, path, project };
  });
}

/** Adapta las versiones del borrador a la tabla compartida, aplicando los filtros al destino activo. */
export function getConfigurationFileRows(files, { extensions, folderId, project, search, sort }) {
  const term = search.trim().toLocaleLowerCase();
  const direction = sort.order === "asc" ? 1 : -1;
  return files
    .filter((file) => (file.folderId ?? null) === folderId && file.name.toLocaleLowerCase().includes(term))
    .map((file) => ({
      ...file,
      extension: (file.extension || file.name.split(".").at(-1) || "").toLowerCase(),
      fileId: file.id,
      project,
      projectId: project.id,
      review: { status: file.hasPendingVersion ? "pending" : file.reviewStatus ?? "legacy" },
      size: file.size ?? null,
      uploadedBy: file.uploadedBy ? { name: file.uploadedBy } : null,
      versionNumber: file.version,
    }))
    .filter((file) => !extensions.length || extensions.includes(file.extension))
    .sort((left, right) => {
      const order = sort.field === "size" ? (left.size ?? -1) - (right.size ?? -1)
        : (Date.parse(left.createdAt) || 0) - (Date.parse(right.createdAt) || 0);
      return direction * (order || left.fileId - right.fileId);
    });
}
