BEGIN;

-- Una versión pertenece a un proyecto O a una solicitud. No se reescribe el historial.
ALTER TABLE public.quote_versions
  ALTER COLUMN project_id DROP NOT NULL,
  ADD COLUMN project_request_id BIGINT,
  ADD CONSTRAINT fk_quote_versions_project_request
    FOREIGN KEY (project_request_id) REFERENCES public.project_requests(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT chk_quote_versions_single_project
    CHECK (num_nonnulls(project_id, project_request_id) = 1);

CREATE INDEX idx_quote_versions_project_request_id
  ON public.quote_versions (project_request_id);

COMMIT;
