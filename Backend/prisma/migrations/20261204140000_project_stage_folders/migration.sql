BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.project_stages
  ADD CONSTRAINT uq_project_stages_project_id UNIQUE (project_id, id);

ALTER TABLE public.project_folders
  ADD COLUMN stage_id BIGINT,
  ADD CONSTRAINT fk_project_folders_project_stage FOREIGN KEY (project_id, stage_id)
    REFERENCES public.project_stages (project_id, id),
  ADD CONSTRAINT chk_project_folders_stage_location
    CHECK (stage_id IS NULL OR (parent_id IS NOT NULL AND system_key IS NULL));

-- The existing sibling-name rule continues to apply to all catalog and custom folders.
-- Managed folders have an independent identity so phases can share names with each other and
-- with historical folders without renaming or adopting those historical folders.
CREATE UNIQUE INDEX uq_project_folders_regular_sibling_name
  ON public.project_folders (project_id, coalesce(parent_id, 0), lower(btrim(name)))
  WHERE deleted_at IS NULL AND stage_id IS NULL;
DROP INDEX public.uq_project_folders_sibling_name;
ALTER INDEX public.uq_project_folders_regular_sibling_name RENAME TO uq_project_folders_sibling_name;

CREATE UNIQUE INDEX uq_project_folders_stage_parent
  ON public.project_folders (project_id, stage_id, parent_id)
  WHERE stage_id IS NOT NULL;
CREATE INDEX idx_project_folders_parent_id ON public.project_folders (parent_id);

-- Complete only the catalog branches required by projects that already have active phases.
-- A historical custom name is preserved. The catalog still supplies its canonical display label.
DO $$
DECLARE
  item record;
  target record;
  folder_name text;
  suffix integer;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    (1, 'renders', 'Renders e imágenes', NULL),
    (2, 'documents', 'Documentos', NULL),
    (3, 'renders.images', 'Imágenes', 'renders'),
    (4, 'renders.videos', 'Videos', 'renders'),
    (5, 'renders.models', 'Panorámicas', 'renders')
  ) AS catalog(position, key, name, parent_key) ORDER BY position
  LOOP
    FOR target IN
      SELECT project.id, project.created_by, parent.id AS parent_id
      FROM public.projects project
      LEFT JOIN public.project_folders parent
        ON parent.project_id = project.id AND parent.system_key = item.parent_key AND parent.deleted_at IS NULL
      WHERE project.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM public.project_stages stage WHERE stage.project_id = project.id AND stage.deleted_at IS NULL)
        AND NOT EXISTS (
          SELECT 1 FROM public.project_folders folder
          WHERE folder.project_id = project.id AND folder.system_key = item.key AND folder.deleted_at IS NULL
        )
    LOOP
      folder_name := item.name;
      suffix := 0;
      WHILE EXISTS (
        SELECT 1 FROM public.project_folders folder
        WHERE folder.project_id = target.id AND folder.deleted_at IS NULL AND folder.stage_id IS NULL
          AND folder.parent_id IS NOT DISTINCT FROM target.parent_id AND lower(btrim(folder.name)) = lower(folder_name)
      ) LOOP
        suffix := suffix + 1;
        folder_name := item.name || ' (catálogo ' || suffix || ')';
      END LOOP;
      INSERT INTO public.project_folders (project_id, parent_id, name, system_key, created_by)
      VALUES (target.id, target.parent_id, folder_name, item.key, target.created_by);
    END LOOP;
  END LOOP;
END $$;

INSERT INTO public.project_folders (project_id, parent_id, name, stage_id, created_by)
SELECT stage.project_id, parent.id, coalesce(nullif(left(btrim(stage.name), 120), ''), 'Fase ' || stage.id),
  stage.id, project.created_by
FROM public.project_stages stage
JOIN public.projects project ON project.id = stage.project_id AND project.deleted_at IS NULL
JOIN public.project_folders parent ON parent.project_id = stage.project_id AND parent.deleted_at IS NULL
  AND parent.system_key IN ('renders.images', 'renders.videos', 'renders.models', 'documents')
WHERE stage.deleted_at IS NULL;

COMMIT;
