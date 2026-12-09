import clsx from "clsx";
import { getAdminFilesGridTemplate, getAdminFilesTableMinWidth } from "../../../config/adminFilesTable.js";
import { ADMIN_PROJECT_COLUMN_WIDTHS, ADMIN_PROJECT_TABLE_MIN_WIDTH } from "../../../config/adminProjectTable.js";
import { getMeasurementUnitGridTemplate, MEASUREMENT_UNIT_TABLE_MIN_WIDTH } from "../../../config/measurementUnitTable.js";
import { getQuotesTableGridTemplate, QUOTES_TABLE_MIN_WIDTH } from "../../../config/quotesTable.js";
import { getServiceCatalogGridTemplate, SERVICE_CATALOG_TABLE_MIN_WIDTH } from "../../../config/serviceCatalogTable.js";

function SkeletonBlock({ className, delay = 0, style, tone = "surface" }) {
  return (
    <span
      className={clsx("skeleton-shimmer block", className)}
      data-skeleton-tone={tone}
      style={{ ...style, animationDelay: `${delay}ms` }}
    />
  );
}

function ProjectRowSkeleton() {
  return (
    <div className="grid w-full grid-cols-1 items-center gap-[24px] border-b border-[var(--color-neutral-200)] py-[16px] min-[768px]:grid-cols-[120px_minmax(0,1fr)] min-[1024px]:grid-cols-[160px_minmax(300px,1fr)_auto]">
      <SkeletonBlock className="aspect-[262/150] w-full rounded-[var(--radius-2)] min-[768px]:aspect-[120/69] min-[768px]:w-[120px] min-[1024px]:aspect-[160/91.4286] min-[1024px]:w-[160px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-[12px]">
        <div className="flex items-center gap-[8px]">
          <SkeletonBlock className="h-[24px] w-[min(220px,65%)] rounded-[var(--radius-1)]" />
          <SkeletonBlock className="size-[24px] rounded-[var(--radius-full)]" />
        </div>
        <SkeletonBlock className="h-[8px] w-full rounded-[var(--radius-full)]" />
        <div className="flex justify-between gap-[12px]">
          <SkeletonBlock className="h-[14px] w-[88px] rounded-[var(--radius-1)]" />
          <SkeletonBlock className="h-[14px] w-[64px] rounded-[var(--radius-1)]" />
        </div>
      </div>
      <SkeletonBlock className="h-[49px] w-full rounded-[var(--radius-2)] min-[768px]:col-start-2 min-[768px]:w-[123px] min-[768px]:justify-self-end min-[1024px]:col-start-3 min-[1024px]:row-start-1" />
    </div>
  );
}

function RequestRowSkeleton() {
  return (
    <div className="grid w-full grid-cols-1 items-center gap-[24px] border-b border-[var(--color-neutral-200)] py-[16px] min-[768px]:grid-cols-[120px_minmax(0,1fr)] min-[1024px]:grid-cols-[160px_minmax(300px,1fr)_auto]">
      <SkeletonBlock className="aspect-[262/150] w-full rounded-[var(--radius-2)] min-[768px]:aspect-[120/69] min-[768px]:w-[120px] min-[1024px]:aspect-[160/91.4286] min-[1024px]:w-[160px]" />
      <div className="flex min-w-0 flex-1 flex-col gap-[12px]">
        <div className="flex items-center gap-[8px]">
          <SkeletonBlock className="h-[24px] w-[min(240px,68%)] rounded-[var(--radius-1)]" />
          <SkeletonBlock className="size-[24px] rounded-[var(--radius-full)]" />
          <SkeletonBlock className="size-[24px] rounded-[var(--radius-full)]" />
        </div>
        <SkeletonBlock className="h-[8px] w-full rounded-[var(--radius-full)]" />
        <SkeletonBlock className="h-[12px] w-[124px] rounded-[var(--radius-1)]" />
      </div>
      <SkeletonBlock className="h-[49px] w-full rounded-[var(--radius-2)] min-[768px]:col-start-2 min-[768px]:w-[126px] min-[768px]:justify-self-end min-[1024px]:col-start-3 min-[1024px]:row-start-1" />
    </div>
  );
}

function ProjectShowcaseSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-[24px] min-[768px]:hidden">
        <SkeletonBlock className="h-[465px] w-full rounded-[var(--radius-2)]" />
        <SkeletonBlock
          className="h-[273px] w-full rounded-[var(--radius-2)]"
          delay={80}
        />
      </div>
      <div className="hidden grid-cols-2 gap-[24px] min-[768px]:grid min-[1024px]:hidden">
        {Array.from({ length: 2 }, (_, index) => (
          <SkeletonBlock
            key={index}
            className="h-[465px] w-full rounded-[var(--radius-2)]"
            delay={index * 80}
          />
        ))}
      </div>
      <div className="hidden grid-cols-3 gap-[24px] min-[1024px]:grid">
        {Array.from({ length: 3 }, (_, index) => (
          <SkeletonBlock
            key={index}
            className="h-[273px] w-full rounded-[var(--radius-2)]"
            delay={index * 70}
          />
        ))}
      </div>
    </>
  );
}

function ActivityItemSkeleton() {
  return (
    <div className="flex w-full items-start gap-[8px] rounded-[var(--radius-2)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-10)] p-[8px]">
      <SkeletonBlock className="size-[32px] shrink-0 rounded-[var(--radius-full)]" />
      <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
        <SkeletonBlock className="h-[13px] w-full rounded-[var(--radius-1)]" />
        <SkeletonBlock className="h-[11px] w-2/3 rounded-[var(--radius-1)]" />
        <div className="flex items-center gap-[6px]">
          <SkeletonBlock className="size-[18px] rounded-[var(--radius-1)]" />
          <SkeletonBlock className="h-[9px] w-[72px] rounded-[var(--radius-1)]" />
        </div>
      </div>
    </div>
  );
}

function AdminMetricsSkeleton() {
  return (
    <div className="grid w-full grid-cols-1 gap-x-[24px] gap-y-[24px] border-y border-[var(--color-neutral-200)] py-[24px] sm:grid-cols-2 lg:grid-cols-5">
      {Array.from({ length: 5 }, (_, index) => (
        <div key={index} className="flex min-w-0 flex-col gap-[8px]">
          <SkeletonBlock
            className="h-[21px] w-[136px] max-w-full rounded-[var(--radius-1)]"
            delay={index * 55}
            tone="text"
          />
          <div className="flex items-center gap-[12px]">
            <SkeletonBlock
              className="size-[48px] shrink-0 rounded-[var(--radius-2)]"
              delay={70 + index * 55}
            />
            <SkeletonBlock
              className="h-[56px] w-[62px] rounded-[var(--radius-2)]"
              delay={100 + index * 55}
              tone="text"
            />
          </div>
          <div className="flex items-center gap-[8px]">
            <SkeletonBlock
              className="h-[21px] w-[38px] rounded-[var(--radius-full)]"
              delay={130 + index * 55}
            />
            <SkeletonBlock
              className="h-[21px] w-[76px] rounded-[var(--radius-1)]"
              delay={160 + index * 55}
              tone="muted"
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function DeliveryListSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[16px]">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex w-full items-start gap-[8px]">
          <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
            <div className="flex items-center justify-between gap-[16px]">
              <SkeletonBlock
                className="h-[17px] w-[min(180px,60%)] rounded-[var(--radius-1)]"
                delay={index * 70}
                tone="text"
              />
              <SkeletonBlock
                className="h-[17px] w-[36px] rounded-[var(--radius-1)]"
                delay={40 + index * 70}
                tone="muted"
              />
            </div>
            <SkeletonBlock
              className="h-[8px] w-full rounded-[var(--radius-full)]"
              delay={70 + index * 70}
            />
            <SkeletonBlock
              className="h-[14px] w-[84px] rounded-[var(--radius-1)]"
              delay={100 + index * 70}
              tone="muted"
            />
          </div>
          <SkeletonBlock
            className="size-[36px] shrink-0 rounded-[var(--radius-2)]"
            delay={120 + index * 70}
          />
        </div>
      ))}
    </div>
  );
}

