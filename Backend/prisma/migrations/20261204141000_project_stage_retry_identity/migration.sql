BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.project_stages ADD COLUMN client_key UUID;

CREATE UNIQUE INDEX uq_project_stages_client_key
  ON public.project_stages (project_id, client_key)
  WHERE client_key IS NOT NULL;

COMMIT;
