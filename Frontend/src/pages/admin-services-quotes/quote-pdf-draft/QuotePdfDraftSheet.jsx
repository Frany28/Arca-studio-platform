import { computeQuoteValidUntil } from "../../../../../Backend/src/domain/quoteValidity.js";
import MainLogo from "../../../assets/logos/MainLogo.jsx";
import footerMarkSrc from "../../../assets/quote-pdf/footer-mark.svg";

export const QUOTE_PDF_DRAFT_CONTENT_WIDTH = 720.38;
export const QUOTE_PDF_DRAFT_SECTION_GAP = 8;
// Límite máximo del cuerpo sobre la hoja Carta (y=163 tras cabecera+banda fiscal hasta y=779 antes de Firmas en y=787).
export const QUOTE_PDF_DRAFT_MAX_BODY_HEIGHT = 616;

const DEFAULT_STUDIO_NAME = "ARCAstudio 2025 C.A.";
const DEFAULT_STUDIO_RIF = "J-50698535-7";
const DEFAULT_STUDIO_FISCAL_LINE_1 = `${DEFAULT_STUDIO_NAME} · RIF ${DEFAULT_STUDIO_RIF} · Domicilio fiscal: Oceanía Hotel Boutique, Maracaibo, estado Zulia`;
const DEFAULT_STUDIO_FISCAL_LINE_2 = "Tel. +58 424-6674832 · manager@arcastudio2025.com";
const DEFAULT_LEGAL_NOTICE = "Esta cotización constituye una oferta comercial y no sustituye el documento de contratación ni la factura correspondiente.";

/**
 * Hoja base del nuevo formato PDF de cotización (Figma 5831:356800, tamaño Carta 816,38 × 1054,49 px).
 * Se renderiza siempre sobre papel blanco independientemente del tema de la aplicación, y mantiene
 * fijos en la hoja la cabecera (logo, etiqueta COTIZACIÓN, número, fechas y banda fiscal), el bloque
 * de aceptación de la oferta y firmas (Figma 6436:732215) y el pie de página (aviso legal, numeración
 * y franja roja institucional).
 *
 * @param {Object} props - Datos de cabecera, cliente, pie y contenido opcional del cuerpo.
 * @param {string} [props.quoteCode="COT-014"] - Código visible de la cotización.
 * @param {string} [props.issueDate="26/11/2026"] - Fecha de emisión formateada.
 * @param {string} [props.validUntil] - Fecha de vigencia formateada (si se omite, se calcula +7 días).
 * @param {string} [props.clientName="Calogero Provenzani"] - Nombre o razón social del cliente solicitante.
 * @param {string} [props.clientDocument="C.I. V 26.263.049"] - C.I. o RIF formateado del cliente solicitante.
 * @param {number} [props.pageNumber=1] - Número de página del pie.
 * @param {import("react").ReactNode} [props.children] - Contenido central de la hoja.
 * @returns {import("react").ReactElement} Hoja tamaño Carta del borrador PDF.
 */