function AdminOverviewSkeleton() {
  return (
    <div className="grid w-full grid-cols-1 gap-[24px] lg:grid-cols-2">
      {[3, 4].map((rowCount, columnIndex) => (
        <div
          key={rowCount}
          className={clsx(
            "flex min-w-0 flex-col gap-[16px] p-[16px]",
            columnIndex === 0 &&
              "rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-10)]",
          )}
        >
          <SkeletonBlock
            className="h-[17px] w-[120px] rounded-[var(--radius-1)]"
            tone="text"
          />
          {Array.from({ length: rowCount }, (_, index) => (
            <div
              key={index}
              className="flex h-9 items-center gap-[12px] border-b border-[var(--color-neutral-200)] last:border-b-0"
            >
              <SkeletonBlock
                className="h-9 w-[73px] shrink-0 rounded-[var(--radius-full)]"
                delay={index * 55}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
                <SkeletonBlock
                  className="h-[13px] w-4/5 rounded-[var(--radius-1)]"
                  delay={30 + index * 55}
                  tone="text"
                />
                <SkeletonBlock
                  className="h-[10px] w-3/5 rounded-[var(--radius-1)]"
                  delay={50 + index * 55}
                  tone="muted"
                />
              </div>
              <SkeletonBlock
                className="h-9 w-[132px] shrink-0 rounded-[var(--radius-2)]"
                delay={70 + index * 55}
              />
              <SkeletonBlock
                className="size-9 shrink-0 rounded-[var(--radius-2)]"
                delay={90 + index * 55}
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function AdminProjectTableSkeleton({ management = false }) {
  return (
    <div className={clsx("w-full overflow-hidden border border-[var(--color-neutral-200)]", management ? "rounded-[var(--radius-3)]" : "rounded-[var(--radius-2)]")}>
      <SkeletonBlock className={management ? "h-[49px] w-full rounded-none" : "h-[48px] w-full rounded-none"} />
      {Array.from({ length: management ? 10 : 5 }, (_, index) => (
        <div key={index} className={clsx("grid items-center border-b border-[var(--color-neutral-200)] last:border-b-0", management ? "h-[68px]" : "h-[56px] grid-cols-[1.1fr_1fr_1.5fr_.8fr_.6fr_.6fr] gap-[24px] px-[24px]")}
          style={management ? { width: ADMIN_PROJECT_TABLE_MIN_WIDTH, gridTemplateColumns: ADMIN_PROJECT_COLUMN_WIDTHS.map((width) => `${width}px`).join(" ") } : undefined}>
          {Array.from({ length: management ? 7 : 6 }, (_, cellIndex) => (
            <SkeletonBlock key={cellIndex} className={clsx("h-[20px] rounded-[var(--radius-1)]", management ? "mx-[16px]" : "w-full")} delay={index * 45 + cellIndex * 20} tone={cellIndex < 3 ? "text" : "muted"} />
          ))}
        </div>
      ))}
    </div>
  );
}

function AdminUserMetricsSkeleton({ projects = false }) {
  return (
    <div className={clsx("flex w-full flex-wrap content-center items-center gap-y-[16px] border-y border-[var(--color-neutral-200)] py-[24px]", projects && "gap-x-[16px] @min-[940px]:gap-x-0 max-[767px]:flex-col max-[767px]:items-start")}>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className={clsx("flex min-w-[120px] shrink-0 items-center gap-[12px]", projects ? "w-[200px] @min-[940px]:w-[235px]" : "w-[235px] pr-[16px]")}>
          <SkeletonBlock className="size-[48px] shrink-0 rounded-[var(--radius-2)]" delay={index * 55} />
          <div className="flex flex-col gap-[2px]">
            <SkeletonBlock className={clsx("h-[17px] max-w-full rounded-[var(--radius-1)]", projects ? "w-[140px]" : "w-[142px]")} delay={35 + index * 55} tone="text" />
            <SkeletonBlock className="h-[30px] w-[38px] rounded-[var(--radius-1)]" delay={65 + index * 55} tone="text" />
          </div>
        </div>
      ))}
    </div>
  );
}

function AdminUserTableSkeleton() {
  return (
    <div className="w-full overflow-hidden rounded-[var(--radius-2)] border border-[var(--color-neutral-200)]">
      <SkeletonBlock className="h-[49px] w-full rounded-none" />
      {Array.from({ length: 10 }, (_, rowIndex) => (
        <div key={rowIndex} className="grid h-[64px] grid-cols-[24px_100px_160px_220px_130px_110px_130px] items-center gap-[16px] border-b border-[var(--color-neutral-200)] px-[16px] last:border-b-0">
          {Array.from({ length: 7 }, (_, cellIndex) => (
            <SkeletonBlock key={cellIndex} className="h-[20px] w-full rounded-[var(--radius-1)]" delay={rowIndex * 35 + cellIndex * 15} tone={cellIndex < 4 ? "text" : "muted"} />
          ))}
        </div>
      ))}
    </div>
  );
}

// Tabla del administrador de archivos (Figma 3727:683873): nombre, versión, proyecto (solo en
// pendientes y rechazados), tipo, peso, fecha, autor y acciones. Usa la geometría de la tabla
// (config/adminFilesTable.js) para no saltar al terminar la carga.
function AdminFilesTableSkeleton({ review = false, rejected = false, rows, showProject }) {
  const options = { review, rejected, showProject };
  return (
    <div className={`w-full overflow-hidden ${rejected ? "" : "rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]"}`}>
      <div className={`w-full ${rejected ? "overflow-hidden" : "overflow-x-auto"}`}>
        <div style={{ minWidth: getAdminFilesTableMinWidth(options) }}>
          {rejected ? null : <SkeletonBlock className="h-[49px] w-full rounded-none" />}
          {Array.from({ length: rows }, (_, rowIndex) => (
            <div key={rowIndex} className="grid h-[68px] items-center" style={{ gridTemplateColumns: getAdminFilesGridTemplate(options) }}>
              <SkeletonBlock className="mx-[24px] h-[17px] w-[75%] rounded-[var(--radius-1)]" delay={rowIndex * 35} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[24px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 15} tone="text" />
              {showProject ? <SkeletonBlock className="mx-[24px] h-[17px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 25} tone="text" /> : null}
              <SkeletonBlock className="mx-[24px] h-[20px] w-[40px] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 35} />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[56px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 45} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[80px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 55} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[24px] w-[104px] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 65} />
              <SkeletonBlock className="mx-[24px] h-[20px] w-[32px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 75} tone="muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Árbol de proyectos y carpetas del administrador de archivos (Figma 3727:683873): filas de 39 px
// con sangría por nivel, como el árbol cargado.
function AdminFilesTreeSkeleton({ rows }) {
  return (
    <div className="flex w-full flex-col gap-[8px]">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-[39px] items-center gap-[12px] px-[8px]" style={{ paddingLeft: `${8 + (index % 3) * 16}px` }}>
          <SkeletonBlock className="size-[20px] shrink-0 rounded-[var(--radius-1)]" delay={index * 45} tone="muted" />
          <SkeletonBlock className="h-[17px] w-[60%] rounded-[var(--radius-1)]" delay={index * 45 + 20} tone="text" />
        </div>
      ))}
    </div>
  );
}

// Tabla de unidades de medida (Figma 5771:487550, sin selección): código, etiqueta, estado y
// acciones. Usa la geometría de la tabla (config/measurementUnitTable.js) para no saltar al
// terminar la carga.
function MeasurementUnitTableSkeleton({ rows }) {
  return (
    <div className="w-full overflow-hidden rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]">
      <div className="w-full overflow-x-auto">
        <div style={{ minWidth: MEASUREMENT_UNIT_TABLE_MIN_WIDTH }}>
          <SkeletonBlock className="h-[49px] w-full rounded-none" />
          {Array.from({ length: rows }, (_, rowIndex) => (
            <div key={rowIndex} className="grid h-[68px] items-center border-b border-[var(--color-neutral-200)] last:border-b-0" style={{ gridTemplateColumns: getMeasurementUnitGridTemplate() }}>
              <SkeletonBlock className="mx-[24px] h-[17px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 15} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[20px] w-[160px] max-w-[calc(100%-48px)] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 30} />
              <SkeletonBlock className="mx-[24px] h-[20px] w-[56px] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 40} />
              <SkeletonBlock className="mx-[24px] h-[20px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 50} tone="muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Tabulador de servicios (Figma 5790:332039): selección, código, servicio, modalidad, unidad,
// tarifa, estado y acciones. Usa la geometría de la tabla (config/serviceCatalogTable.js) para
// no saltar al terminar la carga.
function ServiceCatalogTableSkeleton({ rows }) {
  return (
    <div className="w-full overflow-hidden rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]">
      <div className="w-full overflow-x-auto">
        <div style={{ minWidth: SERVICE_CATALOG_TABLE_MIN_WIDTH }}>
          <SkeletonBlock className="h-[49px] w-full rounded-none" />
          {Array.from({ length: rows }, (_, rowIndex) => (
            <div key={rowIndex} className="grid h-[68px] items-center border-b border-[var(--color-neutral-200)] last:border-b-0" style={{ gridTemplateColumns: getServiceCatalogGridTemplate() }}>
              <SkeletonBlock className="mx-[16px] size-[16px] rounded-[var(--radius-1)]" delay={rowIndex * 35} tone="muted" />
              <SkeletonBlock className="mx-[24px] h-[17px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 15} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[75%] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 30} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[20px] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 40} />
              <SkeletonBlock className="mx-[24px] h-[20px] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 50} />
              <SkeletonBlock className="ml-auto mr-[24px] h-[17px] w-[48px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 60} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[20px] w-[56px] rounded-[var(--radius-full)]" delay={rowIndex * 35 + 75} />
              <SkeletonBlock className="mx-[24px] h-[20px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 90} tone="muted" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Cotizaciones (Figma 5771:488505): selección, N°, cliente, proyecto, fecha, total y tres acciones
// de 36 px. Comparte la geometría de config/quotesTable.js para no saltar al terminar la carga.
function QuotesTableSkeleton({ rows }) {
  return (
    <div className="w-full overflow-hidden rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]">
      <div className="w-full overflow-x-auto">
        <div style={{ minWidth: QUOTES_TABLE_MIN_WIDTH }}>
          <SkeletonBlock className="h-[49px] w-full rounded-none" />
          {Array.from({ length: rows }, (_, rowIndex) => (
            <div key={rowIndex} className="grid h-[68px] items-center border-b border-[var(--color-neutral-200)] last:border-b-0" style={{ gridTemplateColumns: getQuotesTableGridTemplate() }}>
              <SkeletonBlock className="mx-[16px] size-[16px] rounded-[var(--radius-1)]" delay={rowIndex * 35} tone="muted" />
              <SkeletonBlock className="mx-[24px] h-[17px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 15} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[70%] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 30} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[55%] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 40} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[80px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 50} tone="text" />
              <SkeletonBlock className="mx-[24px] h-[17px] w-[88px] rounded-[var(--radius-1)]" delay={rowIndex * 35 + 60} tone="text" />
              <div className="flex items-center gap-[8px] px-[24px]">
                {[0, 1, 2].map((action) => <SkeletonBlock key={action} className="size-[36px] rounded-[var(--radius-2)]" delay={rowIndex * 35 + 75 + action * 10} tone="muted" />)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Tabla de «Seleccionar servicios» (Figma 5771:463260): encabezado de 49 px y cinco filas de
// 50 px con selección, servicio, unidad y tarifa, las visibles en la tabla real (el resto, con ScrollBar).
function QuoteServicePickerSkeleton() {
  return (
    <>
      <SkeletonBlock className="h-[49px] w-full rounded-none" delay={100} />
      {Array.from({ length: 5 }, (_, row) => (
        <div key={row} className="flex h-[50px] items-center gap-[24px] border-b border-[var(--color-neutral-200)] px-[16px] last:border-b-0">
          <SkeletonBlock className="size-[16px] shrink-0 rounded-[var(--radius-1)]" delay={120 + row * 30} tone="muted" />
          <SkeletonBlock className="h-[17px] w-[220px] max-w-[40%] rounded-[var(--radius-1)]" delay={130 + row * 30} tone="text" />
          <SkeletonBlock className="h-[20px] w-[140px] max-w-[25%] rounded-[var(--radius-full)]" delay={140 + row * 30} />
          <SkeletonBlock className="ml-auto h-[17px] w-[40px] rounded-[var(--radius-1)]" delay={150 + row * 30} tone="text" />
        </div>
      ))}
    </>
  );
}

// Formulario de cotización (Figma 5771:451934) mientras se lee la cotización editada: Datos
// generales (dos campos de 320 × 61 px), selector de servicios (búsqueda, tabla de cinco filas de
// 50 px y pie) y servicios incluidos (tabla, resumen de importes y observaciones de 130 px). Los títulos, las
// divisorias y el pie reales permanecen fuera del skeleton.
function QuoteEditorSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[48px]" data-skeleton-preset="quoteEditor">
      <div className="flex flex-wrap gap-[24px]">
        {[0, 1].map((field) => <ServiceFormFieldSkeleton key={field} controlHeight={36} delay={field * 40} labelWidth={150} />)}
      </div>
      <div className="flex flex-col gap-[24px]">
        <SkeletonBlock className="ml-auto h-[40px] w-full max-w-[320px] rounded-[var(--radius-2)]" delay={80} />
        <div className="overflow-hidden rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]">
          <QuoteServicePickerSkeleton />
        </div>
      </div>
      <div className="flex flex-col gap-[16px]">
        <SkeletonBlock className="h-[191px] w-full rounded-[var(--radius-3)]" delay={300} />
        {/* Resumen de importes: IVA referencial y total estimado (informativos) y, al final, el total. */}
        <div className="flex flex-col items-end gap-[12px]">
          <SkeletonBlock className="h-[19px] w-[80px] rounded-[var(--radius-1)]" delay={330} tone="text" />
          <SkeletonBlock className="h-[19px] w-[100px] rounded-[var(--radius-1)]" delay={345} tone="text" />
          <SkeletonBlock className="h-[30px] w-[118px] rounded-[var(--radius-1)]" delay={360} tone="text" />
        </div>
        <ServiceFormFieldSkeleton controlHeight={130} delay={360} labelWidth={170} />
      </div>
    </div>
  );
}

// Etiqueta (heading-8, 17 px) y control de un campo del formulario de servicios, separados 8 px
// como Input, DropdownMenu y TextArea.
function ServiceFormFieldSkeleton({ controlHeight, delay, labelWidth }) {
  return (
    <div className="flex w-full flex-col gap-[8px]">
      <SkeletonBlock className="h-[17px] max-w-full rounded-[var(--radius-1)]" delay={delay} style={{ width: labelWidth }} tone="text" />
      <SkeletonBlock className="w-full rounded-[var(--radius-2)]" delay={delay + 30} style={{ height: controlHeight }} />
    </div>
  );
}

// Formulario «Servicio» (Figma 5764:226084) mientras se lee el servicio editado: nombre,
// modalidad, descripción breve y alcance & entregables (en dos columnas desde 480 px) y, en dos
// columnas, unidad de medida con «+ Crear unidad» y tarifa USD de 125 px. Las alturas son las de
// los controles reales (42, 41, 134, 134, 44 y 42 px; botón de 36 px) con 16 px entre campos, para
// que el formulario ocupe lo mismo al terminar la carga. El título y el pie reales del modal
// permanecen fuera del skeleton.
function ServiceFormSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[16px]" data-skeleton-preset="serviceForm">
      <ServiceFormFieldSkeleton controlHeight={42} delay={0} labelWidth={125} />
      <ServiceFormFieldSkeleton controlHeight={41} delay={50} labelWidth={160} />
      <div className="grid w-full grid-cols-1 gap-[16px] min-[480px]:grid-cols-2">
        <ServiceFormFieldSkeleton controlHeight={134} delay={100} labelWidth={125} />
        <ServiceFormFieldSkeleton controlHeight={134} delay={125} labelWidth={145} />
      </div>
      <div className="flex items-start gap-[16px]">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-[8px]">
          <ServiceFormFieldSkeleton controlHeight={44} delay={150} labelWidth={115} />
          <SkeletonBlock className="h-[36px] w-[124px] rounded-[var(--radius-2)]" delay={210} tone="muted" />
        </div>
        <div className="w-[125px] shrink-0">
          <ServiceFormFieldSkeleton controlHeight={42} delay={180} labelWidth={70} />
        </div>
      </div>
    </div>
  );
}

function AdminUserDetailsSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[24px]">
      <div className="grid grid-cols-2 gap-[16px]">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex flex-col gap-[8px]">
            <SkeletonBlock className="h-[14px] w-[82px] rounded-[var(--radius-1)]" delay={index * 55} tone="muted" />
            <SkeletonBlock className="h-[24px] w-[96px] rounded-[var(--radius-full)]" delay={40 + index * 55} tone="text" />
          </div>
        ))}
      </div>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="flex flex-col gap-[8px]">
          <SkeletonBlock className="h-[14px] w-[76px] rounded-[var(--radius-1)]" delay={110 + index * 45} tone="muted" />
          <SkeletonBlock className="h-[17px] w-[min(220px,85%)] rounded-[var(--radius-1)]" delay={140 + index * 45} tone="text" />
        </div>
      ))}
      <SkeletonBlock className="h-[130px] w-full rounded-[var(--radius-2)]" delay={320} />
    </div>
  );
}

// Reproduce el drawer "Detalles de Solicitud": fecha/estado, anillo de compatibilidad de
// 64 px, dos barras de indicadores, recomendación, justificación y campos del proyecto.
// Consulta administrativa de una solicitud: cabecera con indicador y cinco etapas, dos
// indicadores en fila y las dos columnas de información (tarjeta y preferencias).
function AdminProjectRequestSkeleton() {
  return (
    <div className="flex w-full flex-col items-center gap-[48px]">
      <div className="flex w-full flex-col gap-[16px]">
        <div className="flex w-full items-start justify-between gap-[24px]">
          <div className="flex min-w-0 flex-col gap-[8px]">
            <SkeletonBlock className="h-[24px] w-[220px] max-w-full rounded-[var(--radius-2)] min-[768px]:h-[58px] min-[768px]:w-[420px]" tone="text" />
            <SkeletonBlock className="h-[17px] w-[160px] rounded-[var(--radius-1)] min-[768px]:h-[21px]" delay={60} tone="muted" />
          </div>
          <SkeletonBlock className="size-[96px] shrink-0 rounded-[var(--radius-full)]" delay={90} />
        </div>
        <div className="flex w-full gap-[12px] min-[480px]:gap-[24px]">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className={clsx(index >= 2 ? "hidden min-[768px]:flex" : "flex", "min-w-0 flex-1 flex-col gap-[12px]")}>
              <SkeletonBlock className="h-[4px] w-full rounded-[var(--radius-none)]" delay={120 + index * 40} />
              <SkeletonBlock className="h-[14px] w-3/4 rounded-[var(--radius-1)]" delay={140 + index * 40} tone="text" />
            </div>
          ))}
        </div>
      </div>
      <div className="flex w-full max-w-[850px] flex-wrap gap-[24px]">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex min-w-[200px] flex-1 flex-col gap-[8px]">
            <SkeletonBlock className="h-[14px] w-[140px] rounded-[var(--radius-1)]" delay={200 + index * 50} tone="text" />
            <SkeletonBlock className="h-[8px] w-full rounded-[var(--radius-full)]" delay={220 + index * 50} />
          </div>
        ))}
      </div>
      <div className="flex w-full max-w-[850px] flex-wrap items-start gap-[24px]">
        <div className="flex min-w-[min(100%,250px)] flex-1 flex-col gap-[24px] rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] p-[16px]">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex flex-col gap-[8px]">
              <SkeletonBlock className="h-[14px] w-[130px] rounded-[var(--radius-1)]" delay={260 + index * 45} tone="text" />
              <SkeletonBlock className={clsx("w-full rounded-[var(--radius-1)]", index === 3 ? "h-[68px]" : "h-[14px] max-w-[180px]")} delay={280 + index * 45} tone="muted" />
            </div>
          ))}
        </div>
        <div className="flex min-w-[min(100%,250px)] flex-1 flex-col gap-[24px] py-[16px]">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex flex-col gap-[8px]">
              <SkeletonBlock className="h-[14px] w-[150px] rounded-[var(--radius-1)]" delay={300 + index * 45} tone="text" />
              <SkeletonBlock className="h-[14px] w-[160px] rounded-[var(--radius-1)]" delay={320 + index * 45} tone="muted" />
            </div>
          ))}
          <div className="flex items-start gap-[12px]">
            <SkeletonBlock className="h-[90px] w-[150px] shrink-0 rounded-[var(--radius-1)]" delay={500} />
            <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
              <SkeletonBlock className="h-[14px] w-[120px] rounded-[var(--radius-1)]" delay={520} tone="text" />
              <SkeletonBlock className="h-[14px] w-[140px] rounded-[var(--radius-1)]" delay={540} tone="muted" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Seguimiento de una solicitud del cliente («Solicitud recibida» y «Estado de la solicitud»):
// encabezado h3, sección de dos columnas (título h7 y columna de 445 px), cinco etapas de
// 150 px mínimo con su línea de 4 px y pie de dos acciones, separados por divisores de 48 px.
function ProjectRequestStatusSkeleton() {
  const divider = (delay) => <SkeletonBlock className="h-px w-full rounded-[var(--radius-none)]" delay={delay} tone="muted" />;
  return (
    <div className="flex w-full flex-col items-center gap-[48px]" data-skeleton-preset="projectRequestStatus">
      <div className="flex w-full max-w-[850px] flex-col gap-[4px]">
        <SkeletonBlock className="h-[38px] w-[300px] max-w-full rounded-[var(--radius-2)] min-[768px]:h-[58px] min-[768px]:w-[480px]" tone="text" />
        <SkeletonBlock className="h-[21px] w-[320px] max-w-full rounded-[var(--radius-1)]" delay={60} tone="muted" />
      </div>
      {divider(90)}
      <div className="flex w-full max-w-[850px] flex-wrap items-start justify-between gap-x-[24px] gap-y-[16px] min-[768px]:gap-y-[48px]">
        <SkeletonBlock className="h-[19px] w-[200px] rounded-[var(--radius-1)]" delay={110} tone="text" />
        <div className="flex w-[445px] min-w-[min(100%,300px)] max-w-full flex-col gap-[8px]">
          <SkeletonBlock className="h-[17px] w-full rounded-[var(--radius-1)]" delay={140} tone="muted" />
          <SkeletonBlock className="h-[17px] w-full rounded-[var(--radius-1)]" delay={160} tone="muted" />
          <SkeletonBlock className="h-[17px] w-2/3 rounded-[var(--radius-1)]" delay={180} tone="muted" />
        </div>
      </div>
      {divider(200)}
      <div className="flex w-full max-w-[850px] flex-col gap-[16px]">
        <SkeletonBlock className="h-[19px] w-[120px] rounded-[var(--radius-1)]" delay={220} tone="text" />
        <div className="flex w-full flex-wrap items-start gap-[24px]">
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="flex min-w-[150px] flex-1 flex-col gap-[16px]">
              <SkeletonBlock className="h-[4px] w-full rounded-[var(--radius-none)]" delay={240 + index * 40} />
              <div className="flex flex-col gap-[4px]">
                <SkeletonBlock className="h-[19px] w-3/4 rounded-[var(--radius-1)]" delay={260 + index * 40} tone="text" />
                <SkeletonBlock className="h-[17px] w-1/2 rounded-[var(--radius-1)]" delay={280 + index * 40} tone="muted" />
              </div>
            </div>
          ))}
        </div>
      </div>
      {divider(460)}
      <div className="grid w-full max-w-[850px] grid-cols-2 gap-[8px] min-[480px]:flex min-[480px]:justify-end">
        <SkeletonBlock className="h-[43px] w-full rounded-[var(--radius-2)] min-[480px]:w-[112px]" delay={480} />
        <SkeletonBlock className="h-[43px] w-full rounded-[var(--radius-2)] min-[480px]:w-[160px]" delay={500} />
      </div>
    </div>
  );
}

