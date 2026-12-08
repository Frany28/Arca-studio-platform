-- C.I./RIF del formulario "Crear cuenta": se guarda en el registro pendiente y, al completar el
-- registro, se copia a clients.document_number (columna existente). Aditiva: columna NULL sin valor por
-- defecto; los registros pendientes anteriores quedan sin documento. No modifica filas ni triggers.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.user_registrations ADD COLUMN document_number VARCHAR(30);

-- Formato normalizado `<prefijo>-<valor>`: V, E, J y G con dígitos; P (pasaporte) alfanumérico.
-- El valor 6-10 dígitos / 5-20 caracteres lo valida la aplicación; aquí solo se garantiza la forma.
ALTER TABLE public.user_registrations
  ADD CONSTRAINT chk_user_registrations_document_number
  CHECK (document_number IS NULL OR document_number ~ '^[VEJGP]-[A-Z0-9]{5,20}$');

COMMIT;
