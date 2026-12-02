-- Una cotización puede pertenecer a un proyecto existente o a una solicitud abierta.
-- Las versiones conservan exactamente una referencia y el nombre histórico ya copiado.
BEGIN;

ALTER TABLE public.quote_versions ALTER COLUMN project_id DROP NOT NULL;

ALTER TABLE public.quote_versions ADD COLUMN project_request_id BIGINT;

ALTER TABLE public.quote_versions
  ADD CONSTRAINT fk_quote_versions_project_request
    FOREIGN KEY (project_request_id) REFERENCES public.project_requests(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION,
  ADD CONSTRAINT chk_quote_versions_project_target
    CHECK (num_nonnulls(project_id, project_request_id) = 1);

CREATE INDEX idx_quote_versions_project_request_id
  ON public.quote_versions (project_request_id);

COMMIT;
