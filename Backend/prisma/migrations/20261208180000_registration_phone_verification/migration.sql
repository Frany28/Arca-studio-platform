-- Soporte de verificación telefónica (WhatsApp) en user_registrations: canal elegido, hash del
-- código de 6 dígitos, vencimiento, contador de intentos y fecha de verificación. Aditiva: todas
-- las columnas tienen DEFAULT o admiten NULL; los registros pendientes previos quedan en canal email.
BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.user_registrations
  ADD COLUMN verification_channel VARCHAR(20) NOT NULL DEFAULT 'email',
  ADD COLUMN phone_code_hash VARCHAR(64),
  ADD COLUMN phone_code_expires_at TIMESTAMPTZ(6),
  ADD COLUMN phone_code_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN phone_verified_at TIMESTAMPTZ(6);

ALTER TABLE public.user_registrations
  ADD CONSTRAINT chk_user_registrations_verification_channel
  CHECK (verification_channel IN ('email', 'whatsapp'));

ALTER TABLE public.user_registrations
  ADD CONSTRAINT chk_user_registrations_phone_code_attempts
  CHECK (phone_code_attempts >= 0);

COMMIT;
