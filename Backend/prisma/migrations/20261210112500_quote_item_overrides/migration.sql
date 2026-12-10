-- Sobrescrituras opcionales por concepto de cotización: permiten editar nombre, descripción,
-- alcance y entregables, y unidad de medida únicamente dentro de una cotización sin alterar
-- el servicio original en `public.services` ni su `service_versions`.
-- Todos los campos son NULL por defecto (conserva compatibilidad con cotizaciones existentes).

ALTER TABLE public.quote_items
  ADD COLUMN custom_name VARCHAR(150),
  ADD COLUMN custom_description TEXT,
  ADD COLUMN custom_scope_and_deliverables TEXT,
  ADD COLUMN custom_unit_label VARCHAR(120),
  ADD COLUMN custom_unit_allows_decimals BOOLEAN;

ALTER TABLE public.quote_items
  ADD CONSTRAINT chk_quote_items_custom_name
    CHECK (custom_name IS NULL OR (char_length(btrim(custom_name)) >= 2 AND char_length(custom_name) <= 150)),
  ADD CONSTRAINT chk_quote_items_custom_description
    CHECK (custom_description IS NULL OR char_length(custom_description) <= 500),
  ADD CONSTRAINT chk_quote_items_custom_scope
    CHECK (custom_scope_and_deliverables IS NULL OR char_length(custom_scope_and_deliverables) <= 2000),
  ADD CONSTRAINT chk_quote_items_custom_unit_label
    CHECK (custom_unit_label IS NULL OR (char_length(btrim(custom_unit_label)) >= 1 AND char_length(custom_unit_label) <= 120));