// Formulario de solicitud de proyecto («Editar solicitud» mientras se lee la solicitud): encabezado
// h1, divisor y secciones de dos columnas como FormSection (título y descripción a la izquierda,
// campos de etiqueta 17 px y control 42 px a la derecha, 401 px base cada columna), con el pie de
// dos acciones. Mantiene los 48 px entre bloques para que el formulario no salte al cargar.
function ProjectRequestFormSkeleton() {
  const divider = (delay) => <SkeletonBlock className="h-px w-full max-w-[850px] rounded-[var(--radius-none)]" delay={delay} tone="muted" />;
  const section = (fields, delay) => (
    <div className="flex w-full max-w-[850px] flex-wrap content-start items-start gap-[48px]">
      <div className="flex min-w-0 flex-[1_1_401px] flex-col gap-[16px]">
        <SkeletonBlock className="h-[19px] w-[180px] rounded-[var(--radius-1)]" delay={delay} tone="text" />
        <SkeletonBlock className="h-[17px] w-full rounded-[var(--radius-1)]" delay={delay + 20} tone="muted" />
        <SkeletonBlock className="h-[17px] w-4/5 rounded-[var(--radius-1)]" delay={delay + 40} tone="muted" />
      </div>
      <div className="flex min-w-0 flex-[1_1_401px] flex-col gap-[16px]">
        {Array.from({ length: fields }, (_, index) => (
          <div key={index} className="flex w-full flex-col gap-[8px]">
            <SkeletonBlock className="h-[17px] w-[160px] max-w-full rounded-[var(--radius-1)]" delay={delay + 60 + index * 30} tone="text" />
            <SkeletonBlock className="h-[42px] w-full rounded-[var(--radius-2)]" delay={delay + 80 + index * 30} />
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <div className="flex w-full flex-col items-center gap-[48px]" data-skeleton-preset="projectRequestForm">
      <div className="flex w-full max-w-[850px] flex-col gap-[4px]">
        <SkeletonBlock className="h-[38px] w-[260px] max-w-full rounded-[var(--radius-2)] min-[768px]:h-[58px] min-[768px]:w-[380px]" tone="text" />
        <SkeletonBlock className="h-[17px] w-[280px] max-w-full rounded-[var(--radius-1)] min-[768px]:h-[21px]" delay={60} tone="muted" />
      </div>
      {divider(90)}
      {section(4, 110)}
      {divider(300)}
      {section(2, 320)}
      <div className="grid w-full max-w-[850px] grid-cols-2 gap-[8px] min-[480px]:flex min-[480px]:justify-end">
        <SkeletonBlock className="h-[41px] w-full rounded-[var(--radius-2)] min-[480px]:w-[112px]" delay={460} />
        <SkeletonBlock className="h-[41px] w-full rounded-[var(--radius-2)] min-[480px]:w-[160px]" delay={480} />
      </div>
    </div>
  );
}

/** Reserva la geometría de los campos con etiqueta del editor de proyectos. */
function ProjectConfigurationFieldSkeletons({ count, className = "project-configuration-grid", tall = false }) {
  return (
    <div className={className}>
      {Array.from({ length: count }, (_, index) => (
        <div className="flex min-w-0 flex-col gap-[8px]" key={index}>
          <SkeletonBlock className="h-[17px] w-[55%] rounded-[var(--radius-1)]" tone="text" delay={index * 45} />
          <SkeletonBlock className={clsx(tall ? "h-[97px]" : "h-[44px]", "w-full rounded-[var(--radius-2)]")} delay={index * 45 + 20} />
        </div>
      ))}
    </div>
  );
}

/** Anticipa la tabla compacta de archivos del borrador, con seis columnas. */
function ProjectConfigurationFilesSkeleton({ rows }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-3)] border border-[var(--color-neutral-200)]"
      data-skeleton-preset="projectConfigurationFiles">
      <div className="min-w-[420px]">
        <SkeletonBlock className="h-[45px] w-full rounded-none" />
        {Array.from({ length: rows }, (_, index) => (
          <div key={index} className="grid h-[46px] grid-cols-[2fr_repeat(5,minmax(0,1fr))] items-center gap-[12px] border-t border-[var(--color-neutral-200)] px-[12px]">
            {Array.from({ length: 6 }, (_, column) => (
              <SkeletonBlock key={column} className="h-[14px] w-4/5 rounded-[var(--radius-1)]"
                delay={index * 65 + column * 15} tone={column === 0 ? "text" : "muted"} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Replica el encabezado, los pasos y la distribución de la etapa que se está abriendo. */
function ProjectConfigurationSkeleton({ section }) {
  const sections = {
    general: (
      <div className="flex flex-col gap-[16px]">
        {[3, 1, 2, 2].map((count, index) => <ProjectConfigurationFieldSkeletons key={index} count={count} />)}
        <ProjectConfigurationFieldSkeletons count={4} tall
          className="project-configuration-grid project-configuration-grid--technical border-t border-[var(--color-neutral-200)] pt-[16px]" />
      </div>
    ),
    tracking: (
      <div className="flex flex-col gap-[16px]">
        <ProjectConfigurationFieldSkeletons count={2} />
        <div className="flex flex-col gap-[16px] rounded-[var(--radius-3)] border border-[var(--color-neutral-200)] p-[16px]">
          <SkeletonBlock className="h-[24px] w-[155px] max-w-full rounded-[var(--radius-1)]" tone="text" />
          <ProjectConfigurationFieldSkeletons count={3} className="project-tracking-fields" />
        </div>
        <SkeletonBlock className="h-[24px] w-[145px] max-w-full rounded-[var(--radius-1)]" tone="text" />
        <ProjectConfigurationFieldSkeletons count={2} className="project-tracking-fields project-tracking-fields--milestone" />
      </div>
    ),
    files: (
      <div className="project-configuration-files">
        <AdminFilesTreeSkeleton rows={4} />
        <ProjectConfigurationFilesSkeleton rows={4} />
      </div>
    ),
    warranties: <ProjectConfigurationFieldSkeletons count={6} />,
  };
  return (
    <div data-skeleton-preset="projectConfiguration">
      <div className="flex items-start justify-between gap-[8px] sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
          <SkeletonBlock className="h-[58px] w-[260px] max-w-full rounded-[var(--radius-2)]" tone="text" />
          <SkeletonBlock className="h-[21px] w-[100px] max-w-full rounded-[var(--radius-1)]" tone="muted" />
        </div>
        <SkeletonBlock className="h-[41px] w-[112px] shrink-0 rounded-[var(--radius-2)]" />
      </div>
      <div className="project-configuration-steps mt-[16px] mb-[32px] sm:mb-[48px]">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex min-w-0 flex-col items-center gap-[8px]">
            <SkeletonBlock className="size-[34px] rounded-full" delay={index * 60} />
            <SkeletonBlock className="h-[17px] w-[100px] max-w-full rounded-[var(--radius-1)]" tone="text" />
          </div>
        ))}
      </div>
      {Object.hasOwn(sections, section) ? sections[section] : sections.general}
      <div className="mt-[16px] flex justify-end gap-[12px] border-t border-[var(--color-neutral-200)] pt-[16px]">
        <SkeletonBlock className="h-[41px] w-[100px] rounded-[var(--radius-2)]" />
        <SkeletonBlock className="h-[41px] w-[155px] rounded-[var(--radius-2)]" />
      </div>
    </div>
  );
}

function AdminRequestDetailsSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[24px]">
      <div className="flex gap-[24px]">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="flex flex-col gap-[8px]">
            <SkeletonBlock className="h-[14px] w-[96px] rounded-[var(--radius-1)]" delay={index * 55} tone="muted" />
            <SkeletonBlock className="h-[18px] w-[80px] rounded-[var(--radius-full)]" delay={40 + index * 55} tone="text" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-[8px]">
        <SkeletonBlock className="h-[14px] w-[96px] rounded-[var(--radius-1)]" delay={110} tone="muted" />
        <div className="flex items-center gap-[16px]">
          <SkeletonBlock className="size-[64px] shrink-0 rounded-[var(--radius-full)]" delay={140} />
          <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
            <SkeletonBlock className="h-[14px] w-[160px] max-w-full rounded-[var(--radius-1)]" delay={170} tone="text" />
            <SkeletonBlock className="h-[12px] w-[110px] rounded-[var(--radius-1)]" delay={200} tone="muted" />
          </div>
        </div>
      </div>
      {Array.from({ length: 2 }, (_, index) => (
        <div key={index} className="flex flex-col gap-[8px]">
          <SkeletonBlock className="h-[14px] w-[140px] rounded-[var(--radius-1)]" delay={230 + index * 45} tone="muted" />
          <SkeletonBlock className="h-[8px] w-full rounded-[var(--radius-full)]" delay={260 + index * 45} />
        </div>
      ))}
      <div className="flex flex-col gap-[8px]">
        <SkeletonBlock className="h-[14px] w-[110px] rounded-[var(--radius-1)]" delay={340} tone="muted" />
        <SkeletonBlock className="h-[25px] w-[140px] rounded-[var(--radius-full)]" delay={370} tone="text" />
      </div>
      <div className="flex flex-col gap-[8px]">
        <SkeletonBlock className="h-[14px] w-[90px] rounded-[var(--radius-1)]" delay={400} tone="muted" />
        <SkeletonBlock className="h-[34px] w-full rounded-[var(--radius-1)]" delay={430} tone="text" />
      </div>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={`field-${index}`} className="flex flex-col gap-[8px]">
          <SkeletonBlock className="h-[14px] w-[72px] rounded-[var(--radius-1)]" delay={460 + index * 45} tone="muted" />
          <SkeletonBlock className="h-[17px] w-[min(180px,70%)] rounded-[var(--radius-1)]" delay={490 + index * 45} tone="text" />
        </div>
      ))}
    </div>
  );
}

