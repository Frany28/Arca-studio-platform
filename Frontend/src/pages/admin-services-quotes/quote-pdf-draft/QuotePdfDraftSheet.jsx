import MainLogo from "../../../assets/logos/MainLogo.jsx";
import footerMarkSrc from "../../../assets/quote-pdf/footer-mark.svg";

const DEFAULT_STUDIO_FISCAL_LINE_1 = "ARCAstudio 2025 C.A. · RIF J-50698535-7 · Domicilio fiscal: Oceanía Hotel Boutique, Maracaibo, estado Zulia";
const DEFAULT_STUDIO_FISCAL_LINE_2 = "Tel. +58 424-6674832 · manager@arcastudio2025.com";
const DEFAULT_LEGAL_NOTICE = "Esta cotización constituye una oferta comercial y no sustituye el documento de contratación ni la factura correspondiente.";

/**
 * Hoja base del nuevo formato PDF de cotización (Figma 5831:356800, tamaño Carta 816,38 × 1054,49 px).
 * Se renderiza siempre sobre papel blanco independientemente del tema de la aplicación, y aísla
 * cabecera (logo, etiqueta COTIZACIÓN, número, fechas y banda fiscal) y pie de página (aviso legal,
 * numeración y franja roja institucional) del contenido central que se incorporará en siguientes fases.
 *
 * @param {Object} props - Datos de cabecera, pie y contenido opcional del cuerpo.
 * @param {string} [props.quoteCode="COT-014"] - Código visible de la cotización.
 * @param {string} [props.issueDate="26/11/2026"] - Fecha de emisión formateada.
 * @param {string} [props.validUntil="11/12/2026"] - Fecha de vigencia formateada.
 * @param {number} [props.pageNumber=1] - Número de página del pie.
 * @param {import("react").ReactNode} [props.children] - Contenido central de la hoja.
 * @returns {import("react").ReactElement} Hoja tamaño Carta del borrador PDF.
 */
function QuotePdfDraftSheet({
  children,
  issueDate = "26/11/2026",
  pageNumber = 1,
  quoteCode = "COT-014",
  validUntil = "11/12/2026",
}) {
  return (
    <article
      aria-label={`Borrador PDF de cotización ${quoteCode}`}
      className="relative flex min-h-[1054.49px] w-[816.38px] shrink-0 flex-col overflow-hidden bg-white px-[48px] pt-[48px] pb-[106px] font-['Inter',sans-serif] text-[#2a2929] shadow-[var(--shadow-e2)] ring-1 ring-[#e8e8e8] print:shadow-none print:ring-0"
    >
      {/* Cabecera: logo institucional a la izquierda y bloque COTIZACIÓN / número / fechas a la derecha (Figma 5812:285046). */}
      <header className="flex w-full items-start justify-between gap-[16px]">
        <MainLogo
          size="48px"
          appearance="light"
          alt="ARCAstudio 2025 C.A."
          className="h-[48px] shrink-0"
        />
        <div className="flex shrink-0 flex-col items-end gap-[2px] text-right">
          <p className="text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#ff4431]">
            COTIZACIÓN
          </p>
          <p className="text-[18px] font-bold leading-[22px] tracking-[-0.5px] text-[#4e4e4e]">
            {`N.° ${quoteCode}`}
          </p>
          <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#818181]">
            {`Emisión: ${issueDate} · Válida hasta: ${validUntil}`}
          </p>
        </div>
      </header>

      {/* Banda de datos fiscales y contacto del estudio (Figma 6359:252277). */}
      <section
        aria-label="Datos fiscales del estudio"
        className="mt-[8px] flex w-full flex-col border-y border-[#e8e8e8] py-[8px] text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#818181]"
      >
        <p>{DEFAULT_STUDIO_FISCAL_LINE_1}</p>
        <p>{DEFAULT_STUDIO_FISCAL_LINE_2}</p>
      </section>

      {/* Cuerpo del documento: preparado para recibir Datos generales, Detalle de servicios, Pago, Observaciones y Firmas. */}
      <div className="flex flex-1 flex-col gap-[8px] py-[16px]">
        {children ?? (
          <div className="flex flex-1 items-center justify-center rounded-[12px] border border-dashed border-[#e8e8e8] bg-[#fafaf8] p-[24px] text-center">
            <div className="flex max-w-[360px] flex-col gap-[4px]">
              <p className="text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
                Área de contenido del borrador
              </p>
              <p className="text-[12px] font-normal leading-[16px] tracking-[-0.5px] text-[#818181]">
                Aquí se integrarán Datos generales, Detalle de servicios, Forma de pago, Observaciones y Aceptación de la oferta.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Pie de página anclado al borde inferior de la hoja Carta (Figma 6439:732280). */}
      <footer className="absolute inset-x-0 bottom-[18px] flex flex-col items-center">
        <div className="w-[720.38px] border-t border-[#e8e8e8] pt-[8px] text-center">
          <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#818181]">
            {DEFAULT_LEGAL_NOTICE}
          </p>
        </div>
        <div className="flex w-[720.38px] justify-end py-[4px]">
          <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#818181]">
            {`pág. ${pageNumber}`}
          </p>
        </div>
        <div className="relative flex h-[27.4px] w-[769.29px] items-center bg-[#ff4431]">
          <img
            src={footerMarkSrc}
            alt=""
            aria-hidden="true"
            className="ml-[22.1px] block h-[24px] w-auto"
          />
        </div>
      </footer>
    </article>
  );
}

export default QuotePdfDraftSheet;
