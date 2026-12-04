-- Seguimiento estable de proyectos.
--
-- La API ya dispone de claves primarias en fases e hitos, pero el guardado anterior retiraba todas
-- las filas y las recreaba. Esta migración agrega el orden de los hitos e índices de lectura.
-- Los CHECK de fases se agregan NOT VALID y solo se aplican a filas activas. Así, una fase
-- histórica inconsistente se puede retirar con deleted_at sin reescribir sus fechas ni su estado.
--
-- El backfill asigna a cada hito el orden determinista que la API usaba antes (due_date, id), por lo
-- que no cambia el orden observable de registros existentes. No elimina ni recrea ninguna fila.
BEGIN;

ALTER TABLE public.project_milestones
  ADD COLUMN sort_order BIGINT NOT NULL DEFAULT 0;

WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY due_date, id) AS position
  FROM public.project_milestones
)
UPDATE public.project_milestones milestone
SET sort_order = ranked.position
FROM ranked
WHERE ranked.id = milestone.id;

ALTER TABLE public.project_stages
  ADD CONSTRAINT chk_project_stages_dates
  CHECK (deleted_at IS NOT NULL OR start_date IS NULL OR end_date IS NULL OR start_date <= end_date) NOT VALID,
  ADD CONSTRAINT chk_project_stages_tracking_status
  CHECK (deleted_at IS NOT NULL OR status IN ('pending'::public.project_status, 'in_process'::public.project_status, 'finished'::public.project_status)) NOT VALID;

ALTER TABLE public.project_progress_updates
  ADD CONSTRAINT chk_project_progress_updates_progress
  CHECK (progress IS NULL OR (progress >= 0 AND progress <= 100)) NOT VALID;

CREATE INDEX idx_project_stages_active_order
  ON public.project_stages (project_id, sort_order, id)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_project_milestones_active_order
  ON public.project_milestones (project_id, sort_order, id)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_project_progress_updates_project_history
  ON public.project_progress_updates (project_id, created_at, id);

COMMIT;
