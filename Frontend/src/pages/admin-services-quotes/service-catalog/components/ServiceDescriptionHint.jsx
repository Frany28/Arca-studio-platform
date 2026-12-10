import InfoHint from "../../../../components/ui/Tooltip/InfoHint.jsx";

/**
 * Icono informativo junto al nombre de un servicio que muestra su descripción real en el Tooltip
 * del sistema (`InfoHint`) y, cuando existen entregables (`scopeAndDeliverables`), los muestra
 * debajo con el prefijo «Entregables: » (Figma I5771:451934;6429:730100).
 *
 * @param {Object} props - Servicio descrito.
 * @param {string} props.serviceName - Nombre del servicio, para el nombre accesible.
 * @param {string} [props.description=""] - Descripción del servicio.
 * @param {string|null} [props.scopeAndDeliverables=null] - Alcance y entregables opcionales.
 * @param {boolean} props.open - Ayuda activa según la coordinación de la tabla.
 * @param {(open: boolean) => void} props.onOpenChange - Solicita abrir o cerrar la ayuda.
 * @returns {import("react").ReactElement} Botón informativo con su tooltip.
 */
function ServiceDescriptionHint({ description = "", onOpenChange, open, scopeAndDeliverables = null, serviceName }) {
  const trimmedDescription = String(description ?? "").trim();
  const trimmedScope = String(scopeAndDeliverables ?? "").trim();
  const content = trimmedScope ? (
    <div className="flex w-full max-w-full flex-col gap-[17px] break-words whitespace-pre-wrap text-[var(--color-text-200)]">
      {trimmedDescription ? (
        <p className="text-body-3">{trimmedDescription}</p>
      ) : null}
      <p className="text-heading-8">
        <span>{"Entregables: "}</span>
        <span>{trimmedScope}</span>
      </p>
    </div>
  ) : undefined;

  return (
    <InfoHint
      label={`Ver descripción de ${serviceName}`}
      content={content}
      text={trimmedDescription}
      open={open}
      onOpenChange={onOpenChange}
      data-service-description-hint
    />
  );
}

export default ServiceDescriptionHint;