function VideoStageSkeleton() {
  return (
    <div className="relative size-full overflow-hidden rounded-[inherit]">
      <SkeletonBlock className="size-full rounded-[inherit]" />
      <div className="absolute inset-x-[20px] bottom-[20px] flex flex-col gap-[10px]">
        <SkeletonBlock className="h-[6px] w-full rounded-[var(--radius-full)]" />
        <div className="flex justify-between">
          <SkeletonBlock className="h-[16px] w-[92px] rounded-[var(--radius-1)]" />
          <SkeletonBlock className="h-[16px] w-[128px] rounded-[var(--radius-1)]" />
        </div>
      </div>
    </div>
  );
}

function DocumentPreviewSkeleton() {
  return (
    <div className="flex min-h-[554px] w-full flex-col overflow-hidden rounded-b-[var(--radius-3)] bg-[var(--color-primary-300)]">
      <SkeletonBlock className="h-[34px] w-full rounded-none opacity-50" />
      <div className="flex flex-1 justify-center px-[36px] py-[36px]">
        <SkeletonBlock className="min-h-[486px] w-full max-w-[488px] rounded-[var(--radius-1)]" />
      </div>
    </div>
  );
}

function DocumentListSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[12px]">
      <SkeletonBlock className="h-[14px] w-[min(290px,88%)] rounded-[var(--radius-1)]" delay={90} tone="muted" />
      {Array.from({ length: 3 }, (_, index) => (
        <SkeletonBlock
          key={index}
          className="h-[92px] w-full rounded-[var(--radius-3)]"
          delay={130 + index * 70}
        />
      ))}
    </div>
  );
}

