import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft } from "iconsax-react";
import { useNavigate } from "react-router-dom";

import { computeQuoteValidUntil } from "../../../../../Backend/src/domain/quoteValidity.js";
import AdminPageTitle from "../../../components/AdminPageTitle.jsx";
import Badge from "../../../components/ui/Badge/Badge.jsx";
import Button from "../../../components/ui/Button/Button.jsx";
import Input from "../../../components/ui/Input/Input.jsx";
import TextArea from "../../../components/ui/TextArea/TextArea.jsx";
import QuotePdfDraftGeneralDataSection from "./QuotePdfDraftGeneralDataSection.jsx";
import QuotePdfDraftObservationsSection from "./QuotePdfDraftObservationsSection.jsx";
import QuotePdfDraftSheet from "./QuotePdfDraftSheet.jsx";
import {
  DEFAULT_QUOTE_OBSERVATIONS,
  QUOTE_PDF_DRAFT_CONTENT_WIDTH,
  QUOTE_PDF_DRAFT_MAX_BODY_HEIGHT,
  QUOTE_PDF_DRAFT_SECTION_GAP,
  formatSignatureClientDocument,
} from "./quotePdfDraftFormat.js";

/**
 * Área aislada para diseñar y revisar el borrador del nuevo formato PDF de cotización
 * (`/servicios-cotizaciones/cotizaciones/borrador-pdf`) sin afectar el generador PDF vigente en
 * staging/producción.
 *
 * @returns {import("react").ReactElement} Vista previa del borrador PDF.
 */
