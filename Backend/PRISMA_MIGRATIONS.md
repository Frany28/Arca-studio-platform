# Migraciones de base de datos con Prisma

El backend usa **Prisma Migrate 7.8** para registrar y desplegar cambios de PostgreSQL. Las consultas de la aplicación siguen usando `pg`; Prisma Client no reemplaza los repositorios actuales.

## Estado inicial

Para el estado finalizado canónico `finished`, consultar [auditoría, compatibilidad y procedimiento](../docs/PROJECT_FINISHED_STATUS.md). La migración `20261013000000_project_finished_status` renombra el enum y normaliza los códigos del historial en una transacción, sin recrear datos ni modificar fechas. Su aplicación remota requiere revisión y autorización explícita.

La conexión local de Prisma se corrigió para una red IPv4 utilizando el pooler de sesión existente en puerto 5432, sin cambiar el proveedor ni la configuración runtime. Ver [diagnóstico de conexión y estado de migraciones](../docs/POSTGRES_CONNECTION_DIAGNOSIS.md). El endpoint directo IPv6 original se conserva para entornos compatibles; un exit code 1 de `verify:db` puede indicar migraciones pendientes aunque la conexión funcione.

La base ya existía antes de incorporar Prisma. La migración `20260713000000_baseline` representa su estructura completa al 13 de julio de 2026, incluidos:

- 21 tablas y sus relaciones;
- índices de proyectos, comentarios y archivos;
- restricciones `CHECK` y claves diferibles;
- índices por expresiones, incluida la unicidad de puntos 3D;
- activación de Row Level Security.

El baseline está registrado como aplicado en la base de pruebas. No debe ejecutarse manualmente sobre esa base. En una base vacía, `prisma migrate deploy` sí lo utiliza para construir toda la estructura.

## Tablas del módulo de soporte (`20261014120000_support_tables`)

Hasta esta migración, `supportRepository.ensureSupportTables` ejecutaba `CREATE TABLE IF NOT EXISTS` para `support_requests` y `support_request_files` en la primera solicitud de soporte. El esquema cambiaba en runtime y el rol de la aplicación necesitaba permisos de DDL (hallazgo D-4 de la auditoría). Ahora ambas tablas se declaran en `schema.prisma` y en la migración, y el repositorio no ejecuta DDL. `tests/supportSchemaManagement.test.js` impide que vuelva a aparecer DDL en `src/`.

La migración reproduce exactamente la definición anterior: columnas, tipos, valores por defecto, claves primarias y la clave foránea `support_request_files_support_request_id_fkey` con `ON DELETE CASCADE`. `user_id` y `uploaded_by` siguen sin clave foránea. Además activa RLS, como el resto de tablas.

Usa `CREATE TABLE IF NOT EXISTS`: si un backend anterior ya creó las tablas en algún entorno, la migración las adopta sin recrearlas ni modificar sus datos. Antes comprueba que columnas, tipos, nulabilidad, claves primarias y clave foránea coinciden; ante cualquier diferencia aborta sin cambios. Al revisarlo el 14 de octubre de 2026, las tablas no existían en la base configurada para desarrollo y staging, y todas las migraciones anteriores estaban aplicadas.

Orden seguro de despliegue:

```text
1. pnpm db:migrate:status       → confirmar que solo 20261014120000_support_tables está pendiente
2. pnpm db:migrate:deploy       → crea las tablas (o adopta las existentes)
3. pnpm db:migrate:status       → confirmar que no quedan migraciones pendientes
4. publicar el backend nuevo
5. probar POST /api/support/requests con la cuenta demo
```

Si se publica el backend antes de aplicar la migración, solo fallan los endpoints de soporte, con HTTP 500 y código `42P01` (tabla inexistente); el resto del sistema no se ve afectado. Para resolverlo, aplicar la migración. El backend anterior sigue funcionando con la migración aplicada, porque su `CREATE TABLE IF NOT EXISTS` no hace nada sobre tablas existentes.

## Privilegios de los roles de la API (`20261014130000_revoke_api_role_table_privileges`)

Revoca `TRUNCATE`, `TRIGGER`, `REFERENCES` y `MAINTAIN` a `anon`, `authenticated` y `service_role` sobre las tablas de ARCA en `public` (hallazgo D-2). Debe aplicarse después de `20261014120000_support_tables`. Si D-4 no está aplicada, D-2 aborta sin cambios. El inventario, la compatibilidad con Supabase, el despliegue y la reversión están en [docs/DB_PRIVILEGES.md](../docs/DB_PRIVILEGES.md).

## Rate limiting compartido (`20261014140000_rate_limit_buckets`)

Crea `rate_limit_buckets` para los contadores compartidos entre instancias (hallazgo B-2). La tabla es nueva y vacía, con RLS y el `REVOKE` de D-2, este último solo si existen los roles de Supabase. Debe aplicarse **antes** de publicar el backend que la usa, porque sin ella los endpoints de autenticación responden 503. El historial completo de migraciones se comprobó sobre un PostgreSQL 18 aislado y vacío. Diseño, despliegue y reversión en [docs/RATE_LIMITING.md](../docs/RATE_LIMITING.md).

## Catálogo de servicios (`20261019120000_service_catalog`)