function CommentCardSkeleton() {
  return (
    <div className="flex w-full flex-col gap-[10px] rounded-[var(--radius-2)] border border-[var(--color-neutral-200)] bg-[var(--color-neutral-10)] p-[8px]">
      <div className="flex items-center gap-[8px]">
        <SkeletonBlock className="size-[24px] rounded-[var(--radius-full)]" />
        <SkeletonBlock className="h-[12px] w-[88px] rounded-[var(--radius-1)]" />
        <SkeletonBlock className="h-[10px] w-[52px] rounded-[var(--radius-1)]" />
      </div>
      <SkeletonBlock className="h-[14px] w-full rounded-[var(--radius-1)]" />
      <SkeletonBlock className="h-[14px] w-3/4 rounded-[var(--radius-1)]" />
    </div>
  );
}

const PROJECT_TAB_WIDTHS = [132, 138, 84, 88, 76, 94];

function ProjectDetailHeaderSkeleton({ activeSection = "info" }) {
  const activeTabIndex = ["info", "renders", "documents", "tracking", "warranties", "upload"].indexOf(activeSection);
  return (
    <>
      <div className="flex items-start justify-between gap-[24px]">
        <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
          <SkeletonBlock className="h-[38px] w-[min(390px,78%)] rounded-[var(--radius-2)]" tone="text" />
          <SkeletonBlock className="h-[18px] w-[min(210px,52%)] rounded-[var(--radius-1)]" delay={70} tone="muted" />
        </div>
        <div className="relative size-[88px] shrink-0 max-sm:size-[68px]">
          <SkeletonBlock className="size-full rounded-full" delay={120} />
          <span className="absolute inset-[10px] rounded-full bg-[var(--color-neutral-bg)] max-sm:inset-[8px]" />
          <SkeletonBlock className="absolute left-1/2 top-1/2 h-[12px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-1)]" delay={180} tone="text" />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-[24px] max-sm:grid-cols-2 max-sm:gap-x-[12px] max-sm:gap-y-[20px]">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex min-w-0 flex-col gap-[7px]">
            <SkeletonBlock className="h-[4px] w-full rounded-full" delay={index * 65} />
            <SkeletonBlock className="mt-[7px] h-[14px] w-[72%] rounded-[var(--radius-1)]" delay={80 + index * 65} tone="text" />
            <SkeletonBlock className="h-[11px] w-[48%] rounded-[var(--radius-1)]" delay={130 + index * 65} tone="muted" />
          </div>
        ))}
      </div>

      <div className="flex gap-[24px] overflow-hidden border-b border-[var(--color-neutral-200)] pt-[12px]">
        {PROJECT_TAB_WIDTHS.map((width, index) => (
          <div key={width} className="flex shrink-0 flex-col gap-[10px] pb-[8px]">
            <SkeletonBlock className="h-[13px] rounded-[var(--radius-1)]" delay={index * 45} tone="muted" style={{ width }} />
            <SkeletonBlock className={clsx("h-[2px] rounded-full", index === activeTabIndex ? "w-full" : "w-0")} delay={90} />
          </div>
        ))}
      </div>
    </>
  );
}

