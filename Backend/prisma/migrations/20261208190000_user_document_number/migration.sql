-- C.I./RIF en usuarios del sistema (clientes, arquitectos y administradores). Aditiva: columna NULL
-- sin valor por defecto; los usuarios previos quedan sin documento y los clientes ya existentes
-- conservan clients.document_number. Fija lock_timeout y statement_timeout en su transacción.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.users ADD COLUMN document_number VARCHAR(30);

ALTER TABLE public.users
  ADD CONSTRAINT chk_users_document_number
  CHECK (document_number IS NULL OR document_number ~ '^[VEJGP]-[A-Z0-9]{5,20}$');

CREATE INDEX idx_users_document_number
  ON public.users (document_number)
  WHERE document_number IS NOT NULL AND deleted_at IS NULL;

COMMIT;
