-- Alcance y entregables en el catálogo de servicios y límite de descripción breve (500 caracteres).
-- Aditiva: columna NULL sin valor por defecto en services y service_versions para preservar filas
-- existentes y el historial inmutable (service_versions_immutable). Los CHECK nuevos en services
-- usan NOT VALID para no fallar ante registros históricos previos y aplicar a toda escritura nueva.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.services ADD COLUMN scope_and_deliverables TEXT;
ALTER TABLE public.service_versions ADD COLUMN scope_and_deliverables TEXT;

ALTER TABLE public.services
  ADD CONSTRAINT chk_services_description
  CHECK (description IS NULL OR (btrim(description) <> '' AND char_length(description) <= 500)) NOT VALID;

ALTER TABLE public.services
  ADD CONSTRAINT chk_services_scope_and_deliverables
  CHECK (scope_and_deliverables IS NULL OR (btrim(scope_and_deliverables) <> '' AND char_length(scope_and_deliverables) <= 2000));

ALTER TABLE public.service_versions
  ADD CONSTRAINT chk_service_versions_scope_and_deliverables
  CHECK (scope_and_deliverables IS NULL OR (btrim(scope_and_deliverables) <> '' AND char_length(scope_and_deliverables) <= 2000));

COMMIT;