function InfoPanelSkeleton() {
  return (
    <div className="flex flex-col gap-[24px]">
      <div className="grid grid-cols-3 gap-[48px] border-b border-[var(--color-neutral-200)] py-[16px] max-md:grid-cols-1 max-md:gap-[12px]">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex items-center justify-between gap-[16px]">
            <SkeletonBlock className="h-[11px] w-[72px] rounded-[var(--radius-1)]" delay={index * 60} tone="muted" />
            <SkeletonBlock className="h-[12px] w-[62px] rounded-[var(--radius-1)]" delay={90 + index * 60} tone="text" />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-[24px] border-b border-[var(--color-neutral-200)] pb-[12px]">
        <SkeletonBlock className="h-[11px] w-[68px] rounded-[var(--radius-1)]" tone="muted" />
        <SkeletonBlock className="h-[11px] w-[min(310px,62%)] rounded-[var(--radius-1)]" delay={80} tone="text" />
      </div>
      <SkeletonBlock className="h-[300px] w-full rounded-[var(--radius-2)]" delay={120} />
      <div className="grid grid-cols-2 items-start gap-[16px] max-lg:grid-cols-1">
        <div className="flex flex-col gap-[12px]">
          <SkeletonBlock className="h-[12px] w-[150px] rounded-[var(--radius-1)]" tone="muted" />
          {[96, 48, 48].map((height, index) => <SkeletonBlock key={index} className="w-full rounded-[var(--radius-2)]" delay={index * 70} style={{ height }} />)}
        </div>
        <div className="flex flex-col gap-[16px]">
          <SkeletonBlock className="h-[12px] w-[112px] rounded-[var(--radius-1)]" tone="muted" />
          <div className="grid grid-cols-2 gap-x-[28px] gap-y-[16px] px-[12px] max-sm:grid-cols-1">
            {Array.from({ length: 6 }, (_, index) => <SkeletonBlock key={index} className="h-[13px] w-[min(190px,90%)] rounded-[var(--radius-1)]" delay={index * 45} tone="text" />)}
          </div>
        </div>
      </div>
    </div>
  );
}