function QuotePdfDraftPreviewPage() {
  const navigate = useNavigate();
  const [quoteCode, setQuoteCode] = useState("COT-014");
  const [issueDate, setIssueDate] = useState("26/11/2026");
  const [clientName, setClientName] = useState("Calogero Provenzani");
  const [clientDocument, setClientDocument] = useState("V 26.263.049");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [projectName, setProjectName] = useState("Calo's");
  const [projectLocation, setProjectLocation] = useState("");
  const [projectType, setProjectType] = useState("");
  const [constructionArea, setConstructionArea] = useState("35,75 m²");
  const [observations, setObservations] = useState(DEFAULT_QUOTE_OBSERVATIONS);
  const [measuredOverflow, setMeasuredOverflow] = useState(false);

  const upperBodyMeasureRef = useRef(null);
  const observationsMeasureRef = useRef(null);

  const computedValidUntil = computeQuoteValidUntil(issueDate);
  const hasObservations = Boolean(observations.trim());
  const observationsOverflow = hasObservations && measuredOverflow;

  // Si Observaciones hace que Firmas supere su límite inferior en la hoja Carta, solo Observaciones pasa a la pág. 2.
  useLayoutEffect(() => {
    if (!hasObservations) return undefined;

    const measureOverflow = () => {
      const upperHeight = upperBodyMeasureRef.current?.getBoundingClientRect().height ?? 0;
      const observationsHeight = observationsMeasureRef.current?.getBoundingClientRect().height ?? 0;
      const combinedHeight = upperHeight > 0
        ? upperHeight + QUOTE_PDF_DRAFT_SECTION_GAP + observationsHeight
        : observationsHeight;
      setMeasuredOverflow(combinedHeight > QUOTE_PDF_DRAFT_MAX_BODY_HEIGHT);
    };

    const frameId = window.requestAnimationFrame(measureOverflow);
    if (typeof ResizeObserver === "undefined") {
      return () => window.cancelAnimationFrame(frameId);
    }

    const observer = new ResizeObserver(measureOverflow);
    if (upperBodyMeasureRef.current) observer.observe(upperBodyMeasureRef.current);
    if (observationsMeasureRef.current) observer.observe(observationsMeasureRef.current);
    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [
    clientDocument,
    clientEmail,
    clientName,
    clientPhone,
    constructionArea,
    hasObservations,
    observations,
    projectLocation,
    projectName,
    projectType,
  ]);

  const resolvedQuoteCode = quoteCode.trim() || "COT-014";
  const resolvedIssueDate = issueDate.trim() || "26/11/2026";
  const signatureClientDocument = formatSignatureClientDocument(clientDocument);

  const upperBodyContent = (
    <>
      <QuotePdfDraftGeneralDataSection
        clientName={clientName}
        clientDocument={clientDocument}
        clientPhone={clientPhone}
        clientEmail={clientEmail}
        projectName={projectName}
        projectLocation={projectLocation}
        projectType={projectType}
        constructionArea={constructionArea}
      />
      <div className="flex min-h-[120px] items-center justify-center rounded-[12px] border border-dashed border-[#e8e8e8] bg-[#fafaf8] p-[24px] text-center">
        <div className="flex max-w-[360px] flex-col gap-[4px]">
          <p className="text-[14px] font-medium leading-[17px] tracking-[-0.5px] text-[#4e4e4e]">
            Área de contenido pendiente
          </p>
          <p className="text-[12px] font-normal leading-[16px] tracking-[-0.5px] text-[#818181]">
            Aquí se integrarán Detalle de servicios y Forma de pago / Moneda de pago.
          </p>
        </div>
      </div>
    </>
  );

  return (
    <section
      className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-[24px] px-[16px] pb-[48px] sm:px-[24px] lg:px-[48px]"
      aria-labelledby="quote-pdf-draft-title"
    >
      <header className="flex flex-col gap-[16px] border-b border-[var(--color-neutral-200)] pb-[20px] print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-[12px]">
          <div className="flex flex-wrap items-center gap-[12px]">
            <Button
              theme="Primary"
              type="Ghost"
              size="S"
              fitContent
              showLeftIcon
              iconLeft={<ArrowLeft size="18" color="currentColor" />}
              showRightIcon={false}
              onClick={() => navigate("/servicios-cotizaciones/cotizaciones")}
            >
              Volver a cotizaciones
            </Button>
            <Badge label="Borrador aislado · No afecta el PDF actual" theme="Brand 2" variation="Simple" size="S" />
          </div>
        </div>
        <div className="flex flex-col gap-[4px]">
          <AdminPageTitle id="quote-pdf-draft-title">Borrador de nuevo formato PDF</AdminPageTitle>
          <p className="text-body-3 text-[var(--color-text-100)]">
            Vista previa del borrador: cabecera, vigencia, datos generales, observaciones con salto automático, aceptación de la oferta con firmas y pie de página.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-3">
          <Input
            id="pdf-draft-code"
            type="Default input"
            size="S"
            label="N.° de cotización"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={quoteCode}
            onChange={(event) => setQuoteCode(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-issue-date"
            type="Default input"
            size="S"
            label="Fecha de emisión"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={issueDate}
            onChange={(event) => setIssueDate(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-valid-until"
            type="Default input"
            size="S"
            label="Válida hasta (1 semana)"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={Boolean(issueDate.trim()) && !computedValidUntil}
            state={Boolean(issueDate.trim()) && !computedValidUntil ? "Error" : "Default"}
            hintText="Usa formato DD/MM/AAAA para calcular el vencimiento."
            value={computedValidUntil ?? "—"}
            disabled
            className="max-w-none"
          />
          <Input
            id="pdf-draft-client-name"
            type="Default input"
            size="S"
            label="Nombre / Razón social *"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={clientName}
            onChange={(event) => setClientName(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-client-document"
            type="Default input"
            size="S"
            label="C.I. / RIF *"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={clientDocument}
            onChange={(event) => setClientDocument(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-client-phone"
            type="Default input"
            size="S"
            label="Teléfono (opcional)"
            placeholder="[TELÉFONO]"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={clientPhone}
            onChange={(event) => setClientPhone(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-client-email"
            type="Default input"
            size="S"
            label="Correo (opcional)"
            placeholder="[CORREO]"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={clientEmail}
            onChange={(event) => setClientEmail(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-project-name"
            type="Default input"
            size="S"
            label="Proyecto *"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={projectName}
            onChange={(event) => setProjectName(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-project-location"
            type="Default input"
            size="S"
            label="Ubicación (opcional)"
            placeholder="[DIRECCIÓN DEL INMUEBLE]"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={projectLocation}
            onChange={(event) => setProjectLocation(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-project-type"
            type="Default input"
            size="S"
            label="Tipo (opcional)"
            placeholder="[USO DEL ESPACIO]"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={projectType}
            onChange={(event) => setProjectType(event.target.value)}
            className="max-w-none"
          />
          <Input
            id="pdf-draft-construction-area"
            type="Default input"
            size="S"
            label="Área de construcción (opcional)"
            placeholder="[ÁREA DE CONSTRUCCIÓN]"
            required={false}
            showLabelInfo={false}
            showLeftIcon={false}
            showRightIcon={false}
            showHint={false}
            value={constructionArea}
            onChange={(event) => setConstructionArea(event.target.value)}
            className="max-w-none"
          />
        </div>
        <TextArea
          id="pdf-draft-observations"
          label="Observaciones"
          required={false}
          showHint={observationsOverflow}
          hintText="Observaciones superó el límite antes de Firmas y pasó automáticamente a la página 2 sin mover el resto del contenido."
          value={observations}
          onChange={(event) => setObservations(event.target.value)}
          rows={3}
          className="max-w-none"
        />
      </header>

      {/* Medidor fuera de pantalla con el ancho útil exacto de la hoja Carta (720,38 px). */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -left-[9999px] top-0 flex flex-col gap-[8px] font-['Inter',sans-serif] opacity-0"
        style={{ width: `${QUOTE_PDF_DRAFT_CONTENT_WIDTH}px` }}
      >
        <div ref={upperBodyMeasureRef} className="flex flex-col gap-[8px]">
          {upperBodyContent}
        </div>
        <div ref={observationsMeasureRef}>
          <QuotePdfDraftObservationsSection observations={observations} />
        </div>
      </div>

      <div className="flex w-full flex-col items-center gap-[24px] overflow-x-auto rounded-[12px] bg-[var(--color-neutral-200)] p-[16px] sm:p-[32px] print:overflow-visible print:bg-transparent print:p-0">
        <QuotePdfDraftSheet
          quoteCode={resolvedQuoteCode}
          issueDate={resolvedIssueDate}
          validUntil={computedValidUntil ?? undefined}
          clientName={clientName}
          clientDocument={signatureClientDocument}
          pageNumber={1}
        >
          {upperBodyContent}
          {!observationsOverflow ? <QuotePdfDraftObservationsSection observations={observations} /> : null}
        </QuotePdfDraftSheet>

        {observationsOverflow && hasObservations ? (
          <QuotePdfDraftSheet
            quoteCode={resolvedQuoteCode}
            issueDate={resolvedIssueDate}
            validUntil={computedValidUntil ?? undefined}
            clientName={clientName}
            clientDocument={signatureClientDocument}
            pageNumber={2}
          >
            <QuotePdfDraftObservationsSection observations={observations} />
          </QuotePdfDraftSheet>
        ) : null}
      </div>
    </section>
  );
}

export default QuotePdfDraftPreviewPage;
