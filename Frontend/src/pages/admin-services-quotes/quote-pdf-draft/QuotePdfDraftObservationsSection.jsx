export const DEFAULT_QUOTE_OBSERVATIONS =
  "Esta cotización no incluye el costo de materiales y equipos, la mano de obra de ejecución ni la supervisión de obra.";

/**
 * Sección de Observaciones del nuevo formato PDF de cotización (Figma 6406:265461).
 * Si el texto queda vacío tras recortar espacios, la sección se omite para no imprimir un bloque vacío.
 *
 * @param {Object} props - Propiedades de la sección.
 * @param {string|null|undefined} [props.observations] - Texto de observaciones de la cotización.
 * @returns {import("react").ReactElement|null} Bloque de observaciones o null si está vacío.
 */
function QuotePdfDraftObservationsSection({ observations }) {
  const normalized = String(observations ?? "").trim();
  if (!normalized) return null;

  return (
    <section aria-label="Observaciones" className="flex w-full shrink-0 flex-col gap-[4px]">
      <div className="flex w-full items-center border-b border-[#e8e8e8] py-[4px]">
        <h2 className="text-[16px] font-bold leading-[19px] tracking-[-0.5px] text-[#4e4e4e]">
          Observaciones
        </h2>
      </div>
      <p className="w-full whitespace-pre-wrap break-words text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#2a2929]">
        {normalized}
      </p>
    </section>
  );
}

export default QuotePdfDraftObservationsSection;