function RendersPanelSkeleton() {
  return <div className="grid min-h-[480px] grid-cols-[minmax(0,1fr)_200px] gap-[16px] max-lg:grid-cols-1"><SkeletonBlock className="min-h-[480px] rounded-[var(--radius-3)]" /><div className="flex gap-[12px] lg:flex-col">{Array.from({ length: 3 }, (_, index) => <SkeletonBlock key={index} className="h-[150px] min-w-[150px] flex-1 rounded-[var(--radius-2)]" delay={index * 80} />)}</div></div>;
}

function ProjectGallerySkeleton() {
  const columns = [
    [479, 282, 479],
    [282, 479, 282],
    [479, 282, 479],
  ];

  return (
    <div className="grid grid-cols-1 gap-[24px] min-[768px]:grid-cols-2 min-[1024px]:grid-cols-3">
        {columns.map((heights, columnIndex) => (
          <div
            key={columnIndex}
            className={clsx(
              "flex flex-col gap-[24px]",
              columnIndex === 2 && "max-[1023px]:hidden",
              columnIndex === 1 && "max-[767px]:hidden",
            )}
          >
            {heights.map((height, index) => (
              <SkeletonBlock
                key={`${columnIndex}-${index}`}
                className="w-full rounded-[var(--radius-2)]"
                delay={(columnIndex * 3 + index) * 55}
                style={{ height }}
              />
            ))}
          </div>
        ))}
    </div>
  );
}

function DocumentsPanelSkeleton() {
  return <div className="grid grid-cols-[minmax(0,1fr)_335px] gap-[20px] max-lg:grid-cols-1"><div className="overflow-hidden rounded-[var(--radius-3)]"><div className="flex h-[80px] items-center gap-[12px] bg-[var(--color-neutral-10)] px-[20px]"><SkeletonBlock className="size-[42px] rounded-[var(--radius-1)]" /><div className="flex flex-1 flex-col gap-[8px]"><SkeletonBlock className="h-[13px] w-[220px] max-w-[65%] rounded-[var(--radius-1)]" tone="text" /><SkeletonBlock className="h-[10px] w-[130px] rounded-[var(--radius-1)]" tone="muted" /></div><SkeletonBlock className="h-[30px] w-[138px] rounded-full" delay={100} /></div><SkeletonBlock className="min-h-[554px] w-full rounded-none" delay={140} /></div><div className="flex flex-col gap-[12px]"><SkeletonBlock className="h-[44px] w-full rounded-[var(--radius-2)]" />{Array.from({ length: 3 }, (_, index) => <SkeletonBlock key={index} className="h-[82px] w-full rounded-[var(--radius-2)]" delay={70 + index * 70} />)}</div></div>;
}

function TrackingPanelSkeleton() {
  return <div className="flex flex-col gap-[24px]"><div className="grid grid-cols-4 gap-[16px] max-md:grid-cols-2">{Array.from({ length: 4 }, (_, index) => <SkeletonBlock key={index} className="h-[82px] rounded-[var(--radius-2)]" delay={index * 55} />)}</div><div className="grid grid-cols-2 gap-[24px] max-lg:grid-cols-1"><SkeletonBlock className="h-[280px] rounded-[var(--radius-3)]" /><SkeletonBlock className="h-[280px] rounded-[var(--radius-3)]" delay={90} /></div><div className="grid grid-cols-3 gap-[16px] max-md:grid-cols-1">{Array.from({ length: 3 }, (_, index) => <SkeletonBlock key={index} className="h-[190px] rounded-[var(--radius-2)]" delay={index * 70} />)}</div></div>;
}