function QuotePdfDraftSheet({
  children,
  clientDocument = "C.I. V 26.263.049",
  clientName = "Calogero Provenzani",
  issueDate = "26/11/2026",
  pageNumber = 1,
  quoteCode = "COT-014",
  validUntil,
}) {
  const resolvedValidUntil = validUntil ?? computeQuoteValidUntil(issueDate) ?? "—";
  const resolvedClientName = String(clientName ?? "").trim();
  const resolvedClientDocument = String(clientDocument ?? "").trim();
  const acceptanceText = pageNumber > 1
    ? `Con su firma, el cliente acepta los servicios ofrecidos, el precio, las observaciones y las condiciones como se ven descritos en ${pageNumber === 2 ? "la pág. 1" : `las págs. 1 a ${pageNumber - 1}`} de la cotización N.° ${quoteCode} y autoriza el inicio de los trabajos.`
    : `Con su firma, el cliente acepta los servicios ofrecidos, el precio, las observaciones y las condiciones de la cotización N.° ${quoteCode} y autoriza el inicio de los trabajos.`;

  return (
    <article
      aria-label={`Borrador PDF de cotización ${quoteCode} página ${pageNumber}`}
      className="relative flex h-[1054.49px] w-[816.38px] shrink-0 flex-col gap-[8px] overflow-hidden bg-white px-[48px] pt-[48px] pb-[98px] font-['Inter',sans-serif] text-[#2a2929] shadow-[var(--shadow-e2)] ring-1 ring-[#e8e8e8] print:shadow-none print:ring-0"
    >
      {/* Cabecera: logo institucional a la izquierda y bloque COTIZACIÓN / número / fechas a la derecha (Figma 5812:285046). */}
      <header className="flex w-full shrink-0 items-start justify-between gap-[16px]">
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
            {`Emisión: ${issueDate} · Válida hasta: ${resolvedValidUntil}`}
          </p>
        </div>
      </header>

      {/* Banda de datos fiscales y contacto del estudio (Figma 6359:252277). */}
      <section
        aria-label="Datos fiscales del estudio"
        className="flex w-full shrink-0 flex-col border-y border-[#e8e8e8] py-[8px] text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#818181]"
      >
        <p>{DEFAULT_STUDIO_FISCAL_LINE_1}</p>
        <p>{DEFAULT_STUDIO_FISCAL_LINE_2}</p>
      </section>

      {/* Cuerpo del documento: Datos generales, Detalle de servicios, Forma de pago y Observaciones. */}
      <div className="flex w-full flex-col gap-[8px]">
        {children ?? (
          <div className="flex min-h-[160px] items-center justify-center rounded-[12px] border border-dashed border-[#e8e8e8] bg-[#fafaf8] p-[24px] text-center">
            <div className="flex max-w-[360px] flex-col gap-[4px]">
              <p className="text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
                Área de contenido del borrador
              </p>
              <p className="text-[12px] font-normal leading-[16px] tracking-[-0.5px] text-[#818181]">
                Aquí se integrarán Datos generales, Detalle de servicios, Forma de pago y Observaciones.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Aceptación de la oferta y firmas: fluye debajo del contenido con altura fija de 170 px (Figma 6436:732215 / 6443:732995). */}
      <section
        aria-label="Aceptación de la oferta"
        className="flex h-[170px] w-full shrink-0 flex-col items-start justify-between"
      >
        <div className="flex w-full flex-col items-start gap-[4px] tracking-[-0.5px] text-[#4e4e4e]">
          <h2 className="text-[16px] font-bold leading-[19px]">
            Aceptación de la oferta
          </h2>
          <p className="w-full text-[12px] font-normal leading-[14px]">
            {acceptanceText}
          </p>
        </div>

        <div className="grid w-full grid-cols-2 items-start gap-[56px]">
          <div className="flex flex-col items-center gap-[2px] text-center">
            <div className="flex w-full items-center justify-center border-t border-[#2a2929] pt-[8px]">
              <p className="text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
                Firma del estudio
              </p>
            </div>
            <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
              {DEFAULT_STUDIO_NAME}
            </p>
            <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
              {DEFAULT_STUDIO_RIF}
            </p>
          </div>

          <div className="flex flex-col items-center gap-[2px] text-center">
            <div className="flex w-full items-center justify-center border-t border-[#2a2929] pt-[8px]">
              <p className="text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#2a2929]">
                Firma del cliente
              </p>
            </div>
            {resolvedClientName ? (
              <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
                {resolvedClientName}
              </p>
            ) : null}
            {resolvedClientDocument ? (
              <p className="text-[12px] font-normal leading-[14px] tracking-[-0.5px] text-[#4e4e4e]">
                {resolvedClientDocument}
              </p>
            ) : null}
          </div>
        </div>
      </section>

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