**Aplicada en Supabase de desarrollo/staging el 19/10/2026 (23:56 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa. Respaldo previo verificado y restaurado localmente: `Backend/.local-backups/service-catalog-20261019-235029Z/` (SHA-256 `819cc2f8…`). Después de aplicarla: `Database schema is up to date` (27/27), checksum `72ac8f21…` registrado, tablas vacías con RLS y sin privilegios de los roles de la API, y los datos existentes idénticos (huella por tabla antes/después).

Crea, sin modificar tablas ni datos existentes, el enum `service_kind` (`individual`, `turnkey`) y tres tablas vacías con RLS y el `REVOKE` de D-2:

- `measurement_units`: unidades configurables (código `snake_case` único, nombre, símbolo, `allows_decimals`, `is_active`, `sort_order`). Se desactivan; no se eliminan mientras estén referenciadas.
- `services`: código único en mayúsculas, nombre, descripción, tipo, unidad, `reference_rate NUMERIC(14,2) >= 0` (misma escala que `QUOTE_DECIMAL_FORMATS`), `currency_code = 'USD'`, estado, orden y autoría. Las modalidades llave en mano usan `kind = 'turnkey'` con unidad m². Sin eliminación física.
- `service_versions`: copia completa del servicio y de su unidad en cada versión, con `version_number` único por servicio, `changed_by`, `change_note` e `is_current`. El índice único parcial `uq_service_versions_current` impide dos versiones vigentes y el trigger `service_versions_immutable` impide modificar o borrar versiones; solo permite pasar `is_current` de `true` a `false`. Las cotizaciones futuras referenciarán `service_versions.id` además de copiar los importes aplicados.

Todas las claves foráneas usan `ON DELETE RESTRICT` (PostgreSQL responde `23001`). `created_by`, `updated_by` y `changed_by` admiten `NULL` para cargas del sistema. No carga servicios: los 19 registros del tabulador 3.2 irán en una migración de datos independiente. `tests/serviceCatalogMigration.test.js` comprueba en `pnpm verify` la consistencia con `schema.prisma`, las restricciones y que la migración no sea destructiva. `tests/serviceCatalog.integration.test.js` aplica el historial completo en una base local desechable (`ARCA_SERVICE_CATALOG_DB_TESTS=1`, `ARCA_SERVICE_CATALOG_TEST_DATABASE_URL` en localhost y, opcionalmente, `ARCA_SERVICE_CATALOG_TEST_CREATE_ROLES=1`).

Orden seguro de despliegue (requiere autorización explícita):

```text
1. backup de PostgreSQL
2. pnpm db:migrate:status       → confirmar que solo 20261019120000_service_catalog está pendiente
3. pnpm db:migrate:deploy       → crea el enum, las tablas, índices y el trigger
4. pnpm db:migrate:status       → confirmar que no quedan migraciones pendientes
```

Ningún backend publicado usa todavía estas tablas, por lo que el orden respecto al despliegue del backend es indiferente. Reversión mientras estén vacías: `DROP TABLE public.service_versions, public.services, public.measurement_units; DROP FUNCTION public.prevent_service_version_mutation(); DROP TYPE public.service_kind;` y eliminar la fila de `_prisma_migrations`, solo con autorización.

## Unidades de medida y denominaciones (`20261020090000_measurement_unit_denominations`)

**Aplicada en Supabase de desarrollo/staging el 20/10/2026 (02:09 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa, desde el commit `80f9899` (SHA del SQL `bb370d32…`). Respaldo previo verificado y restaurado localmente, fuera del repositorio y de OneDrive: `C:\Users\nuvis\ARCA_PRIVATE_BACKUPS\b2-20261020-020757Z\` (SHA-256 `19db355f…`). Después: `Database schema is up to date` (28/28), objetos, RLS y privilegios verificados, tablas nuevas vacías y datos existentes idénticos. Aditiva, sobre tablas vacías al prepararla (comprobado en solo lectura):

- `measurement_units`: `CHECK` de formato de la abreviatura (sin espacios exteriores, ≤10) e índices únicos de abreviatura y nombre equivalentes, `lower(normalize(…, NFKC) COLLATE pg_c_utf8)`. `pg_c_utf8` existe en PostgreSQL 17+ (verificado en Supabase 17.6) y evita depender del locale de la base.
- Tabla nueva `measurement_unit_denominations` con RLS, `REVOKE` de D-2, índice único por base y texto equivalente, `UNIQUE (id, measurement_unit_id)` y el trigger `measurement_unit_denominations_unit_immutable` (función sin `EXECUTE` para `PUBLIC`).
- `services.unit_denomination_id` opcional con FK compuesta `(unit_denomination_id, measurement_unit_id)` `RESTRICT`; `service_versions.unit_denomination_id` y `unit_denomination` (ambas NULL o ambas informadas).
- La carga inicial de las unidades base está aparte, en `prisma/seeds/measurement_units.sql` (48 unidades aprobadas, idempotente por código), **pendiente de autorización y NO cargada en Supabase**; se recomienda convertirla en una migración de datos al aplicarla. Validada en PostgreSQL 18 desechable (doble ejecución sin cambios y sin sobrescribir cambios administrativos). Si una base ya tenía la carga anterior de 11 unidades, esas conservan su `sort_order` antiguo (1–11) y conviene reordenarlas con autorización; en Supabase la tabla estaba vacía.
- Pruebas: `tests/measurementUnitDenominationsMigration.test.js` (estática, en `pnpm verify`; `tests/helpers/migrationSchema.js` acumula columnas de todo el historial) y `tests/measurementUnits.integration.test.js` (aislada, con las mismas variables que el catálogo).

Orden seguro de aplicación (requiere autorización): respaldo verificado → `pnpm db:migrate:status` (solo esta pendiente) → `pnpm db:migrate:deploy` → `pnpm db:migrate:status` → comprobaciones de catálogo (tabla, RLS, privilegios, índices, FK compuesta, trigger) → publicar el backend que la usa. El backend publicado actual no se ve afectado (columnas opcionales). Reversión mientras estén vacías: eliminar FK, índices y columnas nuevas de `services`/`service_versions`, la tabla, la función y las restricciones/índices nuevos de `measurement_units`, y la fila de `_prisma_migrations`, solo con autorización.

## Catálogo de unidades base (`20261020130000_measurement_units_catalog_data`)

Migración **solo de datos**: inserta las 48 unidades base aprobadas (bloque idéntico a `prisma/seeds/measurement_units.sql`, exigido por `tests/measurementUnitSeed.test.js`), idempotente por código.

**Aplicada en Supabase de desarrollo/staging el 20/10/2026 (02:40 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (checksum `765989e9…`). Respaldo previo verificado y restaurado localmente, con ensayo de la migración sobre la copia real: `C:\Users\nuvis\ARCA_PRIVATE_BACKUPS\units-20261020-023939Z\` (SHA-256 `d7451416…`). Después: `Database schema is up to date` (29/29); 48 unidades activas que coinciden campo por campo con el catálogo; sin duplicados por `NFKC`/`pg_c_utf8`; orden correcto; sin denominaciones ni servicios; las otras 35 tablas idénticas. **Se aplicó desde el árbol local antes de su commit**: hasta publicarla en `origin/main`, un `migrate status` desde otra copia mostrará una migración aplicada que falta en su carpeta.

## Código público de denominaciones (`20261020150000_measurement_unit_denomination_public_code`)

**Aplicada en Supabase de desarrollo/staging** (registrada como terminada en `_prisma_migrations`; comprobado el 27/10/2026). Añade `public_code VARCHAR(24) GENERATED ALWAYS AS ('UNID-' || lpad(id::text, greatest(3, length(id::text)), '0')) STORED NOT NULL` y `uq_measurement_unit_denominations_public_code`. Sin funciones, triggers ni datos. Añadir la columna recalcula la tabla (reescritura con bloqueo exclusivo breve); en Supabase estaba vacía y su secuencia sin usar al prepararla (comprobado en solo lectura), por lo que la primera denominación será `UNID-001`. Pruebas: `tests/measurementUnitPublicCodeMigration.test.js` (estática) y `tests/measurementUnitPublicCode.integration.test.js` (aislada, incluye tabla vacía y registros preexistentes).

Orden seguro: respaldo verificado → `pnpm db:migrate:status` (solo esta pendiente) → `pnpm db:migrate:deploy` → verificar columna generada, restricción única y datos intactos → publicar el backend que devuelve `publicCode`. El backend publicado anterior no se ve afectado (no lee la columna); el nuevo backend necesita la columna, por lo que la migración debe aplicarse **antes** de publicarlo. Reversión mientras no se use: `ALTER TABLE public.measurement_unit_denominations DROP COLUMN public_code;` y borrar su fila de `_prisma_migrations`, solo con autorización.

## Cotizaciones (`20261026120000_quotes`)

**Aplicada en Supabase de desarrollo/staging el 27/10/2026 (03:00 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa, junto con `20261021120000_measurement_unit_denomination_base_change` (las dos únicas pendientes). Respaldo previo completo (`pg_dump` 18, formato custom, legible con `pg_restore --list`, datos de las 36 tablas de `public`): `C:Users
uvisARCA_PRIVATE_BACKUPSmigrations-20261027-025804Z` (SHA-256 `5d9b724f…`). No se ensayó la restauración en un PostgreSQL local (sin credenciales locales). `prisma/checks/20261026120000_quotes/postcheck.sql`: todas las comprobaciones `ok_*` en `true` (29 restricciones, 7 índices, 2 triggers, RLS, D-2, tablas vacías) y huella de las 35 tablas existentes idéntica antes y después. `Database schema is up to date` (32/32). Debe estar aplicada **antes** de publicar el backend que la usa: sin ella fallan `/api/admin/quotes` y las lecturas de servicios (`kindLocked`).

Añade `UNIQUE (id, service_id)` en `service_versions` (`uq_service_versions_id_service`, para la FK compuesta) y crea tres tablas vacías con RLS y el `REVOKE` de D-2: `quotes` (identidad, código único, autoría), `quote_versions` (instantáneas de cliente y proyecto, notas, total y una sola vigente por `uq_quote_versions_current`) y `quote_items` (`line_number`, versión del servicio, cantidad, tarifa y subtotal con `CHECK` de redondeo). Los triggers `prevent_quote_version_mutation` y `prevent_quote_item_mutation` (`search_path` vacío, sin `EXECUTE` para PUBLIC) impiden modificar el historial. Todas las FK usan `ON DELETE RESTRICT`. `tests/quoteMigration.test.js` comprueba la consistencia con `schema.prisma` en `pnpm verify`; `tests/quotes.integration.test.js` usa la misma base local desechable que el catálogo (`ARCA_SERVICE_CATALOG_DB_TESTS=1`, `ARCA_SERVICE_CATALOG_TEST_DATABASE_URL`) y no se ejecutó en esta máquina (sin credenciales del PostgreSQL local).

Reversión mientras estén vacías (solo con autorización): `DROP TABLE public.quote_items, public.quote_versions, public.quotes;`, `DROP FUNCTION public.prevent_quote_item_mutation(), public.prevent_quote_version_mutation();`, `ALTER TABLE public.service_versions DROP CONSTRAINT uq_service_versions_id_service;` y eliminar la fila de `_prisma_migrations`.

## Unidades de medida del servicio (`20261027120000_service_unit_options`)

**Aplicada en Supabase de desarrollo/staging el 29/10/2026 (~02:35 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (solo esta migración; sin carga de catálogo). Respaldo previo `C:\Users\nuvis\ARCA_PRIVATE_BACKUPS\unit-options-migration-20261029-023144Z\arca.dump` (SHA-256 `253e9298…fcfdba`), restaurado con éxito en un PostgreSQL local con conteos idénticos (39 tablas, 338 filas); ensayo de la migración sobre esa copia sin errores. Postcheck (`postcheck.txt` en la misma carpeta): tablas con RLS, sin privilegios para los roles de la API, restricciones y triggers presentes, funciones sin EXECUTE público, conteos y secuencias SERV/UNID sin cambios, `Database schema is up to date` (33/33). Backend publicado en Vercel: `ea3c61b6`. Crea `service_unit_options` (1–10 unidades vigentes por servicio, tarifa NULL = pendiente, `presentation_label` opcional) y `service_version_unit_options` (copia inmutable por versión), ambas con RLS y el `REVOKE` de D-2; rellena la posición 1 de cada servicio y versión existentes con su unidad y tarifa actuales; añade `quote_items.service_version_unit_option_id` NOT NULL (rellenada con la unidad principal de la versión cotizada, desactivando `quote_items_immutable` solo dentro de la transacción de la migración) con FK compuesta a la misma versión; crea los triggers de sincronización (`services_sync_primary_unit_option`), de copia por versión (`service_versions_snapshot_unit_options`), de inmutabilidad y de coherencia diferida, y amplía `prevent_denomination_unit_change` a las tablas nuevas. Funciones con `search_path` vacío y sin `EXECUTE` para PUBLIC. Pruebas: `tests/serviceUnitOptionsMigration.test.js` (estática, en `pnpm verify`) y `tests/serviceUnitOptions.integration.test.js` (aislada; incluye migrar servicios, versiones y cotizaciones previas).

Orden seguro: respaldo verificado → `pnpm db:migrate:status` (solo esta pendiente) → `pnpm db:migrate:deploy` → verificar que cada servicio y versión tiene su posición 1 y que ninguna línea de cotización queda sin unidad → publicar el backend y el frontend que usan `unitOptions`. El backend anterior sigue funcionando tras la migración (los triggers mantienen la posición 1 y la copia por versión), salvo al **crear cotizaciones**, porque no rellena la columna nueva; por eso conviene publicar el backend nuevo inmediatamente después. El backend nuevo necesita la migración. No crear servicios en Supabase antes de cargar el catálogo oficial: consumirían `SERV-001`.

Reversión (solo con autorización y antes de que existan alternativas o cotizaciones con ellas): `ALTER TABLE public.quote_items DROP COLUMN service_version_unit_option_id;`, `DROP TABLE public.service_version_unit_options, public.service_unit_options;`, borrar las funciones y triggers nuevos, restaurar la versión anterior de `prevent_denomination_unit_change` y eliminar la fila de `_prisma_migrations`.

## Proyectos draft e idempotencia de cotizaciones (`20261102120000`–`20261102122000`)

**Pendientes de aplicar; requieren autorización expresa.** No se ejecutaron contra Supabase. Diseño en `ARCHITECTURE.md` («Proyectos draft desde cotizaciones»).

- `20261102120000_project_draft_status`: `ALTER TYPE public.project_status ADD VALUE 'draft' BEFORE 'pending'`. Va sola: PostgreSQL no permite usar el valor en la transacción que lo crea.
- `20261102121000_project_draft_requirements`: `DROP NOT NULL` en `projects.start_date`, `project_type`, `location` y `has_plans` (conserva `DEFAULT false`), con `chk_projects_draft_requirements` y `chk_projects_draft_without_end_date` (solo un draft, o un archivado desde draft, puede omitir esos datos o la fecha de entrega) y `chk_project_stages_status_not_draft` / `chk_project_milestones_status_not_draft`. Restricciones `NOT VALID` y después `VALIDATE`.
- `20261102122000_quote_submission_id`: `quotes.submission_id UUID` y `submission_fingerprint CHAR(64)` nulas (sin relleno), `chk_quotes_submission` e índice único parcial `uq_quotes_created_by_submission (created_by, submission_id)`.

Ninguna modifica filas, triggers ni secuencias. Ensayadas el 2/11/2026 sobre un PostgreSQL 18 local desechable con `psql` (historial completo hasta antes de estas migraciones, proyectos, una etapa y una cotización existentes): preflight correcto, las tres aplicadas, restricciones validadas y huella de `projects`, `quotes`, `project_stages` y `project_milestones` idéntica antes y después.

Orden seguro: respaldo verificado → `psql "$DIRECT_URL" -X -f prisma/checks/20261102121000_project_draft_requirements/preflight.sql` (todo `ok_*` verdadero; guardar la huella fuera del repositorio) → `pnpm db:migrate:status` (solo estas tres pendientes) → `pnpm db:migrate:deploy` → postcheck (misma huella) → publicar backend y frontend juntos. El backend anterior funciona con las migraciones aplicadas (no crea drafts ni usa las columnas nuevas). El backend nuevo necesita las tres: sin ellas, el alta de cotizaciones falla al buscar `submission_id`, y el frontend nuevo envía `submissionId`, que el backend anterior rechaza (400).

Reversión (solo con autorización y mientras no existan drafts ni altas con `submission_id`): `DROP INDEX public.uq_quotes_created_by_submission; ALTER TABLE public.quotes DROP CONSTRAINT chk_quotes_submission, DROP COLUMN submission_fingerprint, DROP COLUMN submission_id;`, eliminar las cuatro restricciones `chk_*draft*` y volver a `SET NOT NULL` las cuatro columnas de `projects`. PostgreSQL no permite quitar un valor de un enum: `draft` permanece sin uso. Eliminar las filas de `_prisma_migrations`.

## Configuración de borradores, Fase 1.1 y alternativa B

Se conserva íntegra `20261113120000_project_draft_configuration`. Su SHA-256 es `7e5aa94035425b39ea49d325c0c9eba050b44c3c3b8c53ecaeb06eeea2475635`. La consulta autorizada de staging encontró 45 migraciones locales y esta única pendiente. La inspección local carece de un inventario completo de otras bases compartidas, por lo que se eligió preservar su historial.

La Fase 1.1 añade validación de fechas y traducción de errores en la aplicación, y comprobaciones en `prisma/checks/20261113120000_project_draft_configuration/`. Las restricciones de la migración original se crean validadas. Los fallos corregidos procedían de validación y serialización de la aplicación y se resuelven en esas capas. Por ello esta fase requiere **cero migraciones correctivas posteriores**. Una migración posterior tampoco reduciría los bloqueos de la primera ejecución del archivo original.

### Bloqueos de la migración original

El archivo abre una transacción explícita y mantiene sus bloqueos hasta `COMMIT`. Los `ADD COLUMN`, `ADD CHECK` y `DROP CONSTRAINT` sobre `projects`, `project_requests` y `files` requieren `ACCESS EXCLUSIVE`, que entra en conflicto incluso con lecturas. Las comprobaciones de restricciones pueden recorrer filas existentes. Las claves foráneas también afectan a tablas referenciadas, incluidos `users` y `projects`. El índice de `files` se crea mediante `CREATE INDEX` ordinario dentro de esa misma transacción. Aunque las columnas se añaden sin relleno de filas y las tablas nuevas están vacías, el tiempo de escaneo y la espera por transacciones abiertas deben medirse en una copia restaurada. Una solicitud DDL en espera también puede hacer crecer la cola de consultas detrás de ella. Referencias oficiales de [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) y [CREATE INDEX](https://www.postgresql.org/docs/18/sql-createindex.html).

`preflight.sql` lee el tamaño de las tres tablas y cuenta las transacciones abiertas de otras sesiones. Esto describe un instante y requiere visibilidad suficiente de las sesiones. La ventana de mantenimiento debe impedir nuevas operaciones hasta terminar el postcheck. Las huellas cubren todas las columnas anteriores de `projects`, `project_requests`, `files` y `file_versions`, incluidas filas retiradas. Se excluyen únicamente las columnas añadidas por esta migración. Ambos scripts normalizan zona horaria y DateStyle localmente para comparar huellas de forma reproducible. Las huellas requieren leer esas tablas y tienen un límite de 30 s. Si lo exceden, se detiene el procedimiento para revisar volumen y ventana de ejecución.

### Procedimiento futuro sujeto a autorización de aplicación

Este procedimiento se documenta para una ejecución posterior. La Fase 1.1 únicamente lo ensaya en PostgreSQL local desechable.

1. Confirmar el destino, identidad de la base, versión de PostgreSQL, permisos y SHA-256 del archivo. Revisar el historial completo con `pnpm db:migrate:status`. Debe mostrar exclusivamente esta migración pendiente y ningún historial divergente o intento fallido. Si ya figura aplicada con el checksum esperado, revisar el estado existente y omitir su reaplicación. Si el checksum difiere, detenerse y diagnosticar el historial.
2. Preparar una ventana aprobada y pausar procesos que lean o escriban las tablas afectadas, incluidos backend, tareas y cargas en curso. Drenar las transacciones abiertas. Evitar despliegues paralelos y otros ejecutores de migraciones durante toda la operación.
3. Obtener un respaldo completo en ubicación privada, calcular su hash y comprobar su lectura con `pg_restore --list`. Restaurarlo en una base temporal aislada y ensayar la misma migración original con datos representativos. Comparar las huellas y medir duración y bloqueos. Acordar los límites de tiempo a partir de ese ensayo y del tamaño real. Un respaldo sin restauración ensayada impide continuar.
4. Ejecutar `psql -X -f prisma/checks/20261113120000_project_draft_configuration/preflight.sql` mediante configuración privada de conexión del cliente. Guardar la salida fuera del repositorio. Exigir todos los indicadores `ok_*` verdaderos, ausencia de transacciones abiertas de otras sesiones y condiciones de datos cumplidas. Un código de salida 0 de psql requiere además revisar esos indicadores. Mantener las escrituras pausadas para que las huellas sean comparables.
5. Configurar **solo para la conexión del ejecutor** `lock_timeout=3s`, `statement_timeout=60s` y, con PostgreSQL 17+, `transaction_timeout=90s` como límites iniciales que deben ajustarse al ensayo aprobado. `lock_timeout` limita cada adquisición de bloqueo, `statement_timeout` cada sentencia y `transaction_timeout` la transacción completa. Verificar los valores efectivos en el destino aislado antes de su futura aplicación. Prisma utiliza `DIRECT_URL` con precedencia sobre `DATABASE_URL`; pasar los parámetros codificados dentro de `options` de esa URL temporal y conservar la configuración TLS existente. El wrapper transmite la URL al CLI. `PGOPTIONS` por sí solo requiere comprobar soporte en el conector. Mantener las credenciales en memoria del proceso o configuración privada y evitar imprimirlas o guardarlas en logs. Los scripts de lectura usan sus propios límites locales. [Parámetros de sesión PostgreSQL](https://www.postgresql.org/docs/18/runtime-config-client.html).
6. Tras repetir el estado y confirmar la misma única pendiente, ejecutar una vez `pnpm db:migrate:deploy` en la ventana autorizada. Vigilar esperas y duración desde una sesión administrativa con acceso a `pg_stat_activity` y `pg_locks`. La fila de historial, el bloqueo consultivo del CLI y los permisos también pueden impedir el inicio. Ante timeout, error, crecimiento de la cola o bloqueo fuera del presupuesto, detener el procedimiento y mantener el backend en mantenimiento hasta determinar el estado real.
7. Si falla el SQL, la transacción explícita debe revertir el DDL completo. Prisma puede conservar un intento fallido en `_prisma_migrations`. Revisar columnas, restricciones, huellas y conexiones antes de cualquier reintento. Una reparación de historial exige una decisión explícita tras el diagnóstico. Evitar marcar aplicada o revertida una migración para eludir una discrepancia sin comprobar su efecto real. La finalización forzada de sesiones también requiere una decisión operativa explícita.
8. Tras el éxito, ejecutar inmediatamente `postcheck.sql` con psql y la misma configuración privada de lectura. Exigir todas las columnas, restricciones validadas, índices válidos, RLS, revocaciones a PUBLIC y roles API, tablas nuevas vacías, columnas nuevas nulas, historial terminado con checksum exacto y las cuatro huellas idénticas al preflight. Ejecutar `pnpm db:migrate:status` y confirmar ausencia de pendientes. Cualquier diferencia impide reabrir el servicio y requiere diagnóstico con el respaldo disponible.
9. Publicar posteriormente el backend compatible y comprobar su salud y los permisos antes de reabrir el tráfico, siguiendo la autorización de despliegue correspondiente. El backend que consulta las columnas nuevas necesita primero la migración aplicada. La publicación del frontend de configuración queda sujeta al cierre de su fase y a su autorización específica.

En una base con tráfico, el postcheck de tablas vacías y valores nuevos nulos corresponde al instante posterior a migrar y anterior a habilitar la funcionalidad. Los usos posteriores crean datos válidos que incumplirían esas comprobaciones de instalación. El preflight está destinado a bases anteriores a esta migración.

### Resultado del ensayo local de Fase 1.1

Validación realizada en PostgreSQL 18.6, en un clúster nuevo llamado `arca_phase11_disposable`, enlazado exclusivamente a `127.0.0.1` y con directorio temporal propio. Cada suite creó y eliminó su propia base. Se utilizaron datos sintéticos y adaptadores simulados de correo y almacenamiento en el ciclo HTTP. Las comprobaciones de esta fase se ejecutaron exclusivamente en ese entorno.

| Comprobación | Resultado final |
| --- | --- |
| Referencia previa, configuración y migraciones draft | 10 aprobadas, 0 fallos |
| Seis suites relacionadas, con PostgreSQL habilitado | 51 aprobadas, 0 fallos, 0 omisiones |
| De esas 51, unidad de configuración / estáticas de migración | 9 / 2 aprobadas |
| De esas 51, migración con datos / ciclo HTTP / drafts de cotización / clientes desde cotización | 1 / 14 / 11 / 14 aprobadas |
| `pnpm verify`, backend | 760 aprobadas, 174 integraciones optativas omitidas, 0 fallos |
| `pnpm verify`, frontend | 529 aprobadas, 0 fallos, 0 omisiones |
| Lint JSDoc/backend, lint frontend, Prisma Validate y build | Correctos |
| CLI real Prisma sobre base vacía, historial de 45 migraciones | Correcto, estado actualizado |
| psql real, preflight y postcheck | Todos los indicadores verdaderos y cuatro huellas idénticas |
| Rollback ante `lock_timeout` durante el segundo ALTER de la migración | Correcto, esquema y huellas originales preservados |
| Integridad de Fase 2 y migración original | Siete archivos pendientes y migración idénticos por SHA-256 |
| `git diff --check` | Correcto |

Las 174 omisiones del comando general corresponden a guardas de integraciones optativas. Las 40 pruebas PostgreSQL de las seis suites relacionadas se ejecutaron por separado, incluidas en el total de 51. Las demás integraciones optativas permanecieron desactivadas. La suite de navegador queda fuera de esta comprobación del backend y de SQL. Los archivos visuales de la Fase 2 se preservaron y sus pruebas habituales se ejecutaron dentro de verify.

El ensayo de CLI aplicó primero las 44 migraciones previas desde una copia temporal de los archivos, ejecutó preflight con psql, incorporó el archivo original intacto y lo aplicó con Prisma, y ejecutó postcheck y status. La aplicación exclusiva de la migración objetivo tardó 1414 ms, incluyendo el arranque de Prisma, sobre tablas vacías. Esta medición exige un ensayo adicional con volumen y versión representativos del destino antes de dimensionar una ventana compartida. Los checks finales ampliados de columnas y visibilidad también pasaron en la integración de migración.

Las primeras ejecuciones detectaron un fixture de proyecto sin el `public_slug` obligatorio y una URL de ensayo con espacios codificados como `+`, que libpq interpreta literalmente. Se completó el fixture y se codificaron los espacios como `%20`. Todas las ejecuciones finales pasaron. El sandbox exigió ejecutar las pruebas con procesos hijos fuera de su aislamiento por `spawn EPERM`. El alcance siguió siendo local.

Logs de pruebas en la carpeta temporal del usuario, `arca-phase11-integration-final.log` y `arca-phase11-verify-final.log`. Este documento continúa excluido de Git por la regla existente para Markdown privado. La arquitectura y el contrato API versionados describen las reglas públicas y las condiciones de aplicación. El consumidor frontend pendiente de Fase 2 deberá asociar los nuevos códigos de fecha con el paso Seguimiento.

### Aplicaci?n autorizada posterior al cierre de Fase 1.1

Aplicada en staging el 12/11/26, 11:54:19 p. m. (America/Caracas), tras la autorizaci?n expl?cita de commit y migraciones. Commit local `567c57a0`, con los 13 archivos aprobados. Se aplic? exclusivamente `20261113120000_project_draft_configuration`, con el archivo original y su checksum intactos. Prisma confirm? las 45 migraciones al d?a.

Respaldo completo del esquema public en `C:\Users\nuvis\ARCA_PRIVATE_BACKUPS\project-configuration-20261113T035043Z`, SHA-256 `fdce653be5230c6ad04ed2f7a2134fc63aeb1d05b50de546610b30d044ac9843`, creado desde una instant?nea de solo lectura y restaurado en un cl?ster temporal PostgreSQL 17.6. Las huellas de las 42 tablas restauradas coincidieron con la instant?nea. El ensayo de migraci?n y sus checks pasaron antes de la aplicaci?n remota. Los cuatro fingerprints del preflight/postcheck de staging fueron id?nticos y todas las comprobaciones resultaron verdaderas.

El backend permaneci? disponible durante la operaci?n. El preflight confirm? ausencia de transacciones abiertas de otras sesiones. Se verificaron nuevamente los datos afectados contra el respaldo y se aplicaron l?mites de conexi?n de 3 s para bloqueos, 60 s para sentencias y 90 s para la transacci?n. El comando remoto dur? 9947 ms, incluido el arranque del CLI.

Nueve checksums hist?ricos difer?an por finales de l?nea CRLF/LF y coincidieron al normalizar a LF. Se conservaron todos los archivos hist?ricos y el registro de migraciones. La primera restauraci?n local requiri? recrear el esquema public de la base vac?a y se repiti? correctamente en otra base ef?mera. Los siete archivos pendientes de Fase 2 contin?an fuera del commit. Las pruebas de navegador e integraciones optativas pendientes deber?n revisarse antes de integrar y desplegar la aplicaci?n.

## 20261114120000_approved_request_projects_to_draft (migración de datos, pendiente de aplicar)

Lleva a `draft` los proyectos que nacieron de una solicitud aprobada (`project_requests.status = 'converted'`, `converted_project_id`) y siguen exactamente en `pending`: el estado real tras aprobar. No toca `in_process`, `finished`, `cancelled` ni `archived`, ni proyectos sin solicitud. Conserva fechas, encargados, archivos y comentarios; registra `project_status_history` (`pending` → `draft`) y `audit_logs` (`project.approved_request_to_draft`) con el administrador que aprobó. Es idempotente. Efecto: clientes y arquitectos dejan de ver esos proyectos hasta finalizar su configuración.

Orden: respaldo verificado → `preflight.sql` (`prisma/checks/20261114120000_approved_request_projects_to_draft/`, solo lectura: lista exactamente los proyectos que cambiarán con sus archivos, comentarios y encargados; revisar antes de continuar) → `pnpm db:migrate:status` → `pnpm db:migrate:deploy` → `postcheck.sql` → publicar backend y frontend. **No se ha aplicado en staging ni producción**: requiere autorización expresa. Ensayo local: `tests/approvedRequestProjectsToDraftMigration.integration.test.js` (PostgreSQL desechable).

## 20261119120000_project_comment_version_points (Fase 1.2, B6; aprobada como parte de B6, pendiente de aplicar)

Sustituye `project_comments_panorama_point_unique_idx` por `project_comments_panorama_version_point_unique_idx`, que añade `coalesce(file_version_id, 0)`: los puntos de panorámica se numeran por versión comentada, para que el cliente no deduzca cuántos comentarios hay en versiones que no ve. No escribe filas; con versión NULL (todo lo existente) la unicidad es idéntica. Crea el índice nuevo antes de retirar el anterior. Checksum que registra Prisma: `41b9363e31d9a956260db403c0dce11d665267b1f4921cad1c9fd70d37c83c92` (LF, fijado en `.gitattributes`).

Orden: respaldo verificado → `preflight.sql` (`prisma/checks/20261119120000_project_comment_version_points/`, solo lectura) → `pnpm db:migrate:status` → `pnpm db:migrate:deploy` → `postcheck.sql`. Reversión: en una transacción, recrear `project_comments_panorama_point_unique_idx` con su definición anterior, retirar el índice nuevo y borrar la fila de `_prisma_migrations`; solo es posible mientras no existan puntos repetidos entre versiones (con la activación apagada no se crean). **No se ha aplicado en staging ni producción**: su aplicación en entornos compartidos requiere autorización expresa. Ensayo local (PostgreSQL 18 desechable, Prisma 7.8 desde una copia sin `.env`): preflight correcto, despliegue, postcheck correcto, checksum registrado igual al SHA-256 del archivo, duplicado con versión NULL rechazado, reversión, preflight de nuevo correcto, redespliegue y postcheck, filas conservadas. Prueba automatizada: `tests/projectCommentVersionPoints.integration.test.js` (`ARCA_COMMENT_VERSION_POINTS_DB_TESTS=1` y `ARCA_COMMENT_VERSION_POINTS_TEST_DATABASE_URL` local) sobre una base detenida antes de la migración con puntos existentes: preflight y postcheck, huella de `project_comments` idéntica antes y después, checksum, unicidad con versión NULL igual a la anterior, retirados y respuestas fuera del índice, numeración aislada por versión y reversión (bloqueada con 23505 mientras haya puntos repetidos entre versiones, completa sin ellos).

## 20261124120000_quote_version_restorations (restauración comercial de cotizaciones)

**Aplicada en Supabase de desarrollo/staging el 25/11/2026 (00:42 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (solo esta migración; ≈7 s con el arranque de la CLI). Conexión de Prisma por `DIRECT_URL` (Session pooler 5432) con `sslmode=require&sslcert=<CA>&sslaccept=strict`; `psql`/`pg_dump` 17.6 con `verify-full` y la CA «Supabase Root 2021 CA»; una CA ajena se rechazó en ambos. Destino confirmado por el historial (`20261026120000_quotes` terminada el 27/10 03:00 UTC). Respaldo previo de `public` (`pg_dump` 17.6, formato custom, 305 593 bytes, SHA-256 `ff55254ae3865eea5192a620eef61ababe7a1ad9a6e104e06e9b3eb443b1d202`) en `C:/Users/Franciely/ARCA_PRIVATE_BACKUPS/quote-restorations-20261125/`: `pg_restore --list` con 612 entradas (datos de 46 tablas), restaurado en PostgreSQL 17.10 desechable con recuentos (1070 filas) y huellas idénticos; la migración y el postcheck se ensayaron primero sobre esa copia. Preflight: 13/13 `ok_*`, 0 transacciones abiertas, huellas iguales al respaldo. Postcheck: 15/15 `ok_*`, huellas idénticas al preflight (12 cotizaciones, 13 versiones, 40 conceptos, 13 PDF disponibles con claves de su versión), checksum registrado `21dd6005…0857`, `Database schema is up to date!`. Evidencias en la carpeta del respaldo. Herramientas y scripts de respaldo en `C:/Users/Franciely/ARCA_PRIVATE_BACKUPS/tools/` (fuera del repositorio).

**Verificación posterior (25/11/2026).** Backend en Vercel: el despliegue de producción `dpl_EuPafhtom38GLrr9MVd7sL1eVfiP` (commit `1a2197fd`, alias `sistema-web-arca-studio.vercel.app`) se creó a las 00:25:56 UTC, compiló sin errores (12 s) y quedó activo antes de la migración (00:42 UTC). En esa ventana los registros de peticiones de Vercel muestran solo 4 peticiones (2 `GET /` 404 de la comprobación del despliegue y 2 `GET /api/auth/me` 401 sin sesión), ninguna a `/api/admin/quotes`, y ningún error o aviso en los registros de ejecución; la consulta se validó con un control positivo. Frontend en Netlify (`arca-studio-platform.netlify.app`): el bundle publicado llama a `POST /admin/quotes/:id/versions/:n/restore` con `{expectedVersion, reason, requestId}` y contiene el diálogo `quoteRestore`; el commit exacto del despliegue no se verificó (sin acceso a Netlify). Prueba de humo en el sitio publicado con la cuenta demo de administrador, sobre una cotización creada para la prueba (COT-013, cliente de prueba «Yender TEST», observaciones `[PRUEBA HUMO RESTAURACIÓN 2026-11-25]`): V1 → V2 → V3 y restauración de V1 desde el Administrador de Archivos; V4 vigente sin aprobación, con los servicios, versiones de servicio, unidades, cantidades, tarifas, subtotales, total, IVA y observaciones de V1, origen y motivo registrados, auditoría `quote.version_restore` y PDF nuevo; V1–V3 (filas, conceptos y bytes de sus PDF) sin cambios; historial y visor actualizados sin recargar; sin errores de página. Las demás cotizaciones mantienen las huellas del respaldo. Sin sesión, restaurar, historial y PDF responden 401; la denegación 403 por rol no se probó en staging (sin credenciales de cliente o arquitecto de prueba) y queda cubierta por `tests/quoteRestoration.test.js`. Los datos de prueba (COT-013 con V1–V4 y sus PDF) se conservan en staging hasta que se autorice retirarlos.

Añade a `quote_versions` la trazabilidad de la restauración comercial: `restored_from_version_number` (FK compuesta a una versión anterior de la misma cotización), `restore_reason` VARCHAR(500) y `restore_request_id` UUID (`uq_quote_versions_restore_request`), con `chk_quote_versions_restoration` (las tres juntas o ninguna). Aditiva: columnas NULL sin valor por defecto; no modifica filas, triggers ni secuencias. Fija `lock_timeout = 3s` y `statement_timeout = 60s` en su transacción, porque el pooler de Supabase **ignora** `options` en la URL (comprobado en staging con `SHOW`, solo lectura: `lock_timeout` seguía en 0). Bloquea `quote_versions` en ACCESS EXCLUSIVE hasta el COMMIT. Checksum que registra Prisma (LF, fijado en `.gitattributes`): `21dd6005ca27ae2175c92f691b4dd55811ef51291e21f57b563a3a76fe3b0857`.

**Estado de staging verificado el 24/11/2026 (solo lectura).** PostgreSQL 17.6. `migrate status`: 50 migraciones locales y **solo esta pendiente**; `_prisma_migrations` sin intentos a medias (la única fila revertida es un intento antiguo de `20260825120000_project_request_legal_documentation`). Las migraciones `20261114120000`, `20261117120000`, `20261118120000` y `20261119120000` ya figuran aplicadas (13/11 y 20/11) aunque sus secciones anteriores digan «pendiente». Preflight en staging: todos los `ok_*` verdaderos, sin otras transacciones abiertas; 12 cotizaciones, 13 versiones, 40 conceptos y 13 PDF.

**Ensayo local (24/11/2026).** PostgreSQL 17.10 desechable (`embedded-postgres`, UTF-8 `C.UTF-8`) con todo el historial y la CLI de Prisma desde este árbol: preflight correcto, `migrate status` con solo esta pendiente, `migrate deploy` (≈2,9 s con el arranque), postcheck correcto, huellas idénticas y checksum registrado igual al del archivo. Con otra sesión leyendo `quote_versions`, el despliegue aborta en ≈3 s (55P03) sin cambios; Prisma deja la migración fallida, el preflight lo detecta (`ok_no_unfinished` falso) y tras `prisma migrate resolve --rolled-back 20261124120000_quote_version_restorations` el redespliegue y el postcheck son correctos. Pruebas: `tests/quoteVersionRestorationsMigration.integration.test.js` (historial creado con el SQL del backend anterior, preflight/postcheck, compatibilidad del backend anterior, restauración, PDF en error sin almacenamiento, concurrencia idempotente, inmutabilidad, FK, unicidad, `lock_timeout` y reversión) y `tests/quotes.integration.test.js`, con `ARCA_SERVICE_CATALOG_DB_TESTS=1` y `ARCA_SERVICE_CATALOG_TEST_DATABASE_URL` locales.

**Precaución de conexión.** `prisma.config.ts` usa `DIRECT_URL` antes que `DATABASE_URL` y carga `.env`. En un ensayo local hay que fijar **ambas** variables a la base desechable y neutralizar el `.env` (`DOTENV_CONFIG_PATH` a un archivo inexistente), y confirmar el destino con `migrate status` antes de desplegar.

Orden seguro (cada escritura requiere autorización expresa):

1. Confirmar destino e identidad de la base, `migrate status` con **solo esta** pendiente y el SHA-256 del archivo (`21dd6005…`).
2. Respaldo verificado (y restaurado en un clúster temporal) fuera del repositorio.
3. Pausar escrituras de cotizaciones (sin altas, ediciones ni recuperaciones de PDF) hasta el postcheck.
4. `psql -X -f prisma/checks/20261124120000_quote_version_restorations/preflight.sql`: todos los `ok_*` verdaderos y `other_open_transactions = 0`; guardar la salida (huellas) fuera del repositorio.
5. `pnpm db:migrate:deploy` una sola vez. Si falla por `lock_timeout` (55P03) o tiempo de sentencia, nada se aplicó: ejecutar `prisma migrate resolve --rolled-back 20261124120000_quote_version_restorations`, repetir el paso 4 y reintentar en otro momento.
6. `psql -X -f prisma/checks/20261124120000_quote_version_restorations/postcheck.sql`: todos los `ok_*` verdaderos y huellas idénticas al preflight; `pnpm db:migrate:status` sin pendientes.
7. Publicar el backend nuevo (lo necesita: lee y escribe las columnas en altas, ediciones y lecturas) y después el frontend; reanudar escrituras.

El backend publicado anterior funciona con la migración aplicada (sus INSERT nombran columnas explícitas y las nuevas quedan NULL). Reversión (solo con el backend anterior publicado y respaldo previo; con restauraciones reales se pierde su trazabilidad), en una transacción: retirar `uq_quote_versions_restore_request`, `fk_quote_versions_restored_from` y `chk_quote_versions_restoration`, las tres columnas y la fila de `_prisma_migrations`; ensayada en `quoteVersionRestorationsMigration.integration.test.js`.

## 20261126120000_project_files_folder_title_unique (unicidad del nombre por carpeta)

**Aplicada en Supabase de desarrollo/staging el 26/11/2026 (17:58 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (solo esta migración; ≈9 s con el arranque de la CLI).

- **Destino:** proyecto `iragryaxvrtucpbolcey`, pooler de sesión 5432, PostgreSQL 17.6. TLS `verify-full` con la CA «Supabase Root 2021»; una CA ajena se rechazó.
- **Publicación previa:** el backend que la necesita (`b61da084`) y después el frontend y la documentación (`98e2fd54`). El backend nuevo estaba activo en Vercel antes de aplicarla, comprobado con una sonda por la API pública: el mensaje del 409.
- **Respaldo previo:** `public` con `pg_dump` 17.6 (formato custom, 312 346 bytes, SHA-256 `6f399495035a9f25bd55775ef00e4a33d3066eeacdbe249cbe8ad97df3e0b984`) en `C:/Users/Franciely/ARCA_PRIVATE_BACKUPS/files-title-unique-deploy-20261126/backup/`.
  - `pg_restore --list`: 614 entradas, con datos de 46 tablas.
  - Restaurado en PostgreSQL 17.10 desechable con TLS: recuentos de las 46 tablas (1202 filas) y huellas de Cotizaciones idénticos.
- **Preflight inmediato:** todos los `ok_*` verdaderos, 0 conflictos, `other_open_transactions = 0`, `en_US.UTF-8` (pliega tildes), 8 archivos heredados sin carpeta (sin homónimos) y 0 solicitudes con adjuntos homónimos. Huella de `files`: 22 filas, `c50a04bb8a7d721002d8f358c0aa1d61`, igual en la copia restaurada.
- **Postcheck:** todos los `ok_*` verdaderos (índice válido con la definición exacta), checksum registrado `b574e68f…`, la misma huella de `files` y `Database schema is up to date!`.
  - `file_versions` (22), los adjuntos de solicitudes (13), `quote_pdf_documents` (23), `quote_versions` (23) y las carpetas (418) tienen huellas idénticas al respaldo previo.
  - Fuera del nuevo índice, los índices y restricciones de `files` no cambiaron.
- **Pruebas funcionales** con la cuenta demo, en el proyecto de prueba `[PRUEBA] Unicidad por carpeta 2026-11-26` (id 20, cliente de prueba 4):
  - `plano.pdf` en Planos, Propuesta inicial, una carpeta personalizada y la raíz (archivos 35–38);
  - 409 con otras mayúsculas en Planos y en la raíz;
  - v2 de un homónimo sin afectar al otro, con descargas y versiones correctas;
  - en la interfaz publicada: el árbol, el conflicto con la ubicación y la tarjeta conservada, en temas claro y oscuro a 1440 y 375 px, sin desbordamiento.

  Los datos de prueba se conservan en staging. Evidencias en la carpeta del respaldo.

Crea `uq_files_project_folder_title`, un índice único parcial sobre `public.files (project_id, coalesce(folder_id, 0), lower(title)) WHERE project_id IS NOT NULL AND deleted_at IS NULL AND status <> 'deleted'`.

- Garantiza en PostgreSQL la regla de la aplicación: el mismo nombre en carpetas distintas sí; dos iguales en la misma carpeta o en la raíz, no (sin distinguir mayúsculas según el `LC_CTYPE` de la base). Ver `Backend/ARCHITECTURE.md`, «Unicidad del nombre de archivo por carpeta».
- No modifica filas, versiones, objetos ni tablas de Cotizaciones.
- Fija `lock_timeout = 3s` y `statement_timeout = 60s` en su transacción. `CREATE INDEX` toma SHARE sobre `files` hasta el COMMIT: bloquea escrituras de archivos, no lecturas.
- Si hay homónimos vigentes en una misma ubicación, aborta sin cambios con un mensaje que no contiene datos. Prisma muestra entonces `current transaction is aborted` (25P02): el motivo lo da el preflight.
- Checksum que registra Prisma (LF, fijado en `.gitattributes`): `b574e68fb487e8a44ec2a6fe66188c216a4a6e4954d7a06bbb7d2788b468fc8a`.

**Ensayo local (26/11/2026).** PostgreSQL 17.5 desechable (`embedded-postgres`, UTF-8, locale `C`) con el historial hasta `20261124120000` y la CLI de Prisma desde este árbol (`DATABASE_URL` y `DIRECT_URL` a la base desechable, `.env` neutralizado y destino confirmado con `migrate status`).

1. Con dos homónimos en la raíz, `migrate deploy` falló sin cambios: sin índice, archivos intactos y la migración marcada como fallida.
2. Tras renombrar uno y ejecutar `prisma migrate resolve --rolled-back 20261126120000_project_files_folder_title_unique`, el redespliegue fue correcto y `migrate status` respondió `Database schema is up to date!`.
3. Postcheck: todos los `ok_*` verdaderos y el checksum registrado igual al del archivo.

Pruebas en `tests/projectFilesFolderTitleUnique.integration.test.js`, con `ARCA_FILE_MANAGER_DB_TESTS=1` y `ARCA_FILE_MANAGER_TEST_DATABASE_URL` locales.

**Precauciones.**
- Las escrituras directas que dupliquen un nombre en una ubicación fallarán con 23505. Afecta a scripts antiguos de carga como `upload-project-images-and-clear-comments.mjs` y `upload-project-videos.mjs`; es el comportamiento esperado.
- Desplegar antes o junto con el backend que asigna sufijos en la conversión de solicitudes y en la sincronización. Con el backend anterior, aprobar una solicitud con adjuntos homónimos de autores distintos fallaría por el índice, porque los ponía juntos en «Archivos del cliente».

Orden seguro (cada escritura requiere autorización expresa):

1. Confirmar destino, `migrate status` con **solo esta** pendiente y el SHA-256 del archivo (`b574e68f…`).
2. Respaldo verificado fuera del repositorio.
3. Publicar el backend que incluye la regla por carpeta y los sufijos.
4. Pausar cargas y movimientos de archivos hasta el postcheck.
5. Ejecutar `psql -X -f prisma/checks/20261126120000_project_files_folder_title_unique/preflight.sql`. Deben cumplirse:
   - todos los `ok_*` verdaderos;
   - el detalle de conflictos vacío;
   - `other_open_transactions = 0`.

   Anotar `database_ctype` y `folds_accented_letters`, y guardar la salida (con huellas) fuera del repositorio. Si hay conflictos, se resuelven renombrando por decisión humana, nunca desde la migración.
6. `pnpm db:migrate:deploy` una sola vez. Si falla (25P02 por conflictos, 55P03 por `lock_timeout` o un tiempo de sentencia agotado), no se aplicó nada: ejecutar `prisma migrate resolve --rolled-back 20261126120000_project_files_folder_title_unique`, repetir el paso 5 y reintentar.
7. `psql -X -f prisma/checks/20261126120000_project_files_folder_title_unique/postcheck.sql`: todos los `ok_*` verdaderos y la huella de `files` idéntica a la del preflight. Después, reanudar las escrituras.

Reversión (solo si hace falta): `DROP INDEX public.uq_files_project_folder_title;` y retirar su fila de `_prisma_migrations`. La regla sigue aplicándose desde la aplicación.
## 20261202120000_quote_project_requests (destino de cotizaciones a solicitudes)

En `quote_versions`, permite que `project_id` sea NULL, agrega `project_request_id BIGINT`, la FK `fk_quote_versions_project_request` (`ON DELETE RESTRICT`) y el `CHECK chk_quote_versions_project_target`, que exige exactamente un destino. Crea `idx_quote_versions_project_request_id`. No actualiza ni recrea versiones existentes: permanecen vinculadas a `project_id`, y `project_request_id` queda NULL.

El backend de Cotizaciones consulta y escribe `project_request_id`; no se debe habilitar esa versión antes de aplicar la migración. El borrado físico de una solicitud con una cotización asociada queda impedido por la FK.

La integración `tests/quoteProjectRequestsMigration.integration.test.js` prepara una base PostgreSQL local desechable hasta justo antes de esta migración, siembra una versión histórica de proyecto, ejecuta el SQL de la migración y valida el backend de Cotizaciones y el PDF. Requiere `ARCA_SERVICE_CATALOG_DB_TESTS=1` y `ARCA_SERVICE_CATALOG_TEST_DATABASE_URL` con host loopback; el helper rechaza destinos remotos. La suite general `tests/quotes.integration.test.js` y `tests/quotePdfPersistence.integration.test.js` usa la misma protección.

**Despliegue separado:** `pnpm db:migrate:deploy` aplica todas las migraciones pendientes del artefacto, en orden; no admite seleccionar una por nombre. Para una ventana exclusiva de Cotizaciones, el artefacto debe contener esta migración y no la migración posterior de Seguimiento. Confirmar con `pnpm db:migrate:status` que solo aparece esta pendiente antes de desplegar; no editar migraciones ni registrar su aplicación manualmente.

## 20261204120000_project_tracking_identity (identidad y orden de Seguimiento; pendiente de aplicar)

Agrega `project_milestones.sort_order BIGINT NOT NULL DEFAULT 0`, rellena todas las filas por proyecto con el orden observable anterior (`due_date`, `id`) y crea los índices `idx_project_stages_active_order`, `idx_project_milestones_active_order` e `idx_project_progress_updates_project_history`. Los `CHECK NOT VALID` de fases se aplican a escrituras cuyo resultado queda activo (`deleted_at IS NULL`). El retiro lógico solo actualiza `deleted_at` y `updated_at` y conserva los datos originales, incluso si la fase tenía fechas invertidas o estado `cancelled` o `archived`. Una reactivación exige datos válidos. El `CHECK` preexistente que excluye el estado `draft` y el `CHECK` nuevo del rango de progreso conservan su alcance.

El backend de configuración de proyectos lee y escribe `project_milestones.sort_order`. Sin esta migración, `GET /admin/projects/:projectId/configuration` puede fallar con SQLSTATE `42703`, que el middleware expone como `DATABASE_SCHEMA_NOT_READY` (HTTP 503); no se debe ocultar con un fallback en la aplicación. La prueba de integración reproduce la lectura contra el esquema previo y vuelve a leer la configuración tras aplicar esta migración.

**Ventana exclusiva de Seguimiento, validada en PostgreSQL local.** Se probó un artefacto Prisma con las 51 migraciones previas y esta migración, omitiendo únicamente `20261202120000_quote_project_requests`; las 52 copias SQL coinciden con sus originales. Partiendo de una base vacía, Prisma aplicó primero las 51 migraciones previas y luego el artefacto aplicó solo Seguimiento. La verificación de solo lectura encontró `project_milestones.sort_order`, Seguimiento registrado y Cotizaciones ausente. Después, el artefacto canónico aplicó Cotizaciones aunque su nombre sea anterior, y `migrate status` quedó al día con 53 migraciones. Prisma registró ambas ejecuciones normalmente; no se modificó `_prisma_migrations` manualmente.

Para repetir la separación, extraer el artefacto entregado en `deploy-artifacts\tracking-only\` y ejecutar desde `Backend` `pnpm exec prisma migrate deploy --config deploy-artifacts\tracking-only\prisma.config.ts`. Antes de usarlo en un entorno compartido, verificar con el artefacto canónico que el historial tiene exactamente las 51 migraciones esperadas, que las dos migraciones objetivo no están aplicadas y que no hay intentos fallidos o desconocidos. Como Cotizaciones se omite deliberadamente del artefacto, su `migrate status` no sirve para detectar esa migración pendiente: verificarla con una consulta de solo lectura a `_prisma_migrations`. Tras ejecutar Seguimiento, no ejecutar el artefacto canónico hasta autorizar la ventana de Cotizaciones; al hacerlo, Prisma aplicará entonces `20261202120000_quote_project_requests`. No desplegar entretanto una versión del backend que consulte `quote_versions.project_request_id`.

Orden seguro, siempre sobre un destino confirmado y nunca en producción sin autorización:

1. Ejecutar las pruebas unitarias y `tests/projectTrackingMigration.integration.test.js` contra PostgreSQL local desechable.
2. Confirmar `pnpm db:migrate:status` y revisar el historial y los checksums. Acordar qué migraciones pendientes entran en la ventana, porque `migrate deploy` aplica todas en orden.
3. Crear y restaurar un respaldo verificable; medir filas de `project_milestones` y la ventana de bloqueo con volumen representativo.
4. Pausar escrituras de Seguimiento. Ejecutar `pnpm db:migrate:deploy` y luego `pnpm db:migrate:status`.
5. Verificar que todas las filas previas conservan `id`, `project_id`, `stage_id`, contenido y `deleted_at`; que `sort_order > 0` tras el backfill; y que los tres índices son válidos. Publicar backend y frontend juntos y reanudar escrituras.

Si la transacción falla, PostgreSQL revierte columna, backfill, restricción e índices juntos; se diagnostica y se reintenta sin reparaciones manuales. Tras una aplicación correcta, la recuperación preferida es volver al backend anterior conservando las estructuras aditivas (es compatible con la columna por su valor predeterminado). Retirar la columna después de uso perdería el orden de hitos y no debe hacerse sin respaldo, ventana autorizada y comprobación de que el backend nuevo ya no está activo. **No se ha aplicado en staging ni producción.**

### Reensayo de compatibilidad del 4 de diciembre de 2026

PostgreSQL nativo 17.10 en un clúster temporal ligado a `127.0.0.1:55447`. Prisma aplicó las 53 migraciones sobre una base vacía y confirmó el esquema al día. El SHA-256 registrado coincide con el archivo corregido, `4f6361ae4852d8d9d78a679eb214a7c47205b32ac73d62cb542212f3ef763203`.

La revisión del historial local y de la referencia principal de GitHub confirmó que el archivo seguía sin registrar. La versión anterior (`1d848e36…27e98`) se ejecutó en el ensayo desechable previo. El `CHECK` de fechas rechazaba con 23514 el retiro lógico porque también evaluaba los valores históricos al actualizar la fila. La restricción de estado tenía el mismo problema. Para verificar un posible despliegue manual fuera de Git, consultar `_prisma_migrations` en la copia restaurada antes de ensayar. Si ya existe una entrada de esta migración, verificar su checksum y el estado del esquema antes de aplicar cambios.

| Comprobación | Resultado |
| --- | --- |
| Datos sintéticos creados antes de migrar | Comparación completa de `projects`, `project_stages`, `project_milestones` y `project_progress_updates`. Coinciden todas las columnas previas, incluidas las de un segundo proyecto, un hito retirado y las relaciones. El único cambio de datos es el orden nuevo de los hitos. |
| Retiro y reactivación | Por SQL y HTTP se retiraron fases con fechas invertidas y con estado `cancelled`. Se conservaron las fechas, estados, IDs y vínculos históricos. PostgreSQL devolvió 23514 al insertar fases activas inválidas o intentar reactivarlas sin corrección. El flujo HTTP exige retirar también el hito vigente si está asociado a la fase que se retira. |
| Guardar y volver a leer por HTTP | Creación, edición, retiro lógico, IDs estables y `stage_id` conservado. El orden de los hitos se mantuvo incluso al enviarlos en orden inverso al cronológico. |
| Progreso | La secuencia de guardados dio 0 → 50 → 50 → 0. El historial tiene exactamente 50 y 0 con el administrador correcto. Al volver a pendiente, `completed_at` se limpió. |
| Rollback | Un trigger diferido en el historial abortó el `COMMIT`. El endpoint respondió 409 y la comparación completa de las cuatro tablas coincidió antes y después. El reintento posterior se guardó. |
| Pruebas | 38 focalizadas y 26 de integración pasaron, sin fallos ni omisiones. La prueba HTTP siembra los datos inconsistentes antes del CHECK y verifica las 22 carpetas del catálogo en preorden. También pasaron las integraciones de las dos migraciones anteriores del flujo de borradores. |
| Verificación general | `pnpm verify` se detuvo en dos errores JSDoc existentes en los esquemas de unidades y catálogo de servicios. |

### Ensayo sobre una copia de staging del 4 de diciembre de 2026

Staging (PostgreSQL 17.6) se identificó por la referencia del proyecto Supabase y el checksum de la última migración aplicada. La conexión cliente–pooler verificó el certificado y el hostname. La inspección y `pg_dump` compartieron una instantánea de solo lectura, exportada mediante `pg_export_snapshot()`. El respaldo en formato custom contiene el esquema `public` y tiene SHA-256 `9786e1203e635c9ac070e68de5b175340016b9188cba972c5b60d9832b34d360` (315 853 bytes). El archivo y los informes privados se conservan fuera del repositorio, en `ARCA_PRIVATE_BACKUPS/tracking-staging-rehearsal-20261204-1796393002672/`. El clúster PostgreSQL 17.10 utilizado para la restauración y los ensayos era local y desechable.

| Comprobación | Resultado |
| --- | --- |
| Estado de staging observado en la instantánea | La migración de Seguimiento y la columna `project_milestones.sort_order` estaban ausentes. Había 51 migraciones terminadas y un intento antiguo revertido. De las 51, 14 coincidían byte a byte y 37 coincidían al comparar LF y CRLF. Cero diferencias de contenido, migraciones desconocidas o intentos abiertos. |
| Restauración | Coincidieron el historial, los recuentos de las 46 tablas de `public` (1268 filas) y las huellas completas de las columnas originales de las cuatro tablas de Seguimiento. La copia se restauró sin transferir propietarios ni privilegios del origen. |
| Datos y diagnóstico | 21 proyectos, 0 fases, 0 hitos y 0 actualizaciones de progreso. Cero fechas invertidas, estados de fase incompatibles o vínculos inválidos en la instantánea. |
| Migración de Seguimiento aislada | 10,02 ms en total, incluida la consulta de bloqueos antes del `COMMIT`. Backfill de 0 filas en 0,43 ms. Índices de fases, hitos e historial en 1,24 ms, 0,90 ms y 0,93 ms, respectivamente. Los tres índices quedaron válidos. Las huellas y recuentos coincidieron antes y después, excluida la columna nueva en la comparación de hitos. |
| Bloqueo y reversión | La migración mantuvo `ACCESS EXCLUSIVE` en `project_milestones`, `project_stages` y `project_progress_updates` hasta el `COMMIT`. Una lectura abierta de fases provocó `55P03` tras 3,02 s con `lock_timeout = 3s`. El rollback conservó las huellas y dejó el esquema sin la columna ni los índices nuevos. El ensayo sin la sesión bloqueante pasó. |
| Compatibilidad histórica | En otra copia se sembraron dos fases inconsistentes antes de migrar y un hito relacionado. El retiro lógico conservó los IDs, fechas, estados y el `stage_id`. PostgreSQL rechazó fases activas nuevas con fechas invertidas o estado `cancelled` mediante `23514`. Pasaron también las 26 integraciones SQL y HTTP en bases de prueba aisladas. |
| Despliegue con Prisma | La copia tenía dos pendientes. `migrate deploy` aplicó primero `20261202120000_quote_project_requests` y después `20261204120000_project_tracking_identity` en 2,08 s con el arranque de la CLI. `migrate status` confirmó el esquema al día y el checksum de Seguimiento coincidió con el archivo. Los recuentos de datos y las huellas de Seguimiento se conservaron. |

**Conclusión.** Seguimiento está listo técnicamente para una ventana autorizada de staging. Acordar antes si se desplegarán juntas ambas migraciones, porque el ensayo de la secuencia confirma su aplicación pero queda fuera de la validación funcional de Cotizaciones. Volver a comprobar el historial, el volumen de datos y las sesiones abiertas justo antes de la ventana. Durante el despliegue, pausar el tráfico que use las tablas afectadas y verificar los límites efectivos de bloqueo, sentencia y transacción por la conexión que ejecutará la migración. El pooler remoto puede ignorar `options`. Los tiempos del ensayo corresponden a tablas de Seguimiento vacías, en copia local y sin tráfico. No extrapolan a tablas pobladas ni a staging bajo carga.

### Reproducción y consultas de verificación

Desde `Backend`, con un servidor PostgreSQL desechable que escuche solo en loopback y un usuario con permiso `CREATEDB`, ejecutar en PowerShell. El ejemplo supone el puerto y usuario del ensayo. Las suites crean y eliminan sus bases independientes. La base `arca_tracking_prisma` debe existir y estar vacía para reproducir el despliegue desde cero. Con los binarios nativos, usar un directorio temporal nuevo para `initdb -D <directorio> -U arca_tracking_local --auth=trust --encoding=UTF8 --locale=C`, iniciar con `pg_ctl -D <directorio> -l <log> -o "-h 127.0.0.1 -p 55447" -w start` y crear la base con `createdb -h 127.0.0.1 -p 55447 -U arca_tracking_local arca_tracking_prisma`. Al terminar, detener ese clúster con `pg_ctl -D <directorio> -w stop`.

```powershell
$env:DOTENV_CONFIG_PATH = Join-Path ([System.IO.Path]::GetTempPath()) 'arca-tracking-no-dotenv'
$env:ARCA_REQUEST_LIFECYCLE_TEST_DATABASE_URL = 'postgresql://arca_tracking_local@127.0.0.1:55447/postgres'
$env:ARCA_REQUEST_LIFECYCLE_DB_TESTS = '1'
$env:DATABASE_URL = 'postgresql://arca_tracking_local@127.0.0.1:55447/arca_tracking_prisma'
$env:DIRECT_URL = $env:DATABASE_URL
node scripts/prisma.mjs migrate deploy
node scripts/prisma.mjs migrate status
node --test --test-reporter=spec tests/projectTrackingMigration.integration.test.js tests/projectRequestLifecycle.integration.test.js tests/projectConfigurationMigration.integration.test.js tests/approvedRequestProjectsToDraftMigration.integration.test.js
```

Consultas de lectura para el ensayo en una copia restaurada. Los primeros dos resultados identifican datos históricos que las restricciones nuevas conservarían al instalarse. La consulta de orden se ejecuta inmediatamente después de migrar, antes de que el usuario reordene hitos. Las pruebas contienen las consultas parametrizadas que comparan las filas completas y comprueban la reversión.

```sql
SELECT s.project_id, s.id, p.status AS project_status, s.status, s.start_date, s.end_date
FROM public.project_stages s JOIN public.projects p ON p.id = s.project_id
WHERE s.deleted_at IS NULL
  AND (s.start_date > s.end_date OR s.status NOT IN ('pending', 'in_process', 'finished'))
ORDER BY s.project_id, s.id;

SELECT project_id, id, progress FROM public.project_progress_updates
WHERE progress < 0 OR progress > 100 ORDER BY project_id, id;

WITH expected AS (
  SELECT id, sort_order, row_number() OVER (PARTITION BY project_id ORDER BY due_date, id) AS position
  FROM public.project_milestones
)
SELECT count(*) AS order_mismatches FROM expected WHERE sort_order <> position;

SELECT indexrelid::regclass AS index_name, indisvalid, pg_get_indexdef(indexrelid)
FROM pg_index
WHERE indexrelid IN (
  'public.idx_project_stages_active_order'::regclass,
  'public.idx_project_milestones_active_order'::regclass,
  'public.idx_project_progress_updates_project_history'::regclass
);

SELECT conname, convalidated, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname IN ('chk_project_stages_dates', 'chk_project_stages_tracking_status',
                  'chk_project_progress_updates_progress');

SELECT migration_name, checksum, finished_at, rolled_back_at
FROM public._prisma_migrations
WHERE migration_name = '20261204120000_project_tracking_identity';
```

## 20261204140000_project_stage_folders y 20261204141000_project_stage_retry_identity

La primera migración añade `project_folders.stage_id`, una FK compuesta a la fase del mismo proyecto y un índice único por fase y carpeta madre. El índice de nombres entre hermanas sigue protegiendo el catálogo y las carpetas personalizadas. Las ubicaciones por fase usan su identidad propia, incluso cuando el nombre coincide con una carpeta histórica. El índice de `parent_id` acelera las consultas de descendientes. La segunda migración añade `project_stages.client_key`, opcional y única dentro del proyecto, para reintentos de fases nuevas antes de que se conozca su ID.

La transacción completa las categorías necesarias de los proyectos que ya tienen fases, inserta cuatro carpetas por fase vigente sin adoptar carpetas por su nombre y conserva las filas y los vínculos anteriores. Si un nombre personalizado coincide con una categoría del catálogo que falta, se guarda la nueva clave con un nombre físico libre, y la presentación toma el nombre del catálogo. Los cambios del proyecto a partir de la migración se sincronizan en la transacción de Seguimiento.

Antes de una aplicación autorizada, comprobar `pnpm db:migrate:status`, respaldar y ensayar con PostgreSQL aislado. Aplicar primero la migración con `pnpm db:migrate:deploy` y verificar cuatro carpetas activas por fase activa de proyectos vigentes, cero vínculos entre proyectos y los mismos IDs de archivos y versiones históricos. Publicar después backend y frontend. Si la transacción falla, PostgreSQL revierte índices, estructura e inserciones. Tras una aplicación correcta, una reversión de código debe preservar los datos y mantenerse en ventana de mantenimiento mientras se revisa la compatibilidad de Seguimiento. No se aplicó en un entorno compartido.

## 20261208120000_registration_document_number (C.I./RIF en «Crear cuenta»)

**Aplicada en Supabase de desarrollo/staging el 08/12/2026 (~19:58 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (solo esta migración). Destino: proyecto `iragryaxvrtucpbolcey`, pooler de sesión 5432; `migrate status` previo con **solo esta** pendiente (57 migraciones locales). **No se hizo un respaldo con `pg_dump`** (sin herramientas de PostgreSQL en el equipo); la operación es aditiva y transaccional, y antes se contaron 1 registro pendiente y 13 clientes. Después: columna `character varying(30)` NULL, CHECK validado, checksum registrado `6382b12f…3ec6` igual al SHA-256 del archivo, migración terminada sin reversión, `clients` con huella idéntica, los mismos 1 y 13 registros (el pendiente con `document_number` NULL) y sin privilegios `TRUNCATE` para `anon`, `authenticated` ni `service_role`. Falta publicar backend y frontend.

Añade `user_registrations.document_number VARCHAR(30)` NULL y `chk_user_registrations_document_number` (`document_number IS NULL OR document_number ~ '^[VEJGP]-[A-Z0-9]{5,20}$'`). Aditiva: no modifica filas, triggers ni secuencias; los registros pendientes anteriores quedan con NULL. Fija `lock_timeout = 3s` y `statement_timeout = 60s` en su transacción. Checksum que registra Prisma (LF, fijado en `.gitattributes`): SHA-256 de `migration.sql`.

El backend normaliza el documento (`normalizeRegistrationDocumentNumber`: V, E, J y G con 6–10 dígitos, P alfanumérico de 5–20), lo guarda en el registro pendiente y, al completar el registro, lo copia a `clients.document_number` (columna existente, sin cambios). No se impone unicidad: `clients.document_number` ya admite repetidos y puede venir de clientes creados desde cotizaciones. `POST /auth/registration/start` **exige** `documentNumber`.

Orden seguro (la escritura remota requiere autorización expresa): respaldo verificado → `pnpm db:migrate:status` (solo esta pendiente) → `pnpm db:migrate:deploy` → verificar → publicar backend y frontend. El backend anterior funciona con la migración aplicada (sus `INSERT` nombran columnas y la nueva queda NULL; el CHECK acepta NULL). El backend nuevo la necesita: sin ella el inicio del registro falla con SQLSTATE `42703` (`DATABASE_SCHEMA_NOT_READY`, 503), por lo que debe aplicarse **antes** de publicarlo.

Verificación posterior (solo lectura):

```sql
SELECT column_name, data_type, character_maximum_length, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'user_registrations' AND column_name = 'document_number';

SELECT conname, convalidated, pg_get_constraintdef(oid)
FROM pg_constraint WHERE conname = 'chk_user_registrations_document_number';

SELECT migration_name, checksum, finished_at, rolled_back_at
FROM public._prisma_migrations WHERE migration_name = '20261208120000_registration_document_number';
```

Reversión (solo con autorización; se pierden los documentos de registros pendientes): `ALTER TABLE public.user_registrations DROP CONSTRAINT chk_user_registrations_document_number, DROP COLUMN document_number;` y eliminar su fila de `_prisma_migrations`. Los `clients.document_number` ya copiados se conservan. Pruebas: `tests/registrationDocumentNumber.test.js` (normalización, esquema Zod, migración y repositorio).

## 20261208180000_registration_phone_verification (verificación telefónica en «Crear cuenta»)

**Aplicada en Supabase de desarrollo/staging el 08/12/2026 (~21:59 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (solo esta migración; 58/58 al día). Destino: proyecto `iragryaxvrtucpbolcey`, pooler de sesión 5432. Sin respaldo previo con `pg_dump` (sin binarios locales de PostgreSQL; operación aditiva y transaccional). Verificación posterior: las 5 columnas creadas, ambos `CHECK` validados (`true`), checksum registrado `e3f0a3cf…a13c` igual al SHA-256 del archivo, `finished=true`, `rolled_back=false`, 1 registro pendiente y 13 clientes intactos (misma huella de `clients`) y sin `TRUNCATE` para `anon`, `authenticated` ni `service_role`.

Añade a `public.user_registrations` las columnas `verification_channel VARCHAR(20) NOT NULL DEFAULT 'email'`, `phone_code_hash VARCHAR(64)`, `phone_code_expires_at TIMESTAMPTZ(6)`, `phone_code_attempts INTEGER NOT NULL DEFAULT 0` y `phone_verified_at TIMESTAMPTZ(6)`, junto con `chk_user_registrations_verification_channel` (`email` o `whatsapp`) y `chk_user_registrations_phone_code_attempts` (`>= 0`). Aditiva: no modifica filas, triggers ni secuencias; fija `lock_timeout = 3s` y `statement_timeout = 60s` en su transacción; LF fijado en `.gitattributes`.

El backend anterior sigue funcionando con la migración aplicada (sus `INSERT` nombran columnas y las nuevas toman `DEFAULT` o `NULL`). El backend nuevo necesita la migración **antes** de publicarse, porque `registrationRepository` lee y escribe estas columnas. Pruebas: `tests/registrationPhoneVerification.test.js`.

## 20261208190000_user_document_number (C.I./RIF en usuarios administrados)

**Aplicada en Supabase de desarrollo/staging el 08/12/2026 (~22:23 UTC)** con `pnpm db:migrate:deploy`, tras autorización expresa (solo esta migración; 59/59 al día). Destino: proyecto `iragryaxvrtucpbolcey`, pooler de sesión 5432. Sin respaldo previo con `pg_dump` (sin binarios locales de PostgreSQL; operación aditiva y transaccional). Verificación posterior: columna `character varying(30)` NULL, `chk_users_document_number` validado (`true`), índice parcial `idx_users_document_number` válido (`true`), checksum registrado `ba613c80…30e1` igual al SHA-256 del archivo, `finished=true`, `rolled_back=false`, 17 usuarios y 13 clientes intactos (misma huella de `clients`) y sin `TRUNCATE` para `anon`, `authenticated` ni `service_role`.

Añade `public.users.document_number VARCHAR(30)` NULL, `chk_users_document_number` (`document_number IS NULL OR document_number ~ '^[VEJGP]-[A-Z0-9]{5,20}$'`) y el índice parcial `idx_users_document_number` (`WHERE document_number IS NOT NULL AND deleted_at IS NULL`). Aditiva: no modifica filas ni triggers; fija `lock_timeout = 3s` y `statement_timeout = 60s`; LF fijado en `.gitattributes`.

El backend anterior sigue funcionando con la migración aplicada. El backend nuevo lee y escribe `users.document_number` en `/admin/users` (creación, edición y detalles, sincronizado con `clients.document_number` cuando el rol es cliente) y al completar registros en `registrationRepository`. Pruebas: `tests/adminUsers.test.js`.

## Flujo para un cambio nuevo

1. Modificar `prisma/schema.prisma` para cambios que Prisma pueda representar.
2. Ejecutar en desarrollo:

   ```powershell
   pnpm db:migrate:dev --name nombre_del_cambio
   ```

3. Revisar siempre el `migration.sql` generado antes de conservarlo.
4. Para RLS, índices por expresiones, restricciones especiales o SQL avanzado, editar ese `migration.sql` manualmente.
   Toda tabla nueva en `public` debe incluir, en la misma migración, `ALTER TABLE public.<tabla> ENABLE ROW LEVEL SECURITY;` y `REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE public.<tabla> FROM anon, authenticated, service_role;`. Los privilegios predeterminados de `postgres` se mantienen sin cambios a propósito y concederían esos cuatro privilegios a cada tabla nueva (ver [docs/DB_PRIVILEGES.md](../docs/DB_PRIVILEGES.md)). `tests/dbPrivileges.test.js` rechaza las migraciones posteriores a D-2 que creen una tabla sin ese `REVOKE`.
5. Validar primero sobre la base de pruebas.
6. En staging o producción ejecutar únicamente:

   ```powershell
   pnpm db:migrate:deploy
   ```

7. Confirmar el estado con:

   ```powershell
   pnpm db:migrate:status
   ```

No usar `prisma db push` ni `prisma migrate reset` sobre bases con datos. No usar `migrate dev` en producción.

## Base existente y sincronización

`pnpm db:pull` vuelve a leer la estructura real y actualiza `schema.prisma`. Debe usarse con cuidado porque Prisma no representa completamente RLS, restricciones `CHECK`, claves diferibles ni índices por expresiones. Esas características deben conservarse en SQL manual dentro de las migraciones.

Prisma mantiene su historial en la tabla `_prisma_migrations`. Los antiguos archivos SQL independientes fueron retirados porque sus cambios ya forman parte del baseline; desde ahora la única fuente de migraciones es `prisma/migrations`.

El comando `pnpm verify` ejecuta lint/JSDoc, valida el esquema, ejecuta pruebas del backend y frontend y construye el frontend sin consultar la base. `pnpm verify:db` comprueba por separado el estado de migraciones y requiere acceso a la base configurada; no aplica migraciones ni prueba por sí solo el SQL de una migración nueva.

## Despliegue futuro en VPS

Durante el despliegue:

```text
backup de PostgreSQL
→ instalar dependencias
→ pnpm db:migrate:deploy
→ pnpm db:migrate:status
→ iniciar o reiniciar el backend
```

El comando de despliegue aplica solamente migraciones pendientes. Si una falla, Prisma la registra y detiene el proceso para evitar continuar con una estructura incompleta.