function WarrantiesPanelSkeleton() {
  return <div className="flex flex-col gap-[24px]"><div className="flex flex-wrap gap-[8px]"><SkeletonBlock className="h-[40px] w-[320px] max-w-full rounded-[var(--radius-2)]" /><SkeletonBlock className="h-[40px] w-[240px] max-w-full rounded-[var(--radius-2)]" delay={70} /></div><div className="flex flex-col">{Array.from({ length: 6 }, (_, index) => <div key={index} className="grid min-h-[56px] grid-cols-[1.3fr_1fr_1fr_1fr_80px_36px] items-center gap-[20px] border-b border-[var(--color-neutral-200)] max-md:grid-cols-[1fr_70px_36px]">{Array.from({ length: 6 }, (_, itemIndex) => <SkeletonBlock key={itemIndex} className={clsx("h-[12px] rounded-[var(--radius-1)]", itemIndex > 2 && "max-md:hidden")} delay={index * 45 + itemIndex * 20} tone={itemIndex === 0 ? "text" : "muted"} />)}</div>)}</div></div>;
}

function UploadPanelSkeleton() {
  return <div className="flex flex-col gap-[20px]"><SkeletonBlock className="h-[260px] w-full rounded-[var(--radius-3)]" /><div className="flex justify-between gap-[20px] max-sm:flex-col"><div className="flex flex-col gap-[8px]"><SkeletonBlock className="h-[12px] w-[220px] rounded-[var(--radius-1)]" tone="text" /><SkeletonBlock className="h-[11px] w-[310px] max-w-full rounded-[var(--radius-1)]" tone="muted" /></div><SkeletonBlock className="h-[40px] w-[132px] rounded-[var(--radius-2)]" delay={100} /></div>{Array.from({ length: 2 }, (_, index) => <SkeletonBlock key={index} className="h-[64px] w-full rounded-[var(--radius-2)]" delay={140 + index * 70} />)}</div>;
}

// Skeleton de una sola pestaña del detalle; lo comparten la carga del proyecto y la del panel diferido.
function ProjectDetailPanelSkeleton({ section = "info" }) {
  const panels = { documents: <DocumentsPanelSkeleton />, info: <InfoPanelSkeleton />, renders: <RendersPanelSkeleton />, tracking: <TrackingPanelSkeleton />, upload: <UploadPanelSkeleton />, warranties: <WarrantiesPanelSkeleton /> };
  return panels[section] || panels.info;
}

function ProjectDetailSkeleton({ section = "info" }) {
  return <div className="flex w-full flex-col gap-[32px] py-[24px]"><ProjectDetailHeaderSkeleton activeSection={section} /><ProjectDetailPanelSkeleton section={section} /></div>;
}

function Loader({ className, count = 1, label = "Cargando contenido", preset = "projectRow", section = "info", variant }) {
  const itemCount = Math.max(1, Math.floor(Number(count) || 1));
  let content;

  if (preset === "commentCard") {
    content = Array.from({ length: itemCount }, (_, index) => <CommentCardSkeleton key={index} />);
  } else if (preset === "projectGallery") {
    content = <ProjectGallerySkeleton />;
  } else if (preset === "projectDetail") {
    content = <ProjectDetailSkeleton section={section} />;
  } else if (preset === "projectDetailPanel") {
    content = <ProjectDetailPanelSkeleton section={section} />;
  } else if (preset === "requestRow") {
    content = Array.from({ length: itemCount }, (_, index) => <RequestRowSkeleton key={index} />);
  } else if (preset === "projectShowcase") {
    content = <ProjectShowcaseSkeleton />;
  } else if (preset === "activityItem") {
    content = Array.from({ length: itemCount }, (_, index) => <ActivityItemSkeleton key={index} />);
  } else if (preset === "adminMetrics") {
    content = <AdminMetricsSkeleton />;
  } else if (preset === "deliveryList") {
    content = <DeliveryListSkeleton />;
  } else if (preset === "adminOverview") {
    content = <AdminOverviewSkeleton />;
  } else if (preset === "adminProjectTable") {
    content = <AdminProjectTableSkeleton management={variant === "management"} />;
  } else if (preset === "adminUserMetrics") {
    content = <AdminUserMetricsSkeleton projects={variant === "projects"} />;
  } else if (preset === "adminUserTable") {
    content = <AdminUserTableSkeleton />;
  } else if (preset === "adminFilesTable") {
    content = <AdminFilesTableSkeleton rows={itemCount} showProject={["withProject", "review", "rejectedRows"].includes(variant)} review={variant === "review"} rejected={variant === "rejectedRows"} />;
  } else if (preset === "adminFilesTree") {
    content = <AdminFilesTreeSkeleton rows={itemCount} />;
  } else if (preset === "measurementUnitTable") {
    content = <MeasurementUnitTableSkeleton rows={itemCount} />;
  } else if (preset === "serviceCatalogTable") {
    content = <ServiceCatalogTableSkeleton rows={itemCount} />;
  } else if (preset === "serviceForm") {
    content = <ServiceFormSkeleton />;
  } else if (preset === "quotesTable") {
    content = <QuotesTableSkeleton rows={itemCount} />;
  } else if (preset === "quoteEditor") {
    content = <QuoteEditorSkeleton />;
  } else if (preset === "quoteServicePicker") {
    content = <QuoteServicePickerSkeleton />;
  } else if (preset === "adminUserDetails") {
    content = <AdminUserDetailsSkeleton />;
  } else if (preset === "adminProjectRequest") {
    content = <AdminProjectRequestSkeleton />;
  } else if (preset === "projectRequestStatus") {
    content = <ProjectRequestStatusSkeleton />;
  } else if (preset === "projectRequestForm") {
    content = <ProjectRequestFormSkeleton />;
  } else if (preset === "projectConfiguration") {
    content = <ProjectConfigurationSkeleton section={section} />;
  } else if (preset === "projectConfigurationFiles") {
    content = <ProjectConfigurationFilesSkeleton rows={itemCount} />;
  } else if (preset === "adminRequestDetails") {
    content = <AdminRequestDetailsSkeleton />;
  } else if (preset === "detailValue") {
    // Valor de una línea (heading-8) dentro de una ficha de detalle.
    content = <SkeletonBlock className="h-[17px] w-[96px] max-w-full rounded-[var(--radius-1)]" tone="text" />;
  } else if (preset === "videoStage") {
    content = <VideoStageSkeleton />;
  } else if (preset === "documentPreview") {
    content = <DocumentPreviewSkeleton />;
  } else if (preset === "documentList") {
    content = <DocumentListSkeleton />;
  } else if (preset === "media" || preset === "modelThumbnail" || preset === "videoThumbnail") {
    content = <SkeletonBlock className="size-full rounded-[inherit]" />;
  } else if (preset === "upload") {
    content = (
      <div className="flex w-full items-center gap-[12px]">
        <SkeletonBlock className="size-[40px] shrink-0 rounded-[var(--radius-2)]" />
        <div className="flex min-w-0 flex-1 flex-col gap-[8px]">
          <SkeletonBlock className="h-[14px] w-2/3 rounded-[var(--radius-1)]" />
          <SkeletonBlock className="h-[8px] w-full rounded-[var(--radius-full)]" />
        </div>
      </div>
    );
  } else if (preset === "action") {
    content = <SkeletonBlock className="h-[36px] w-[132px] rounded-[var(--radius-2)]" />;
  } else {
    content = Array.from({ length: itemCount }, (_, index) => <ProjectRowSkeleton key={index} />);
  }

  return (
    <div role="status" aria-live="polite" aria-busy="true" className={clsx("flex w-full flex-col gap-[var(--spacing-gap-4)]", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="contents">{content}</div>
    </div>
  );
}

export default Loader;
