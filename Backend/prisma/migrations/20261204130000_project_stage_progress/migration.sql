BEGIN;

ALTER TABLE public.project_stages
  ADD COLUMN progress SMALLINT,
  ADD CONSTRAINT chk_project_stages_manual_progress
    CHECK (progress IS NULL OR (status = 'in_process'::public.project_status AND progress BETWEEN 0 AND 100));

COMMIT;
